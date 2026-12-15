"""python3 -m unittest report-server/test_server.py (npm run test:report-server)"""
import base64, io, json, os, sys, threading, unittest, urllib.request, zipfile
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


if __name__ == '__main__':
    unittest.main()


class TitleTest(unittest.TestCase):
    def test_issue_297_the_persons_line_is_the_title(self):
        rid = '5ef859ec-0000-4000-8000-000000000000'
        self.assertEqual(server.issue_title(rid, '0.16.25', '教練跑到\n畫面外面'), '[回報] 教練跑到 畫面外面 · v0.16.25 5ef859ec')
        self.assertEqual(server.issue_title(rid, '0.16.25', ''), '[回報] v0.16.25 5ef859ec')
        self.assertLessEqual(len(server.issue_title(rid, '0.16.25', '長' * 200)), 90)


class TunnelTest(unittest.TestCase):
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
        self.assertEqual(json.loads(base64.b64decode(blob['content'])), {'url': 'https://abc-def.trycloudflare.com', 'at': '2026-12-13T00:00:00Z'})
        self.assertEqual(next(b for p, m, b in calls if p == 'git/commits')['parents'], [])
        self.assertEqual(calls[-1], ('git/refs', 'POST', {'ref': 'refs/heads/report-url', 'sha': 'sha3'}))
