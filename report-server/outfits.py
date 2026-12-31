"""客製化 (src/outfits/README.md; the person, 2026-12-18: 「全自動、從人上傳圖片到生成新的GLB給他」): a player sends one picture, their coach
dressed anew by an AI of their own, under an ID only they know (64 random bits); this makes the coach's GLB with those clothes
(scripts/outfit-job.mjs), keeps it in the Google Drive folder yoga2 (Drive for desktop syncs it), and gives it to whoever knows the ID.

    POST /api/outfit            body: the picture (JPEG, PNG or WebP, at most 6 MB); X-Outfit-Id: 16 hex digits; X-Outfit-Coach: luna | orange | man | da-fei-yu
    GET  /api/outfit/<id>       {"state": "queued" | "working" | "done" | "failed", "why": …}
    GET  /api/outfit/<id>/coach.glb

One picture is worked on at a time. A picture that was made into a GLB is deleted at once. One that could not be read is kept for a day on this
Mac only (the notes folder, failed/), so that what the reader got wrong can be seen and mended (the person, 2026-12-18: 「主機留下失敗的圖」); then it
is deleted too. Nothing of a picture goes to GitHub or to the Drive. Standard library only.
"""
import glob, json, os, re, shutil, subprocess, tempfile, threading, time

ID_RE = re.compile(r'^[0-9a-f]{16}$')
COACHES = ('luna', 'orange', 'man', 'da-fei-yu')
KINDS = ((b'\xff\xd8\xff', 'jpg'), (b'\x89PNG\r\n\x1a\n', 'png'), (b'RIFF', 'webp'))
RULES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'outfit-rules.json')


def rules():
    """When a picture is refused (the person, 2026-12-18: 「把拒絕的criteria獨立一個json file」): outfit-rules.json, read anew each time, so a
    number changed there counts at once."""
    with open(RULES, encoding='utf-8') as f:
        return json.load(f)


MAX_PICTURE = rules()['picture']['maxBytes']  # for the server's first look at Content-Length
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def why(code):
    """What the player is told when it did not work (the job's own code → words)."""
    words = rules()['why']
    return words.get(code, words['host'])


class OutfitError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def drive_folder():
    """The Google Drive folder yoga2 on this Mac (Drive for desktop), or YOGA2_OUTFITS; None: not there."""
    named = os.environ.get('YOGA2_OUTFITS')
    found = [named] if named else glob.glob(os.path.expanduser('~/Library/CloudStorage/GoogleDrive-*/*/yoga2'))
    return next((f for f in found if os.path.isdir(f)), None)


def log_reads(output):
    """Log timings only, even if the job timed out with partial output."""
    if isinstance(output, bytes):
        output = output.decode('utf-8', errors='replace')
    for line in output.splitlines():
        if re.fullmatch(r'OUTFIT_READ (top|bottom) [12] \d+\.\d+s (ok|absent|timeout|error)', line):
            print(line, flush=True)


def run_job(picture, folder, coach, glb):
    # One timeout for the whole job, including all garment attempts and the GLB.
    try:
        done = subprocess.run(['node', os.path.join(ROOT, 'scripts/outfit-job.mjs'), picture, folder, coach, '--glb', glb], capture_output=True, text=True, timeout=420)
    except subprocess.TimeoutExpired as error:
        log_reads(error.stdout or '')
        return 'host'
    log_reads(done.stdout)
    lines = done.stdout.splitlines()
    last = lines[-1].split() if lines else []
    if done.returncode == 0 and len(last) >= 2 and last[0] == 'JOB_OK':
        return None
    return last[1] if len(last) >= 2 and last[0] == 'JOB_FAIL' else 'host'


