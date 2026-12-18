"""Install/manage the Yoga2 host as a per-user macOS LaunchAgent (issue 1033).

Run once on the designated Mac: python3 report-server/host.py install
No secrets are written to the plist. The logged-in user's gh authentication is used.
"""
import argparse
import os
import plistlib
import shutil
import socket
import subprocess
import sys
import time
from pathlib import Path

from outfits import drive_folder

LABEL = 'tw.yoga2.report-host'
ROOT = Path(__file__).resolve().parent.parent
PORT = 8790


def configuration(root, python, path, log):
    return {
        'Label': LABEL,
        'ProgramArguments': [str(python), str(root / 'report-server/host.py'), 'run'],
        # launchd itself may not open anything under ~/Documents (macOS keeps it for apps the person allows): it starts in the home
        # folder and logs to ~/Library/Logs; python3, which has Full Disk Access, goes into the project folder (run()). 2026-12-19: exit 78.
        'WorkingDirectory': str(Path.home()),
        'EnvironmentVariables': {'PATH': path},
        'RunAtLoad': True,
        'KeepAlive': True,
        'ThrottleInterval': 30,
        'StandardOutPath': str(log),
        'StandardErrorPath': str(log),
    }


def launchctl(*args, check=True):
    return subprocess.run(['/bin/launchctl', *args], check=check)


def loaded(domain):
    return subprocess.run(['/bin/launchctl', 'print', f'{domain}/{LABEL}'],
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0


def port_in_use():
    with socket.socket() as sock:
        sock.settimeout(1)
        return sock.connect_ex(('127.0.0.1', PORT)) == 0


def run():
    # At login Drive for desktop may not have mounted yet. If we start tunnel.py
    # before this, outfit_maker() permanently disables outfits for that process.
    while not drive_folder():
        print('Waiting for Google Drive yoga2 folder; host not ready yet', flush=True)
        time.sleep(30)
    os.chdir(ROOT)
    os.execv(sys.executable, [sys.executable, str(ROOT / 'report-server/tunnel.py')])


def install(domain, plist, log):
    if loaded(domain):
        print('Yoga2 host LaunchAgent already loaded; use status to inspect it.')
        return
    if port_in_use():
        raise SystemExit('Port 8790 already in use. Stop the old manual host first, then install again.')
    tools = {name: shutil.which(name) for name in ('gh', 'cloudflared', 'node', 'python3')}
    if not all(tools.values()):
        raise SystemExit('Missing required tool(s): ' + ', '.join(k for k, v in tools.items() if not v))
    # Launchd does not read shell profiles. Capture executable directories, not tokens.
    path = os.pathsep.join(dict.fromkeys([str(Path(v).parent) for v in tools.values()] +
                                        os.environ.get('PATH', os.defpath).split(os.pathsep)))
    # The default Luna bake path runs python3 through the LaunchAgent PATH.
    if subprocess.run([tools['python3'], '-c', 'import numpy, scipy, PIL'],
                      stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False).returncode:
        raise SystemExit('The host python3 needs NumPy, SciPy and Pillow; install them before enabling the host.')
    # Test the saved gh credentials, not a temporary token from this shell.
    env = {k: v for k, v in os.environ.items()
           if k not in ('GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN', 'GH_CONFIG_DIR')}
    if subprocess.run([tools['gh'], 'auth', 'token'], stdout=subprocess.DEVNULL,
                      stderr=subprocess.DEVNULL, check=False, env=env).returncode:
        raise SystemExit('Sign in to gh as the host user before installing.')
    plist.parent.mkdir(parents=True, exist_ok=True)
    log.parent.mkdir(parents=True, exist_ok=True)
    with plist.open('wb') as f:
        plistlib.dump(configuration(ROOT, sys.executable, path, log), f)
    launchctl('enable', f'{domain}/{LABEL}')
    launchctl('bootstrap', domain, str(plist))
    print('LaunchAgent installed and enabled. Check status and /api/status after Drive and tunnel are ready.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=('install', 'status', 'uninstall', 'run'), nargs='?', default='install')
    args = parser.parse_args()
    if sys.platform != 'darwin':
        parser.error('This command must run on the designated Mac.')
    if args.command == 'run':
        run()
        return
    domain = f'gui/{os.getuid()}'
    plist = Path.home() / 'Library/LaunchAgents' / f'{LABEL}.plist'
    log = Path.home() / 'Library/Logs/yoga2-host.log'
    if args.command == 'install':
        install(domain, plist, log)
    elif args.command == 'status':
        launchctl('print', f'{domain}/{LABEL}')
    elif args.command == 'uninstall':
        if loaded(domain):
            launchctl('bootout', f'{domain}/{LABEL}')
        plist.unlink(missing_ok=True)
        print('LaunchAgent removed; no automatic start at next login.')


if __name__ == '__main__':
    main()
