"""python3 -m unittest report-server/test_server.py (npm run test:report-server)"""
import base64, io, json, os, re, shutil, sys, tempfile, threading, time, unittest, urllib.error, urllib.request, zipfile
from http.server import ThreadingHTTPServer
sys.path.insert(0, os.path.dirname(__file__))
import server  # noqa: E402

RID = '1d490f3a-22e3-4e7a-b40b-62b45c14a539'


PNG_BYTES = b'\x89PNG\r\n\x1a\n' + b'scene'


def bundle(names=('diagnostics.json', 'memory-diagnostics.json'), diagnostics=None, scene=PNG_BYTES):
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w') as z:
        for n in names:
            z.writestr(n, json.dumps(diagnostics or {'version': '0.16.14', 'userAgent': 'iPhone', 'failures': {'failures': [
                {'at': '2026-12-13T00:00:00Z', 'version': '0.16.13', 'module': 'ai', 'code': 'MODEL_LOAD_ERROR', 'stage': 'model',
                 'error': {'name': 'TypeError', 'message': 'Load failed (812 of 2008 bytes received)'}, 'context': {'modelStore': {'received': 812}}}]}})
                       if n.endswith('.json') else scene if n == 'scene.png' else b'png')
    return out.getvalue()



def _temp_dir(case):
    """A folder for one test, taken away after it (issue 1753: each run left its folders in the system's temp)."""
    import shutil, tempfile
    path = tempfile.mkdtemp(prefix='yoga2-test-')
    case.addCleanup(shutil.rmtree, path, True)
    return path

def with_key(headers):
    """A device's own key goes with its string (issue 2088): here made from the string, so one device is one key."""
    who = headers.get('X-Player-Id', '')
    return {**headers, 'X-Player-Key': headers.get('X-Player-Key') or who * 4} if re.match(r'^[0-9a-f]{16}$', who) else headers


class FakeGitHub:
    def __init__(self):
        self.issues, self.stored = [], []

    def find_issue(self, marker):
        return next((i for i in self.issues if marker in i['body']), None)

    def store(self, report_id, files):
        self.stored.append((report_id, sorted(files)))
        return 'a' * 40

    def create_issue(self, title, body):
        issue = {'title': title, 'body': body, 'html_url': f'https://github.com/{server.REPO}/issues/{300 + len(self.issues)}'}
        self.issues.append(issue)
        return issue


def raw_bundle(diagnostics_text):
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w') as z:
        z.writestr('diagnostics.json', diagnostics_text)
    return out.getvalue()


class CountingGitHub(FakeGitHub):
    """Counts every call that reaches GitHub, searches included; create_issue can fail once."""
    def __init__(self, fail_issue=False):
        super().__init__(); self.calls, self.fail_issue = [], fail_issue

    def find_issue(self, marker):
        self.calls.append('find'); return super().find_issue(marker)

    def store(self, report_id, files):
        self.calls.append('store'); return super().store(report_id, files)

    def create_issue(self, title, body):
        self.calls.append('issue')
        if self.fail_issue:
            self.fail_issue = False
            raise server.ReportError(502, 'github down')
        return super().create_issue(title, body)


class ServerTest(unittest.TestCase):
    def test_files_one_issue_with_failures_and_no_pictures(self):
        gh = FakeGitHub()
        reports = server.Reports(gh)
        result = reports.file(RID, bundle(), '1.2.3.4', 'AI 下載不動')
        self.assertEqual(result, {'url': f'https://github.com/{server.REPO}/issues/300', 'reused': False})
        body = gh.issues[0]['body']
        self.assertIn('MODEL_LOAD_ERROR', body)
        self.assertIn('Load failed (812 of 2008 bytes received)', body)
        self.assertIn('AI 下載不動', body)
        self.assertNotIn('螢幕照（按下那一刻', body, 'no picture sent, none shown')
        self.assertEqual(gh.stored[0][1], ['diagnostics.json', 'memory-diagnostics.json', 'report.zip'])
        self.assertEqual(reports.file(RID, bundle())['reused'], True)
        self.assertEqual(len(gh.issues), 1)

    def test_refuses_pictures_bad_ids_and_junk(self):
        reports = server.Reports(FakeGitHub())
        for data, rid, words in [(bundle(('diagnostics.json', 'camera.png')), RID, 'camera.png'), (bundle(('diagnostics.json', 'scene.png'), scene=b'notpng'), RID, 'not a PNG'),
                                 (bundle(), 'x', 'bad report id'), (b'nope', RID, 'not a zip'), (bundle(('memory-diagnostics.json',)), RID, 'missing')]:
            with self.assertRaises(server.ReportError) as caught:
                reports.file(rid, data)
            self.assertIn(words, str(caught.exception))

    def test_issue_2422_a_small_file_does_not_hold_the_host(self):
        import warnings
        import zipfile
        out = io.BytesIO()
        with warnings.catch_warnings(), zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
            warnings.simplefilter('ignore')
            z.writestr('diagnostics.json', '{}')
            for _ in range(12):
                z.writestr('memory-diagnostics.json', b' ' * (3 << 20))
        self.assertLess(len(out.getvalue()), 100_000)
        began = time.monotonic()
        with self.assertRaises(server.ReportError):
            server.read_bundle(out.getvalue())
        self.assertLess(time.monotonic() - began, .1)

    def test_issue_297_the_screen_picture_without_camera_is_kept_and_shown(self):
        gh = FakeGitHub()
        server.Reports(gh).file(RID, bundle(('diagnostics.json', 'scene.png')), '1.2.3.4', '人跑掉了')
        self.assertEqual(gh.stored[0][1], ['diagnostics.json', 'report.zip', 'scene.png'])
        self.assertIn(f'raw.githubusercontent.com/{server.REPO}/{"a" * 40}/scene.png', gh.issues[0]['body'])
        self.assertIn('不含相機畫面', gh.issues[0]['body'])
        with self.assertRaises(server.ReportError):
            server.Reports(FakeGitHub()).file(RID, bundle(('diagnostics.json', 'scene.png'), scene=server.PNG + b'x' * server.MAX_SCENE))

    def test_rate_limit(self):
        limits = server.Limits()
        for _ in range(server.PER_IP_HOUR):
            limits.take('9.9.9.9', 1000)
        with self.assertRaises(server.ReportError) as caught:
            limits.take('9.9.9.9', 1001)
        self.assertEqual(caught.exception.status, 429)
        self.assertEqual(caught.exception.wait, 3600)  # issue 1322: the app is told how long, not ten minutes
        self.assertGreaterEqual(server.PER_IP_HOUR, 30)
        limits.take('9.9.9.9', 1000 + 3601)

    def test_issue_654_sizes_are_checked_before_unpacking(self):
        out = io.BytesIO()
        with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
            z.writestr('diagnostics.json', '{}')
            z.writestr('memory-diagnostics.json', b' ' * (2 * server.MAX_BYTES + 10))  # zeros of a kind: tiny zipped
        data = out.getvalue()
        self.assertLess(len(data), server.MAX_BYTES)
        with self.assertRaises(server.ReportError) as caught:
            server.read_bundle(data)
        self.assertEqual(caught.exception.status, 413)
        with self.assertRaises(server.ReportError) as caught:
            server.read_bundle(bundle(('diagnostics.json', 'scene.png'), scene=server.PNG + b' ' * (server.MAX_SCENE + 1)))
        self.assertIn('8 MB', str(caught.exception))

    def test_issue_654_the_hourly_limit_cannot_be_dodged_with_a_made_up_address(self):
        headers = {'X-Forwarded-For': '1.2.3.4', 'CF-Connecting-IP': '5.6.7.8'}
        self.assertEqual(server.client_ip(headers, '127.0.0.1'), '5.6.7.8')     # through the tunnel: Cloudflare's header
        self.assertEqual(server.client_ip({'X-Forwarded-For': '1.2.3.4'}, '127.0.0.1'), '127.0.0.1')
        self.assertEqual(server.client_ip(headers, '9.9.9.9'), '9.9.9.9')        # straight in: the peer itself

    def test_each_visitor_has_their_own_count_behind_either_tunnel(self):
        """Behind ngrok every visitor was this Mac: ten requests from one, and the next person was told 「太多人」."""
        from email.message import Message
        ngrok = {'Host': 'calm-otter-1.ngrok-free.app', 'X-Forwarded-For': '203.0.113.7'}
        self.assertEqual(server.client_ip(ngrok, '127.0.0.1'), '203.0.113.7')
        self.assertEqual(server.client_ip({**ngrok, 'X-Forwarded-For': '10.0.0.1, 203.0.113.8'}, '127.0.0.1'), '203.0.113.8', 'the one ngrok added')
        self.assertEqual(server.client_ip({**ngrok, 'CF-Connecting-IP': '5.6.7.8'}, '127.0.0.1'), '203.0.113.7', 'Cloudflare is not on this way')
        two = Message()
        for name, value in (('Host', 'calm-otter-1.ngrok-free.dev'), ('X-Forwarded-For', '10.0.0.1'), ('X-Forwarded-For', '203.0.113.9')):
            two.add_header(name, value)
        self.assertEqual(server.client_ip(two, '127.0.0.1'), '203.0.113.9', 'added as a line of its own')
        self.assertEqual(server.client_ip({'Host': 'a-b.trycloudflare.com', 'CF-Connecting-IP': '5.6.7.8', 'X-Forwarded-For': '1.1.1.1'}, '127.0.0.1'), '5.6.7.8')
        self.assertEqual(server.client_ip({'Host': 'calm-otter-1.ngrok-free.app'}, '127.0.0.1'), '127.0.0.1')

    def test_issue_654_remembered_reports_are_bounded(self):
        reports = server.Reports(FakeGitHub())
        reports.keep = 3
        for k in range(5):
            reports.remember(f'id{k}', f'url{k}')
        self.assertEqual(list(reports.done), ['id2', 'id3', 'id4'])

    def test_issue_654_an_old_report_is_found_by_search(self):
        calls = []
        github = server.GitHub('t', api='https://api.test')
        def call(path, method='GET', body=None, root=None):
            calls.append((path, root))
            if path.startswith('issues?'):
                return [{'body': 'other'}] * 100
            return {'items': [{'body': 'x yoga2-report:abc y', 'html_url': 'u'}]}
        github.call = call
        self.assertEqual(github.find_issue('yoga2-report:abc')['html_url'], 'u')
        self.assertTrue(calls[1][0].startswith('search/issues?q=') and calls[1][1])

    def test_http_with_cors(self):
        gh = FakeGitHub()
        httpd = ThreadingHTTPServer(('127.0.0.1', 0), server.handler(server.Reports(gh)))
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        base = f'http://127.0.0.1:{httpd.server_address[1]}'
        try:
            pre = urllib.request.urlopen(urllib.request.Request(f'{base}/api/report', method='OPTIONS'))
            self.assertEqual(pre.headers['Access-Control-Allow-Origin'], '*')
            response = urllib.request.urlopen(urllib.request.Request(f'{base}/api/report', data=bundle(), method='POST',
                                                                      headers={'Content-Type': 'application/zip', 'X-Report-Id': RID}))
            self.assertEqual(json.loads(response.read())['url'], f'https://github.com/{server.REPO}/issues/300')
            with self.assertRaises(urllib.error.HTTPError) as caught:
                urllib.request.urlopen(urllib.request.Request(f'{base}/api/report', data=bundle(('diagnostics.json', 'camera.png')), method='POST',
                                                              headers={'X-Report-Id': RID.replace('1d', '2d', 1)}))
            self.assertEqual(caught.exception.code, 400)
        finally:
            httpd.shutdown()



