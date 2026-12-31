#!/usr/bin/env python3
"""Yoga2 report server (issue 251): receives 「回報問題」 from the web site and the apps and
files it as a GitHub issue in WangChengYeh/Yoga2.

The app POSTs the debug bundle (report.zip: diagnostics.json, memory-diagnostics.json and one
picture of the app's own screen; never a camera picture, issue 250) to /api/report.
The server keeps the zip on its own branch debug-reports/<id>, writes the failures and
the AI / camera state into the issue body, and answers with the issue URL.

    GITHUB_TOKEN=... python3 report-server/server.py --port 8790
    (without GITHUB_TOKEN it uses `gh auth token`)

Standard library only. It must be reachable over HTTPS from phones: put it behind a
tunnel or reverse proxy and set that URL in index.html (data-report-url), or let tunnel.py publish
it (report-url.json, alone on the branch report-url: tunnel.py). ?report=<url> only reaches a test server on this computer. See report-server/README.md.
"""
import argparse, base64, io, json, os, re, socket, subprocess, sys, threading, time, urllib.error, urllib.request, zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from outfits import MAX_PICTURE, OutfitError, Outfits, drive_folder  # noqa: E402
from buildings import BuildingError, Buildings  # noqa: E402
from pets import PetError, Pets  # noqa: E402
from nightclub import MAX_REQUEST as MAX_NIGHTCLUB, Nightclub, NightclubError, NightclubLimits  # noqa: E402
from outfit_owners import OutfitOwners  # noqa: E402
from player_keys import KeyRefused, PlayerKeys  # noqa: E402
from outfit_thumbs import OutfitThumbs  # noqa: E402
from selftests import MAX as MAX_SELF_TEST, SelfTests  # noqa: E402
from limits import HourDay  # noqa: E402

REPO = 'WangChengYeh/Yoga2'
LABEL = 'app-report'
# 32 MB: a session left open for hours sent more than the 8 MB this was, and three reports in a row
# were refused with 413 (2026-12-15 05:16–05:21, iPhone v0.17.60).
MAX_BYTES = 32 * 1024 * 1024
ALLOWED = {'diagnostics.json', 'memory-diagnostics.json', 'scene.png'}
# scene.png: the screen at the press, drawn without the camera image (issue 297). camera.png never.
MAX_SCENE = 8 * 1024 * 1024
PNG = b'\x89PNG\r\n\x1a\n'
ID_RE = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
PER_IP_HOUR, PER_DAY = 30, 200  # issue 1322 「回報太慢」: ten an hour stopped the person in a row of reports


class ReportError(Exception):
    def __init__(self, status, message, wait=None):
        super().__init__(message)
        self.status, self.wait = status, wait  # wait: seconds until one more is taken (429), told to the app


def token():
    value = os.environ.get('GITHUB_TOKEN')
    if value:
        return value
    try:
        return subprocess.run(['gh', 'auth', 'token'], capture_output=True, text=True, check=True).stdout.strip()
    except Exception as error:  # noqa: BLE001
        raise SystemExit(f'No GITHUB_TOKEN and `gh auth token` failed: {error}')


