"""客製化 (src/outfits/README.md; the person, 2026-12-18: 「全自動、從人上傳圖片到生成新的GLB給他」): a player sends one picture, their coach
dressed anew by an AI of their own, under an ID only they know (64 random bits); this makes the coach's GLB with those clothes
(scripts/outfit-job.mjs), keeps it in the Google Drive folder yoga2 (Drive for desktop syncs it), and gives it to whoever knows the ID.

    POST /api/outfit            body: the picture (JPEG, PNG or WebP, at most 6 MB); X-Outfit-Id: 16 hex digits; X-Outfit-Coach: luna | orange | man
    GET  /api/outfit/<id>       {"state": "queued" | "working" | "done" | "failed", "why": …}
    GET  /api/outfit/<id>/coach.glb

One picture is worked on at a time. A picture that was made into a GLB is deleted at once. One that could not be read is kept for a day on this
Mac only (the notes folder, failed/), so that what the reader got wrong can be seen and mended (the person, 2026-12-18: 「主機留下失敗的圖」); then it
is deleted too. Nothing of a picture goes to GitHub or to the Drive. Standard library only.
"""
import glob, json, os, re, shutil, subprocess, tempfile, threading, time

ID_RE = re.compile(r'^[0-9a-f]{16}$')
COACHES = ('luna', 'orange', 'man')
MAX_PICTURE = 6 * 1024 * 1024
KINDS = ((b'\xff\xd8\xff', 'jpg'), (b'\x89PNG\r\n\x1a\n', 'png'), (b'RIFF', 'webp'))
PER_IP_HOUR, PER_DAY, WAITING = 6, 200, 8
KEEP_FAILED = 24 * 3600  # seconds a picture that could not be read stays
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# What the player is told when it did not work (the job's own code → words).
WHY = {'picture': '這個檔案讀不出來，請換一張 JPG 或 PNG。', 'background': '看不出人在哪裡，請用素色背景、全身入鏡的圖。',
       'clothes': '圖裡沒有看到新的衣服，請讓 AI 換上衣服再傳一次。', 'coach': '沒有這位教練。', 'host': '主機現在不能處理，晚一點再試。'}


class OutfitError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def drive_folder():
    """The Google Drive folder yoga2 on this Mac (Drive for desktop), or YOGA2_OUTFITS; None: not there."""
    named = os.environ.get('YOGA2_OUTFITS')
    found = [named] if named else glob.glob(os.path.expanduser('~/Library/CloudStorage/GoogleDrive-*/*/yoga2'))
    return next((f for f in found if os.path.isdir(f)), None)


def run_job(picture, folder, coach, glb):
    done = subprocess.run(['node', os.path.join(ROOT, 'scripts/outfit-job.mjs'), picture, folder, coach, '--glb', glb], capture_output=True, text=True, timeout=420)
    lines = [l for l in done.stdout.splitlines() if l.startswith('JOB_')]
    if lines and lines[-1].startswith('JOB_OK'):
        return None
    return (lines[-1].split(' ', 2) + ['', ''])[1] if lines else 'host'


class Outfits:
    def __init__(self, keep, work=run_job, limits=None, notes=None):
        self.keep, self.work, self.limits = keep, work, limits
        self.notes = notes or keep  # where the state of each ID is written (small JSON), beside the GLBs by default
        self.lock, self.queue, self.wake = threading.Lock(), [], threading.Event()
        os.makedirs(self.notes, exist_ok=True)
        threading.Thread(target=self.loop, daemon=True).start()

    def keep_failed(self, outfit_id, picture, now=None):
        """The picture that could not be read, for a day; those older go."""
        folder = os.path.join(self.notes, 'failed')
        os.makedirs(folder, exist_ok=True)
        for name in os.listdir(folder):
            if (now or time.time()) - os.path.getmtime(os.path.join(folder, name)) > KEEP_FAILED:
                os.remove(os.path.join(folder, name))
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
        try:
            with open(self.path(outfit_id, 'json'), encoding='utf-8') as f:
                now = json.load(f)
        except (OSError, ValueError):
            raise OutfitError(404, 'not found') from None
        if now.get('state') in ('queued', 'working') and not any(q[0] == outfit_id for q in self.queue):
            now = {'state': 'failed', 'why': WHY['host']}  # the host started again while it waited: the picture is gone
        with self.lock:
            ahead = next((i for i, q in enumerate(self.queue) if q[0] == outfit_id), None)
        return {k: v for k, v in {**now, 'ahead': ahead}.items() if k in ('state', 'why', 'coach', 'ahead') and v is not None}

    def take(self, outfit_id, coach, data, ip='?'):
        if not ID_RE.match(outfit_id or ''):
            raise OutfitError(400, 'bad id')
        if coach not in COACHES:
            raise OutfitError(400, 'bad coach')
        kind = next((ext for magic, ext in KINDS if data.startswith(magic)), None)
        if not kind or (kind == 'webp' and data[8:12] != b'WEBP'):
            raise OutfitError(415, 'a JPEG, PNG or WebP picture, please')
        with self.lock:
            if any(q[0] == outfit_id for q in self.queue):
                raise OutfitError(409, 'this one is being made already')
            if len(self.queue) >= WAITING:
                raise OutfitError(429, 'too many are waiting, try again later')
            if self.limits:
                self.limits.take(ip)
            folder = tempfile.mkdtemp(prefix='yoga2-outfit-')
            picture = os.path.join(folder, f'picture.{kind}')
            with open(picture, 'wb') as f:
                f.write(data)
            self.queue.append((outfit_id, coach, folder, picture))
            self.write(outfit_id, state='queued', coach=coach)
        self.wake.set()
        return {'state': 'queued', 'ahead': len(self.queue) - 1}

    def loop(self):
        while True:
            self.wake.wait()
            with self.lock:
                job = self.queue[0] if self.queue else None
                if not job:
                    self.wake.clear()
                    continue
            outfit_id, coach, folder, picture = job
            began = time.time()
            try:
                self.write(outfit_id, state='working', coach=coach)
                made = os.path.join(folder, 'coach.glb')
                why = self.work(picture, os.path.join(folder, 'work'), coach, made)
                if why is None:
                    shutil.copyfile(made, self.path(outfit_id) + '.part')
                    os.replace(self.path(outfit_id) + '.part', self.path(outfit_id))
                    self.write(outfit_id, state='done', coach=coach)
                    self.keep_failed(outfit_id, None)  # only the tidying
                else:
                    self.write(outfit_id, state='failed', coach=coach, why=WHY.get(why, WHY['host']))
                    self.keep_failed(outfit_id, picture)
                print(f'outfit {outfit_id[:4]}… {coach}: {why or "done"} in {time.time() - began:.0f} s', flush=True)
            except Exception as error:  # noqa: BLE001
                print('outfit failed:', repr(error), flush=True)
                try:
                    self.write(outfit_id, state='failed', coach=coach, why=WHY['host'])
                except OSError:
                    pass
            finally:
                shutil.rmtree(folder, ignore_errors=True)  # the picture with it
                with self.lock:
                    self.queue.remove(job)

    def glb(self, outfit_id):
        if self.state(outfit_id).get('state') != 'done' or not os.path.isfile(self.path(outfit_id)):
            raise OutfitError(404, 'not found')
        return self.path(outfit_id)