class OutfitTests(unittest.TestCase):
    """客製化 (outfits.py): one picture in under an ID, the GLB out to whoever knows the ID."""

    def test_issue_2153_one_deadline_and_a_clean_exit(self):
        import outfits, subprocess
        from unittest.mock import patch
        with patch.object(subprocess, 'run') as run:
            def job():
                return outfits.run_job('photo', 'work', 'luna', 'coach.glb')
            run.return_value = subprocess.CompletedProcess([], 0, 'JOB_OK bottom\n')
            self.assertIsNone(job())
            run.return_value = subprocess.CompletedProcess([], 1, 'JOB_OK bottom\n')
            self.assertEqual(job(), 'host')
            run.return_value = subprocess.CompletedProcess([], 1, 'JOB_FAIL clothes no clothes found\n')
            self.assertEqual(job(), 'clothes')
            run.reset_mock()
            run.side_effect = subprocess.TimeoutExpired('node', 420, output=b'private path\nOUTFIT_READ top 1 150.01s timeout\n')
            with patch('builtins.print') as log:
                self.assertEqual(job(), 'host')
                log.assert_called_once_with('OUTFIT_READ top 1 150.01s timeout', flush=True)
            run.assert_called_once()
            self.assertEqual(run.call_args.kwargs['timeout'], 420)

    def make(self, why=None):
        import outfits, tempfile
        keep, notes, seen = tempfile.mkdtemp(), tempfile.mkdtemp(), []

        def work(picture, folder, coach, glb):
            seen.append((os.path.exists(picture), coach))
            if why is None:
                open(glb, 'wb').write(b'glTF-made')
            return why
        return outfits, outfits.Outfits(keep, work=work, notes=notes), keep, seen

    def test_issue_2434_too_large_too_many_waiting_and_too_often_are_refused(self):
        import tempfile, threading, server as host
        outfits, _, keep, _ = self.make(); rule, hold = outfits.rules(), threading.Event()
        self.addCleanup(hold.set)
        was, tempfile.tempdir = tempfile.tempdir, _temp_dir(self)  # the pictures still waiting at its end are left in a folder of its own
        self.addCleanup(setattr, tempfile, 'tempdir', was)
        def fails(want, made, one, data=b'\xff\xd8\xff p', ip='1.1.1.1'):
            with self.assertRaises(outfits.OutfitError) as no:
                made.take(one, 'luna', data, ip)
            self.assertEqual((no.exception.status, str(no.exception)), want)
        slow = outfits.Outfits(keep, work=lambda *a: hold.wait(20) and None)
        fails((413, rule['why']['tooLarge']), slow, 'e' * 16, b'\xff\xd8\xff' + b'0' * rule['picture']['maxBytes'])
        slow.take('d' * 16, 'luna', b'\xff\xd8\xff p')
        for _ in range(300):  # taken in hand: the rest wait
            if slow.state('d' * 16)['state'] != 'queued': break
            import time; time.sleep(.01)
        for i in range(rule['limits']['waiting'] + 1):
            try: slow.take(f'{i:016x}', 'luna', b'\xff\xd8\xff p')
            except outfits.OutfitError as error: last = (error.status, str(error)); break
        else: self.fail('no end to who may wait')
        self.assertEqual(last, (429, rule['why']['tooMany'])); self.assertGreaterEqual(i, rule['limits']['waiting'] - 1)
        often = outfits.Outfits(tempfile.mkdtemp(), work=lambda *a: None, limits=type('Few', (host.OutfitLimits,), {'take': lambda me, ip, limit=None, now=None: host.OutfitLimits.take(me, ip, {'perIpHour': 2, 'perDay': 3}, now)})())
        for one, ip in (('a' * 16, '1.1.1.1'), ('b' * 16, '1.1.1.1')):
            often.take(one, 'luna', b'\xff\xd8\xff p', ip)
        fails((429, 'too many, try again later'), often, 'c' * 16)
        often.take('c' * 16, 'luna', b'\xff\xd8\xff p', '2.2.2.2'); fails((429, 'too many, try again later'), often, 'f' * 16, ip='3.3.3.3')

    def wait(self, made, outfit_id):
        import time
        for _ in range(200):
            now = made.state(outfit_id)
            if now['state'] in ('done', 'failed'):
                return now
            time.sleep(.01)
        self.fail('never finished')

    def test_made_kept_under_its_id_and_the_picture_is_deleted(self):
        outfits, made, keep, seen = self.make()
        self.assertEqual(made.take('0123456789abcdef', 'luna', b'\xff\xd8\xff picture')['state'], 'queued')
        self.assertEqual(self.wait(made, '0123456789abcdef')['state'], 'done')
        self.assertEqual(open(made.glb('0123456789abcdef'), 'rb').read(), b'glTF-made')
        self.assertEqual(os.listdir(keep), ['0123456789abcdef.glb'])
        self.assertEqual(seen, [(True, 'luna')])
        import glob, tempfile
        self.assertEqual(glob.glob(os.path.join(tempfile.gettempdir(), 'yoga2-outfit-*')), [])
        with self.assertRaises(outfits.OutfitError) as other:
            made.glb('fedcba9876543210')
        self.assertEqual(other.exception.status, 404)

    def test_refused(self):
        outfits, made, _, _ = self.make()
        for args, status in ((('short', 'luna', b'\xff\xd8\xff'), 400), (('0123456789abcdef', 'nobody', b'\xff\xd8\xff'), 400), (('0123456789abcdef', 'luna', b'PK zip'), 415), (('0123456789ABCDEF', 'luna', b'\xff\xd8\xff'), 400)):
            with self.assertRaises(outfits.OutfitError) as error:
                made.take(*args)
            self.assertEqual(error.exception.status, status)

    def test_the_rules_are_one_file_read_anew(self):
        import outfits, shutil, tempfile
        rule = outfits.rules()
        for key in ('picture', 'limits', 'keepFailedHours', 'reading', 'why'):
            self.assertIn(key, rule)
        for code in ('picture', 'background', 'clothes', 'coach', 'host', 'tooMany', 'tooLarge', 'notPicture'):
            self.assertTrue(rule['why'][code])
        kept, mine = outfits.RULES, os.path.join(tempfile.mkdtemp(), 'rules.json')
        try:
            changed = {**rule, 'picture': {**rule['picture'], 'maxBytes': 4}, 'why': {**rule['why'], 'clothes': '換一張'}}
            json.dump(changed, open(mine, 'w', encoding='utf-8'), ensure_ascii=False)
            outfits.RULES = mine
            _, made, _, _ = self.make(why='clothes')
            with self.assertRaises(outfits.OutfitError) as large:
                made.take('0123456789abcdef', 'luna', b'\xff\xd8\xff picture')
            self.assertEqual(large.exception.status, 413)
            made.take('0123456789abcdef', 'luna', b'\xff\xd8\xff')
            self.assertEqual(self.wait(made, '0123456789abcdef')['why'], '換一張')
        finally:
            outfits.RULES = kept
        limits = server.OutfitLimits()
        limits.take('1.2.3.4', {'perIpHour': 1, 'perDay': 9})
        with self.assertRaises(outfits.OutfitError):
            limits.take('1.2.3.4', {'perIpHour': 1, 'perDay': 9})

    def test_a_failure_says_why(self):
        _, made, keep, _ = self.make(why='clothes')
        made.take('0123456789abcdef', 'man', b'\x89PNG\r\n\x1a\n picture')
        now = self.wait(made, '0123456789abcdef')
        self.assertEqual(now['state'], 'failed')
        self.assertIn('衣服', now['why'])
        self.assertEqual(os.listdir(keep), [])
        # The picture that could not be read stays a day, on this Mac only (not beside the GLBs), then goes.
        import time
        failed = os.path.join(made.notes, 'failed')
        for _ in range(100):
            if os.path.isdir(failed) and os.listdir(failed):
                break
            time.sleep(.01)
        self.assertEqual(os.listdir(failed), ['0123456789abcdef.png'])
        made.keep_failed('x', None, now=time.time() + 25 * 3600)
        self.assertEqual(os.listdir(failed), [])

    def test_over_http(self):
        _, made, _, _ = self.make()
        httpd = ThreadingHTTPServer(('127.0.0.1', 0), server.handler(None, made))
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        base = f'http://127.0.0.1:{httpd.server_address[1]}'
        request = urllib.request.Request(base + '/api/outfit', data=b'\xff\xd8\xff picture', method='POST', headers={'X-Outfit-Id': 'aaaaaaaaaaaaaaaa', 'X-Outfit-Coach': 'orange'})
        self.assertEqual(urllib.request.urlopen(request).status, 202)
        self.wait(made, 'aaaaaaaaaaaaaaaa')
        got = urllib.request.urlopen(base + '/api/outfit/aaaaaaaaaaaaaaaa/coach.glb')
        self.assertEqual(got.read(), b'glTF-made')
        self.assertEqual(got.headers['Access-Control-Allow-Origin'], '*')
        with self.assertRaises(urllib.error.HTTPError) as missing:
            urllib.request.urlopen(base + '/api/outfit/bbbbbbbbbbbbbbbb/coach.glb')
        self.assertEqual(missing.exception.code, 404)
        httpd.shutdown()

    def test_issue_1087_whose_outfit_by_player_string(self):
        _, made, keep, _ = self.make()
        httpd = ThreadingHTTPServer(('127.0.0.1', 0), server.handler(None, made))
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        base, me, other = f'http://127.0.0.1:{httpd.server_address[1]}', '1111222233334444', '9999888877776666'
        get = lambda path: json.load(urllib.request.urlopen(base + path))
        post = lambda path, headers, body=b'': urllib.request.urlopen(urllib.request.Request(base + path, data=body, method='POST', headers=with_key(headers)))
        post('/api/outfit', {'X-Outfit-Id': 'aaaaaaaaaaaaaaaa', 'X-Outfit-Coach': 'orange', 'X-Player-Id': me}, b'\xff\xd8\xff picture')
        import time
        made_ = lambda one: next((True for _ in range(300) if os.path.isfile(made.path(one)) and made.state(one)['state'] == 'done' or time.sleep(.01)), False)
        self.assertTrue(made_('aaaaaaaaaaaaaaaa'))  # the GLB, not the state: between queue and work it reads 'failed' for a moment (#1064)
        post('/api/outfit', {'X-Outfit-Id': 'bbbbbbbbbbbbbbbb', 'X-Outfit-Coach': 'luna'}, b'\xff\xd8\xff picture')
        self.assertTrue(made_('bbbbbbbbbbbbbbbb'))
        self.assertEqual(get(f'/api/player/{me}/outfits'), [{'id': 'aaaaaaaaaaaaaaaa', 'coach': 'orange'}])
        self.assertEqual(get(f'/api/player/{other}/outfits'), [])
        # made before owners: claimed once, then it is that player's; another's claim is refused
        self.assertEqual(json.load(post('/api/outfit/bbbbbbbbbbbbbbbb/claim', {'X-Player-Id': other})), {'owner': True})
        self.assertEqual(json.load(post('/api/outfit/bbbbbbbbbbbbbbbb/claim', {'X-Player-Id': other})), {'owner': True})
        for one, who, code in (('bbbbbbbbbbbbbbbb', me, 409), ('cccccccccccccccc', me, 404), ('bbbbbbbbbbbbbbbb', 'x', 400)):
            with self.assertRaises(urllib.error.HTTPError) as refused:
                post(f'/api/outfit/{one}/claim', {'X-Player-Id': who})
            self.assertEqual(refused.exception.code, code, one)
        self.assertEqual(get(f'/api/player/{other}/outfits'), [{'id': 'bbbbbbbbbbbbbbbb', 'coach': 'luna'}])
        self.assertEqual(json.load(open(os.path.join(keep, 'outfit-owners.json'))), {'aaaaaaaaaaaaaaaa': me, 'bbbbbbbbbbbbbbbb': other})
        import outfit_owners
        both = outfit_owners.OutfitOwners(made, lambda: {'cywang': [me, other]})
        self.assertEqual([o['id'] for o in both.made(me)], ['aaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbb'], 'a device with a name lists all the name has')
        self.assertEqual([o['id'] for o in both.made('cywang')], ['aaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbb'])
        # issue 1146 「不滿意的要移除」: off the owner's list, by the owner only; the GLB stays
        with self.assertRaises(urllib.error.HTTPError) as refused:
            post('/api/outfit/bbbbbbbbbbbbbbbb/remove', {'X-Player-Id': me})
        self.assertEqual(refused.exception.code, 409, 'not yours')
        self.assertEqual(json.load(post('/api/outfit/bbbbbbbbbbbbbbbb/remove', {'X-Player-Id': other})), {'removed': True})
        self.assertEqual(get(f'/api/player/{other}/outfits'), [])
        self.assertEqual([o['id'] for o in both.made('cywang')], ['aaaaaaaaaaaaaaaa'], 'a name does not list it either')
        self.assertTrue(os.path.isfile(made.path('bbbbbbbbbbbbbbbb')), 'the GLB is kept')
        # issue 2440: whose it is is proved by the device's own key, not by knowing its string
        for what in ('claim', 'remove'):
            for key in ('f' * 64, ''):
                with self.assertRaises(urllib.error.HTTPError) as refused:
                    urllib.request.urlopen(urllib.request.Request(f'{base}/api/outfit/aaaaaaaaaaaaaaaa/{what}', data=b'', method='POST', headers={'X-Player-Id': me, 'X-Player-Key': key}))
                self.assertEqual(refused.exception.code, 403, f'{what} with key {key[:3]!r}')
        self.assertEqual(get(f'/api/player/{me}/outfits'), [{'id': 'aaaaaaaaaaaaaaaa', 'coach': 'orange'}])
        httpd.shutdown()

    def test_issue_1147_small_picture_drawn_once(self):
        _, made, keep, _ = self.make()
        import outfit_thumbs
        ran = []
        def run(args, **_):
            ran.append(args)
            open(args[args.index('--') + 2], 'wb').write(b'\xff\xd8 small')
        glb = made.path('aaaaaaaaaaaaaaaa')
        open(glb, 'wb').write(b'glTF')
        thumbs = outfit_thumbs.OutfitThumbs(made, blender=lambda: '/x/blender', run=run)
        self.assertEqual(thumbs.get('aaaaaaaaaaaaaaaa'), b'\xff\xd8 small')
        self.assertEqual(thumbs.get('aaaaaaaaaaaaaaaa'), b'\xff\xd8 small')
        self.assertEqual(len(ran), 1, 'drawn once, kept beside the GLBs')
        self.assertTrue(os.path.isfile(os.path.join(keep, 'thumbs', 'aaaaaaaaaaaaaaaa.jpg')))
        for one, code in (('bbbbbbbbbbbbbbbb', 404), ('nope', 400)):
            with self.assertRaises(server.OutfitError) as refused:
                thumbs.get(one)
            self.assertEqual(refused.exception.status, code)
        os.remove(os.path.join(keep, 'thumbs', 'aaaaaaaaaaaaaaaa.jpg'))
        with self.assertRaises(server.OutfitError) as none:
            outfit_thumbs.OutfitThumbs(made, blender=lambda: None, run=run).get('aaaaaaaaaaaaaaaa')
        self.assertEqual(none.exception.status, 503, 'no Blender here')



