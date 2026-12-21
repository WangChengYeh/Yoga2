"""Runs the report server behind a tunnel and publishes its address (issue 251).

Two tunnels at once (the person, 2026-12-19: 「Add ngrok」「2 tunnels, cloud flare and ngrok」), so one going away leaves the other:
ngrok, whose free plan gives one address that never changes, when ngrok is installed, has its token (ngrok config add-authtoken, typed by
the person) and the address is in ~/Documents/yoga2/ngrok.json {"url": "https://<name>.ngrok-free.app"}; and the Quick Tunnel below.
report-url.json lists those that answer, ngrok first; the app tries them in that order.

The person chose the Quick Tunnel (2026-12-13): free, no account, but its https address changes
every time it starts. So each new address is written to report-url.json on main (served by GitHub
Pages; the report-url branch keeps a backup copy); the web page and the apps read it (src/devices/net/host.js),
so a new address needs no new version.

    python3 report-server/tunnel.py            # needs ngrok (brew install ngrok) or cloudflared (brew install cloudflared)
"""
import argparse
import os
import shutil
import base64
import json
import re
import subprocess
import sys
import threading
import time
import urllib.request
from datetime import datetime, timezone
from http.server import ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import server  # noqa: E402
from server import GitHub, ReportError, handler, parts, token  # noqa: E402

BRANCH = 'report-url'
FILE = 'report-url.json'
PAGE_BRANCH = 'main'   # GitHub Pages serves its root
URL_RE = re.compile(r'https://[a-z0-9-]+\.trycloudflare\.com')
NGROK_FILE = Path(os.path.expanduser('~/Documents/yoga2/ngrok.json'))
NGROK_RE = re.compile(r'^https://[a-z0-9-]+(\.[a-z0-9-]+)*\.ngrok(-free)?\.(app|dev|io)$')


def ngrok_url(file=NGROK_FILE, which=shutil.which):
    """The fixed ngrok address, when ngrok is here and one is set; '' otherwise."""
    try:
        url = json.loads(Path(file).read_text()).get('url', '').rstrip('/')
    except (OSError, ValueError, AttributeError):
        return ''
    return url if NGROK_RE.match(url) and which('ngrok') else ''


def publish(github, urls, now=None):
    """Writes {url, urls, at} to report-url.json on its own branch (one commit, no history kept): urls, every tunnel that answers, ngrok
    first; url, the first of them (for what reads one address only)."""
    urls = [urls] if isinstance(urls, str) else [u for u in urls if u]
    data = json.dumps({'url': urls[0] if urls else '', 'urls': urls, 'at': now or datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}, indent=1).encode()
    publish_page(github, data, urls)
    blob = github.call('git/blobs', 'POST', {'content': base64.b64encode(data).decode(), 'encoding': 'base64'})['sha']
    tree = github.call('git/trees', 'POST', {'tree': [{'path': FILE, 'mode': '100644', 'type': 'blob', 'sha': blob}]})['sha']
    commit = github.call('git/commits', 'POST', {'message': f'Report server address {" ".join(urls)}', 'tree': tree, 'parents': []})['sha']
    try:
        github.call(f'git/refs/heads/{BRANCH}', 'PATCH', {'sha': commit, 'force': True})
    except ReportError:
        github.call('git/refs', 'POST', {'ref': f'refs/heads/{BRANCH}', 'sha': commit})
    return commit


def publish_page(github, data, urls):
    """The same file at the root of main, which GitHub Pages serves (wangchengyeh.github.io/Yoga2/report-url.json): the app reads
    the host's address there (src/devices/net/host.js), not from api.github.com, which answers 60 times an hour for each
    address without a token (people behind one network, an App Store reviewer, were turned away). One small commit on main
    when the address changes; Pages has it a minute later. A failure here leaves the branch's copy to be written as before."""
    try:
        try:
            now = github.call(f'contents/{FILE}?ref={PAGE_BRANCH}')
            sha = now.get('sha')
        except ReportError:
            now, sha = {}, None
        # The same addresses already there: nothing written (#1608: each restart of a tunnel was a commit on main and a whole CI run).
        try:
            if sha and json.loads(base64.b64decode(now.get('content', ''))).get('urls') == json.loads(data).get('urls'):
                server.ADDRESS.update(written=True, urls=urls, at=stamp(), error='')
                return True
        except (ValueError, TypeError):
            pass
        # [skip ci]: an address is no change of the app; GitHub runs no workflow for it.
        body = {'message': f'Host address {" ".join(urls)} [skip ci]', 'content': base64.b64encode(data).decode(), 'branch': PAGE_BRANCH}
        if sha:
            body['sha'] = sha
        github.call(f'contents/{FILE}', 'PUT', body)
        server.ADDRESS.update(written=True, urls=urls, at=stamp(), error='')
        return True
    except (ReportError, OSError, ValueError, AttributeError, TypeError) as error:
        # #1608: seen on /api/status (and loud here); the app falls back to the branch's copy (src/devices/net/host.js).
        server.ADDRESS.update(written=False, urls=urls, at=stamp(), error=f'report-url.json on {PAGE_BRANCH} not written: {error}')
        print(f'!!! {server.ADDRESS["error"]} — the app reads the {BRANCH} branch until this is fixed', file=sys.stderr, flush=True)
        return False


