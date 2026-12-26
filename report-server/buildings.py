"""建築公司 (issue 1007, 1042; the person, 2026-12-18: 「就是變成一個issue, 你要收issue, 建building, 跟GLB 一樣放Google drive」「建設公司的都Claude 處理」):
a player asks for a building of their own under an ID only they know (64 random bits). The request (their words and maybe one photo) is kept in the
Google Drive folder yoga2 on this Mac, never on GitHub; an issue is filed that carries only the ID, for Claude to build it. Claude puts
building.zip and state.json beside the request (scripts/building-pack.mjs); the app asks how far it is and takes the zip by the ID.

    POST /api/building            X-Building-Id: 16 hex digits; JSON { "text": "...", "photo": "<JPEG base64>"? }
    GET  /api/building/<id>       {"state": "queued" | "building" | "done" | "failed", "why"?, "name"?, "version"?}  (version: when it was packed; a new one is taken again)
    GET  /api/building/<id>/building.zip   once made; while it is made again, the made one
    GET  /api/building/<id>/look.jpg   a small picture of it, to choose by (packed beside the zip)
    What changes a player's things needs X-Player-Key too, this device's own key (player_keys.py, issue 2088): redo, claim and pair.

    POST /api/building/<id>/redo       X-Player-Id: its owner; JSON { "text", "photo"?, "once"? }: made again (issue 1241); the made one stays until the new is packed
    POST /api/building/<id>/claim      X-Player-Id: an old one (asked before owners) becomes this player's, once
    GET  /api/player/<player id>/buildings   [{"id", "name", "core"?}]: the made ones that player asked for (issue 1084); core: the town's level it is a copy of
    GET  /api/buildings/public         [{"id", "name"}]: every made one (issue 1075: public unless told otherwise)
    POST /api/player/pair             {"code", "seconds"}: a binding code for the X-Player-Id string
    POST /api/player/pair/<6 digits>  {"player"}: the string that code was for, once; wrong codes are counted per address
    GET  /api/player/<16 hex>/name    {"name"}: the name that string goes by ('' when none; names.json)
    GET  /api/players/public           [{"id", "count", "names"}]: every player string with made ones, newest last (issue 1088)

The owner is a player string (16 hex, X-Player-Id), kept in owner.json beside the request: never in state.json, which packing rewrites. The
lists carry names and IDs only; the words and the photo stay on the Drive.

When it is refused: building-rules.json, read anew each time. Standard library only.
"""
import base64, binascii, json, os, re, secrets, threading, time

from limits import HourDay

ID_RE = re.compile(r'^[0-9a-f]{16}$')
# A string to list by: a device's (16 hex), or a name Claude gives a maker's buildings when packing them (the person: 「gkmike 就是string」).
# Only a device's can be sent as X-Player-Id or claim; a name is set in owner.json by hand.
OWNER_RE = re.compile(r'^(?:[0-9a-f]{16}|[a-z][a-z0-9_-]{2,31})$')
RULES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'building-rules.json')
STATES = ('queued', 'building', 'done', 'failed')


def rules():
    with open(RULES, encoding='utf-8') as f:
        return json.load(f)


class BuildingError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


