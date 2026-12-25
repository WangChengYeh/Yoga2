"""iPhone self-test results the app sends to this host (the person, 2026-12-21: 「Flight test 要可以自動測試」).

A TestFlight build's own files cannot be read from outside the app, so the app, launched with --report-to <host>, sends
each file of its self-test here: POST /api/self-test/<run>/<file>. Only a run this Mac opened is taken (ios/device-test.sh
--installed makes its folder first), only its own kinds of file, each at most MAX bytes; anything else is 404.
"""
import os
import re
import time

BASE = os.path.expanduser(os.environ.get('YOGA2_SELF_TEST_DIR', '~/Documents/Claude/runs/self-test'))
RUN = re.compile(r'^stability-[0-9]{8}-[0-9]{6}$')
FILE = re.compile(r'^[a-z0-9][a-z0-9-]{0,60}(\.partial)?\.(json|log|png)$')
MAX = 20 * 1024 * 1024
FILES, HOURS = 200, 24  # files a run may have; how long after it was opened it is taken (issue 2411)


class SelfTests:
    def __init__(self, base=BASE):
        self.base = base

    def save(self, run, name, data):
        """The HTTP status: 200 saved, 404 not a run this Mac opened (or not a self-test file), 413 too large."""
        if not RUN.match(run or '') or not FILE.match(name or ''):
            return 404
        folder = os.path.join(self.base, run)
        if not os.path.isdir(folder):
            return 404
        if time.time() - time.mktime(time.strptime(run[10:], '%Y%m%d-%H%M%S')) > HOURS * 3600:
            return 404
        if len(data) > MAX or (not os.path.exists(os.path.join(folder, name)) and len(os.listdir(folder)) >= FILES):
            return 413
        part = os.path.join(folder, name + '.part')
        with open(part, 'wb') as out:
            out.write(data)
        os.replace(part, os.path.join(folder, name))
        return 200