class Outfits:
    TIDY = 3600  # seconds between looks at the pictures that are kept for a day

    def __init__(self, keep, work=run_job, limits=None, notes=None):
        self.keep, self.work, self.limits = keep, work, limits
        self.notes = notes or keep  # where the state of each ID is written (small JSON), beside the GLBs by default
        self.lock, self.queue, self.wake = threading.Lock(), [], threading.Event()
        os.makedirs(self.notes, exist_ok=True)
        threading.Thread(target=self.loop, daemon=True).start()

    def keep_failed(self, outfit_id=None, picture=None, now=None):
        """The picture that could not be read, for a day; those older go: at each job's end, as the host starts, and every hour (issue 2409)."""
        folder = os.path.join(self.notes, 'failed')
        os.makedirs(folder, exist_ok=True)
        for name in os.listdir(folder):
            try:
                if (now or time.time()) - os.path.getmtime(os.path.join(folder, name)) > rules()['keepFailedHours'] * 3600:
                    os.remove(os.path.join(folder, name))
            except FileNotFoundError:
                pass  # gone meanwhile
        if picture and os.path.isfile(picture):
            shutil.copyfile(picture, os.path.join(folder, outfit_id + os.path.splitext(picture)[1]))

    def path(self, outfit_id, kind='glb'):
        return os.path.join(self.keep if kind == 'glb' else self.notes, f'{outfit_id}.{kind}')

    def write(self, outfit_id, **state):
        with open(self.path(outfit_id, 'json') + '.part', 'w', encoding='utf-8') as f:
            json.dump({**state, 'at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}, f, ensure_ascii=False)
        os.replace(self.path(outfit_id, 'json') + '.part', self.path(outfit_id, 'json'))

    def state(self, outfit_id):
        if not ID_RE.match(outfit_id or ''):
            raise OutfitError(400, 'bad id')
        # Its file and the queue read together (issue 1064): the job's end writes its last state and leaves the queue under
        # the same lock, so a job just finished is never taken for one lost when the host started again.
        with self.lock:
            try:
                with open(self.path(outfit_id, 'json'), encoding='utf-8') as f:
                    now = json.load(f)
            except (OSError, ValueError):
                raise OutfitError(404, 'not found') from None
            ahead = next((i for i, q in enumerate(self.queue) if q[0] == outfit_id), None)
        if now.get('state') in ('queued', 'working') and ahead is None:
            now = {'state': 'failed', 'why': why('host')}  # the host started again while it waited: the picture is gone
        return {k: v for k, v in {**now, 'ahead': ahead}.items() if k in ('state', 'why', 'coach', 'ahead') and v is not None}

    def take(self, outfit_id, coach, data, ip='?'):
        if not ID_RE.match(outfit_id or ''):
            raise OutfitError(400, 'bad id')
        if coach not in COACHES:
            raise OutfitError(400, 'bad coach')
        rule = rules()
        if len(data) > rule['picture']['maxBytes']:
            raise OutfitError(413, rule['why']['tooLarge'])
        kind = next((ext for magic, ext in KINDS if data.startswith(magic)), None)
        if kind not in rule['picture']['kinds'] or (kind == 'webp' and data[8:12] != b'WEBP'):
            raise OutfitError(415, rule['why']['notPicture'])
        with self.lock:
            # An ID is used once (issue 2402), also after it is made, or failed: the App makes a new one for each picture.
            if any(q[0] == outfit_id for q in self.queue) or any(os.path.exists(self.path(outfit_id, kind)) for kind in ('json', 'glb')):
                raise OutfitError(409, 'this one is here already')
            if len(self.queue) >= rule['limits']['waiting']:
                raise OutfitError(429, rule['why']['tooMany'])
            if self.limits:
                self.limits.take(ip, rule['limits'])
            folder = tempfile.mkdtemp(prefix='yoga2-outfit-')
            picture = os.path.join(folder, f'picture.{kind}')
            with open(picture, 'wb') as f:
                f.write(data)
            self.queue.append((outfit_id, coach, folder, picture))
            self.write(outfit_id, state='queued', coach=coach)
        self.wake.set()
        return {'state': 'queued', 'ahead': len(self.queue) - 1}

    def loop(self):
        tidied = 0
        while True:
            if time.time() - tidied >= self.TIDY:
                tidied = time.time()
                try:
                    self.keep_failed()
                except OSError as error:  # the Drive is away: again in an hour
                    print('outfit pictures not tidied:', repr(error), flush=True)
            if not self.wake.wait(self.TIDY):
                continue
            with self.lock:
                job = self.queue[0] if self.queue else None
                if not job:
                    self.wake.clear()
                    continue
            outfit_id, coach, folder, picture = job
            began = time.time()
            end = {'state': 'failed', 'coach': coach, 'why': why('host')}
            try:
                self.write(outfit_id, state='working', coach=coach)
                made = os.path.join(folder, 'coach.glb')
                code = self.work(picture, os.path.join(folder, 'work'), coach, made)
                if code is None:
                    shutil.copyfile(made, self.path(outfit_id) + '.part')
                    os.replace(self.path(outfit_id) + '.part', self.path(outfit_id))
                    end = {'state': 'done', 'coach': coach}
                    self.keep_failed(outfit_id, None)  # only the tidying
                else:
                    end = {'state': 'failed', 'coach': coach, 'why': why(code)}
                    self.keep_failed(outfit_id, picture)
                print(f'outfit {outfit_id[:4]}… {coach}: {code or "done"} in {time.time() - began:.0f} s', flush=True)
            except Exception as error:  # noqa: BLE001
                print('outfit failed:', repr(error), flush=True)
            finally:
                # Done (or failed) is said only when all is tidied (issue 1064: the test saw done with the picture's folder still there).
                shutil.rmtree(folder, ignore_errors=True)  # the picture with it
                with self.lock:
                    try:
                        self.write(outfit_id, **end)
                    except OSError:
                        pass
                    self.queue.remove(job)

    def glb(self, outfit_id):
        if self.state(outfit_id).get('state') != 'done' or not os.path.isfile(self.path(outfit_id)):
            raise OutfitError(404, 'not found')
        return self.path(outfit_id)