class BuildingTests(unittest.TestCase):
    """建築公司 (buildings.py): a request kept with only its ID on GitHub; its state and zip for whoever knows the ID."""

    def make(self):
        import buildings, tempfile
        keep, filed = _temp_dir(self), []
        return buildings, buildings.Buildings(keep, lambda title, body: filed.append((title, body)) or 'https://github.com/x/y/issues/1'), keep, filed

    def test_kept_on_the_drive_and_only_the_id_on_github(self):
        b, made, keep, filed = self.make()
        jpeg = base64.b64encode(b'\xff\xd8\xff photo').decode()
        self.assertEqual(made.take('0123456789abcdef', json.dumps({'text': '海邊的紅色燈塔', 'photo': jpeg}).encode()), {'state': 'queued'})
        folder = os.path.join(keep, 'buildings', '0123456789abcdef')
        self.assertEqual(json.load(open(os.path.join(folder, 'request.json')))['text'], '海邊的紅色燈塔')
        self.assertEqual(open(os.path.join(folder, 'photo.jpg'), 'rb').read(), b'\xff\xd8\xff photo')
        self.assertEqual(filed[0][0], '[蓋樓請求] 0123456789abcdef')
        self.assertNotIn('燈塔', filed[0][1])
        self.assertEqual(made.state('0123456789abcdef'), {'state': 'queued'})
        with self.assertRaises(b.BuildingError) as again:
            made.take('0123456789abcdef', b'{"text":"x"}')
        self.assertEqual(again.exception.status, 409)

    def test_refused(self):
        b, made, _, _ = self.make()
        for args, status in ((('short', b'{"text":"x"}'), 400), (('aaaaaaaaaaaaaaaa', b'{"text":"  "}'), 400), (('bbbbbbbbbbbbbbbb', b'not json'), 400),
                             (('cccccccccccccccc', json.dumps({'text': 'x', 'photo': base64.b64encode(b'PNG').decode()}).encode()), 415)):
            with self.assertRaises(b.BuildingError) as error:
                made.take(*args)
            self.assertEqual(error.exception.status, status)
        for i in range(b.rules()['limits']['perIpHour']):
            made.take(f'{i:016x}', b'{"text":"x"}', ip='1.2.3.4')
        with self.assertRaises(b.BuildingError) as many:
            made.take('ffffffffffffffff', b'{"text":"x"}', ip='1.2.3.4')
        self.assertEqual(many.exception.status, 429)

    def test_over_http_state_and_zip(self):
        _, made, keep, _ = self.make()
        httpd = ThreadingHTTPServer(('127.0.0.1', 0), server.handler(None, None, made))
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        base = f'http://127.0.0.1:{httpd.server_address[1]}'
        sent = urllib.request.Request(base + '/api/building', data=json.dumps({'text': '燈塔'}).encode(), method='POST', headers={'X-Building-Id': 'abcdefabcdefabcd', 'Content-Type': 'application/json'})
        self.assertEqual(urllib.request.urlopen(sent).status, 202)
        self.assertEqual(json.load(urllib.request.urlopen(base + '/api/building/abcdefabcdefabcd'))['state'], 'queued')
        with self.assertRaises(urllib.error.HTTPError) as early:
            urllib.request.urlopen(base + '/api/building/abcdefabcdefabcd/building.zip')
        self.assertEqual(early.exception.code, 404)
        folder = os.path.join(keep, 'buildings', 'abcdefabcdefabcd')
        open(os.path.join(folder, 'building.zip'), 'wb').write(b'PK zip')
        json.dump({'state': 'done', 'name': '海邊燈塔'}, open(os.path.join(folder, 'state.json'), 'w'))
        self.assertEqual(json.load(urllib.request.urlopen(base + '/api/building/abcdefabcdefabcd')), {'state': 'done', 'name': '海邊燈塔'})
        # Issue 1076: packed again, a version the app compares; other keys stay home.
        json.dump({'state': 'done', 'name': '海邊燈塔', 'version': '2026-12-18T10:30:00Z', 'note': 'x'}, open(os.path.join(folder, 'state.json'), 'w'))
        self.assertEqual(json.load(urllib.request.urlopen(base + '/api/building/abcdefabcdefabcd')), {'state': 'done', 'name': '海邊燈塔', 'version': '2026-12-18T10:30:00Z'})
        got = urllib.request.urlopen(base + '/api/building/abcdefabcdefabcd/building.zip')
        self.assertEqual(got.read(), b'PK zip')
        self.assertEqual(got.headers['Access-Control-Allow-Origin'], '*')
        with self.assertRaises(urllib.error.HTTPError) as unknown:
            urllib.request.urlopen(base + '/api/building/0000000000000000')
        self.assertEqual(unknown.exception.code, 404)
        httpd.shutdown()


    def test_issue_1241_redo_by_its_owner_keeps_the_made_one(self):
        """「要可以重做、然後更新」: its owner says it again; the made one stays (name, version) until the new one is packed."""
        _, made, keep, filed = self.make()
        httpd = ThreadingHTTPServer(('127.0.0.1', 0), server.handler(None, None, made))
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        base, me, other, one = f'http://127.0.0.1:{httpd.server_address[1]}', '1111222233334444', '9999888877776666', 'aaaaaaaaaaaaaaaa'
        post = lambda path, body, headers: urllib.request.urlopen(urllib.request.Request(base + path, data=body, method='POST', headers=with_key(headers)))
        post('/api/building', json.dumps({'text': '水上樂園'}).encode(), {'X-Building-Id': one, 'X-Player-Id': me, 'Content-Type': 'application/json'})
        folder = os.path.join(keep, 'buildings', one)
        json.dump({'state': 'done', 'name': '水上樂園', 'version': 'v1'}, open(os.path.join(folder, 'state.json'), 'w'))
        for who, code in ((other, 403), ('', 403)):
            with self.assertRaises(urllib.error.HTTPError) as no:
                post(f'/api/building/{one}/redo', json.dumps({'text': '更真實'}).encode(), {'X-Player-Id': who} if who else {})
            self.assertEqual(no.exception.code, code)
        with self.assertRaises(urllib.error.HTTPError) as none:
            post('/api/building/0000000000000000/redo', b'{"text":"x"}', {'X-Player-Id': me})
        self.assertEqual(none.exception.code, 404)
        jpeg = base64.b64encode(b'\xff\xd8\xff new').decode()
        self.assertEqual(post(f'/api/building/{one}/redo', json.dumps({'text': '水更真實，大滑水道', 'photo': jpeg}).encode(), {'X-Player-Id': me}).status, 202)
        self.assertEqual(json.load(urllib.request.urlopen(f'{base}/api/building/{one}')), {'state': 'queued', 'name': '水上樂園', 'version': 'v1'}, 'the made one stays in the towns')
        self.assertEqual(json.load(open(os.path.join(folder, 'redo-1.json')))['text'], '水更真實，大滑水道')
        self.assertEqual(open(os.path.join(folder, 'redo-1.jpg'), 'rb').read(), b'\xff\xd8\xff new')
        self.assertEqual(json.load(open(os.path.join(folder, 'request.json')))['text'], '水上樂園', 'the first words are kept')
        self.assertEqual(filed[-1][0], f'[重做請求] {one}')
        self.assertNotIn('滑水道', filed[-1][1], 'only the ID goes to GitHub')
        state = lambda now: json.dump({'state': now, 'name': '水上樂園', 'version': 'v1'}, open(os.path.join(folder, 'state.json'), 'w'))
        state('done')
        post(f'/api/building/{one}/redo', b'{"text":"again"}', {'X-Player-Id': me})
        self.assertTrue(os.path.exists(os.path.join(folder, 'redo-2.json')))
        # The answer was lost and the app sent it again (its own number for it): one redo, one issue.
        state('done')
        asked = json.dumps({'text': '再高一點', 'once': '1234567890abcdef'}).encode()
        for _ in range(2):
            self.assertEqual(post(f'/api/building/{one}/redo', asked, {'X-Player-Id': me}).status, 202)
        self.assertEqual(sorted(f for f in os.listdir(folder) if f.startswith('redo-') and f.endswith('.json')), ['redo-1.json', 'redo-2.json', 'redo-3.json'])
        self.assertEqual([t for t, _ in filed].count(f'[重做請求] {one}'), 3)
        # Every answer was lost and the person pressed again (a new number): still the one that waits, with the newest words.
        redo = lambda text, once, **more: self.assertEqual(post(f'/api/building/{one}/redo', json.dumps({'text': text, 'once': once, **more}).encode(), {'X-Player-Id': me}).status, 202)
        kept = lambda: (len([f for f in os.listdir(folder) if re.match(r'redo-\d+\.json$', f)]), [t for t, _ in filed].count(f'[重做請求] {one}'))
        redo('再高一點', 'fedcba0987654321'); redo('再高兩點', 'fedcba0987654322', photo=jpeg)
        self.assertEqual(kept(), (3, 3))
        self.assertEqual(json.load(open(os.path.join(folder, 'redo-3.json')))['text'], '再高兩點')
        self.assertTrue(os.path.exists(os.path.join(folder, 'redo-3.jpg')))
        redo('再高三點', 'fedcba0987654323'); self.assertFalse(os.path.exists(os.path.join(folder, 'redo-3.jpg')), 'the picture belonged to the words before')
        # Claude has read it and builds: the same words ask for nothing new, other words are another redo.
        state('building'); redo('再高三點', 'fedcba0987654324'); self.assertEqual(kept(), (3, 3))
        self.assertEqual(json.load(open(os.path.join(folder, 'state.json')))['state'], 'building')
        redo('換成藍色', 'fedcba0987654325'); self.assertEqual(kept(), (4, 4))
        # Done: the same words again are a new redo.
        state('done'); redo('換成藍色', 'fedcba0987654326'); self.assertEqual(kept(), (5, 5))
        httpd.shutdown()

    def test_one_being_made_again_is_still_everyones(self):
        """src/buildings/README.md 「重做」: the made one stays meanwhile, for those who take it now too; one never made is not listed."""
        b, made, keep, _ = self.make()
        for one in ('aaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbb'):
            made.take(one, b'{"text":"x"}')
            open(os.path.join(keep, 'buildings', one, 'building.zip'), 'wb').write(b'PK')
        made.write('aaaaaaaaaaaaaaaa', 'building', name='燈塔', version='v1')
        self.assertEqual(made.made(), [{'id': 'aaaaaaaaaaaaaaaa', 'name': '燈塔'}])
        self.assertTrue(os.path.isfile(made.zip('aaaaaaaaaaaaaaaa')))
        with self.assertRaises(b.BuildingError):
            made.zip('bbbbbbbbbbbbbbbb')

    def test_an_issue_github_did_not_take_is_filed_later(self):
        import buildings
        keep, filed, down = _temp_dir(self), [], [True]
        def file(title, body):
            if down[0]:
                raise OSError('GitHub is away')
            filed.append(title)
            return 'https://github.com/x/y/issues/1'
        made = buildings.Buildings(keep, file)
        self.assertEqual(made.take('aaaaaaaaaaaaaaaa', '{"text":"燈塔"}'.encode()), {'state': 'queued'})
        note = os.path.join(keep, 'buildings', 'aaaaaaaaaaaaaaaa', 'unfiled.json')
        self.assertNotIn('燈塔', open(note, encoding='utf-8').read())
        down[0] = False
        made.take('bbbbbbbbbbbbbbbb', b'{"text":"x"}')
        self.assertEqual(sorted(filed), ['[蓋樓請求] aaaaaaaaaaaaaaaa', '[蓋樓請求] bbbbbbbbbbbbbbbb'])
        self.assertFalse(os.path.exists(note))
        # The host started again files what waits, too.
        down[0] = True
        made.take('cccccccccccccccc', b'{"text":"x"}')
        down[0] = False
        buildings.Buildings(keep, file).file_waiting()
        self.assertEqual(filed.count('[蓋樓請求] cccccccccccccccc'), 1)

    @staticmethod
    def stray(made):
        made.take('cccccccccccccccc', b'{"text":"x"}')
        return 'cccccccccccccccc'

    def test_issue_2411_binding_codes_have_one_limit_for_all_addresses(self):
        import buildings
        _, made, _, _ = self.make()
        code = made.pair_code('1111222233334444')['code']
        wrong = '000000' if code != '000000' else '000001'
        for i in range(made.PAIR_WRONG_ALL):
            with self.assertRaises(buildings.BuildingError) as no:
                made.pair_take(wrong, f'10.0.{i // 200}.{i % 200}')
            self.assertEqual(no.exception.status, 404)
        with self.assertRaises(buildings.BuildingError) as full:
            made.pair_take(code, '10.9.9.9')
        self.assertEqual(full.exception.status, 429)

    def test_issue_1084_owner_lists_claim_public_and_look(self):
        _, made, keep, _ = self.make()
        httpd = ThreadingHTTPServer(('127.0.0.1', 0), server.handler(None, None, made))
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        base, me, other = f'http://127.0.0.1:{httpd.server_address[1]}', '1111222233334444', '9999888877776666'
        get = lambda path: json.load(urllib.request.urlopen(base + path))
        post = lambda path, body, headers: urllib.request.urlopen(urllib.request.Request(base + path, data=body, method='POST', headers=with_key(headers)))
        post('/api/building', json.dumps({'text': '燈塔'}).encode(), {'X-Building-Id': 'aaaaaaaaaaaaaaaa', 'X-Player-Id': me, 'Content-Type': 'application/json'})
        post('/api/building', json.dumps({'text': '舊的'}).encode(), {'X-Building-Id': 'bbbbbbbbbbbbbbbb', 'Content-Type': 'application/json'})
        self.assertEqual(get(f'/api/player/{me}/buildings'), [], 'not made yet')
        self.assertEqual(post('/api/building/bbbbbbbbbbbbbbbb/claim', b'', {'X-Player-Id': me}).status, 200, 'nobody but its maker knows its ID yet')
        for one, name in (('aaaaaaaaaaaaaaaa', '燈塔'), ('bbbbbbbbbbbbbbbb', '舊屋')):
            # packed as building-pack.mjs does: state.json written whole, owner kept apart
            json.dump({'state': 'done', 'name': name, 'version': 'v1'}, open(os.path.join(keep, 'buildings', one, 'state.json'), 'w'))
        json.dump({'state': 'done', 'name': '沒主人', 'version': 'v1'}, open(os.path.join(keep, 'buildings', self.stray(made), 'state.json'), 'w'))
        with self.assertRaises(urllib.error.HTTPError) as anyone:
            post('/api/building/cccccccccccccccc/claim', b'', {'X-Player-Id': other})
        self.assertEqual((anyone.exception.code, made.owner('cccccccccccccccc')), (403, ''), 'issue 2405: its ID is on the public list, so who asks may be anyone')
        shutil.rmtree(os.path.join(keep, 'buildings', 'cccccccccccccccc'))
        self.assertEqual({o['id'] for o in get('/api/buildings/public')}, {'aaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbb'})
        self.assertNotIn('燈塔的', json.dumps(get('/api/buildings/public'), ensure_ascii=False))
        self.assertEqual(post('/api/building/bbbbbbbbbbbbbbbb/claim', b'', {'X-Player-Id': me}).status, 200)
        self.assertEqual(len(get(f'/api/player/{me}/buildings')), 2)
        with self.assertRaises(urllib.error.HTTPError) as taken:
            post('/api/building/bbbbbbbbbbbbbbbb/claim', b'', {'X-Player-Id': other})
        self.assertEqual(taken.exception.code, 409)
        self.assertEqual(post('/api/building/bbbbbbbbbbbbbbbb/claim', b'', {'X-Player-Id': me}).status, 200, 'its own again: fine')
        self.assertEqual(get(f'/api/player/{other}/buildings'), [])
        self.assertEqual(get('/api/players/public'), [{'id': me, 'count': 2, 'names': ['燈塔', '舊屋']}], 'issue 1088: the strings, how many, their names')
        # A maker's name as the string (the person: 「gkmike 就是string」): set by hand, listed like a device's; never sent or claimed.
        json.dump({'owner': 'gkmike'}, open(os.path.join(keep, 'buildings', 'aaaaaaaaaaaaaaaa', 'owner.json'), 'w'))
        self.assertEqual(get('/api/player/gkmike/buildings'), [{'id': 'aaaaaaaaaaaaaaaa', 'name': '燈塔'}])
        json.dump({'owner': ' GKMike '}, open(os.path.join(keep, 'buildings', 'aaaaaaaaaaaaaaaa', 'owner.json'), 'w'))
        self.assertEqual(get('/api/player/gkmike/buildings'), [{'id': 'aaaaaaaaaaaaaaaa', 'name': '燈塔'}], 'a name typed by hand with capitals is the string the app sends')
        self.assertIn('gkmike', [p['id'] for p in get('/api/players/public')])
        json.dump({'owner': 'gkmike', 'core': 'cabin'}, open(os.path.join(keep, 'buildings', 'aaaaaaaaaaaaaaaa', 'owner.json'), 'w'))
        self.assertEqual(get('/api/player/gkmike/buildings'), [{'id': 'aaaaaaaaaaaaaaaa', 'name': '燈塔', 'core': 'cabin'}])
        with self.assertRaises(urllib.error.HTTPError) as named:
            post('/api/building/bbbbbbbbbbbbbbbb/claim', b'', {'X-Player-Id': 'gkmike'})
        self.assertEqual(named.exception.code, 400)
        # A device's string with a name (buildings/names.json): listed and shown by it, both ways find the same.
        # Binding a new phone (「做「綁定碼」功能」): a code for this string, once, then gone; wrong codes are counted.
        given = json.load(post('/api/player/pair', b'', {'X-Player-Id': me}))
        self.assertRegex(given['code'], r'^[0-9]{6}$')
        self.assertEqual(json.load(post(f"/api/player/pair/{given['code']}", b'', {})), {'player': me})
        with self.assertRaises(urllib.error.HTTPError) as gone:
            post(f"/api/player/pair/{given['code']}", b'', {})
        self.assertEqual(gone.exception.code, 404)
        with self.assertRaises(urllib.error.HTTPError) as nobody:
            post('/api/player/pair', b'', {'X-Player-Id': 'gkmike'})
        self.assertEqual(nobody.exception.code, 400)
        self.assertEqual(get(f'/api/player/{me}/name'), {'name': ''})
        json.dump({'luna-fan': me, 'BAD NAME': me}, open(os.path.join(keep, 'buildings', 'names.json'), 'w'))
        self.assertEqual(get(f'/api/player/{me}/name'), {'name': 'luna-fan'})
        self.assertEqual(get('/api/player/luna-fan/buildings'), get(f'/api/player/{me}/buildings'))
        self.assertEqual(sorted(p['id'] for p in get('/api/players/public')), ['gkmike', 'luna-fan'])
        # One name, several devices (「18a7f9dab915e912 就是 cywang」): each is shown by the name, the name lists them all.
        other = 'f' * 16
        json.dump({'luna-fan': [me, other]}, open(os.path.join(keep, 'buildings', 'names.json'), 'w'))
        self.assertEqual(get(f'/api/player/{other}/name'), {'name': 'luna-fan'})
        self.assertEqual(get('/api/player/luna-fan/buildings'), get(f'/api/player/{me}/buildings'))
        with self.assertRaises(urllib.error.HTTPError) as none:
            urllib.request.urlopen(base + '/api/building/aaaaaaaaaaaaaaaa/look.jpg')
        self.assertEqual(none.exception.code, 404)
        open(os.path.join(keep, 'buildings', 'aaaaaaaaaaaaaaaa', 'look.jpg'), 'wb').write(b'\xff\xd8\xffjpg')
        got = urllib.request.urlopen(base + '/api/building/aaaaaaaaaaaaaaaa/look.jpg')
        self.assertEqual((got.headers['Content-Type'], got.read()), ('image/jpeg', b'\xff\xd8\xffjpg'))
        httpd.shutdown()



