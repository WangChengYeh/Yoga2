"""寵物店 (issue 1220, the person: 「第四個是寵物店，顧客可以把他家的寵物照片上傳，就可以有隻動物跟著你」): a player sends one photo of their own
pet under an ID only they know (64 random bits). This reads it on this Mac (scripts/pet/read_pet.swift: Vision finds a cat or a dog and
its colours) and keeps only what was read, a few numbers, in the Google Drive folder yoga2/pets/<id>/pet.json. The app draws that animal
with the town's own kit. The photo is deleted as soon as it is read; nothing of it goes to GitHub or to the Drive.

    POST /api/pet          body: the photo (JPEG or PNG, at most 6 MB); X-Pet-Id: 16 hex digits
    GET  /api/pet/<id>     {"state": "queued" | "working" | "done" | "failed", "pet"?: {"kind", "fur", "dark", "light"}, "why"?}

One photo is read at a time. Standard library only.
"""
import json, os, queue, re, subprocess, tempfile, threading, time

ID_RE = re.compile(r'^[0-9a-f]{16}$')
KINDS = ((b'\xff\xd8\xff', 'jpg'), (b'\x89PNG\r\n\x1a\n', 'png'))
MAX_PHOTO, PER_IP_HOUR, PER_DAY = 6 * 1024 * 1024, 10, 200
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WHY = {
    'id': '這個 ID 不對。', 'large': '照片太大了，換一張小一點的。', 'kind': '照片請用 JPG 或 PNG。', 'again': '這個 ID 已經送過了。',
    'many': '現在太多人在送，晚一點再試。', 'animal': '這張照片看不出是貓還是狗，換一張拍清楚全身的。', 'small': '寵物在照片裡太小了，靠近一點拍。',
    'picture': '這張照片打不開，換一張。', 'host': '主機現在看不了照片，晚一點再送。',
}


class PetError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def read_photo(photo):
    """The photo → {kind, fur, dark, light} or {error}, by Vision on this Mac."""
    run = subprocess.run(['xcrun', 'swift', os.path.join(ROOT, 'scripts', 'pet', 'read_pet.swift'), photo], capture_output=True, text=True, timeout=180)
    try:
        return json.loads(run.stdout.strip().split('\n')[-1])
    except (ValueError, IndexError):
        return {'error': 'host'}


class Pets:
    """keep: the Drive folder yoga2; read(photo path) → what read_pet.swift answers (a stand-in in the tests)."""

    def __init__(self, keep, read=read_photo, now=time.time, worker=True):
        self.root, self.read, self.now, self.lock, self.seen, self.jobs = os.path.join(keep, 'pets'), read, now, threading.Lock(), {}, queue.Queue()
        self.work = tempfile.mkdtemp(prefix='yoga2-pets-')  # photos wait here, on this Mac only, until they are read
        os.makedirs(self.root, exist_ok=True)
        if worker:
            threading.Thread(target=self.run, daemon=True).start()

    def folder(self, pet_id):
        if not ID_RE.match(pet_id or ''):
            raise PetError(400, WHY['id'])
        return os.path.join(self.root, pet_id)

    def write(self, pet_id, **state):
        path = os.path.join(self.folder(pet_id), 'pet.json')
        with open(path + '.part', 'w', encoding='utf-8') as f:
            json.dump(state, f, ensure_ascii=False)
        os.replace(path + '.part', path)

    def take(self, pet_id, data, ip='?'):
        folder = self.folder(pet_id)
        if len(data) > MAX_PHOTO:
            raise PetError(413, WHY['large'])
        ext = next((e for magic, e in KINDS if data.startswith(magic)), None)
        if not ext:
            raise PetError(415, WHY['kind'])
        if os.path.exists(folder):
            raise PetError(409, WHY['again'])
        now = self.now()
        with self.lock:
            day = time.strftime('%Y-%m-%d', time.gmtime(now))
            recent = [t for t in self.seen.get(ip, []) if now - t < 3600]
            today = sum(1 for times in self.seen.values() for t in times if time.strftime('%Y-%m-%d', time.gmtime(t)) == day)
            if len(recent) >= PER_IP_HOUR or today >= PER_DAY:
                raise PetError(429, WHY['many'])
            self.seen[ip] = recent + [now]
        os.makedirs(folder)
        photo = os.path.join(self.work, f'{pet_id}.{ext}')
        with open(photo, 'wb') as f:
            f.write(data)
        self.write(pet_id, state='queued')
        self.jobs.put((pet_id, photo))
        print(f'pet {pet_id[:4]}… asked', flush=True)
        return {'state': 'queued'}

    def state(self, pet_id):
        try:
            with open(os.path.join(self.folder(pet_id), 'pet.json'), encoding='utf-8') as f:
                now = json.load(f)
        except FileNotFoundError:
            raise PetError(404, 'not found') from None
        except ValueError:
            now = {'state': 'queued'}
        return {k: v for k, v in now.items() if k in ('state', 'pet', 'why')}

    def one(self, pet_id, photo):
        """Read one photo, keep what was read, delete the photo."""
        try:
            self.write(pet_id, state='working')
            got = self.read(photo)
            if got.get('kind') in ('cat', 'dog'):
                pet = {'kind': got['kind'], **{k: int(got[k]) for k in ('fur', 'dark', 'light') if isinstance(got.get(k), int) and 0 <= got[k] <= 0xffffff}}
                self.write(pet_id, state='done', pet=pet)
                print(f'pet {pet_id[:4]}… a {pet["kind"]}', flush=True)
            else:
                self.write(pet_id, state='failed', why=WHY.get(got.get('error'), WHY['host']))
                print(f'pet {pet_id[:4]}… not read: {got.get("error")}', flush=True)
        except Exception as error:  # noqa: BLE001
            print('pet failed:', repr(error), flush=True)
            try:
                self.write(pet_id, state='failed', why=WHY['host'])
            except OSError:
                pass
        finally:
            try:
                os.remove(photo)
            except OSError:
                pass

    def run(self):
        while True:
            self.one(*self.jobs.get())