def stamp():
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


class Addresses:
    """Both tunnels at once (the person, 2026-12-19: 「2 tunnels, cloud flare and ngrok」): each says when its address answers or is gone,
    and the list is published again, ngrok first."""
    ORDER = ('ngrok', 'cloudflare')

    def __init__(self, github, publish=publish):
        self.github, self.publish, self.now, self.lock = github, publish, {}, threading.Lock()

    def set(self, kind, url):
        with self.lock:
            if self.now.get(kind, '') == url:
                return
            self.now[kind] = url
            urls = [self.now[k] for k in self.ORDER if self.now.get(k)]
            try:
                self.publish(self.github, urls)
                print(f'Published {" ".join(urls) or "(none)"} to {BRANCH}/{FILE}', flush=True)
            except Exception as error:  # noqa: BLE001 — GitHub away: the next change publishes again
                print(f'publish failed: {error!r}', flush=True)


def reachable(url, tries=45, wait=2):
    last = None
    for _ in range(tries):
        try:
            request = urllib.request.Request(f'{url}/api/status', headers={'User-Agent': 'yoga2-report-server', 'ngrok-skip-browser-warning': '1'})
            with urllib.request.urlopen(request, timeout=10) as r:
                if json.loads(r.read()).get('ready'):
                    return True
        except Exception as error:  # noqa: BLE001 — the tunnel's name takes a moment to resolve
            last = error
        time.sleep(wait)
    print(f'{url}: {last}', flush=True)
    return False


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--port', type=int, default=8790)
    parser.add_argument('--cloudflared', default='cloudflared')
    args = parser.parse_args()
    github = GitHub(token())
    server = ThreadingHTTPServer(('127.0.0.1', args.port), handler(*parts(github)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    print(f'Yoga2 report server on http://127.0.0.1:{args.port}', flush=True)
    addresses = Addresses(github)
    fixed = ngrok_url()
    if fixed:
        threading.Thread(target=run_ngrok, args=(fixed, args.port, addresses), daemon=True).start()
    run_cloudflare(args.cloudflared, args.port, addresses)


def run_ngrok(fixed, port, addresses):
    """ngrok stopped (network change, sleep): start again; the address stays. Stopping at once again and again: tried less often."""
    quick = 0
    while True:
        started = time.time()
        tunnel = subprocess.Popen(['ngrok', 'http', str(port), f'--url={fixed}', '--log=stdout', '--log-format=logfmt'],
                                  stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        threading.Thread(target=lambda t=tunnel: [print('ngrok:', l.strip()[:200], flush=True) for l in t.stdout if 'lvl=eror' in l or 'lvl=crit' in l or 'ERR_' in l], daemon=True).start()
        if reachable(fixed):
            addresses.set('ngrok', fixed)
        else:
            print(f'{fixed} did not answer; restarting ngrok', flush=True)
            tunnel.terminate()
        tunnel.wait()
        addresses.set('ngrok', '')
        quick = quick + 1 if time.time() - started < 120 else 0
        print(f'ngrok exited ({tunnel.returncode}); restarting', flush=True)
        time.sleep(5 if quick < 3 else 300)


def run_cloudflare(cloudflared, port, addresses):
    """cloudflared stopped (network change, sleep): start again, publish the new address. A new name may take minutes to resolve, so
    it is given 5 minutes; and each start that comes to nothing waits longer before the next (Cloudflare answers 429 to one that asks
    every minute, 2026-12-19), up to 10 minutes."""
    pause = 5
    while True:
        tunnel = subprocess.Popen([cloudflared, 'tunnel', '--no-autoupdate', '--url', f'http://127.0.0.1:{port}'],
                                  stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
        published = False
        for line in tunnel.stderr:
            if ' ERR ' in line or 'error' in line.lower():
                print('cloudflared:', line.strip()[:200], flush=True)
            match = URL_RE.search(line)
            if match and not published:
                url = match.group(0)
                if reachable(url, tries=150):
                    addresses.set('cloudflare', url)
                    published = True
                else:
                    print(f'{url} did not answer; restarting the tunnel', flush=True)
                    tunnel.terminate()
        tunnel.wait()
        addresses.set('cloudflare', '')
        pause = backoff(pause, published)
        print(f'cloudflared exited ({tunnel.returncode}); restarting in {pause} s', flush=True)
        time.sleep(pause)


def backoff(pause, worked):
    """The wait before starting again: 5 s after a tunnel that worked; after one that came to nothing, twice the last, at most 10 minutes."""
    return 5 if worked else min(600, max(30, pause * 2))

if __name__ == '__main__':
    main()