class ClosedDoorTests(unittest.TestCase):
    """What the whole look at the program of 2026-12-26 found in the host."""

    def test_issue_2402_an_id_is_used_once(self):
        import outfits
        keep = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, keep, True)

        def work(_picture, _folder, _coach, glb):
            open(glb, 'wb').write(b'the first')
        made, one, picture = outfits.Outfits(keep, work=work), 'aaaaaaaaaaaaaaaa', b'\xff\xd8\xff' + b'x' * 50
        made.take(one, 'luna', picture)
        for _ in range(200):
            if made.state(one)['state'] == 'done':
                break
            time.sleep(.02)
        for gone in ((), ('json',)):  # its notes lost: the GLB alone still holds the ID
            for kind in gone:
                os.remove(made.path(one, kind))
            with self.assertRaises(outfits.OutfitError) as again:
                made.take(one, 'man', picture)
            self.assertEqual(again.exception.status, 409)
        self.assertEqual(open(made.path(one), 'rb').read(), b'the first')

    def test_issue_2409_a_failed_picture_goes_after_a_day_with_no_new_one(self):
        import outfits
        keep = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, keep, True)
        os.makedirs(os.path.join(keep, 'failed'))
        for name, hours in (('old.jpg', 25), ('new.jpg', 23)):
            path = os.path.join(keep, 'failed', name)
            open(path, 'w').close()
            os.utime(path, (time.time() - hours * 3600,) * 2)
        outfits.Outfits(keep, work=lambda *a: None)
        for _ in range(200):
            if os.listdir(os.path.join(keep, 'failed')) == ['new.jpg']:
                break
            time.sleep(.02)
        self.assertEqual(os.listdir(os.path.join(keep, 'failed')), ['new.jpg'])

    def test_issue_2407_a_report_too_many_costs_nothing_at_github(self):
        asked = []

        class Full(server.Limits):
            def take(self, ip, now=None):
                raise server.ReportError(429, 'too many', 60)
        github = type('G', (), {'find_issue': lambda _, m: asked.append(m)})()
        with self.assertRaises(server.ReportError) as no:
            server.Reports(github, Full()).file(RID, bundle())
        self.assertEqual((no.exception.status, asked), (429, []))

    def test_issue_2410_keys_and_codes_have_limits_and_a_code_given_stays(self):
        import player_keys
        keep = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, keep, True)
        old, key = '1111222233334444', lambda n: f'{n:064x}'
        keys = player_keys.PlayerKeys(keep, has_made=lambda player: player == old)

        def why(f):
            with self.assertRaises(player_keys.KeyRefused) as no:
                f()
            return no.exception
        mine = why(lambda: keys.check(old, key(1), ip='a')).code
        for n in range(2, player_keys.WAITING_EACH + 1):
            self.assertEqual(why(lambda: keys.check(old, key(n), ip='b')).why, 'old')
        self.assertEqual(why(lambda: keys.check(old, key(99), ip='b')).why, 'many')
        self.assertEqual(why(lambda: keys.check(old, key(1), ip='a')).code, mine, 'the first one still has its code')
        self.assertEqual(keys.accept(mine), old)
        for n in range(player_keys.NEW_HOUR):
            keys.check(f'{n:016x}', key(n), ip='c')
        size = os.path.getsize(keys.file)
        self.assertEqual(why(lambda: keys.check('f' * 16, key(7), ip='c')).why, 'many')
        self.assertEqual(os.path.getsize(keys.file), size, 'nothing written')
        keys.check('f' * 16, key(7), ip='d')
        keys.check('f' * 16, key(7), ip='c')  # one that is known is never counted

    def test_issue_2411_a_self_test_run_takes_so_many_files_for_a_day(self):
        import selftests
        base = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, base, True)
        runs = [time.strftime('stability-%Y%m%d-%H%M%S', time.localtime(time.time() - ago)) for ago in (60, 25 * 3600)]
        for run in runs:
            os.makedirs(os.path.join(base, run))
        tests = selftests.SelfTests(base)
        self.assertEqual([tests.save(run, 'a.log', b'x') for run in runs], [200, 404])
        for n in range(selftests.FILES - 1):
            self.assertEqual(tests.save(runs[0], f'f{n}.log', b'x'), 200)
        self.assertEqual([tests.save(runs[0], name, b'y') for name in ('one-more.log', 'a.log')], [413, 200], 'the same file again is no other one')

    def test_issue_2406_a_connection_that_says_nothing_ends_and_the_others_get_in(self):
        import socket

        class Small(server.Host):
            HEAD, WHOLE, TOGETHER, EACH = 60, 600, 6, 4
        host = Small(('127.0.0.1', 0), server.handler(server.Reports(FakeGitHub())))
        threading.Thread(target=host.serve_forever, daemon=True).start()
        self.addCleanup(host.server_close)
        self.addCleanup(host.shutdown)
        call = lambda: socket.create_connection(host.server_address, timeout=5)
        ask = b'GET /api/status HTTP/1.1\r\nHost: x\r\n'

        def status():
            c = call()
            try:
                c.sendall(ask + b'\r\n')
                return c.recv(100)[9:12]
            except OSError:
                return b''
            finally:
                c.close()

        def until(what, why):
            for _ in range(1000):
                if what():
                    return
                time.sleep(.01)
            self.fail(why)

        def later(seconds):  # the time goes on for the ones that are open: a slow computer changes nothing here
            with host.guard:
                for one in host.open.values():
                    one[0] -= seconds
        self.assertEqual(status(), b'200')
        until(lambda: not host.open, 'the first one is gone')
        silent = [call() for _ in range(6)]
        silent[0].sendall(ask)  # the empty line never comes
        until(lambda: len(host.open) == 6, 'all six are in')
        self.assertEqual(status(), b'', 'full: hung up at once')
        later(host.HEAD)
        for c in silent:
            self.assertEqual(c.recv(10), b'')
            c.close()
        until(lambda: not host.open, 'they are let go')
        self.assertEqual(status(), b'200', 'and then there is room')
        until(lambda: not host.open, 'that one is gone too')  # still there, it was counted as one of the four below
        slow = [call() for _ in range(4)]  # what one visitor sends never ends
        for c in slow:
            c.sendall(b'POST /api/report HTTP/1.1\r\nHost: x\r\nContent-Length: 100\r\n\r\n')
        until(lambda: sum(who is not None for _, who in list(host.open.values())) == 4, 'all four are heard')
        self.assertEqual(status(), b'503', 'so many from one visitor')
        later(host.HEAD)
        time.sleep(.7)  # one look of the host at the clock
        self.assertEqual(len([who for _, who in list(host.open.values()) if who]), 4, 'their first lines came: they have longer')
        later(host.WHOLE - host.HEAD)
        for c in slow:
            while c.recv(1000):
                pass
            c.close()
        until(lambda: not host.open, 'all are let go')
        self.assertEqual(host.open, {})


