"""python3 -m unittest report-server/test_cloud_remote.py (npm run test:report-server): an AI in the cloud and the owner's phone (issue 2297)."""
import os
import base64, hashlib, http.client, json, os, shutil, stat, sys, tempfile, threading, time, unittest
from http.server import ThreadingHTTPServer
from urllib.parse import parse_qs, urlencode, urlsplit
sys.path.insert(0, os.path.dirname(__file__))
import cloud_remote, server  # noqa: E402
from cloud_remote import SETUP, CloudRemote, Socket, Store  # noqa: E402

BASE, HOST = 'https://yoga.example.dev', 'yoga.example.dev'
CLAUDE = 'https://claude.ai/api/mcp/auth_callback'
VERIFIER = 'v' * 50
CHALLENGE = base64.urlsafe_b64encode(hashlib.sha256(VERIFIER.encode()).digest()).rstrip(b'=').decode()


class Phone:
    """The app's end of the line."""

    def __init__(self, port, key):
        self.c = http.client.HTTPConnection('127.0.0.1', port, timeout=5)
        self.c.request('GET', '/api/remote/phone', headers={'Host': HOST, 'Upgrade': 'websocket', 'Connection': 'Upgrade', 'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==', 'Sec-WebSocket-Version': '13', 'Authorization': f'Bearer {key}'})
        self.sock = self.c.sock
        self.r = self.c.getresponse()
        self.status = self.r.status
        if self.status == 101:
            assert self.r.getheader('Sec-WebSocket-Accept') == 's3pPLMBiTxaQ9kYGzzhZRbK+xOo='  # RFC 6455, 1.3
            self.file = self.r.fp
            self.asked = []

    def send(self, value, parts=1):
        data = json.dumps(value).encode()
        size = -(-len(data) // parts)
        for i in range(parts):
            part, mask = data[i * size:(i + 1) * size], b'\x01\x02\x03\x04'
            n = len(part)
            head = bytes([(0x80 if i == parts - 1 else 0) | (0 if i else 1)]) + (bytes([0x80 | n]) if n < 126 else bytes([0x80 | 126]) + n.to_bytes(2, 'big') if n < 65536 else bytes([0x80 | 127]) + n.to_bytes(8, 'big'))
            self.sock.sendall(head + mask + bytes(b ^ mask[k % 4] for k, b in enumerate(part)))

    def receive(self):
        first, second = self.file.read(2)
        n = second & 127
        n = int.from_bytes(self.file.read(2), 'big') if n == 126 else int.from_bytes(self.file.read(8), 'big') if n == 127 else n
        data = self.file.read(n)
        if first & 15 == 8:
            raise ConnectionError('closed')
        return json.loads(data)

    def hears(self, what):
        while True:
            said = self.receive()  # the host asks what an AI will ask, in between
            if what in said:
                return said[what]

    def answering(self, how):
        def run():
            try:
                while True:
                    asked = self.receive()
                    if 'id' in asked:
                        self.asked.append(asked)
                        answer = how(asked)
                        if answer:
                            self.send({'id': asked['id'], **answer})
            except (ConnectionError, OSError, ValueError):
                pass
        threading.Thread(target=run, daemon=True).start()
        return self

    def close(self):
        self.sock.close()
        self.file.close()


class CloudRemoteTests(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.mkdtemp(prefix='yoga2-test-')
        self.addCleanup(shutil.rmtree, self.folder, True)
        self.time, self.store = time.time(), Store(self.folder)
        self.cloud = CloudRemote(BASE, self.store, now=lambda: self.time, answer=1, again=.02)
        self.store.turn(True)
        # The web page's way (issue 2784) is there and on in every test, as on the host: nothing of the phone's is changed by it.
        self.web_store = Store(self.folder, 'web-remote', cloud_remote.WebRemote.KEY_LASTS)
        self.web = self.cloud.web = cloud_remote.WebRemote(BASE, self.web_store, now=lambda: self.time, answer=1, again=.02)
        self.web_store.turn(True)
        self.server = server.Host(('127.0.0.1', 0), server.handler(None, cloud=self.cloud))
        self.port = self.server.server_address[1]
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.log, was = [], sys.stderr
        sys.stderr = type('Log', (), {'write': lambda _, text: self.log.append(text), 'flush': lambda _: None})()
        self.addCleanup(setattr, sys, 'stderr', was)

    def ask(self, method, path, body=None, headers=None, host=HOST):
        c = http.client.HTTPConnection('127.0.0.1', self.port, timeout=5)
        data = body if isinstance(body, str) or body is None else json.dumps(body)
        c.request(method, path, data, {'Host': host, **(headers or {})})
        r = c.getresponse()
        text = r.read().decode()
        c.close()
        return r.status, dict(r.getheaders()), text

    def phone(self):
        key = self.store.new_phone()
        p = Phone(self.port, key)
        self.assertEqual(p.status, 101)
        self.addCleanup(p.close)
        self.assertEqual(p.receive(), {'state': {'url': BASE + '/mcp', 'ais': []}}, 'the address for the AI comes from the host')
        return p, key

    def test_issue_2808_a_second_phone_with_the_same_key_ends_the_firsts_line_and_says_so(self):
        first, key = self.phone()
        second = Phone(self.port, key)
        self.addCleanup(second.close)
        self.assertEqual(first.hears('refused'), 'moved', 'else they take it from each other for ever')
        self.assertIn('state', second.receive())

    def test_issue_2408_somebody_elses_wrong_codes_do_not_shut_the_owner_out(self):
        code = self.store.pair_code(self.time)
        for n in range(30):
            self.assertIsNone(self.store.pair('WRONGCOD', self.time, f'10.0.0.{n // 5}'))
        for _ in range(5):
            self.store.pair('WRONGCOD', self.time, 'mine')
        self.assertIsNone(self.store.pair(code, self.time, 'mine'), 'five from one place, and that place is out')
        self.assertTrue(self.store.pair(code, self.time, 'the owner'))
        code = self.store.pair_code(self.time)
        for n in range(200):
            self.store.pair('WRONGCOD', self.time, f'p{n}')
        self.assertIsNone(self.store.pair(code, self.time, 'the owner'), 'two hundred from everywhere, and the code is dead')
        p, _ = self.phone()
        p.send({'do': 'code'})
        shown = next(said['code'] for said in iter(p.receive, None) if 'code' in said)
        for n in range(20):
            self.assertFalse(self.cloud.right_code('WRONGCOD', f'10.0.0.{n // 5}'))
        self.assertTrue(self.cloud.right_code(shown, 'the owner'))
        self.assertIsNot(self.cloud.pairs, self.cloud.logins)
        for _ in range(12):
            self.ask('POST', '/api/remote/pair', {'code': 'x'})
        self.assertEqual(self.ask('POST', '/api/remote/pair', {'code': 'x'})[0], 429)
        self.assertFalse(self.cloud.logins.wait('127.0.0.1', 1), 'pairing and logging in are counted apart')

    def away(self):
        for _ in range(100):
            if not self.cloud.phone:
                return
            time.sleep(.02)
        self.fail('still on the line')

    def query(self, **more):
        q = {'response_type': 'code', 'client_id': 'https://claude.ai/oauth/mcp-client', 'redirect_uri': CLAUDE, 'code_challenge': CHALLENGE, 'code_challenge_method': 'S256', 'state': 's&1', 'resource': BASE + '/mcp', 'scope': 'yoga offline_access', **more}
        return {k: v for k, v in q.items() if v is not None}

    def code(self, phone):
        phone.send({'do': 'code'})
        return phone.hears('code')

    def login(self, phone, **more):
        q = self.query(**more)
        status, headers, _ = self.ask('POST', '/oauth/authorize', urlencode({**q, 'code': self.code(phone)}))
        self.assertEqual(status, 302)
        back = parse_qs(urlsplit(headers['Location']).query)
        self.assertTrue(headers['Location'].startswith(q['redirect_uri'] + '?'))
        self.assertEqual((back['state'], back['iss']), (['s&1'], [BASE]))
        return back['code'][0]

    def tokens(self, **form):
        status, _, text = self.ask('POST', '/oauth/token', urlencode(form))
        return status, json.loads(text)

    def logged_in(self, phone):
        status, t = self.tokens(grant_type='authorization_code', code=self.login(phone), code_verifier=VERIFIER, client_id=self.query()['client_id'], redirect_uri=CLAUDE, resource=BASE + '/mcp')
        self.assertEqual(status, 200, t)
        return t

    def mcp(self, token, what='tools/call', number=1, **headers):
        return self.ask('POST', '/mcp', {'jsonrpc': '2.0', 'id': number, 'method': what, 'params': {'name': 'play'}}, {'Authorization': f'Bearer {token}', **headers})

    def test_off_nothing_is_there(self):
        self.store.turn(False)
        self.web_store.turn(False)
        for method, path in (('GET', '/.well-known/oauth-protected-resource'), ('GET', '/oauth/authorize'), ('POST', '/mcp'), ('POST', '/api/remote/pair'), ('GET', '/api/remote/phone')):
            self.assertEqual(self.ask(method, path)[0], 404, path)
        self.store.turn(True)
        self.assertEqual(self.ask('GET', '/.well-known/oauth-protected-resource', host='other.trycloudflare.com')[0], 404)

    def test_discovery(self):
        status, headers, _ = self.ask('POST', '/mcp', {})
        self.assertEqual(status, 401)
        self.assertIn(f'resource_metadata="{BASE}/.well-known/oauth-protected-resource/mcp"', headers['WWW-Authenticate'])
        found = json.loads(self.ask('GET', '/.well-known/oauth-protected-resource/mcp')[2])
        self.assertEqual((found['resource'], found['authorization_servers']), (BASE + '/mcp', [BASE]))
        auth = json.loads(self.ask('GET', '/.well-known/oauth-authorization-server')[2])
        self.assertEqual((auth['issuer'], auth['code_challenge_methods_supported'], auth['token_endpoint_auth_methods_supported']), (BASE, ['S256'], ['none']))
        self.assertTrue(auth['client_id_metadata_document_supported'] and auth['authorization_response_iss_parameter_supported'])
        self.assertIn('offline_access', auth['scopes_supported'])
        self.assertEqual(self.ask('GET', '/mcp')[0], 405)

    def test_pairing(self):
        code = self.store.pair_code()
        self.assertEqual(self.ask('POST', '/api/remote/pair', {'code': 'WRONG'})[0], 403)
        status, _, text = self.ask('POST', '/api/remote/pair', {'code': f'{code[:4].lower()}-{code[4:]}'})
        self.assertEqual(status, 200)
        key = json.loads(text)['key']
        self.assertEqual(self.ask('POST', '/api/remote/pair', {'code': code})[0], 403, 'once')
        self.assertEqual(Phone(self.port, key).status, 101)
        self.assertEqual(Phone(self.port, key + 'x').status, 401)
        code = self.store.pair_code()
        for _ in range(cloud_remote.TRIES):
            self.assertIsNone(self.store.pair('WRONGCOD'))
        self.assertIsNone(self.store.pair(code), 'too many tries')
        self.assertIsNone(self.store.pair(self.store.pair_code(), time.time() + cloud_remote.PAIR_LASTS + 1), 'too late')
        for name in os.listdir(self.folder):
            path = os.path.join(self.folder, name)
            self.assertEqual(stat.S_IMODE(os.stat(path).st_mode), 0o600, name)
            with open(path) as f:
                kept = f.read()
            self.assertNotIn(key, kept)
            self.assertNotIn(code, kept)

    def test_whole_way(self):
        phone, _ = self.phone()
        token = self.logged_in(phone)
        phone.answering(lambda asked: {'status': 200, 'type': 'application/json', 'body': json.dumps({'jsonrpc': '2.0', 'id': json.loads(asked['body'])['id'], 'result': {'said': '好' * 30000}})})
        status, _, text = self.mcp(token['access_token'], **{'Mcp-Name': 'play', 'MCP-Protocol-Version': '2025-11-25', 'X-Other': 'no', 'Cookie': 'no'})
        self.assertEqual((status, json.loads(text)['result']['said']), (200, '好' * 30000))
        asked = next(a for a in phone.asked if 'mcp-name' in a['headers'])
        self.assertEqual((asked['method'], asked['path'], asked['headers']['mcp-name']), ('POST', '/mcp', 'play'))
        self.assertEqual(set(asked['headers']) - {'mcp-name', 'mcp-protocol-version', 'content-type', 'accept'}, set(), 'never who is logged in')
        self.assertEqual(self.mcp('nobody')[0], 401)

    def test_login_code(self):
        phone, _ = self.phone()
        q = self.query()
        status, _, page = self.ask('GET', '/oauth/authorize?' + urlencode(q))
        self.assertEqual(status, 200)
        for words in ('所有資訊', '相機畫面', '你說的話', '配對碼', '隨時可以'):
            self.assertIn(words, page)
        self.assertNotIn('看不到相機', page, 'the AI does see it')
        first = self.code(phone)
        self.assertEqual(self.ask('POST', '/oauth/authorize', urlencode({**q, 'code': 'WRONGCOD'}))[0], 403)
        self.assertEqual(self.ask('POST', '/oauth/authorize', urlencode({**q, 'code': first.lower()}))[0], 302)
        self.assertEqual(self.ask('POST', '/oauth/authorize', urlencode({**q, 'code': first}))[0], 403, 'once')
        late = self.code(phone)
        self.time += cloud_remote.CODE_LASTS + 1
        self.assertFalse(self.cloud.right_code(late))
        tried = self.code(phone)
        for _ in range(cloud_remote.TRIES):
            self.assertFalse(self.cloud.right_code('WRONGCOD'))
        self.assertFalse(self.cloud.right_code(tried), 'too many tries')
        left = self.code(phone)
        phone.close()
        self.away()
        self.assertTrue(self.cloud.right_code(left), 'the browser on the same phone: the app is in the background')

    def test_where_a_login_leads(self):
        for more in ({'redirect_uri': 'https://evil.example/api/mcp/auth_callback'}, {'redirect_uri': CLAUDE + '/../x'}, {'redirect_uri': 'https://claude.ai.evil.example/api/mcp/auth_callback'}, {'redirect_uri': CLAUDE + '?x=1'},
                     {'client_id': 'https://evil.example/oauth/x'}, {'client_id': 'https://chatgpt.com/oauth/client.json'}, {'client_id': None}):
            status, headers, text = self.ask('GET', '/oauth/authorize?' + urlencode(self.query(**more)))
            self.assertEqual((status, headers.get('Location')), (400, None), more)
        for more, error in (({'code_challenge_method': 'plain'}, 'invalid_request'), ({'code_challenge': None}, 'invalid_request'), ({'resource': 'https://other.example/mcp'}, 'invalid_target'), ({'response_type': 'token'}, 'unsupported_response_type')):
            status, headers, _ = self.ask('GET', '/oauth/authorize?' + urlencode(self.query(**more)))
            self.assertEqual(status, 302)
            self.assertIn(f'error={error}', headers['Location'])
        status, headers, text = self.ask('GET', '/oauth/authorize?' + urlencode(self.query(state='"><script>x</script>')))
        self.assertNotIn('<script>', text)
        self.assertIn("frame-ancestors 'none'", headers['Content-Security-Policy'])

    def test_tokens(self):
        phone, _ = self.phone()
        good = dict(grant_type='authorization_code', code_verifier=VERIFIER, client_id=self.query()['client_id'], redirect_uri=CLAUDE)
        for wrong in ({'code_verifier': 'x' * 50}, {'client_id': 'yoga-claude'}, {'redirect_uri': 'https://claude.com/api/mcp/auth_callback'}):
            self.assertEqual(self.tokens(**{**good, 'code': self.login(phone), **wrong}), (400, {'error': 'invalid_grant'}))
        code = self.login(phone)
        first = self.tokens(**good, code=code)[1]
        self.assertEqual(first['scope'], 'yoga offline_access')
        for asked in ('yoga', None, 'all of it'):
            self.assertEqual(self.tokens(**good, code=self.login(phone, scope=asked))[1]['scope'], 'yoga', 'no more than was asked for')
        self.assertEqual(self.tokens(**good, code=code)[0], 400, 'once')
        late = self.login(phone)
        self.time += cloud_remote.GRANT_LASTS + 1
        self.assertEqual(self.tokens(**good, code=late)[0], 400)
        self.assertTrue(self.cloud.token('Bearer ' + first['access_token']))
        self.assertIsNone(self.cloud.token(first['access_token']))
        self.time += cloud_remote.ACCESS_LASTS
        self.assertIsNone(self.cloud.token('Bearer ' + first['access_token']), 'an hour')
        again = lambda t, client=good['client_id']: self.tokens(grant_type='refresh_token', refresh_token=t['refresh_token'], client_id=client)  # noqa: E731
        self.assertEqual(again(first, 'yoga-claude')[0], 400, 'another client')
        second = again(first)[1]
        self.assertTrue(self.cloud.token('Bearer ' + second['access_token']))
        self.assertEqual(again(first)[0], 200, 'its answer was lost on the way')
        self.time += cloud_remote.GRACE + 1
        now = self.logged_in(phone)
        newer = again(now)[1]
        self.time += cloud_remote.GRACE + 1
        self.assertEqual(again(now)[0], 400, 'an old one, later')
        self.assertIsNone(self.cloud.token('Bearer ' + newer['access_token']), 'and nobody stays in by it')
        with open(self.store.path) as f:
            kept = f.read()
        for t in (first, second, now, newer):
            self.assertNotIn(t['access_token'], kept)
            self.assertNotIn(t['refresh_token'], kept)

    def test_chatgpt_and_registering(self):
        phone, _ = self.phone()
        gpt = 'https://chatgpt.com/connector_platform_oauth_redirect'
        code = self.login(phone, client_id='https://chatgpt.com/oauth/client.json', redirect_uri=gpt)
        self.assertEqual(self.tokens(grant_type='authorization_code', code=code, code_verifier=VERIFIER, client_id='https://chatgpt.com/oauth/client.json', redirect_uri=gpt)[0], 200)
        phone.send({'do': 'state'})
        self.assertEqual(phone.hears('state')['ais'], ['ChatGPT'])
        for uris, client in (([CLAUDE], 'yoga-claude'), (['https://chatgpt.com/connector/oauth/abc-123'], 'yoga-chatgpt')):
            status, _, text = self.ask('POST', '/oauth/register', {'redirect_uris': uris})
            self.assertEqual((status, json.loads(text)['client_id']), (201, client))
        for uris in (['https://evil.example/cb'], [CLAUDE, 'https://evil.example/cb'], [], 'x', None):
            self.assertEqual(self.ask('POST', '/oauth/register', {'redirect_uris': uris})[0], 400)
        self.assertEqual(self.ask('POST', '/oauth/register', '[')[0], 400)

    def test_codex_loopback(self):
        phone, _ = self.phone()
        uri = 'http://127.0.0.1:52345/callback/abc_123-XYZ9'
        status, _, text = self.ask('POST', '/oauth/register', {'redirect_uris': [uri]})
        self.assertEqual(status, 201)
        client = json.loads(text)['client_id']
        auth = dict(client_id=client, redirect_uri=uri)
        status, headers, page = self.ask('GET', '/oauth/authorize?' + urlencode(self.query(**auth)))
        self.assertEqual(status, 200)
        self.assertIn('Codex', page)
        self.assertIn("form-action 'self' " + uri + ";", headers['Content-Security-Policy'])
        other = uri.replace('52345', '52346')
        for wrong in ({'client_id': 'yoga-claude'}, {'redirect_uri': CLAUDE}, {'redirect_uri': other},
                      {'redirect_uri': uri[:-1] + '0'}, {'client_id': None}):
            q = self.query(**{**auth, **wrong})
            status, headers, _ = self.ask('GET', '/oauth/authorize?' + urlencode(q))
            self.assertEqual((status, headers.get('Location')), (400, None))
        form = dict(grant_type='authorization_code', code_verifier=VERIFIER, **auth)
        for wrong in ({'redirect_uri': other}, {'code_verifier': 'x' * 50}):
            self.assertEqual(self.tokens(code=self.login(phone, **auth), **{**form, **wrong})[0], 400)
        code = self.login(phone, **auth)
        status, tokens = self.tokens(code=code, **form)
        self.assertEqual(status, 200)
        self.assertEqual(self.tokens(code=code, **form)[0], 400)
        self.assertEqual(self.tokens(grant_type='refresh_token', client_id=client, refresh_token=tokens['refresh_token'])[0], 200)
        phone.send({'do': 'state'})
        self.assertEqual(phone.hears('state')['ais'], ['Codex'])

    def test_codex_registers_only_one_loopback_callback(self):
        uri = 'http://127.0.0.1:65535/callback/abcdefgh1234'
        self.assertEqual(self.ask('POST', '/oauth/register', {'redirect_uris': [uri]})[0], 201)
        bare = uri.rsplit('/', 1)[0]  # codex mcp login --no-browser
        self.assertEqual(self.ask('POST', '/oauth/register', {'redirect_uris': [bare]})[0], 201)
        for bad in ('localhost', '127.0.0.2', '127.0.0.1.example.org', '127.0.0.1@evil.example', '192.168.0.1'):
            self.assertEqual(self.ask('POST', '/oauth/register', {'redirect_uris': [uri.replace('127.0.0.1', bad)]})[0], 400)
        for uris in ([uri, CLAUDE], [uri, uri], [bare + '/'], [bare + '/short'], [None], [uri + '?a=b'], [uri + '#x'], [uri + '/..'],
                     [uri.replace('65535', '0')], [uri.replace('65535', '65536')], [uri.replace('callback', 'elsewhere')]):
            self.assertEqual(self.ask('POST', '/oauth/register', {'redirect_uris': uris})[0], 400, uris)

    def test_phone_away(self):
        phone, key = self.phone()
        token = self.logged_in(phone)['access_token']
        phone.answering(lambda asked: {'status': 200, 'type': 'application/json', 'body': json.dumps({'jsonrpc': '2.0', 'id': json.loads(asked['body'])['id'], 'result': {'tools': ['walk']}})})
        self.assertEqual(json.loads(self.mcp(token, 'tools/list', 5)[2]), {'jsonrpc': '2.0', 'id': 5, 'result': {'tools': ['walk']}})
        newer = Phone(self.port, key)  # opened again: the older line goes, this one is the phone
        self.addCleanup(newer.close)
        newer.receive()
        newer.close()
        self.away()
        self.assertEqual(json.loads(self.mcp(token, 'tools/list', 6)[2]), {'jsonrpc': '2.0', 'id': 6, 'result': {'tools': ['walk']}}, 'its last words')
        away = json.loads(self.mcp(token)[2])
        self.assertTrue(away['result']['isError'])
        for what in ('initialize', 'server/discover'):
            self.assertEqual(json.loads(self.mcp(token, what, 9)[2])['id'], 9, 'asked of the phone before any AI did')
        self.assertEqual(self.mcp(token, 'ping')[0], 503)
        self.cloud.kept['initialize'] = json.dumps({'jsonrpc': '2.0', 'id': 0, 'result': {'protocolVersion': '2025-11-25', 'capabilities': {}}})
        for wants, given in (('2025-06-18', '2025-06-18'), ('1999-01-01', '2025-11-25')):
            said = self.ask('POST', '/mcp', {'jsonrpc': '2.0', 'id': 1, 'method': 'initialize', 'params': {'protocolVersion': wants}}, {'Authorization': f'Bearer {token}'})
            self.assertEqual(json.loads(said[2])['result']['protocolVersion'], given, 'the version is the AI\'s own')
        self.assertEqual(self.ask('POST', '/mcp', {'jsonrpc': '2.0', 'method': 'notifications/initialized'}, {'Authorization': f'Bearer {token}'})[0], 202)

    def test_the_list_is_the_new_app_s_after_an_update(self):
        """The person, 2026-12-26: the cloud's AI had 45 commands of an older app and no way to the cats; logging in again did not help while Yoga was not in front."""
        tools = lambda names: lambda asked: {'status': 200, 'type': 'application/json', 'body': json.dumps({'jsonrpc': '2.0', 'id': json.loads(asked['body'])['id'], 'result': {'tools': names}})}
        until = lambda true: next((True for _ in range(200) if true() or time.sleep(.01)), False)
        phone, key = self.phone()
        token = self.logged_in(phone)['access_token']
        phone.answering(tools(['walk']))
        self.assertTrue(until(lambda: '"walk"' in self.cloud.kept.get('tools/list', '')))
        phone.close(); self.away()
        newer = Phone(self.port, key)  # the app was updated; its page still loads at first
        self.addCleanup(newer.close)
        newer.receive()
        loads = [3]
        def answer(asked):
            loads[0] -= 1
            return {'status': 503, 'type': 'application/json', 'body': '{}'} if loads[0] >= 0 else tools(['walk', 'look_at_cat'])(asked)
        self.assertEqual(json.loads(self.cloud.kept['tools/list'])['result']['tools'], ['walk'], 'the last ones stay till the new are here')
        newer.answering(answer)
        self.assertTrue(until(lambda: all('look_at_cat' in self.cloud.kept.get(what, '') for what in SETUP)), 'asked again each time the phone comes')
        newer.close(); self.away()
        self.assertEqual(json.loads(self.mcp(token, 'tools/list', 7)[2])['result']['tools'], ['walk', 'look_at_cat'], 'the phone is away: the new app\'s, not the one before')

    def test_page_loading(self):
        """issue 2150: the app's page loads (another course): the AI is told to wait, in MCP's own words, and not a bare 503."""
        phone, _ = self.phone()
        token = self.logged_in(phone)['access_token']
        phone.answering(lambda asked: {'status': 503, 'type': 'application/json', 'body': '{"error":"the app is loading; ask again in a few seconds"}'})
        status, _, text = self.mcp(token, number=4)
        said = json.loads(text)
        self.assertEqual((status, said['id'], said['result']['isError']), (200, 4, True))
        self.assertIn('正在載入', said['result']['content'][0]['text'])
        self.assertNotIn('連不到', text)
        self.assertEqual((self.mcp(token, 'ping')[0], json.loads(self.mcp(token, 'ping', 7)[2])['id']), (503, 7))

    def test_owner_ends_it(self):
        phone, key = self.phone()
        token = self.logged_in(phone)['access_token']
        phone.send({'do': 'new-key'}, parts=2)
        said = {}
        while 'key' not in said:
            said = phone.receive()
        self.assertEqual(said['state']['ais'], [])
        self.assertEqual(self.mcp(token)[0], 401)
        self.assertEqual(Phone(self.port, key).status, 401)
        self.assertEqual(Phone(self.port, said['key']).status, 101)

    def test_bodies_and_the_log(self):
        phone, _ = self.phone()
        token = self.logged_in(phone)['access_token']
        self.assertEqual(self.ask('POST', '/mcp', 'x' * (cloud_remote.BODY + 1), {'Authorization': f'Bearer {token}'})[0], 413)
        q = urlencode(self.query(state='SECRETSTATE'))
        self.ask('GET', '/oauth/authorize?' + q)
        time.sleep(.05)
        log = ''.join(self.log)
        self.assertIn('/oauth/authorize', log)
        for secret in (token, 'SECRETSTATE', CHALLENGE, '?'):
            self.assertNotIn(secret, log)

    def test_issue_2658_asking_what_is_new_does_not_use_up_the_commands(self):
        now, taken = 1000.0, 0
        for second in range(0, 3600, 3):  # as remote-events.js says: every 3 seconds, three kinds, for an hour
            for _ in range(3):
                self.assertEqual(self.cloud.polled.take('ai', 4800, 60000, now + second), 0)
        for n in range(1200):
            taken += self.cloud.asked.take('ai', 1200, 10000, now + 3599) == 0
        self.assertEqual(taken, 1200, 'an hour of commands is still there')
        self.assertTrue(self.cloud.asked.take('ai', 1200, 10000, now + 3599), 'and its limit is as it was')
        src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cloud_remote.py'), encoding='utf-8').read()
        self.assertIn("self.polled.take(login['client'], 4800, 60000) if what == 'events/poll' else self.asked.take(login['client'], 1200, 10000)", src)

    def test_only_a_phone_calls(self):
        key = self.store.new_phone()
        self.assertEqual(self.ask('GET', '/api/remote/phone', headers={'Authorization': f'Bearer {key}'})[0], 400)
        self.assertEqual(self.ask('GET', '/api/remote/phone', headers={'Authorization': f'Bearer {key}', 'Upgrade': 'websocket', 'Sec-WebSocket-Key': 'x', 'Origin': 'https://a.example'})[0], 400)
        self.assertEqual(Socket.accept('dGhlIHNhbXBsZSBub25jZQ=='), 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=')


    @staticmethod
    def next(phone, what):
        while True:
            said = phone.receive()
            if what in said:
                return said


SITE = 'https://wangchengyeh.github.io'


class Page(Phone):
    """The web page's end: a browser says where it is from, and its key is the first thing on the line."""

    def __init__(self, port, first, origin=SITE, path='/api/remote/web'):
        self.c = http.client.HTTPConnection('127.0.0.1', port, timeout=5)
        self.c.request('GET', path, headers={'Host': HOST, 'Upgrade': 'websocket', 'Connection': 'Upgrade', 'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==', 'Sec-WebSocket-Version': '13', **({'Origin': origin} if origin else {})})
        self.sock = self.c.sock
        self.r = self.c.getresponse()
        self.status, self.asked = self.r.status, []
        if self.status == 101:
            self.file = self.r.fp
            if first is not None:
                self.send(first)


class WebRemoteTests(CloudRemoteTests):
    """The web page's way (issue 2784), beside the phone's."""

    def pair(self):
        status, headers, text = self.ask('POST', '/api/remote/web/pair', {'code': self.web_store.pair_code(self.time)}, {'Origin': SITE})
        self.assertEqual((status, headers.get('Access-Control-Allow-Origin')), (200, SITE))
        return json.loads(text)['key']

    def page(self, key=None):
        p = Page(self.port, {'key': key or self.pair()})
        self.assertEqual(p.status, 101)
        self.addCleanup(p.close)
        self.assertEqual(p.hears('state')['url'], BASE + '/web/mcp')
        return p

    def web_login(self, page, resource=BASE + '/web/mcp'):
        q = self.query(resource=resource)
        status, headers, _ = self.ask('POST', '/oauth/authorize', urlencode({**q, 'code': self.code(page)}))
        if status != 302:
            return None
        code = parse_qs(urlsplit(headers['Location']).query)['code'][0]
        return self.tokens(grant_type='authorization_code', code=code, code_verifier=VERIFIER, client_id=q['client_id'], redirect_uri=CLAUDE, resource=resource)[1]

    def web_mcp(self, token, path='/web/mcp'):
        return self.ask('POST', path, {'jsonrpc': '2.0', 'id': 1, 'method': 'tools/call', 'params': {'name': 'get_state'}}, {'Authorization': f'Bearer {token}'})

    def test_issue_2784_off_the_web_is_not_there_and_the_phone_is_as_before(self):
        self.web_store.turn(False)
        for method, path in (('GET', '/api/remote/web'), ('POST', '/api/remote/web/pair'), ('POST', '/web/mcp'), ('GET', '/.well-known/oauth-protected-resource/web/mcp')):
            self.assertEqual(self.ask(method, path, headers={'Origin': SITE})[0], 404, path)
        status, headers, _ = self.ask('GET', '/oauth/authorize?' + urlencode(self.query(resource=BASE + '/web/mcp')))
        self.assertIn('error=invalid_target', headers['Location'])

    def test_issue_2784_the_web_alone_with_the_phone_off(self):
        self.store.turn(False)
        self.assertEqual(self.ask('GET', '/.well-known/oauth-authorization-server')[0], 200)
        self.assertEqual(self.ask('GET', '/oauth/authorize?' + urlencode(self.query()))[0], 404, 'the phone is off')
        self.assertEqual(self.ask('POST', '/mcp')[0], 404)
        self.assertIn('access_token', self.web_login(self.page()))

    def test_issue_2784_only_our_own_page(self):
        code = self.web_store.pair_code(self.time)
        for origin in ('https://evil.example', 'http://wangchengyeh.github.io', 'https://wangchengyeh.github.io.evil.example', 'null', 'http://localhost:8080', None):
            sent = {'Origin': origin} if origin else {}
            self.assertEqual(self.ask('GET', '/api/remote/web', headers=sent)[0], 403, origin)
            self.assertEqual(self.ask('POST', '/api/remote/web/pair', {'code': code}, sent)[0], 403, origin)
            self.assertEqual(Page(self.port, None, origin).status, 403, origin)
        status, headers, text = self.ask('GET', '/api/remote/web', headers={'Origin': SITE})
        self.assertEqual((status, json.loads(text), headers['Access-Control-Allow-Origin']), (200, {'web': True}, SITE))
        self.assertTrue(self.web_store.pair(code, self.time), 'none of them used the code up')

    def test_issue_2784_the_line_opens_with_the_key_only(self):
        for first in ({'key': 'wrong'}, {}, {'do': 'code'}, {'key': None}, {'key': self.store.new_phone()}):
            p = Page(self.port, first)
            self.assertEqual(p.receive(), {'refused': 'key'}, first)
            with self.assertRaises((ConnectionError, ValueError)):
                p.receive()
            p.close()
        self.assertIsNone(self.web.phone)
        p = Page(self.port, {'key': 'x' * 2000})  # more than a key: hung up unread
        with self.assertRaises((ConnectionError, ValueError)):
            p.receive()
        p.close()
        key = self.pair()
        self.assertEqual(Phone(self.port, key).status, 401, 'the web page\'s key is not the phone\'s')
        self.assertEqual(self.page(key).status, 101)

    def test_issue_2784_who_says_nothing_does_not_fill_the_host(self):
        self.web.HELLO = 1
        silent = [Page(self.port, None) for _ in range(self.web.STRANGERS)]
        self.assertEqual({p.status for p in silent}, {101})
        self.assertEqual(Page(self.port, None).status, 503)
        time.sleep(1.4)
        self.assertEqual(self.web.strangers, [], 'given up after its seconds')
        self.page()

    def test_issue_2784_a_login_of_the_page_reaches_the_page_and_never_the_phone(self):
        phone, _ = self.phone()
        phone.answering(lambda asked: {'status': 200, 'type': 'application/json', 'body': '{"from":"phone"}'})
        page = self.page()
        web = self.web_login(page)
        page.answering(lambda asked: {'status': 200, 'type': 'application/json', 'body': '{"from":"page"}'})
        status, _, text = self.web_mcp(web['access_token'])
        self.assertEqual((status, text), (200, '{"from":"page"}'))
        self.assertEqual(self.web_mcp(web['access_token'], '/mcp')[0], 401)
        self.assertEqual(self.tokens(grant_type='refresh_token', refresh_token=web['refresh_token'], client_id=self.query()['client_id'], resource=BASE + '/mcp'), (400, {'error': 'invalid_grant'}))
        status, fresh = self.tokens(grant_type='refresh_token', refresh_token=web['refresh_token'], client_id=self.query()['client_id'])  # which it is for is not said: found by the token
        self.assertEqual(status, 200)
        self.assertEqual(self.web_mcp(fresh['access_token'])[2], '{"from":"page"}')
        self.assertEqual(self.store.read()['logins'], [])

    def test_issue_2784_a_code_of_one_does_not_open_the_other(self):
        page, (phone, _) = self.page(), self.phone()
        self.assertEqual(self.ask('POST', '/oauth/authorize', urlencode({**self.query(), 'code': self.code(page)}))[0], 403)
        self.assertEqual(self.ask('POST', '/oauth/authorize', urlencode({**self.query(resource=BASE + '/web/mcp'), 'code': self.code(phone)}))[0], 403)
        status, _, text = self.ask('GET', '/oauth/authorize?' + urlencode(self.query(resource=BASE + '/web/mcp')))
        self.assertIn('網頁版打開', text)
        self.assertNotIn('在手機的 App', text)

    def test_issue_2784_two_tabs_do_not_fight_and_a_new_pairing_ends_the_old(self):
        key = self.pair()
        first, second = self.page(key), self.page(key)
        self.assertEqual(first.hears('refused'), 'moved')
        self.pair()
        with self.assertRaises((ConnectionError, ValueError)):
            while True:
                second.receive()
        self.assertEqual(Page(self.port, {'key': key}).receive(), {'refused': 'key'})

    def test_issue_2784_a_key_unused_for_thirty_days_is_over(self):
        key, start = self.pair(), self.time
        self.time = start + 29 * 86400
        self.assertTrue(self.web_store.knows(key, self.time))
        self.time += 29 * 86400
        self.assertTrue(self.web_store.knows(key, self.time), 'used since')
        self.time += 31 * 86400
        self.assertEqual(Page(self.port, {'key': key}).receive(), {'refused': 'key'})

    def test_issue_2784_nothing_that_passes_is_kept_or_logged(self):
        code = self.web_store.pair_code(self.time)
        key = json.loads(self.ask('POST', '/api/remote/web/pair', {'code': code}, {'Origin': SITE})[2])['key']
        page = self.page(key)
        token = self.web_login(page)
        page.answering(lambda asked: {'status': 200, 'type': 'application/json', 'body': '{"said":"PRIVATEWORDS"}'})
        self.assertIn('PRIVATEWORDS', self.web_mcp(token['access_token'])[2])
        time.sleep(.05)
        kept = ''.join(self.log)
        self.assertIn('/web/mcp', kept)
        for name in os.listdir(self.folder):
            with open(os.path.join(self.folder, name)) as f:
                kept += f.read()
            self.assertEqual(stat.S_IMODE(os.stat(os.path.join(self.folder, name)).st_mode), 0o600)
        for secret in (key, code, token['access_token'], token['refresh_token'], 'PRIVATEWORDS'):
            self.assertNotIn(secret, kept)


for name in [n for n in dir(CloudRemoteTests) if n.startswith('test')]:
    setattr(WebRemoteTests, name, None)  # the phone's own tests: once is enough


if __name__ == '__main__':
    unittest.main()
