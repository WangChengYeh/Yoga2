"""夜總會客製舞曲 (mirroring outfits.py + outfit_owners.py): a player asks for an original vocal dance track + beat-locked choreography
under an ID only they know (64 random bits); this queues and builds it on this Mac (scripts/nightclub-job.mjs: Gemini lyrics + Lyria 4 vocal MP3
+ measure-song-beat.py BPM/phase + section choreography), keeps song.mp3 and song.json in the Google Drive folder yoga2/nightclub, and serves
them to whoever knows the ID (or lists a player's made tracks by their player string / name).

    POST /api/nightclub                         JSON { "prompt": "...", "style": "diva", "title"? }; X-Nightclub-Id: 16 hex; X-Player-Id / X-Player-Key
    GET  /api/nightclub/<id>                    {"state": "queued" | "working" | "done" | "failed", "title"?, "style"?, "bpm"?, "duration"?, "why"?, "ahead"?}
    GET  /api/nightclub/<id>/song.json          complete beat-locked choreography + karaoke lyrics JSON
    GET  /api/nightclub/<id>/song.mp3           audio/mpeg (loudness-normalized original vocal track)
    POST /api/nightclub/<id>/claim              X-Player-Id: claim ownership once; another's -> 409
    POST /api/nightclub/<id>/remove             X-Player-Id / X-Player-Key: hide from owner's list (files stay on Drive)
    GET  /api/player/<16 hex | name>/nightclub  [{"id", "title", "style", "bpm", "duration"}]: that player's made songs, oldest first

One song is worked on at a time. Standard library only.
"""
import json, os, re, shutil, subprocess, tempfile, threading, time

from limits import HourDay

ID_RE = re.compile(r'^[0-9a-f]{16}$')
NAME_RE = re.compile(r'^[a-z][a-z0-9_-]{2,31}$')
RULES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'nightclub-rules.json')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def rules():
    """Hot-reloaded rules from nightclub-rules.json so limits or messages take effect immediately without restart."""
    with open(RULES, encoding='utf-8') as f:
        return json.load(f)


MAX_REQUEST = rules()['request']['maxBytes']


def why(code):
    words = rules()['why']
    return words.get(code, words['host'])


class NightclubError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


class NightclubLimits(HourDay):
    """Per-IP hourly and daily song generation caps read from nightclub-rules.json on every request."""

    def take(self, ip, limit=None, now=None):
        limit = limit or {'perIpHour': 5, 'perDay': 30}
        if HourDay.take(self, ip, limit['perIpHour'], limit['perDay'], now):
            raise NightclubError(429, why('tooMany'))


def run_job(req_path, folder, out_mp3, out_song):
    """Runs scripts/nightclub-job.mjs on this Mac; returns None on success or an error code string on failure."""
    try:
        done = subprocess.run(
            ['node', os.path.join(ROOT, 'scripts/nightclub-job.mjs'), req_path, folder, out_mp3, out_song],
            capture_output=True, text=True, timeout=300,
        )
    except subprocess.TimeoutExpired:
        return 'host'
    lines = done.stdout.splitlines()
    last = lines[-1].split() if lines else []
    if done.returncode == 0 and len(last) >= 2 and last[0] == 'JOB_OK':
        return None
    return last[1] if len(last) >= 2 and last[0] == 'JOB_FAIL' else 'host'