class PlayerKeyTests(unittest.TestCase):
    """Issue 2088: a player string is shown to everyone; what a player made is changed only from their own devices."""
    ME, OTHER, ONE = 'a' * 16, 'b' * 16, 'c' * 16
    MINE, NEW, THIEF = '1' * 64, '2' * 64, '3' * 64

    def setUp(self):
        import buildings as module
        self.keep = tempfile.mkdtemp(); self.addCleanup(lambda: shutil.rmtree(self.keep, ignore_errors=True))
        self.made = module.Buildings(self.keep, lambda title, body: 'https://example.com/1')
        httpd = ThreadingHTTPServer(('127.0.0.1', 0), server.handler(None, None, self.made))
        threading.Thread(target=httpd.serve_forever, daemon=True).start(); self.addCleanup(httpd.server_close); self.addCleanup(httpd.shutdown)
        self.base = f'http://127.0.0.1:{httpd.server_address[1]}'

    def post(self, path, body=b'', player='', key='', **more):
        headers = {**({'X-Player-Id': player} if player else {}), **({'X-Player-Key': key} if key else {}), **more}
        try:
            with urllib.request.urlopen(urllib.request.Request(self.base + path, data=body, method='POST', headers=headers)) as r:
                return r.status, json.load(r)
        except urllib.error.HTTPError as error:
            return error.code, json.load(error)

    def ask(self, player, key, one=ONE):
        return self.post('/api/building', '{"text":"塔"}'.encode(), player, key, **{'X-Building-Id': one})

    def redo(self, player, key):
        return self.post(f'/api/building/{self.ONE}/redo', '{"text":"更高"}'.encode(), player, key)

    def test_issue_2088_the_string_alone_changes_nothing(self):
        self.assertEqual(self.ask(self.ME, self.MINE)[0], 202)
        for key in ('', self.THIEF, 'x', self.MINE[:-1]):
            for path in (f'/api/building/{self.ONE}/redo', f'/api/building/{self.ONE}/claim', '/api/player/pair'):
                status, said = self.post(path, '{"text":"更高"}'.encode(), self.ME, key)
                self.assertEqual((status, said['why']), (403, 'key'), (path, key))
            self.assertEqual(self.ask(self.ME, key, 'd' * 16)[0], 403, 'nor is one put on their list')
        self.assertEqual(self.redo(self.ME, self.MINE)[0], 202)

    def test_issue_2088_a_player_from_before_keys_is_not_whoever_comes_first(self):
        self.assertEqual(self.ask(self.ME, '')[0], 202, 'an older page still makes')
        status, thief = self.redo(self.ME, self.THIEF)
        self.assertEqual((status, thief['why']), (403, 'old')); self.assertRegex(thief['code'], r'^[0-9]{6}$')
        self.assertEqual(self.redo(self.ME, self.THIEF)[1]['code'], thief['code'], 'one code for one device')
        mine = self.redo(self.ME, self.MINE)[1]['code']; self.assertNotEqual(mine, thief['code'])
        self.assertEqual(self.post(f'/api/building/{self.ONE}/claim', b'', self.ME, self.NEW)[1].get('code'), None, 'what the app does by itself makes no code')
        import player_keys
        keys = player_keys.PlayerKeys(self.keep)
        self.assertEqual((keys.accept('000000x'), keys.accept(mine), keys.accept(mine)), ('', self.ME, ''))
        self.assertEqual(self.redo(self.ME, self.MINE)[0], 202); self.assertEqual(self.redo(self.ME, self.THIEF)[1]['why'], 'key')
        late = player_keys.PlayerKeys(self.keep, now=lambda: time.time() + player_keys.WAITS_SECONDS + 1)
        self.assertEqual(late.accept(thief['code']), '', 'a code is for a week')

    def test_issue_2088_a_new_phone_may_change_and_the_old_one_still(self):
        self.ask(self.ME, self.MINE); code = self.post('/api/player/pair', b'', self.ME, self.MINE)[1]['code']
        self.assertEqual(self.post(f'/api/player/pair/{code}', b'', self.OTHER, self.NEW), (200, {'player': self.ME}))
        for key in (self.NEW, self.MINE):
            self.assertEqual(self.redo(self.ME, key)[0], 202)
        code = self.post('/api/player/pair', b'', self.ME, self.NEW)[1]['code']
        self.assertEqual(self.post(f'/api/player/pair/{code}')[0], 200, 'an older page: it lists'); self.assertEqual(self.redo(self.ME, '')[0], 403)

    def test_issue_2088_no_key_is_kept_or_told_and_a_broken_file_opens_nothing(self):
        self.ask(self.ME, self.MINE); self.made.write(self.ONE, 'done', name='塔', version=1)
        for path in ('/api/players/public', '/api/buildings/public', f'/api/player/{self.ME}/buildings', f'/api/player/{self.ME}/name', f'/api/building/{self.ONE}'):
            with urllib.request.urlopen(self.base + path) as r:
                self.assertNotIn(self.MINE, r.read().decode(), path)
        kept = open(os.path.join(self.keep, 'player-keys.json'), encoding='utf-8').read()
        import player_keys
        self.assertNotIn(self.MINE, kept); self.assertIn(player_keys.digest(self.MINE), kept)
        with open(os.path.join(self.keep, 'player-keys.json'), 'w', encoding='utf-8') as f:
            f.write('{')
        with self.assertRaises(ValueError):
            player_keys.PlayerKeys(self.keep).check(self.ME, self.THIEF)