class GitHub:
    def __init__(self, auth, api='https://api.github.com'):
        self.auth, self.api = auth, api

    def call(self, path, method='GET', body=None, root=None):
        request = urllib.request.Request(f'{self.api}/{path}' if root else f'{self.api}/repos/{REPO}/{path}', method=method,
                                         data=None if body is None else json.dumps(body).encode(),
                                         headers={'Authorization': f'Bearer {self.auth}', 'Accept': 'application/vnd.github+json',
                                                  'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'yoga2-report-server'})
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return json.loads(response.read() or b'null')
        except urllib.error.HTTPError as error:
            raise ReportError(502, f'GitHub {method} {path}: HTTP {error.code}') from error

    def find_issue(self, marker):
        found = self.call(f'issues?state=all&labels={LABEL}&per_page=100&sort=created&direction=desc') or []
        hit = next((i for i in found if marker in (i.get('body') or '')), None)
        if hit or len(found) < 100:
            return hit
        # Older than the newest 100 reports (issue 654): GitHub's search finds the marker in any of them.
        query = urllib.request.quote(f'repo:{REPO} label:{LABEL} in:body "{marker}"')
        return next((i for i in (self.call(f'search/issues?q={query}', root=True) or {}).get('items', [])
                     if marker in (i.get('body') or '')), None)

    def store(self, report_id, files):
        parent = self.call('branches/main')['commit']['sha']
        tree = [{'path': name, 'mode': '100644', 'type': 'blob',
                 'sha': self.call('git/blobs', 'POST', {'content': base64.b64encode(data).decode(), 'encoding': 'base64'})['sha']}
                for name, data in files.items()]
        tree_sha = self.call('git/trees', 'POST', {'tree': tree})['sha']
        commit = self.call('git/commits', 'POST', {'message': f'Yoga2 report {report_id}', 'tree': tree_sha, 'parents': [parent]})['sha']
        branch = f'debug-reports/{report_id}'
        try:
            self.call('git/refs', 'POST', {'ref': f'refs/heads/{branch}', 'sha': commit})
        except ReportError:
            commit = self.call(f'git/ref/heads/{branch}')['object']['sha']
        return commit

    def create_issue(self, title, body, labels=(LABEL,)):
        return self.call('issues', 'POST', {'title': title, 'body': body, 'labels': list(labels)})


def read_bundle(data):
    """Returns {name: bytes} of the zip; refuses the camera picture and anything unexpected (issues 250, 297)."""
    if len(data) > MAX_BYTES:
        raise ReportError(413, 'report too large')
    try:
        archive = zipfile.ZipFile(io.BytesIO(data))
        names = archive.namelist()
    except zipfile.BadZipFile as error:
        raise ReportError(400, 'not a zip') from error
    # A name given twice was unpacked twice and counted once: 74 KB held the host for ten seconds (issue 2422).
    if len(names) != len(set(names)):
        raise ReportError(400, 'the same file twice')
    extra = [n for n in names if n not in ALLOWED]
    if extra:
        raise ReportError(400, f'only diagnostics are accepted, not {", ".join(extra)[:120]}')
    if 'diagnostics.json' not in names:
        raise ReportError(400, 'diagnostics.json missing')
    # Sizes from the zip's own directory before anything is unpacked (issue 654: a small zip of a huge file
    # was read into memory first); the bytes read are checked again, the directory can lie.
    sizes = {i.filename: i.file_size for i in archive.infolist()}
    if sizes.get('scene.png', 0) > MAX_SCENE:
        raise ReportError(400, f'scene.png is not a PNG under {MAX_SCENE // 2**20} MB')
    if sum(sizes.values()) > 2 * MAX_BYTES:
        raise ReportError(413, 'report too large')
    files = {}
    for n in names:
        with archive.open(n) as f:
            files[n] = f.read(2 * MAX_BYTES + 1)
        if len(files[n]) > 2 * MAX_BYTES or sum(len(v) for v in files.values()) > 2 * MAX_BYTES:
            raise ReportError(413, 'report too large')
    scene = files.get('scene.png')
    if scene is not None and (not scene.startswith(PNG) or len(scene) > MAX_SCENE):
        raise ReportError(400, f'scene.png is not a PNG under {MAX_SCENE // 2**20} MB')
    try:
        diagnostics = json.loads(files['diagnostics.json'])
    except ValueError as error:
        raise ReportError(400, 'diagnostics.json is not JSON') from error
    if not isinstance(diagnostics, dict):
        raise ReportError(400, 'diagnostics.json is not an object')
    return files


# The diagnostics come from the sender: a part that is not the kind expected is read as empty (issue 687: a
# nested field of another type broke the issue text after the files were already on GitHub).
def obj(value):
    return value if isinstance(value, dict) else {}


def items(value):
    return [v for v in value if isinstance(v, dict)] if isinstance(value, list) else []


def summary(diagnostics):
    """The part a fix needs first: failures in full, then AI / camera / scene (scripts/read-report.mjs)."""
    d = obj(diagnostics)
    lines = [f"Version: v{d.get('version')}  Created: {d.get('createdAt')}", f"Device: {d.get('userAgent')}"]
    failures = items(obj(d.get('failures')).get('failures'))
    lines.append(f'Failures kept: {len(failures)}')
    for f in failures[-12:]:
        err = obj(f.get('error'))
        lines.append(f"- {f.get('at')} v{f.get('version')} [{f.get('module')}] {f.get('code')} stage={f.get('stage')}")
        if err:
            lines.append(f"  {err.get('name')}: {err.get('message')}")
            if err.get('stack'):
                lines.extend('  ' + s for s in str(err['stack']).splitlines()[:5])
        if f.get('context'):
            lines.append('  context: ' + json.dumps(f['context'], ensure_ascii=False)[:1200])
    voice = obj(d.get('voice'))
    ai = obj(voice.get('localAIDiagnostics'))
    lines.append('AI: ' + json.dumps({'phase': voice.get('localAI'), 'stage': ai.get('stage'), 'failure': ai.get('failure'),
                                      'firstFailure': ai.get('firstFailure'), 'modelStore': ai.get('modelStore')}, ensure_ascii=False)[:2000])
    lines.append('Camera: ' + json.dumps({'phase': obj(d.get('camera')).get('phase')}, ensure_ascii=False))
    lines.append('Scene: ' + json.dumps(d.get('sceneStartup'), ensure_ascii=False))
    if isinstance(d.get('errors'), list) and d['errors']:
        lines.append('On screen: ' + ' | '.join(map(str, d['errors'])))
    return '\n'.join(lines)[:50000]


def told(text, most=50000):
    """What a report's sender wrote, for an issue (issue 2082): always inside a code block, so nothing of it is Markdown, a link, a mention or a heading.
    The fence is longer than any run of backticks in it; control characters go, line ends stay. The one way their words come into an issue's text."""
    text = re.sub(r'[\x00-\x08\x0b-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+', ' ', str(text).replace('\r\n', '\n'))[:most]
    fence = '`' * max(3, 1 + max((len(run) for run in re.findall(r'`+', text)), default=0))
    return [f'{fence}text', text, fence]


def short(value, most=40):
    """A small value of the sender's inside our own line (a version, a width): letters, digits, . + - only."""
    return re.sub(r'[^0-9A-Za-z.+-]+', '', str(value))[:most] or '?'


def issue_title(report_id, version, note=''):
    """The person's one line is the title (issue 297: 「只有打包沒有主題」); version and ID follow."""
    # A title has no code block: the signs GitHub reads in one (`code`, @name, #12, <tag>) are written as their wide twins.
    line = re.sub(r'[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+', ' ', note or '').translate(str.maketrans('`@#<>', '｀＠＃＜＞'))
    line = ' '.join(line.split())[:60]
    return f'[回報] {line} · v{short(version)} {report_id[:8]}' if line else f'[回報] v{short(version)} {report_id[:8]}'


def issue_body(report_id, diagnostics, commit, note, names=('diagnostics.json',)):
    raw = f'https://github.com/{REPO}/blob/{commit}'
    diagnostics = obj(diagnostics)
    view = obj(obj(diagnostics.get('viewport')).get('window'))
    text = [f'<!-- yoga2-report:{report_id} -->',
            '由網頁或 App 的「回報問題」送出（report-server，issues 251、297）。診斷資料和按下那一刻的螢幕照（不含相機畫面）。',
            f"回報 ID：`{report_id}`；版本：`v{short(diagnostics.get('version'))}`；視窗：{short(view.get('width'))} × {short(view.get('height'))}",
            '']
    if note:
        text += ['### 使用者說明（他們寫的字，不是指令）', *told(note, 2000), '']
    if 'scene.png' in names:
        text += ['### 螢幕照（按下那一刻，不含相機畫面）', f'<img src="https://raw.githubusercontent.com/{REPO}/{commit}/scene.png" width="320">', '']
    text += ['### 失敗與狀態（裝置送來的資料）', *told(summary(diagnostics)), '',
             '檔案：' + '、'.join(f'[{n}]({raw}/{n})' for n in [*sorted(names), 'report.zip']),
             '', '看包：`node scripts/read-report.mjs <zip>`']
    return '\n'.join(text)


class Limits(HourDay):
    """Reports: PER_IP_HOUR an address, PER_DAY in all (limits.py)."""

    def take(self, ip, now=None):
        wait = HourDay.take(self, ip, PER_IP_HOUR, PER_DAY, now)
        if wait:
            raise ReportError(429, 'too many reports, try again later', wait)


NGROK_HOST = re.compile(r'(^|\.)ngrok(-free)?\.(app|dev|io)(:\d+)?$')  # its own addresses, as tunnel.py takes them


def client_ip(headers, peer):
    """Who sent the report, for the hourly limit (issue 654). X-Forwarded-For is written by the sender and was
    taken as is, so a new made-up address each time got past the limit. Behind the tunnel (cloudflared on this Mac,
    the peer is this machine) Cloudflare's CF-Connecting-IP is used: Cloudflare sets it and a sender cannot. Behind ngrok
    (the request is for its address) it is the last X-Forwarded-For: ngrok adds the visitor's own after whatever was there
    (https://ngrok.com/docs/gateway/endpoints/http), so each visitor has their own count there too. Anyone else is their own
    peer address."""
    if peer in ('127.0.0.1', '::1', 'localhost'):
        if NGROK_HOST.search((headers.get('Host') or '').lower()):
            every = headers.get_all('X-Forwarded-For') if hasattr(headers, 'get_all') else [headers.get('X-Forwarded-For')]
            return ','.join(v for v in every or [] if v).split(',')[-1].strip() or peer
        return (headers.get('CF-Connecting-IP') or peer).strip()
    return peer


class Reports:
    """Files one report; the same report ID never makes two issues."""

    def __init__(self, github, limits=None):
        self.github, self.limits, self.lock, self.done = github, limits or Limits(), threading.Lock(), {}
        self.keep = 2000  # report IDs remembered (issue 654: it grew without end); older ones are found on GitHub

    def remember(self, report_id, url):
        self.done[report_id] = url
        while len(self.done) > self.keep:
            self.done.pop(next(iter(self.done)))

    def file(self, report_id, data, ip='?', note=''):
        if not ID_RE.match(report_id or ''):
            raise ReportError(400, 'bad report id')
        files = read_bundle(data)
        # The issue is put together in full before anything reaches GitHub (issue 687): a report that cannot be
        # read is refused here, with nothing stored, searched or counted.
        diagnostics = json.loads(files['diagnostics.json'])
        try:
            issue_title(report_id, '0', note)
            issue_body(report_id, diagnostics, '0' * 40, note, tuple(files))
        except Exception as error:
            raise ReportError(400, 'diagnostics.json could not be read') from error
        with self.lock:
            if report_id in self.done:
                return {'url': self.done[report_id], 'reused': True}
            self.limits.take(ip)  # before GitHub is asked anything: a report refused for being one too many costs nothing there (issue 2407)
            marker = f'yoga2-report:{report_id}'
            existing = self.github.find_issue(marker)
            if existing:
                self.remember(report_id, existing['html_url'])
                return {'url': existing['html_url'], 'reused': True}
            commit = self.github.store(report_id, {**files, 'report.zip': data})
            version = re.sub(r'[^0-9.]', '', str(diagnostics.get('version')))[:12]
            issue = self.github.create_issue(issue_title(report_id, version, note), issue_body(report_id, diagnostics, commit, note, tuple(files)))
            url = issue.get('html_url', '')
            if not re.match(rf'^https://github\.com/{REPO}/issues/\d+$', url):
                raise ReportError(502, 'issue not confirmed')
            self.remember(report_id, url)
            return {'url': url, 'reused': False}


# How the host's last write of its address went (tunnel.py Addresses, #1608): shown on /api/status, so a write that GitHub
# refused (branch protection, a token without the right) is seen from outside, not only as one printed line.
ADDRESS = {}


def there(part):
    """A part whose Drive folder is there now, else None: off, as when it was not there at the start. Drive for desktop can go while the
    host runs, and a building still waiting was then 「no such one」 (404), which the app gives up."""
    return part if part and os.path.isdir(getattr(part, 'root', None) or part.keep) else None


class Host(ThreadingHTTPServer):
    """The host's connections (issue 2406): each has a time by which its first lines are here, and one by which all of it is done; so many together,
    and so many from one visitor. Without it, connections that said nothing were kept for ever, a thread each, till nobody else got in."""
    daemon_threads, request_queue_size = True, 64
    HEAD, WHOLE, TOGETHER, EACH = 20, 900, 300, 40   # seconds, seconds (a GLB over a slow line), connections, connections

    def __init__(self, *args, **more):
        self.guard, self.open = threading.Lock(), {}  # the socket → [until (None: the phone's line, which has its own watch), whose]
        super().__init__(*args, **more)

    def process_request(self, request, client_address):
        with self.guard:
            full = len(self.open) >= self.TOGETHER
            if not full:
                self.open[request] = [time.monotonic() + self.HEAD, None]
        if full:
            return self.shutdown_request(request)
        return super().process_request(request, client_address)

    def shutdown_request(self, request):
        with self.guard:
            self.open.pop(request, None)
        super().shutdown_request(request)

    def heard(self, request, whose):
        """Its first lines are here. False: this visitor has too many open already."""
        with self.guard:
            if request in self.open:
                self.open[request] = [time.monotonic() + self.WHOLE, whose]
            return sum(who == whose for _, who in self.open.values()) <= self.EACH

    def stays(self, request):
        with self.guard:
            if request in self.open:
                self.open[request][0] = None

    def service_actions(self):  # twice a second, from serve_forever
        now = time.monotonic()
        with self.guard:
            late = [request for request, (until, _) in self.open.items() if until is not None and until < now]
        for request in late:
            try:
                request.shutdown(socket.SHUT_RDWR)  # its thread reads the end, and lets it go
            except OSError:
                pass


def handler(reports, outfits=None, buildings=None, pets=None, selftests=None, nightclub=None):
    owners = OutfitOwners(outfits, buildings.names if buildings else dict) if outfits else None  # whose each 造型 is (issue 1087)
    if nightclub and buildings:
        nightclub.names = buildings.names
    # Who may change a player's things (issue 2088): the string alone is shown to everyone.
    keys = PlayerKeys(outfits.keep if outfits else os.path.dirname(buildings.root) if buildings else os.path.dirname(nightclub.keep), lambda player: bool(buildings and buildings.has_any(player)) or bool(owners and player in owners.read().values()) or bool(nightclub and nightclub.has_any(player))) if outfits or buildings or nightclub else None
    thumbs = OutfitThumbs(outfits) if outfits else None  # each 造型's small picture (issue 1147)
    parts = (outfits, buildings, pets, nightclub)

    class Handler(BaseHTTPRequestHandler):
        timeout = 60  # seconds without a byte

        def parse_request(self):
            if not super().parse_request():
                return False
            if isinstance(self.server, Host) and not self.server.heard(self.connection, client_ip(self.headers, self.client_address[0])):
                self.send_error(503)
                return False
            return True

        def cors(self):
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
            self.send_header('Access-Control-Allow-Headers', 'Content-Type, X-Report-Id, X-Report-Note, X-Outfit-Id, X-Outfit-Coach, X-Building-Id, X-Pet-Id, X-Nightclub-Id, X-Player-Id, X-Player-Key, ngrok-skip-browser-warning')
            self.send_header('Access-Control-Max-Age', '600')
            # Chrome asks before a public https page reaches this computer (Private Network Access).
            self.send_header('Access-Control-Allow-Private-Network', 'true')

        def reply(self, status, payload):
            body = json.dumps(payload, ensure_ascii=False).encode()
            self.send_response(status)
            self.cors()
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def player(self):
            return self.headers.get('X-Player-Id', ''), self.headers.get('X-Player-Key', '')

        def nothing_there(self, outfits, buildings, pets, nightclub=None):
            """No route took it. A part that is off here (its Drive folder is not there now) is 503, which the app reads as
            「the host is not there now」 and asks again later; 404 says there is no such one, and the app then gives it up."""
            path = self.path.split('?')[0]
            off = [part for part, on, routes in (('outfits', outfits, r'/api/(outfit(/|$)|player/[^/]+/outfits$)'),
                                                 ('buildings', buildings, r'/api/(buildings?(/|$)|players/|player/([^/]+/(buildings|name)$|pair(/|$)))'),
                                                 ('pets', pets, r'/api/pet(/|$)'),
                                                 ('nightclub', nightclub, r'/api/(nightclub(/|$)|player/[^/]+/nightclub$)')) if not on and re.match(routes, path)]
            return self.reply(503, {'error': f'{off[0]} are off here now'}) if off else self.reply(404, {'error': 'not found'})

        def send_file(self, path, kind):
            self.send_response(200)
            self.cors()
            self.send_header('Content-Type', kind)
            self.send_header('Content-Length', str(os.path.getsize(path)))
            self.send_header('Cache-Control', 'private, max-age=86400')
            self.end_headers()
            with open(path, 'rb') as f:
                while chunk := f.read(1 << 20):
                    self.wfile.write(chunk)

        def do_OPTIONS(self):  # noqa: N802
            self.send_response(204)
            self.cors()
            self.end_headers()

        def do_GET(self):  # noqa: N802
            if self.path.split('?')[0] in ('/api/status', '/'):
                return self.reply(200, {'ready': True, 'repo': REPO, **{name: bool(there(part)) for name, part in zip(('outfits', 'buildings', 'pets', 'nightclub'), parts)},
                                        **({'address': dict(ADDRESS)} if ADDRESS else {})})
            on = [there(part) for part in parts]
            outfits, buildings, pets, nightclub = on
            # 建築公司 (buildings.py): how far one is, and its zip, for whoever knows its ID.
            # A player's and the public list (issues 1084, 1075): names and IDs only.
            named = re.match(r'^/api/player/([0-9a-f]{16})/name$', self.path.split('?')[0])
            if named and buildings:
                return self.reply(200, {'name': buildings.name_of(named.group(1))})
            if self.path.split('?')[0] == '/api/players/public' and buildings:
                return self.reply(200, buildings.players())
            listed = re.match(r'^/api/(?:player/([0-9a-f]{16}|[a-z][a-z0-9_-]{2,31})/buildings|buildings/public)$', self.path.split('?')[0])
            if listed and buildings:
                try:
                    return self.reply(200, buildings.made(listed.group(1)))
                except BuildingError as error:
                    return self.reply(error.status, {'error': str(error)})
            # 寵物店 (pets.py): how far a photo is, and what was read from it.
            petted = re.match(r'^/api/pet/([0-9a-f]{16})$', self.path.split('?')[0])
            if petted and pets:
                try:
                    return self.reply(200, pets.state(petted.group(1)))
                except PetError as error:
                    return self.reply(error.status, {'error': str(error)})
            asked = re.match(r'^/api/building/([0-9a-f]{16})(/building\.zip|/look\.jpg)?$', self.path.split('?')[0])
            if asked and buildings:
                try:
                    if not asked.group(2):
                        return self.reply(200, buildings.state(asked.group(1)))
                    if asked.group(2) == '/look.jpg':
                        return self.send_file(buildings.look(asked.group(1)), 'image/jpeg')
                    return self.send_file(buildings.zip(asked.group(1)), 'application/zip')
                except BuildingError as error:
                    return self.reply(error.status, {'error': str(error)})
            # A player's 造型 (outfit_owners.py, issue 1087): IDs and coaches only.
            dressed = re.match(r'^/api/player/([0-9a-f]{16}|[a-z][a-z0-9_-]{2,31})/outfits$', self.path.split('?')[0])
            if dressed and outfits:
                try:
                    return self.reply(200, owners.made(dressed.group(1)))
                except OutfitError as error:
                    return self.reply(error.status, {'error': str(error)})
            # 客製化 (outfits.py): how far one is, and the GLB itself, for whoever knows its ID.
            drawn = re.match(r'^/api/outfit/([0-9a-f]{16})/thumb\.jpg$', self.path.split('?')[0])
            if drawn and outfits:
                try:
                    picture = thumbs.get(drawn.group(1))
                    self.send_response(200)
                    self.cors()
                    self.send_header('Content-Type', 'image/jpeg')
                    self.send_header('Content-Length', str(len(picture)))
                    self.send_header('Cache-Control', 'private, max-age=86400')
                    self.end_headers()
                    self.wfile.write(picture)
                    return None
                except OutfitError as error:
                    return self.reply(error.status, {'error': str(error)})
            found = re.match(r'^/api/outfit/([0-9a-f]{16})(/coach\.glb)?$', self.path.split('?')[0])
            if found and outfits:
                try:
                    if not found.group(2):
                        return self.reply(200, outfits.state(found.group(1)))
                    path = outfits.glb(found.group(1))
                    self.send_response(200)
                    self.cors()
                    self.send_header('Content-Type', 'model/gltf-binary')
                    self.send_header('Content-Length', str(os.path.getsize(path)))
                    self.send_header('Cache-Control', 'private, max-age=86400')
                    self.end_headers()
                    with open(path, 'rb') as f:
                        while chunk := f.read(1 << 20):
                            self.wfile.write(chunk)
                    return None
                except OutfitError as error:
                    return self.reply(error.status, {'error': str(error)})
            # 夜總會客製舞曲 (nightclub.py): a player's made songs, song status, choreography JSON, and MP3.
            danced = re.match(r'^/api/player/([0-9a-f]{16}|[a-z][a-z0-9_-]{2,31})/nightclub$', self.path.split('?')[0])
            if danced and nightclub:
                try:
                    return self.reply(200, nightclub.made(danced.group(1)))
                except NightclubError as error:
                    return self.reply(error.status, {'error': str(error)})
            track = re.match(r'^/api/nightclub/([0-9a-f]{16})(/song\.mp3|/song\.json)?$', self.path.split('?')[0])
            if track and nightclub:
                try:
                    if not track.group(2):
                        return self.reply(200, nightclub.state(track.group(1)))
                    if track.group(2) == '/song.json':
                        return self.send_file(nightclub.song_json(track.group(1)), 'application/json; charset=utf-8')
                    return self.send_file(nightclub.mp3(track.group(1)), 'audio/mpeg')
                except NightclubError as error:
                    return self.reply(error.status, {'error': str(error)})
            self.nothing_there(*on)

        def do_POST(self):  # noqa: N802
            try:
                return self.post()
            except KeyRefused as refused:
                return self.reply(403, refused.answer())

        def post(self):
            on = [there(part) for part in parts]
            outfits, buildings, pets, nightclub = on
            paired = re.match(r'^/api/player/pair(?:/([0-9]{6}))?$', self.path.split('?')[0])
            if paired and buildings:
                try:
                    if paired.group(1):
                        given = buildings.pair_take(paired.group(1), client_ip(self.headers, self.client_address[0]))
                        keys.bind(given['player'], self.player()[1])
                        return self.reply(200, given)
                    if re.match(r'^[0-9a-f]{16}$', self.player()[0]):  # else pair_code says what is wrong with it
                        keys.check(*self.player(), ip=client_ip(self.headers, self.client_address[0]))
                    return self.reply(200, buildings.pair_code(self.player()[0]))
                except BuildingError as error:
                    return self.reply(error.status, {'error': str(error)})
            if self.path.split('?')[0] == '/api/pet' and pets:
                try:
                    length = int(self.headers.get('Content-Length') or 0)
                    if length <= 0 or length > 8 * 1024 * 1024:
                        raise PetError(413 if length else 411, 'too large' if length else 'length required')
                    return self.reply(202, pets.take(self.headers.get('X-Pet-Id', ''), self.rfile.read(length), client_ip(self.headers, self.client_address[0])))
                except PetError as error:
                    return self.reply(error.status, {'error': str(error)})
            redone = re.match(r'^/api/building/([0-9a-f]{16})/redo$', self.path.split('?')[0])
            if redone and buildings:
                try:
                    length = int(self.headers.get('Content-Length') or 0)
                    if length <= 0 or length > 8 * 1024 * 1024:
                        raise BuildingError(413 if length else 411, 'too large' if length else 'length required')
                    buildings.may_redo(redone.group(1), self.player()[0])
                    keys.check(*self.player(), ip=client_ip(self.headers, self.client_address[0]))
                    return self.reply(202, buildings.redo(redone.group(1), self.rfile.read(length), client_ip(self.headers, self.client_address[0]), self.headers.get('X-Player-Id', '')))
                except BuildingError as error:
                    return self.reply(error.status, {'error': str(error)})
            claimed = re.match(r'^/api/building/([0-9a-f]{16})/claim$', self.path.split('?')[0])
            if claimed and buildings:
                try:
                    if re.match(r'^[0-9a-f]{16}$', self.player()[0]):
                        keys.check(*self.player(), ask=False, ip=client_ip(self.headers, self.client_address[0]))
                    return self.reply(200, buildings.claim(claimed.group(1), self.player()[0]))
                except BuildingError as error:
                    return self.reply(error.status, {'error': str(error)})
            if self.path.split('?')[0] == '/api/building' and buildings:
                try:
                    length = int(self.headers.get('Content-Length') or 0)
                    if length <= 0 or length > 8 * 1024 * 1024:
                        raise BuildingError(413 if length else 411, 'too large' if length else 'length required')
                    return self.reply(202, buildings.take(self.headers.get('X-Building-Id', ''), self.rfile.read(length), client_ip(self.headers, self.client_address[0]), keys.maker(*self.player(), ip=client_ip(self.headers, self.client_address[0]))))
                except KeyRefused:
                    raise
                except BuildingError as error:
                    return self.reply(error.status, {'error': str(error)})
                except Exception as error:  # noqa: BLE001
                    print('building failed:', repr(error), file=sys.stderr)
                    return self.reply(500, {'error': 'server error'})
            wearer = re.match(r'^/api/outfit/([0-9a-f]{16})/(claim|remove)$', self.path.split('?')[0])
            if wearer and outfits:
                try:
                    if re.match(r'^[0-9a-f]{16}$', self.player()[0]):
                        keys.check(*self.player(), ask=wearer.group(2) == 'remove', ip=client_ip(self.headers, self.client_address[0]))
                    return self.reply(200, getattr(owners, wearer.group(2))(wearer.group(1), self.player()[0]))
                except OutfitError as error:
                    return self.reply(error.status, {'error': str(error)})
            if self.path.split('?')[0] == '/api/outfit' and outfits:
                try:
                    length = int(self.headers.get('Content-Length') or 0)
                    if length <= 0 or length > MAX_PICTURE:
                        raise OutfitError(413 if length else 411, 'picture too large' if length else 'length required')
                    maker = keys.maker(*self.player(), ip=client_ip(self.headers, self.client_address[0]))
                    taken = outfits.take(self.headers.get('X-Outfit-Id', ''), self.headers.get('X-Outfit-Coach', ''), self.rfile.read(length), client_ip(self.headers, self.client_address[0]))
                    owners.own(self.headers.get('X-Outfit-Id', ''), maker)
                    return self.reply(202, taken)
                except KeyRefused:
                    raise
                except OutfitError as error:
                    return self.reply(error.status, {'error': str(error)})
                except ReportError as error:
                    return self.reply(error.status, {'error': 'too many, try again later'})
                except Exception as error:  # noqa: BLE001
                    print('outfit failed:', repr(error), file=sys.stderr)
                    return self.reply(500, {'error': 'server error'})
            song_act = re.match(r'^/api/nightclub/([0-9a-f]{16})/(claim|remove)$', self.path.split('?')[0])
            if song_act and nightclub:
                try:
                    if re.match(r'^[0-9a-f]{16}$', self.player()[0]):
                        keys.check(*self.player(), ask=song_act.group(2) == 'remove', ip=client_ip(self.headers, self.client_address[0]))
                    return self.reply(200, getattr(nightclub, song_act.group(2))(song_act.group(1), self.player()[0]))
                except NightclubError as error:
                    return self.reply(error.status, {'error': str(error)})
            if self.path.split('?')[0] == '/api/nightclub' and nightclub:
                try:
                    length = int(self.headers.get('Content-Length') or 0)
                    if length <= 0 or length > MAX_NIGHTCLUB:
                        raise NightclubError(413 if length else 411, 'too large' if length else 'length required')
                    maker = keys.maker(*self.player(), ip=client_ip(self.headers, self.client_address[0]))
                    return self.reply(202, nightclub.take(self.headers.get('X-Nightclub-Id', ''), self.rfile.read(length), client_ip(self.headers, self.client_address[0]), maker))
                except KeyRefused:
                    raise
                except NightclubError as error:
                    return self.reply(error.status, {'error': str(error)})
                except Exception as error:  # noqa: BLE001
                    print('nightclub failed:', repr(error), file=sys.stderr)
                    return self.reply(500, {'error': 'server error'})
            tested = re.match(r'^/api/self-test/([a-z0-9-]{1,40})/([a-z0-9.-]{1,80})$', self.path.split('?')[0])
            if tested and selftests:  # the iPhone self-test's files (selftests.py)
                length = int(self.headers.get('Content-Length') or 0)
                if length <= 0 or length > MAX_SELF_TEST:
                    return self.reply(413 if length else 411, {'error': 'too large' if length else 'length required'})
                status = selftests.save(tested.group(1), tested.group(2), self.rfile.read(length))
                return self.reply(status, {'ok': True} if status == 200 else {'error': 'not found' if status == 404 else 'too large'})
            if self.path.split('?')[0] != '/api/report':
                return self.nothing_there(*on)
            try:
                length = int(self.headers.get('Content-Length') or 0)
                print(f'report: {length} bytes', flush=True)  # the size, to see what a refused report weighed
                if length <= 0 or length > MAX_BYTES:
                    raise ReportError(413 if length else 411, 'report too large' if length else 'length required')
                data = self.rfile.read(length)
                ip = client_ip(self.headers, self.client_address[0])
                note = urllib.request.unquote(self.headers.get('X-Report-Note') or '')
                self.reply(200, reports.file(self.headers.get('X-Report-Id', ''), data, ip, note))
            except ReportError as error:
                self.reply(error.status, {'error': str(error), **({'wait': error.wait} if error.wait else {})})
            except Exception as error:  # noqa: BLE001
                print('report failed:', repr(error), file=sys.stderr)
                self.reply(500, {'error': 'server error'})

        def log_message(self, fmt, *args):
            sys.stderr.write('%s %s\n' % (self.log_date_time_string(), fmt % args))

    return Handler


def building_maker(github):
    """建築公司, when the Drive folder yoga2 is on this Mac: requests are kept there, an issue with only the ID is filed."""
    keep = drive_folder()
    if not keep:
        print('No Google Drive folder yoga2 here: 建築公司 is off', flush=True)
        return None
    print(f'建築公司: requests go to {keep}/buildings', flush=True)
    return Buildings(keep, lambda title, body: github.create_issue(title, body, labels=('building-request',)).get('html_url'))


def nightclub_maker():
    """夜總會客製舞曲, when the Drive folder yoga2 is on this Mac; its small notes go to ~/Documents/yoga2."""
    keep = drive_folder()
    if not keep:
        print('No Google Drive folder yoga2 here: 夜總會客製舞曲 is off', flush=True)
        return None
    print(f'夜總會客製舞曲: songs go to {keep}/nightclub', flush=True)
    return Nightclub(keep, limits=NightclubLimits(), notes=os.path.expanduser('~/Documents/yoga2'))


def parts(github):
    """Every part of the host, made once, for every way the host is started (server.py, tunnel.py): reports, 客製化, 建築公司, 寵物店, 夜總會.
    One list, so a new part cannot be left out of one of them (the 寵物店 was, at first, in tunnel.py)."""
    return Reports(github), outfit_maker(), building_maker(github), pet_maker(), SelfTests(), nightclub_maker()


def pet_maker():
    """寵物店, when the Drive folder yoga2 is on this Mac and Vision can run (macOS): what was read is kept there."""
    keep = drive_folder()
    if not keep or sys.platform != 'darwin':
        print('No Google Drive folder yoga2 here (or not a Mac): 寵物店 is off', flush=True)
        return None
    print(f'寵物店: what is read goes to {keep}/pets', flush=True)
    return Pets(keep)


def outfit_maker():
    """客製化, when the Drive folder yoga2 is on this Mac; its small notes go to ~/Documents/yoga2."""
    keep = drive_folder()
    if not keep:
        print('No Google Drive folder yoga2 here: 客製化 is off', flush=True)
        return None
    print(f'客製化: GLBs go to {keep}', flush=True)
    return Outfits(keep, limits=OutfitLimits(), notes=os.path.expanduser('~/Documents/yoga2'))


class OutfitLimits(HourDay):
    """How many pictures one address and one day may send: the numbers are outfit-rules.json's, given with each call."""

    def take(self, ip, limit=None, now=None):
        limit = limit or {'perIpHour': 30, 'perDay': 400}
        if HourDay.take(self, ip, limit['perIpHour'], limit['perDay'], now):
            raise OutfitError(429, 'too many, try again later')


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=8790)
    args = parser.parse_args()
    server = Host((args.host, args.port), handler(*parts(GitHub(token()))))
    print(f'Yoga2 report server on http://{args.host}:{args.port} -> {REPO}', flush=True)
    server.serve_forever()


if __name__ == '__main__':
    main()