class Nightclub:
    def __init__(self, keep, work=run_job, limits=None, notes=None, names=dict):
        self.keep = os.path.join(keep, 'nightclub')
        self.notes = os.path.join(notes, 'nightclub') if notes else self.keep
        self.work, self.limits, self.names = work, limits, names
        self.owners_file = os.path.join(self.keep, 'nightclub-owners.json')
        self.removed_file = os.path.join(self.keep, 'nightclub-removed.json')
        self.lock, self.queue, self.wake = threading.Lock(), [], threading.Event()
        os.makedirs(self.keep, exist_ok=True)
        os.makedirs(self.notes, exist_ok=True)
        threading.Thread(target=self.loop, daemon=True).start()

    def path(self, song_id, kind='mp3'):
        if kind == 'json':
            return os.path.join(self.notes, f'{song_id}.json')
        return os.path.join(self.keep, f'{song_id}.{kind}')

    def write(self, song_id, **state):
        target = self.path(song_id, 'json')
        with open(target + '.part', 'w', encoding='utf-8') as f:
            json.dump({**state, 'at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}, f, ensure_ascii=False)
        os.replace(target + '.part', target)

    def _read_map(self, file_path):
        try:
            with open(file_path, encoding='utf-8') as f:
                got = json.load(f)
            return {k: v for k, v in got.items() if ID_RE.match(k) and ID_RE.match(str(v))}
        except (OSError, ValueError, AttributeError):
            return {}

    def _save_map(self, data, file_path):
        with open(file_path + '.part', 'w', encoding='utf-8') as f:
            json.dump(data, f, sort_keys=True)
        os.replace(file_path + '.part', file_path)

    def whose(self, owner):
        names = self.names()
        named = next((n for n, devices in names.items() if owner in devices), owner)
        return {owner, named, *names.get(named, [])}

    def has_any(self, player):
        return bool(ID_RE.match(player or '') and player in self._read_map(self.owners_file).values())

    def own(self, song_id, player):
        if not ID_RE.match(song_id or '') or not ID_RE.match(player or ''):
            return
        with self.lock:
            owners = self._read_map(self.owners_file)
            if song_id not in owners:
                self._save_map({**owners, song_id: player}, self.owners_file)

    def claim(self, song_id, player):
        if not ID_RE.match(player or ''):
            raise NightclubError(400, why('badId'))
        self.state(song_id)  # validates ID and existence (400 / 404)
        with self.lock:
            owners = self._read_map(self.owners_file)
            if owners.get(song_id, player) != player:
                raise NightclubError(409, 'taken')
            if song_id not in owners:
                self._save_map({**owners, song_id: player}, self.owners_file)
        return {'owner': True}

    def remove(self, song_id, player):
        if not ID_RE.match(player or '') or not ID_RE.match(song_id or ''):
            raise NightclubError(400, why('badId'))
        with self.lock:
            owner = self._read_map(self.owners_file).get(song_id)
            if not owner:
                raise NightclubError(404, 'no such song')
            if owner not in self.whose(player):
                raise NightclubError(409, 'not yours')
            self._save_map({**self._read_map(self.removed_file), song_id: player}, self.removed_file)
        return {'removed': True}

    def state(self, song_id):
        if not ID_RE.match(song_id or ''):
            raise NightclubError(400, why('badId'))
        with self.lock:
            try:
                with open(self.path(song_id, 'json'), encoding='utf-8') as f:
                    now = json.load(f)
            except (OSError, ValueError):
                raise NightclubError(404, 'not found') from None
            ahead = next((i for i, q in enumerate(self.queue) if q[0] == song_id), None)
        if now.get('state') in ('queued', 'working') and ahead is None:
            now = {'state': 'failed', 'why': why('host')}
        keep_keys = ('state', 'title', 'style', 'bpm', 'duration', 'why', 'ahead')
        return {k: v for k, v in {**now, 'ahead': ahead}.items() if k in keep_keys and v is not None}

    def take(self, song_id, data, ip='?', player=''):
        if not ID_RE.match(song_id or ''):
            raise NightclubError(400, why('badId'))
        rule = rules()
        if len(data) > rule['request']['maxBytes']:
            raise NightclubError(413, rule['why']['tooLarge'])
        try:
            body = json.loads(data.decode('utf-8'))
            if not isinstance(body, dict):
                raise ValueError('not object')
        except (UnicodeDecodeError, ValueError):
            raise NightclubError(400, rule['why']['badJson']) from None
        prompt = str(body.get('prompt') or '').strip()
        if len(prompt) < rule['request']['minChars']:
            raise NightclubError(400, rule['why']['tooShort'])
        if len(prompt) > rule['request']['maxChars']:
            raise NightclubError(400, rule['why']['tooLong'])
        style = str(body.get('style') or 'diva').strip().lower()
        if style not in rule['styles']:
            raise NightclubError(400, rule['why']['badStyle'])
        title = str(body.get('title') or '').strip()[:36]
        lang = 'en' if body.get('lang') == 'en' else 'zh'  # the app's language: English chosen, an all-English song
        with self.lock:
            if any(q[0] == song_id for q in self.queue) or any(os.path.exists(self.path(song_id, kind)) for kind in ('json', 'mp3', 'song.json')):
                raise NightclubError(409, rule['why']['again'])
            if len(self.queue) >= rule['limits']['waiting']:
                raise NightclubError(429, rule['why']['tooMany'])
            if self.limits:
                self.limits.take(ip, rule['limits'])
            folder = tempfile.mkdtemp(prefix='yoga2-nightclub-')
            req_path = os.path.join(folder, 'request.json')
            with open(req_path, 'w', encoding='utf-8') as f:
                json.dump({'id': song_id, 'prompt': prompt, 'style': style, 'title': title, 'lang': lang}, f, ensure_ascii=False)
            self.queue.append((song_id, style, title, folder, req_path))
            self.write(song_id, state='queued', style=style, **({'title': title} if title else {}))
            if ID_RE.match(player or ''):
                owners = self._read_map(self.owners_file)
                if song_id not in owners:
                    self._save_map({**owners, song_id: player}, self.owners_file)
        self.wake.set()
        return {'state': 'queued', 'ahead': len(self.queue) - 1}

    def loop(self):
        while True:
            if not self.wake.wait(3600):
                continue
            with self.lock:
                job = self.queue[0] if self.queue else None
                if not job:
                    self.wake.clear()
                    continue
            song_id, style, title, folder, req_path = job
            began = time.time()
            end = {'state': 'failed', 'style': style, 'why': why('host')}
            try:
                self.write(song_id, state='working', style=style, **({'title': title} if title else {}))
                out_mp3 = os.path.join(folder, 'song.mp3')
                out_song = os.path.join(folder, 'song.json')
                code = self.work(req_path, os.path.join(folder, 'work'), out_mp3, out_song)
                if code is None and os.path.isfile(out_mp3) and os.path.isfile(out_song):
                    with open(out_song, encoding='utf-8') as f:
                        meta = json.load(f)
                    shutil.copyfile(out_mp3, self.path(song_id, 'mp3') + '.part')
                    os.replace(self.path(song_id, 'mp3') + '.part', self.path(song_id, 'mp3'))
                    shutil.copyfile(out_song, self.path(song_id, 'song.json') + '.part')
                    os.replace(self.path(song_id, 'song.json') + '.part', self.path(song_id, 'song.json'))
                    end = {
                        'state': 'done',
                        'title': str(meta.get('title') or title or f'客製舞曲 {song_id[:4]}'),
                        'style': str(meta.get('style') or style),
                        'bpm': meta.get('bpm'),
                        'duration': meta.get('duration'),
                    }
                else:
                    end = {'state': 'failed', 'style': style, 'why': why(code or 'music')}
                print(f'nightclub {song_id[:4]}… {style}: {code or "done"} in {time.time() - began:.0f} s', flush=True)
            except Exception as error:  # noqa: BLE001
                print('nightclub failed:', repr(error), flush=True)
            finally:
                shutil.rmtree(folder, ignore_errors=True)
                with self.lock:
                    try:
                        self.write(song_id, **end)
                    except OSError:
                        pass
                    self.queue.remove(job)

    def mp3(self, song_id):
        if self.state(song_id).get('state') != 'done' or not os.path.isfile(self.path(song_id, 'mp3')):
            raise NightclubError(404, 'not found')
        return self.path(song_id, 'mp3')

    def song_json(self, song_id):
        if self.state(song_id).get('state') != 'done' or not os.path.isfile(self.path(song_id, 'song.json')):
            raise NightclubError(404, 'not found')
        return self.path(song_id, 'song.json')

    def made(self, owner):
        """One player's completed custom songs (by device 16-hex string or player name), oldest first."""
        if not (ID_RE.match(owner or '') or NAME_RE.match(owner or '')):
            raise NightclubError(400, why('badId'))
        whose = self.whose(owner)
        removed = self._read_map(self.removed_file)
        found = []
        for song_id, player in self._read_map(self.owners_file).items():
            if player not in whose or song_id in removed:
                continue
            try:
                now = self.state(song_id)
            except NightclubError:
                continue
            mp3_path = self.path(song_id, 'mp3')
            if now.get('state') == 'done' and os.path.isfile(mp3_path) and os.path.isfile(self.path(song_id, 'song.json')):
                found.append((os.path.getmtime(mp3_path), {
                    'id': song_id,
                    'title': now.get('title') or f'客製舞曲 {song_id[:4]}',
                    'style': now.get('style') or 'diva',
                    **({'bpm': now['bpm']} if now.get('bpm') is not None else {}),
                    **({'duration': now['duration']} if now.get('duration') is not None else {}),
                }))
        return [one for _, one in sorted(found, key=lambda pair: pair[0])]