class NightclubTest(unittest.TestCase):
    """夜總會客製舞曲接單生產 (nightclub.py): POST /api/nightclub -> worker -> GET state, song.json, song.mp3, claim, remove, player list."""

    def test_order_lifecycle_ownership_and_remove(self):
        import nightclub
        keep = _temp_dir(self)
        def fake_work(req_path, _work_dir, out_mp3, out_song):
            with open(req_path, encoding='utf-8') as f:
                req = json.load(f)
            asked_langs.append(req.get('lang'))
            with open(out_mp3, 'wb') as f:
                f.write(b'ID3\x03mock-mp3-audio')
            with open(out_song, 'w', encoding='utf-8') as f:
                json.dump({'id': req['id'], 'title': req.get('title') or '生日霓虹派對', 'style': req['style'], 'bpm': 124, 'phase': 0.04, 'duration': 80, 'sections': [], 'lyrics': []}, f, ensure_ascii=False)
            return None
        asked_langs = []
        nc = nightclub.Nightclub(keep, work=fake_work, limits=nightclub.NightclubLimits())
        httpd = ThreadingHTTPServer(('127.0.0.1', 0), server.handler(None, nightclub=nc))
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        base = f'http://127.0.0.1:{httpd.server_address[1]}'
        me, key, other, other_key = 'a' * 16, '1' * 64, 'b' * 16, '2' * 64
        song_id = '1122334455667788'
        try:
            def post(path, headers, body=b''):
                return urllib.request.urlopen(urllib.request.Request(base + path, data=body, method='POST', headers=headers))
            # Bad style rejected with 400
            with self.assertRaises(urllib.error.HTTPError) as bad:
                post('/api/nightclub', {'Content-Type': 'application/json', 'X-Nightclub-Id': song_id, 'X-Player-Id': me, 'X-Player-Key': key}, json.dumps({'prompt': '海邊派對', 'style': 'invalid'}).encode())
            self.assertEqual(bad.exception.code, 400)
            # Valid order accepted with 202
            res = post('/api/nightclub', {'Content-Type': 'application/json', 'X-Nightclub-Id': song_id, 'X-Player-Id': me, 'X-Player-Key': key}, json.dumps({'prompt': '生日快樂電音舞曲', 'style': 'sweet', 'lang': 'en'}).encode())
            self.assertEqual(res.status, 202)
            # Duplicate ID rejected with 409
            with self.assertRaises(urllib.error.HTTPError) as dup:
                post('/api/nightclub', {'Content-Type': 'application/json', 'X-Nightclub-Id': song_id, 'X-Player-Id': me, 'X-Player-Key': key}, json.dumps({'prompt': '重複點歌', 'style': 'diva'}).encode())
            self.assertEqual(dup.exception.code, 409)
            # Wait for background worker
            for _ in range(50):
                st = json.load(urllib.request.urlopen(f'{base}/api/nightclub/{song_id}'))
                if st.get('state') == 'done':
                    break
                time.sleep(0.05)
            self.assertEqual(st['state'], 'done')
            self.assertEqual(st['style'], 'sweet')
            self.assertEqual(asked_langs, ['en'], "the app's language reaches the song maker (「要注意語言選擇」)")
            self.assertEqual(st['bpm'], 124)
            # Fetch song.json and song.mp3
            song_meta = json.load(urllib.request.urlopen(f'{base}/api/nightclub/{song_id}/song.json'))
            self.assertEqual(song_meta['title'], '生日霓虹派對')
            mp3_resp = urllib.request.urlopen(f'{base}/api/nightclub/{song_id}/song.mp3')
            self.assertEqual(mp3_resp.headers['Content-Type'], 'audio/mpeg')
            self.assertEqual(mp3_resp.read(), b'ID3\x03mock-mp3-audio')
            # Listed under player's nightclub tracks
            mine = json.load(urllib.request.urlopen(f'{base}/api/player/{me}/nightclub'))
            self.assertEqual(len(mine), 1)
            self.assertEqual(mine[0]['id'], song_id)
            # Another player cannot claim or remove
            with self.assertRaises(urllib.error.HTTPError) as stolen:
                post(f'/api/nightclub/{song_id}/claim', {'X-Player-Id': other, 'X-Player-Key': other_key})
            self.assertEqual(stolen.exception.code, 409)
            with self.assertRaises(urllib.error.HTTPError) as bad_rm:
                post(f'/api/nightclub/{song_id}/remove', {'X-Player-Id': other, 'X-Player-Key': other_key})
            self.assertEqual(bad_rm.exception.code, 409)
            # Owner removes cleanly -> disappears from player's list while files stay on Drive
            self.assertEqual(json.load(post(f'/api/nightclub/{song_id}/remove', {'X-Player-Id': me, 'X-Player-Key': key})), {'removed': True})
            self.assertEqual(json.load(urllib.request.urlopen(f'{base}/api/player/{me}/nightclub')), [])
            self.assertTrue(os.path.isfile(nc.path(song_id, 'mp3')))
        finally:
            httpd.shutdown()


if __name__ == '__main__':
    unittest.main()


class PetTests(unittest.TestCase):
    """寵物店 (issue 1220): a pet's photo is read on this Mac; only what was read is kept; the photo is deleted."""

    def make(self, got):
        import pets, tempfile
        keep, seen = _temp_dir(self), []
        def read(photo):
            seen.append(open(photo, 'rb').read()[:3])
            return got
        return pets, pets.Pets(keep, read=read, worker=False), keep, seen

    def test_read_kept_and_the_photo_deleted(self):
        pets, made, keep, seen = self.make({'kind': 'dog', 'fur': 0xd98c4a, 'dark': 0xa8612e, 'light': 0xfaf0e0, 'sure': .9})
        self.assertEqual(made.take('0123456789abcdef', b'\xff\xd8\xff photo'), {'state': 'queued'})
        self.assertEqual(made.state('0123456789abcdef'), {'state': 'queued'})
        made.one(*made.jobs.get())
        self.assertEqual(seen, [b'\xff\xd8\xff'])
        self.assertEqual(made.state('0123456789abcdef'), {'state': 'done', 'pet': {'kind': 'dog', 'fur': 0xd98c4a, 'dark': 0xa8612e, 'light': 0xfaf0e0}})
        self.assertEqual(os.listdir(made.work), [], 'the photo is gone')
        self.assertEqual(os.listdir(os.path.join(keep, 'pets', '0123456789abcdef')), ['pet.json'], 'only what was read is on the Drive')
        with self.assertRaises(pets.PetError) as again:
            made.take('0123456789abcdef', b'\xff\xd8\xff')
        self.assertEqual(again.exception.status, 409)

    def test_one_waiting_when_the_host_starts_again_is_told_to_send_again(self):
        """The photos are in this run's own folder: another run cannot read them, and the app would ask for ever."""
        pets, made, keep, _ = self.make({'kind': 'cat'})
        made.take('0123456789abcdef', b'\xff\xd8\xff photo')
        self.assertEqual(made.state('0123456789abcdef'), {'state': 'queued'})
        again = pets.Pets(keep, read=lambda photo: {}, worker=False)
        self.assertEqual(again.state('0123456789abcdef'), {'state': 'failed', 'why': pets.WHY['host']})
        made.one(*made.jobs.get())
        self.assertEqual(made.state('0123456789abcdef')['state'], 'done')

    def test_not_an_animal_and_refused(self):
        pets, made, _, _ = self.make({'error': 'animal'})
        made.take('aaaaaaaaaaaaaaaa', b'\x89PNG\r\n\x1a\n x'); made.one(*made.jobs.get())
        self.assertEqual(made.state('aaaaaaaaaaaaaaaa'), {'state': 'failed', 'why': pets.WHY['animal']})
        for args, status in ((('short', b'\xff\xd8\xff'), 400), (('bbbbbbbbbbbbbbbb', b'GIF89a'), 415), (('cccccccccccccccc', b'\xff\xd8\xff' + b'x' * pets.MAX_PHOTO), 413)):
            with self.assertRaises(pets.PetError) as error:
                made.take(*args)
            self.assertEqual(error.exception.status, status)
        with self.assertRaises(pets.PetError) as none:
            made.state('dddddddddddddddd')
        self.assertEqual(none.exception.status, 404)
        for i in range(pets.PER_IP_HOUR):
            made.take(f'{i + 1:016x}', b'\xff\xd8\xff', ip='5.6.7.8')
        with self.assertRaises(pets.PetError) as many:
            made.take('eeeeeeeeeeeeeeee', b'\xff\xd8\xff', ip='5.6.7.8')
        self.assertEqual(many.exception.status, 429)

    def test_over_http(self):
        _, made, _, _ = self.make({'kind': 'cat', 'fur': 0x333333, 'dark': 0x111111, 'light': 0xeeeeee})
        httpd = ThreadingHTTPServer(('127.0.0.1', 0), server.handler(None, None, None, made))
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        base = f'http://127.0.0.1:{httpd.server_address[1]}'
        sent = urllib.request.Request(base + '/api/pet', data=b'\xff\xd8\xff photo', method='POST', headers={'X-Pet-Id': 'abcdefabcdefabcd', 'Content-Type': 'image/jpeg'})
        self.assertEqual(urllib.request.urlopen(sent).status, 202)
        made.one(*made.jobs.get())
        self.assertEqual(json.load(urllib.request.urlopen(base + '/api/pet/abcdefabcdefabcd'))['pet']['kind'], 'cat')
        with self.assertRaises(urllib.error.HTTPError) as unknown:
            urllib.request.urlopen(base + '/api/pet/0000000000000000')
        self.assertEqual(unknown.exception.code, 404)
        httpd.shutdown()


