"""Runs the report server behind a tunnel and publishes its address (issue 251).

ngrok first (the person, 2026-12-19: 「Add ngrok」, after the Quick Tunnel's new names stopped resolving): its free plan gives one address
that never changes. It is used when ngrok is installed, has its token (ngrok config add-authtoken, typed by the person) and the address is
in ~/Documents/yoga2/ngrok.json {"url": "https://<name>.ngrok-free.app"}. When it keeps stopping at once, the Quick Tunnel below is used.

The person chose the Quick Tunnel (2026-12-13): free, no account, but its https address changes
every time it starts. So each new address is written to report-url.json on the branch
`report-url`; the web page and the apps read it when 回報問題 is pressed (src/report-panel.js),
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
from server import GitHub, Reports, ReportError, building_maker, handler, outfit_maker, token  # noqa: E402

BRANCH = 'report-url'
FILE = 'report-url.json'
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


def publish(github, url, now=None):
    """Writes {url, at} to report-url.json on its own branch (one commit, no history kept)."""
    data = json.dumps({'url': url, 'at': now or datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}, indent=1).encode()
    blob = github.call('git/blobs', 'POST', {'content': base64.b64encode(data).decode(), 'encoding': 'base64'})['sha']
    tree = github.call('git/trees', 'POST', {'tree': [{'path': FILE, 'mode': '100644', 'type': 'blob', 'sha': blob}]})['sha']
    commit = github.call('git/commits', 'POST', {'message': f'Report server address {url}', 'tree': tree, 'parents': []})['sha']
    try:
        github.call(f'git/refs/heads/{BRANCH}', 'PATCH', {'sha': commit, 'force': True})
    except ReportError:
        github.call('git/refs', 'POST', {'ref': f'refs/heads/{BRANCH}', 'sha': commit})
    return commit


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
    server = ThreadingHTTPServer(('127.0.0.1', args.port), handler(Reports(github), outfit_maker(), building_maker(github)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    print(f'Yoga2 report server on http://127.0.0.1:{args.port}', flush=True)
    fixed, quick = ngrok_url(), 0
    while fixed and quick < 3:  # ngrok stopped (network change, sleep): start again; the address stays, published once more
        started = time.time()
        tunnel = subprocess.Popen(['ngrok', 'http', str(args.port), f'--url={fixed}', '--log=stdout', '--log-format=logfmt'],
                                  stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        threading.Thread(target=lambda t=tunnel: [print('ngrok:', l.strip()[:200], flush=True) for l in t.stdout if 'lvl=eror' in l or 'lvl=crit' in l or 'ERR_' in l], daemon=True).start()
        if reachable(fixed):
            publish(github, fixed)
            print(f'Published {fixed} to {BRANCH}/{FILE}', flush=True)
        else:
            print(f'{fixed} did not answer; restarting ngrok', flush=True)
            tunnel.terminate()
        tunnel.wait()
        quick = quick + 1 if time.time() - started < 120 else 0
        print(f'ngrok exited ({tunnel.returncode}); restarting in 5 s', flush=True)
        time.sleep(5)
    if fixed:
        print('ngrok keeps stopping: the Quick Tunnel instead', flush=True)
    while True:  # cloudflared stopped (network change, sleep): start again, publish the new address
        tunnel = subprocess.Popen([args.cloudflared, 'tunnel', '--no-autoupdate', '--url', f'http://127.0.0.1:{args.port}'],
                                  stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
        published = False
        for line in tunnel.stderr:
            if ' ERR ' in line or 'error' in line.lower():
                print('cloudflared:', line.strip()[:200], flush=True)
            match = URL_RE.search(line)
            if match and not published:
                url = match.group(0)
                if reachable(url):
                    publish(github, url)
                    print(f'Published {url} to {BRANCH}/{FILE}', flush=True)
                    published = True
                else:
                    print(f'{url} did not answer; restarting the tunnel', flush=True)
                    tunnel.terminate()
        tunnel.wait()
        print(f'cloudflared exited ({tunnel.returncode}); restarting in 5 s', flush=True)
        time.sleep(5)


if __name__ == '__main__':
    main()