class Buildings:
    """keep: the Drive folder yoga2; file(title, body): files the GitHub issue, returns its URL."""

    def __init__(self, keep, file, now=time.time):
        self.root, self.file, self.now, self.lock, self.seen = os.path.join(keep, 'buildings'), file, now, threading.Lock(), HourDay()
        self.wrong_all = HourDay()
        self.codes, self.wrong = {}, HourDay()  # binding codes: code → (player, until); wrong tries, the host's one limit (issue 1753)
        self.filing = threading.Lock()
        os.makedirs(self.root, exist_ok=True)
        threading.Thread(target=self.file_waiting, daemon=True).start()  # those GitHub did not take last time

    # Binding a new phone to a player's string (the person: 「做「綁定碼」功能」): the phone that has the string asks for a
    # code, six digits for ten minutes, once; the new phone gives the code and is told the string. Kept in memory only.
    PAIR_SECONDS, PAIR_WRONG, PAIR_WRONG_ALL = 600, 8, 200

    def pair_code(self, player):
        if not ID_RE.match(player or ''):
            raise BuildingError(400, rules()['why']['id'])
        now = self.now()
        with self.lock:
            self.codes = {c: v for c, v in self.codes.items() if v[1] > now and v[0] != player}
            code = next(c for c in iter(lambda: f'{secrets.randbelow(10 ** 6):06d}', None) if c not in self.codes)
            self.codes[code] = (player, now + self.PAIR_SECONDS)
        return {'code': code, 'seconds': self.PAIR_SECONDS}

    def pair_take(self, code, ip):
        now = self.now()
        with self.lock:
            # Of all addresses together too (issue 2411): the codes are six digits, and wait for a few minutes only.
            if self.wrong.wait(ip, self.PAIR_WRONG, now) or self.wrong_all.wait('', self.PAIR_WRONG_ALL, now):
                raise BuildingError(429, 'too many tries')
            got = self.codes.pop(code or '', None)
            if not got or got[1] <= now:
                self.wrong.count(ip, now)
                self.wrong_all.count('', now)
                raise BuildingError(404, 'no such code')
        return {'player': got[0]}

    def folder(self, building_id):
        if not ID_RE.match(building_id or ''):
            raise BuildingError(400, rules()['why']['id'])
        return os.path.join(self.root, building_id)

    def limit(self, ip):
        rule = rules()['limits']
        if self.seen.take(ip, rule['perIpHour'], rule['perDay'], self.now()):
            raise BuildingError(429, rules()['why']['tooMany'])

    @staticmethod
    def words(data, rule):
        """A request's body → (its words, its JPEG or None); refused as the rules say."""
        if len(data) > rule['request']['maxBytes']:
            raise BuildingError(413, rule['why']['tooLarge'])
        try:
            asked = json.loads(data.decode('utf-8'))
        except (UnicodeDecodeError, ValueError):
            raise BuildingError(400, rule['why']['text']) from None
        text = str(asked.get('text') or '').strip()[:rule['request']['maxWords']]
        if not text:
            raise BuildingError(400, rule['why']['text'])
        photo = None
        if asked.get('photo'):
            try:
                photo = base64.b64decode(asked['photo'], validate=True)
            except (binascii.Error, ValueError):
                raise BuildingError(415, rule['why']['notPicture']) from None
            if not photo.startswith(b'\xff\xd8\xff'):
                raise BuildingError(415, rule['why']['notPicture'])
        return text, photo

    def take(self, building_id, data, ip='?', owner=''):
        rule, folder = rules(), self.folder(building_id)
        text, photo = self.words(data, rule)
        if os.path.exists(folder):
            raise BuildingError(409, rule['why']['again'])
        self.limit(ip)
        os.makedirs(folder)
        when = time.strftime('%Y-%m-%d %H:%M', time.localtime(self.now()))
        with open(os.path.join(folder, 'request.json'), 'w', encoding='utf-8') as f:
            json.dump({'text': text, 'photo': bool(photo), 'at': when}, f, ensure_ascii=False)
        if photo:
            with open(os.path.join(folder, 'photo.jpg'), 'wb') as f:
                f.write(photo)
        self.write(building_id, 'queued')
        if ID_RE.match(owner or ''):
            self.own(building_id, owner)
        # Only the ID goes to GitHub: the words and the photo stay here (the person chose so).
        url = self.tell(building_id, f'[蓋樓請求] {building_id}', f'建築公司收到一個蓋樓請求（{when}，台灣時間）。\n\nID：`{building_id}`\n\n描述和照片在主機 Drive 的 `yoga2/buildings/{building_id}/`，不放在這裡。照 `src/buildings/README.md`「建築公司」蓋。')
        print(f'building {building_id[:4]}… asked{" (issue filed)" if url else ""}', flush=True)
        return {'state': 'queued'}

    def has_any(self, player):
        """This string has asked for a building here, made or not."""
        return any(ID_RE.match(b) and self.owner(b) == player for b in os.listdir(self.root))

    def may_redo(self, building_id, owner):
        self.state(building_id)  # 404 when there is none
        if not ID_RE.match(owner or '') or self.owner(building_id) != owner:
            raise BuildingError(403, rules()['why'].get('notYours', '只有蓋這一棟的人可以重做。'))

    def redo(self, building_id, data, ip='?', owner=''):
        """Its owner asks for it again with new words (issue 1241: 「要可以重做、然後更新」). Kept beside the first request as redo-<n>.json
        (and redo-<n>.jpg); an issue carries only the ID. "once" is the app's own number for this asking (16 hex): the app sends it again when
        the first answer was lost on its way (host.js, the second tunnel), and it is one redo, as the building's own ID makes the first request one.
        Pressed again by hand (every answer was lost: a new number), it is still the one redo while that one waits: not read yet (queued), it takes
        the newest words; being built, the same words ask for nothing new. The made one stays (its name and version) until the new one is packed, so
        the towns keep it meanwhile and take the new version by itself."""
        rule, folder = rules(), self.folder(building_id)
        self.may_redo(building_id, owner)
        text, photo = self.words(data, rule)
        once = str(json.loads(data.decode('utf-8')).get('once') or '')
        with self.lock:
            now = self.state(building_id)
            before = [self.asked(os.path.join(folder, f)) for f in os.listdir(folder) if re.match(r'^redo-\d+\.json$', f)]
            if ID_RE.match(once) and any(asked.get('once') == once for asked in before):
                return {'state': 'queued'}
            n = len(before)
            last = self.asked(os.path.join(folder, f'redo-{n}.json')) if now['state'] in ('queued', 'building') else {}
            waiting = bool(last) and now['state'] == 'queued'  # its issue is filed and nobody has read it: the newest words go in its place
            if last and not waiting and last.get('text') == text and bool(last.get('photo')) == bool(photo):
                return {'state': 'queued'}
            if not waiting:
                self.limit(ip)
                n += 1
            when = time.strftime('%Y-%m-%d %H:%M', time.localtime(self.now()))
            with open(os.path.join(folder, f'redo-{n}.json'), 'w', encoding='utf-8') as f:
                json.dump({'text': text, 'photo': bool(photo), 'at': when, **({'once': once} if ID_RE.match(once) else {})}, f, ensure_ascii=False)
            if photo:
                with open(os.path.join(folder, f'redo-{n}.jpg'), 'wb') as f:
                    f.write(photo)
            elif waiting and last.get('photo'):
                os.remove(os.path.join(folder, f'redo-{n}.jpg'))
            if waiting:
                return {'state': 'queued'}
            self.write(building_id, 'queued', **{k: now[k] for k in ('name', 'version') if k in now})
        url = self.tell(building_id, f'[重做請求] {building_id}', f'建築公司收到一個重做請求（第 {n} 次，{when}，台灣時間）。\n\nID：`{building_id}`\n\n新的描述在主機 Drive 的 `yoga2/buildings/{building_id}/redo-{n}.json`'
                        f'{"（含一張照片）" if photo else ""}，原本的在 request.json。`node scripts/building-pack.mjs {building_id} --read` 都會印出來。原本那一棟留在大家的小鎮，打包新的就自動換掉。')
        print(f'building {building_id[:4]}… redo {n}{" (issue filed)" if url else ""}', flush=True)
        return {'state': 'queued'}

    @staticmethod
    def asked(path):
        """A request kept on the Drive ({} when it cannot be read)."""
        try:
            with open(path, encoding='utf-8') as f:
                return json.load(f)
        except (OSError, ValueError):
            return {}

    def tell(self, building_id, title, body):
        """Files the issue Claude works from. When GitHub does not take it, it waits beside the request (unfiled.json: titles and bodies,
        which carry only the ID) and goes with the next one that is filed, or when the host starts again."""
        try:
            url = self.file(title, body)
        except Exception as error:  # noqa: BLE001
            print('building issue not filed, kept for later:', repr(error), flush=True)
            with self.filing:
                self.unfiled(building_id, [*self.unfiled(building_id), [title, body]])
            return None
        self.file_waiting()
        return url

    def unfiled(self, building_id, waiting=None):
        """[[title, body], …] waiting for GitHub; waiting: these from now on (none: the note goes)."""
        path = os.path.join(self.folder(building_id), 'unfiled.json')
        if waiting is None:
            try:
                with open(path, encoding='utf-8') as f:
                    return json.load(f)
            except (OSError, ValueError):
                return []
        if waiting:
            with open(path + '.part', 'w', encoding='utf-8') as f:
                json.dump(waiting, f, ensure_ascii=False)
            os.replace(path + '.part', path)
        elif os.path.exists(path):
            os.remove(path)
        return waiting

    def file_waiting(self):
        with self.filing:
            for building_id in sorted(d for d in os.listdir(self.root) if ID_RE.match(d)):
                waiting = self.unfiled(building_id)
                while waiting:
                    try:
                        self.file(*waiting[0])
                    except Exception:  # noqa: BLE001 — still not: the next time
                        return
                    waiting = self.unfiled(building_id, waiting[1:])
                    print(f'building {building_id[:4]}… issue filed after all', flush=True)

    def write(self, building_id, state, **more):
        path = os.path.join(self.folder(building_id), 'state.json')
        with open(path + '.part', 'w', encoding='utf-8') as f:
            json.dump({'state': state, **more}, f, ensure_ascii=False)
        os.replace(path + '.part', path)

    def state(self, building_id):
        folder = self.folder(building_id)
        if not os.path.isdir(folder):
            raise BuildingError(404, 'not found')
        try:
            with open(os.path.join(folder, 'state.json'), encoding='utf-8') as f:
                now = json.load(f)
        except (OSError, ValueError):
            now = {'state': 'queued'}
        return {k: v for k, v in now.items() if k in ('state', 'why', 'name', 'version') and (k != 'state' or v in STATES)} or {'state': 'queued'}

    def own(self, building_id, owner):
        with open(os.path.join(self.folder(building_id), 'owner.json'), 'w', encoding='utf-8') as f:
            json.dump({'owner': owner}, f)

    def core(self, building_id):
        """The level of the town this one is a copy of (a maker's building packed under their name while it is still in the town), or ''."""
        try:
            with open(os.path.join(self.folder(building_id), 'owner.json'), encoding='utf-8') as f:
                return str(json.load(f).get('core') or '')
        except (OSError, ValueError):
            return ''

    def owner(self, building_id):
        try:
            with open(os.path.join(self.folder(building_id), 'owner.json'), encoding='utf-8') as f:
                # As the app writes a string (devices/net/player.js stringOf): one typed by hand as 「Luna」 is luna (it was left
                # out of the public list, the person: 「小茶屋是Luna 的，string 沒看到他」).
                return str(json.load(f).get('owner') or '').strip().lower()
        except (OSError, ValueError):
            return ''

    def claim(self, building_id, owner):
        if not ID_RE.match(owner or ''):
            raise BuildingError(400, rules()['why']['id'])
        self.state(building_id)  # 404 when there is none
        with self.lock:
            now = self.owner(building_id)
            if now and now != owner:
                raise BuildingError(409, 'taken')
            if not now:
                # The public list shows its ID, so whoever asks for one that stands there may be anyone (issue 2405): its owner is set at this Mac.
                if self.standing(self.state(building_id)):
                    raise BuildingError(403, 'its owner is set by the host')
                self.own(building_id, owner)
        return {'owner': True}

    def names(self):
        """A player's chosen name for their devices' strings (the person: 「My string is cywang」, 「18a7f9dab915e912 就是 cywang」):
        buildings/names.json { name: 16 hex, or a list of them }, set by Claude on the Drive, never in the repo. A name lists
        the buildings of all its devices and is shown in their place. → { name: [16 hex, …] }"""
        try:
            with open(os.path.join(self.root, 'names.json'), encoding='utf-8') as f:
                got = json.load(f)
            return {k: [s for s in (v if isinstance(v, list) else [v]) if ID_RE.match(str(s))] for k, v in got.items() if OWNER_RE.match(k) and not ID_RE.match(k)}
        except (OSError, ValueError, AttributeError):
            return {}

    def name_of(self, device):
        return next((name for name, owners in self.names().items() if device in owners), '')

    @staticmethod
    def standing(now):
        """Made: done, or done once (it has a version) and being made again; the made one is everyone's meanwhile (issue 1241)."""
        return now.get('state') == 'done' or bool(now.get('version'))

    def made(self, owner=None):
        """The made ones, oldest first: every one, or only one player's (by a device's string or a name)."""
        if owner is not None and not OWNER_RE.match(owner):
            raise BuildingError(400, rules()['why']['id'])
        whose = {owner, *self.names().get(owner, [])} if owner is not None else None
        found = []
        for building_id in sorted(os.listdir(self.root)):
            if not ID_RE.match(building_id) or (whose is not None and self.owner(building_id) not in whose):
                continue
            try:
                now = self.state(building_id)
            except BuildingError:
                continue
            if self.standing(now):
                found.append((os.path.getmtime(os.path.join(self.root, building_id, 'request.json')) if os.path.exists(os.path.join(self.root, building_id, 'request.json')) else 0, {'id': building_id, 'name': now.get('name') or '', **({'core': self.core(building_id)} if self.core(building_id) else {})}))
        return [one for _, one in sorted(found, key=lambda pair: pair[0])]

    def players(self):
        """Every player string that has made ones: how many, and their names (oldest first), in the order of each one's newest."""
        by = {}
        for one in self.made():
            owner = self.owner(one['id'])
            owner = self.name_of(owner) or owner
            if owner:
                by.setdefault(owner, []).append(one['name'])
        return [{'id': owner, 'count': len(names), 'names': names[:5]} for owner, names in by.items()]

    def look(self, building_id):
        path = os.path.join(self.folder(building_id), 'look.jpg')
        if not os.path.isfile(path):
            raise BuildingError(404, 'not found')
        return path

    def zip(self, building_id):
        path = os.path.join(self.folder(building_id), 'building.zip')
        if not self.standing(self.state(building_id)) or not os.path.isfile(path):
            raise BuildingError(404, 'not found')
        return path