class PartsTest(unittest.TestCase):
    def test_every_way_the_host_starts_has_every_part(self):
        """The 寵物店 was at first started by server.py only; tunnel.py (how the host runs) had no pets: one list for both."""
        here = os.path.dirname(__file__)
        for f in ('server.py', 'tunnel.py'):
            self.assertIn('handler(*parts(', open(os.path.join(here, f), encoding='utf-8').read(), f)
        saved = (server.outfit_maker, server.building_maker, server.pet_maker, server.nightclub_maker)
        try:
            server.outfit_maker, server.building_maker, server.pet_maker, server.nightclub_maker = (lambda: 'o'), (lambda g: 'b'), (lambda: 'p'), (lambda: 'n')
            got = server.parts(FakeGitHub())
            self.assertEqual(got[1:4], ('o', 'b', 'p')); self.assertIsInstance(got[4], server.SelfTests); self.assertEqual(got[5], 'n')
            self.assertEqual(len(got), len(__import__('inspect').signature(server.handler).parameters), 'a part for each of the handler\'s')
        finally:
            server.outfit_maker, server.building_maker, server.pet_maker, server.nightclub_maker = saved


class PartOffTest(unittest.TestCase):
    def test_a_part_that_is_off_is_503_not_no_such_one(self):
        """Without its Drive folder the host has no 建築公司: 404 told the app that a player's building was never there."""
        httpd = ThreadingHTTPServer(('127.0.0.1', 0), server.handler(None))
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        base, one = f'http://127.0.0.1:{httpd.server_address[1]}', 'a' * 16
        def status(path, data=None):
            try:
                return urllib.request.urlopen(urllib.request.Request(base + path, data=data, headers={'Content-Type': 'text/plain'})).status
            except urllib.error.HTTPError as error:
                return error.code
        for path in (f'/api/building/{one}', f'/api/building/{one}/building.zip', '/api/buildings/public', '/api/players/public', f'/api/player/{one}/buildings',
                     f'/api/player/{one}/name', f'/api/player/{one}/outfits', f'/api/player/{one}/nightclub', f'/api/outfit/{one}', f'/api/outfit/{one}/coach.glb', f'/api/nightclub/{one}', f'/api/nightclub/{one}/song.mp3', f'/api/pet/{one}'):
            self.assertEqual(status(path), 503, path)
        for path in ('/api/building', '/api/player/pair', '/api/player/pair/123456', '/api/outfit', '/api/nightclub', '/api/pet'):
            self.assertEqual(status(path, b'x'), 503, path)
        for path in ('/api/nothing', '/favicon.ico', '/api/buildingsite'):
            self.assertEqual(status(path), 404, path)
        httpd.shutdown()


    def test_a_drive_that_goes_while_the_host_runs_is_503_until_it_is_back(self):
        """A building still waiting was 404 then, and the app marked it as failed; asking for one made a folder where the Drive had been."""
        import buildings, outfits, pets
        keep = _temp_dir(self)
        made, away, one = buildings.Buildings(keep, lambda t, b: 'u'), keep + '-away', 'a' * 16
        made.take(one, b'{"text":"x"}')
        httpd = ThreadingHTTPServer(('127.0.0.1', 0), server.handler(None, outfits.Outfits(keep, work=lambda *a: None), made, pets.Pets(keep, worker=False)))
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        base = f'http://127.0.0.1:{httpd.server_address[1]}'
        def status(path, data=None):
            try:
                return urllib.request.urlopen(urllib.request.Request(base + path, data=data, headers={'X-Building-Id': 'b' * 16, 'X-Player-Id': 'c' * 16})).status
            except urllib.error.HTTPError as error:
                return error.code
        parts = lambda: [json.load(urllib.request.urlopen(f'{base}/api/status'))[k] for k in ('outfits', 'buildings', 'pets')]
        self.assertEqual(status(f'/api/building/{one}'), 200)
        self.assertEqual(parts(), [True] * 3)
        os.rename(keep, away)
        try:
            for path in (f'/api/building/{one}', '/api/buildings/public', '/api/players/public', f'/api/player/{one}/outfits', f'/api/outfit/{one}', f'/api/outfit/{one}/thumb.jpg', f'/api/pet/{one}'):
                self.assertEqual(status(path), 503, path)
            for path in ('/api/building', f'/api/building/{one}/redo', '/api/pet', f'/api/outfit/{one}/claim'):
                self.assertEqual(status(path, b'{"text":"x"}'), 503, path)
            self.assertEqual(status('/api/status'), 200)
            self.assertEqual(parts(), [False] * 3, 'what is on now, not at the start')
            self.assertFalse(os.path.exists(keep), 'nothing written where the Drive was')
        finally:
            os.rename(away, keep)
        self.assertEqual(status(f'/api/building/{one}'), 200)
        self.assertEqual(parts(), [True] * 3)
        self.assertEqual(status('/api/building/' + '0' * 16), 404, 'there, and no such one')
        httpd.shutdown()


class SelfTestFilesTest(unittest.TestCase):
    """「Flight test 要可以自動測試」 (2026-12-21): a TestFlight build sends its self-test files here; only a run this Mac opened."""
    def test_files_of_an_opened_run_only(self):
        import tempfile
        RUN = time.strftime('stability-%Y%m%d-%H%M%S')  # a run is taken for a day
        with tempfile.TemporaryDirectory() as base:
            tests = server.SelfTests(base)
            httpd = ThreadingHTTPServer(('127.0.0.1', 0), server.handler(None, selftests=tests))
            threading.Thread(target=httpd.serve_forever, daemon=True).start()
            url = f'http://127.0.0.1:{httpd.server_address[1]}/api/self-test'
            post = lambda path, data=b'x': urllib.request.urlopen(urllib.request.Request(f'{url}/{path}', data=data, method='POST'))
            try:
                with self.assertRaises(urllib.error.HTTPError) as caught:
                    post(f'{RUN}/{RUN}.log')
                self.assertEqual(caught.exception.code, 404, 'a run this Mac did not open')
                os.makedirs(os.path.join(base, RUN))
                for name in (f'{RUN}.log', f'{RUN}.partial.json', f'{RUN}.json', 'self-test-round-1.png'):
                    self.assertEqual(post(f'{RUN}/{name}', b'hello').status, 200)
                    self.assertEqual(open(os.path.join(base, RUN, name), 'rb').read(), b'hello')
                for bad in (f'{RUN}/..json', f'{RUN}/x.sh', 'other/x.log'):
                    with self.assertRaises(urllib.error.HTTPError) as caught:
                        post(bad)
                    self.assertEqual(caught.exception.code, 404, bad)
                self.assertEqual(sorted(os.listdir(base)), [RUN])
            finally:
                httpd.shutdown()


class TitleTest(unittest.TestCase):
    def test_issue_297_the_persons_line_is_the_title(self):
        rid = '5ef859ec-0000-4000-8000-000000000000'
        self.assertEqual(server.issue_title(rid, '0.16.25', '教練跑到\n畫面外面'), '[回報] 教練跑到 畫面外面 · v0.16.25 5ef859ec')
        self.assertEqual(server.issue_title(rid, '0.16.25', ''), '[回報] v0.16.25 5ef859ec')
        self.assertLessEqual(len(server.issue_title(rid, '0.16.25', '長' * 200)), 90)


class TunnelTest(unittest.TestCase):
    def test_ngrok_address_only_when_set_and_installed(self):
        import tunnel, tempfile
        file = os.path.join(_temp_dir(self), 'ngrok.json')
        here = lambda name: '/opt/homebrew/bin/ngrok'
        self.assertEqual(tunnel.ngrok_url(file, here), '', 'nothing set: the Quick Tunnel')
        json.dump({'url': 'https://calm-otter-1.ngrok-free.app/'}, open(file, 'w'))
        self.assertEqual(tunnel.ngrok_url(file, here), 'https://calm-otter-1.ngrok-free.app')
        self.assertEqual(tunnel.ngrok_url(file, lambda name: None), '', 'ngrok not installed')
        json.dump({'url': 'https://evil.example.com'}, open(file, 'w'))
        self.assertEqual(tunnel.ngrok_url(file, here), '', 'only an ngrok address')

    def test_cloudflare_backs_off_when_nothing_comes(self):
        import tunnel
        waits, pause = [], 5
        for worked in (False, False, False, False, False, False, False, True):
            pause = tunnel.backoff(pause, worked)
            waits.append(pause)
        self.assertEqual(waits, [30, 60, 120, 240, 480, 600, 600, 5])

    def test_two_tunnels_both_published_ngrok_first(self):
        import tunnel
        sent = []
        both = tunnel.Addresses(None, publish=lambda github, urls: sent.append(urls))
        both.set('cloudflare', 'https://a-b.trycloudflare.com')
        both.set('ngrok', 'https://calm-otter-1.ngrok-free.app')
        both.set('ngrok', 'https://calm-otter-1.ngrok-free.app')  # the same again: nothing new to publish
        both.set('cloudflare', '')
        self.assertEqual(sent, [['https://a-b.trycloudflare.com'], ['https://calm-otter-1.ngrok-free.app', 'https://a-b.trycloudflare.com'], ['https://calm-otter-1.ngrok-free.app']])

    def test_publish_writes_one_file_on_its_own_branch(self):
        import tunnel
        calls = []

        class Fake:
            def call(self, path, method='GET', body=None):
                calls.append((path, method, body))
                if path.startswith('git/refs/heads/'):
                    raise tunnel.ReportError(502, 'no branch yet')
                return {'sha': f'sha{len(calls)}'}
        tunnel.publish(Fake(), 'https://abc-def.trycloudflare.com', now='2026-12-13T00:00:00Z')
        blob = next(b for p, m, b in calls if p == 'git/blobs')
        self.assertEqual(json.loads(base64.b64decode(blob['content'])), {'url': 'https://abc-def.trycloudflare.com', 'urls': ['https://abc-def.trycloudflare.com'], 'at': '2026-12-13T00:00:00Z'})
        self.assertEqual(next(b for p, m, b in calls if p == 'git/commits')['parents'], [])
        commit = next(i for i, (p, m, b) in enumerate(calls) if p == 'git/commits') + 1
        self.assertEqual(calls[-1], ('git/refs', 'POST', {'ref': 'refs/heads/report-url', 'sha': f'sha{commit}'}))

    def test_issue_2079_a_new_address_writes_nothing_on_main(self):
        import tunnel
        calls = []

        class Fake:
            def call(self, path, method='GET', body=None):
                calls.append((path, method, body))
                return {'sha': 'x'}
        tunnel.publish(Fake(), ['https://a.ngrok-free.dev', 'https://b.trycloudflare.com'])
        self.assertTrue(all(p.startswith('git/') for p, m, b in calls), calls)
        self.assertEqual([p for p, m, b in calls if 'refs' in p], ['git/refs/heads/report-url'])
        self.assertNotIn("'main'", open(tunnel.__file__, encoding='utf-8').read())

    def test_issue_2082_what_a_sender_writes_is_only_text_in_the_issue(self):
        note = 'a `b` ```\n## not a heading\n@someone #12 [x](https://e.test) <img src=x>\n````\nend\u202e'
        bad = {'version': '1`\n# x', 'viewport': {'window': {'width': '9](x)', 'height': None}}, 'failures': {'failures': [{'code': '```\n@all', 'error': {'message': '```\n# loud'}}]}}
        body = server.issue_body('5ef859ec-0000-4000-8000-000000000000', bad, 'abc', note)
        # read as GitHub does: a block ends only at a fence as long as its own
        outside, fence = [], ''
        for line in body.split('\n'):
            ticks = re.match(r'^(`{3,})', line)
            if fence:
                if ticks and line.strip('`') == '' and len(line) >= len(fence):
                    fence = ''
                continue
            if ticks:
                fence = ticks.group(1)
                continue
            outside.append(line)
        said = '\n'.join(outside)
        self.assertEqual(fence, '', 'every block is closed')
        for word in ('not a heading', '@someone', '#12', 'e.test', '<img src=x>', 'loud', '@all', '# x', '](x)', '\u202e'):
            self.assertNotIn(word, said)
        self.assertIn('檔案：', said); self.assertIn('## not a heading', body, 'their words are all there, as text')
        self.assertEqual(server.issue_title('5ef859ec-0000', '1`x', '@a #1 `b` <i>'), '[回報] ＠a ＃1 ｀b｀ ＜i＞ · v1x 5ef859ec')

    def test_issue_687_bad_diagnostics_are_refused_before_github(self):
        for text in ('[]', '"x"', '3', json.dumps({'failures': {'failures': 'nope'}, 'voice': [], 'viewport': 'x'})):
            gh = CountingGitHub()
            reports = server.Reports(gh)
            if text.startswith('{'):
                # Nested parts of another kind are read as empty: the report is still filed, its text built.
                result = reports.file(RID, raw_bundle(text))
                self.assertFalse(result['reused']); self.assertEqual(gh.calls, ['find', 'store', 'issue'])
                self.assertIn('Failures kept: 0', gh.issues[0]['body'])
            else:
                with self.assertRaises(server.ReportError) as caught:
                    reports.file(RID, raw_bundle(text))
                self.assertEqual(caught.exception.status, 400)
                self.assertEqual(gh.calls, [], 'nothing reaches GitHub')
                self.assertEqual(reports.limits.day[1], 0, 'and nothing is counted')

    def test_issue_687_an_unreadable_issue_text_stores_nothing(self):
        gh = CountingGitHub()
        original = server.summary
        server.summary = lambda d: (_ for _ in ()).throw(TypeError('broken'))
        try:
            with self.assertRaises(server.ReportError) as caught:
                server.Reports(gh).file(RID, bundle())
        finally:
            server.summary = original
        self.assertEqual(caught.exception.status, 400); self.assertEqual(gh.calls, [])

    def test_issue_687_old_reports_still_file_and_a_failed_issue_can_be_sent_again(self):
        gh = CountingGitHub(fail_issue=True)
        reports = server.Reports(gh)
        with self.assertRaises(server.ReportError):
            reports.file(RID, bundle(diagnostics={'version': '0.12.0'}))
        result = reports.file(RID, bundle(diagnostics={'version': '0.12.0'}))
        self.assertFalse(result['reused']); self.assertEqual(len(gh.issues), 1)
        self.assertTrue(reports.file(RID, bundle())['reused'], 'the same report never makes two issues')


class HostLaunchAgentTests(unittest.TestCase):
    def test_enabled_by_default_without_credentials(self):
        import host
        import plistlib
        from pathlib import Path
        root = Path('/Users/owner/Yoga2')
        data = host.configuration(root, '/usr/local/bin/python3', '/opt/homebrew/bin:/usr/bin', '/tmp/host.log')
        self.assertTrue(data['RunAtLoad'])
        self.assertTrue(data['KeepAlive'])
        self.assertEqual(data['ProgramArguments'], ['/usr/local/bin/python3', str(root / 'report-server/host.py'), 'run'])
        self.assertEqual(data['EnvironmentVariables'], {'PATH': '/opt/homebrew/bin:/usr/bin'})
        self.assertEqual(plistlib.loads(plistlib.dumps(data)), data)

    def test_refuses_duplicate_manual_host(self):
        import host
        from unittest.mock import patch
        with patch.object(host, 'loaded', return_value=False), patch.object(host, 'port_in_use', return_value=True):
            with self.assertRaisesRegex(SystemExit, 'already in use'):
                host.install('gui/501', None, None)

    def test_waits_for_drive_then_executes_existing_tunnel(self):
        import host
        from unittest.mock import patch
        with patch.object(host, 'drive_folder', side_effect=[None, '/drive/yoga2']), patch.object(host.time, 'sleep') as sleep, patch.object(host.os, 'execv') as execute:
            host.run()
            sleep.assert_called_once_with(30)
            execute.assert_called_once_with(host.sys.executable, [host.sys.executable, str(host.ROOT / 'report-server/tunnel.py')])

    def test_install_bootstraps_enabled_agent_and_does_not_save_token(self):
        import host
        import tempfile
        import plistlib
        from pathlib import Path
        from unittest.mock import patch, call
        with tempfile.TemporaryDirectory() as folder:
            plist = Path(folder) / 'Agents' / 'host.plist'
            log = Path(folder) / 'Logs' / 'host.log'
            with patch.object(host, 'loaded', return_value=False), patch.object(host, 'port_in_use', return_value=False), \
                 patch.object(host.shutil, 'which', side_effect=lambda name: '/tools/' + name), \
                 patch.dict(os.environ, {'GITHUB_TOKEN': 'temporary-test-token'}), \
                 patch.object(host.subprocess, 'run') as process, patch.object(host, 'launchctl') as launch:
                process.return_value.returncode = 0
                host.install('gui/501', plist, log)
                self.assertNotIn('GITHUB_TOKEN', process.call_args.kwargs['env'])
                launch.assert_has_calls([call('enable', 'gui/501/' + host.LABEL), call('bootstrap', 'gui/501', str(plist))])
                self.assertNotIn(b'temporary-test-token', plist.read_bytes())
                self.assertTrue(plistlib.loads(plist.read_bytes())['RunAtLoad'])

    def test_already_loaded_does_not_start_another_agent(self):
        import host
        from unittest.mock import patch
        with patch.object(host, 'loaded', return_value=True), patch.object(host, 'launchctl') as launch:
            host.install('gui/501', None, None)
            launch.assert_not_called()


class AddressWriteTest(unittest.TestCase):
    """#1608: a write of the host's address that GitHub refused was one printed line; now /api/status says so."""
    def test_a_refused_write_shows_on_status(self):
        import tunnel
        class Refusing:
            def call(self, path, method='GET', body=None):
                raise server.ReportError(403, 'protected branch')
        server.ADDRESS.clear()
        tunnel.Addresses(Refusing()).set('ngrok', 'https://a')
        self.assertEqual(server.ADDRESS['written'], False)
        self.assertIn('protected branch', server.ADDRESS['error'])
        httpd = ThreadingHTTPServer(('127.0.0.1', 0), server.handler(None))
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        try:
            status = json.load(urllib.request.urlopen(f'http://127.0.0.1:{httpd.server_port}/api/status'))
        finally:
            httpd.shutdown()
        self.assertEqual(status['address']['written'], False)
        server.ADDRESS.clear()


class AddressAgainTest(unittest.TestCase):
    def test_issue_2430_an_address_not_written_is_written_later(self):
        import tunnel

        class Quick(tunnel.Addresses):
            WAITS = (.05,)
        tries, written = [], []

        def publish(_, urls):
            tries.append(list(urls))
            if len(tries) < 3:
                raise OSError('GitHub is away')
            written.append(list(urls))
        self.addCleanup(server.ADDRESS.clear)
        Quick(None, publish=publish).set('ngrok', 'https://a')
        self.assertEqual((len(tries), server.ADDRESS['written']), (1, False))
        for _ in range(200):
            if written:
                break
            time.sleep(.02)
        time.sleep(.2)
        self.assertEqual((written, len(tries), server.ADDRESS['written']), ([['https://a']], 3, True))
        self.assertEqual(tunnel.Addresses.WAITS, (60, 300, 900))


class OneLimiterTest(unittest.TestCase):
    """issue 1605: one hour/day limiter for reports, outfits, buildings and pets; the day cap holds past an hour."""

    def test_issue_1605_one_limiter_and_the_day_cap_holds(self):
        import limits, buildings as b, pets as p
        h, t = limits.HourDay(), 1_700_000_000 - 1_700_000_000 % 86400 + 3600
        self.assertEqual(h.take('a', 2, 3, t), 0)
        self.assertEqual(h.take('a', 2, 3, t + 1), 0)
        self.assertGreater(h.take('a', 2, 3, t + 2), 3000, 'two in the hour: wait for the first to age out')
        self.assertEqual(h.take('b', 2, 3, t + 3), 0)
        self.assertGreater(h.take('c', 2, 3, t + 7300), 0, 'the day cap counts every take today, not only the last hour')
        for mod in (server, b, p):
            src = open(mod.__file__).read()
            self.assertNotRegex(src, r'today = sum|self\.day\[1\] >=', mod.__name__ + ' counts the day itself again')

    def test_issue_1753_old_addresses_go_and_wrong_codes_use_the_one_limiter(self):
        import limits, buildings as b, tempfile, shutil
        h, t = limits.HourDay(), 1_700_000_000
        h.take('a', 5, 100, t); h.take('b', 5, 100, t + 10)
        h.take('c', 5, 100, t + 3605)
        self.assertEqual(sorted(h.by_ip), ['b', 'c'], 'an address not seen for an hour is forgotten')
        self.assertEqual(h.wait('c', 1, t + 3606), 3600, 'wait counts nothing and says how long')
        self.assertEqual(h.wait('c', 2, t + 3606), 0)
        keep = _temp_dir(self)
        made, clock = b.Buildings(keep, lambda *_: ''), [t]
        made.now = lambda: clock[0]
        self.assertIsInstance(made.wrong, limits.HourDay, 'wrong codes are counted by the one limiter')
        for _ in range(made.PAIR_WRONG):
            with self.assertRaises(b.BuildingError) as no:
                made.pair_take('000000', '1.2.3.4')
            self.assertEqual(no.exception.status, 404)
        with self.assertRaises(b.BuildingError) as many:
            made.pair_take('000000', '1.2.3.4')
        self.assertEqual(many.exception.status, 429)
        clock[0] = t + 3601
        with self.assertRaises(b.BuildingError) as again:
            made.pair_take('000000', '1.2.3.4')
        self.assertEqual(again.exception.status, 404, 'an hour later it may try again')
        self.assertEqual(list(made.wrong.by_ip), ['1.2.3.4'])
