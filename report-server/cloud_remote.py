"""An AI in the cloud (Claude, ChatGPT, Codex) works the owner's own phone (docs/REMOTE.md).

The phone calls in and stays on the line (a WebSocket, /api/remote/phone); the AI asks over https (/mcp); this passes the one to the
other and knows nothing of what is asked: the commands, the guide and MCP's answers are the app's (src/flow/remote-http.js).

Who may come in:
  the phone   one, paired with a code made on this Mac:  python3 report-server/cloud_remote.py pair
  the AI      OAuth 2.1 with PKCE (S256), for published web callbacks or Codex on this computer; the owner says yes on the
              login page with a code that only the paired phone shows. There is no password.
Off until:                                                python3 report-server/cloud_remote.py on      (off: everybody is cut off)

The web page (issue 2784) has a way of its own beside the phone's, WebRemote below: its own switch, pairing, key, logins and address (/web/mcp), so neither
can reach the other:  python3 report-server/cloud_remote.py web-on | web-off | web-pair

Kept in ~/.yoga2/cloud-remote.json (the web page's: web-remote.json), for this user only (0600): the hashes of what was given out, never the thing itself. No code, key or
token is printed or logged, but the pairing code that `pair` is asked for. Standard library only.
"""
import base64
import hashlib
import hmac
import html
import json
import os
import re
import secrets
import struct
import sys
import tempfile
import threading
import time
from urllib.parse import parse_qs, quote, urlencode, urlsplit

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from limits import HourDay  # noqa: E402

HOME = os.path.expanduser('~/.yoga2')
LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'  # none that look alike
CODE = 8                      # letters of a code somebody types: 40 bits, for minutes, a few tries
CODE_LASTS, TRIES = 300, 5    # wrong ones from one place
TRIES_ALL = 200               # and from everywhere: one in five thousand million of 40 bits
PAIR_LASTS = 600
GRANT_LASTS = 60              # the code in the way back to the AI
ACCESS_LASTS, REFRESH_LASTS = 3600, 90 * 86400
GRACE = 60                    # a refresh whose answer was lost may be asked again
BODY, FRAME = 64 << 10, 4 << 20
ANSWER = 25                   # seconds the phone has
QUIET = 75                    # a phone that says nothing for so long is gone (it pings every 25 s)
TOGETHER = 8                  # questions at once

# Web clients use published callbacks. The host never fetches a caller-supplied URL.
# https://claude.com/docs/connectors/building/authentication  https://developers.openai.com/apps-sdk/build/auth
CLIENTS = {
    'Claude': (re.compile(r'https://claude\.(ai|com)/[\w./-]+'), re.compile(r'https://claude\.(ai|com)/api/mcp/auth_callback')),
    'ChatGPT': (re.compile(r'https://chatgpt\.com/oauth/[\w./-]+'), re.compile(r'https://chatgpt\.com/(connector_platform_oauth_redirect|connector/oauth/[\w-]{1,128})')),
}
REGISTERED = {'yoga-claude': 'Claude', 'yoga-chatgpt': 'ChatGPT'}  # for a client that registers (RFC 7591): always the same, nothing is kept
SCOPES = ['yoga', 'offline_access']
# What an AI asks as it is set up, in MCP's older way and its newer one.
NEWER, OLDER = '2026-07-28', ('2025-11-25', '2025-06-18', '2025-03-26')  # src/flow/remote-http.js MCP_NOW, MCP_BEFORE
META = {'_meta': {'io.modelcontextprotocol/protocolVersion': NEWER, 'io.modelcontextprotocol/clientCapabilities': {}}}
SETUP = {'initialize': ({}, {'protocolVersion': '2025-11-25', 'capabilities': {}, 'clientInfo': {'name': 'host', 'version': '1'}}),
         'tools/list': ({'mcp-protocol-version': '2025-11-25'}, {}),
         'server/discover': ({'mcp-protocol-version': NEWER, 'mcp-method': 'server/discover'}, META)}


def digest(secret):
    return hashlib.sha256(secret.encode()).hexdigest()


def same(secret, kept):
    return bool(secret) and bool(kept) and hmac.compare_digest(digest(secret), kept)


def new_code():
    return ''.join(secrets.choice(LETTERS) for _ in range(CODE))


def typed(code):
    """A code as somebody types it: small letters, a dash or a space in the middle."""
    return re.sub(r'[\s-]', '', str(code or '')).upper()


def codex_client(uri):
    """Codex registers one loopback listener per login (RFC 8252 section 7.3).
    Bind its public client ID to the exact port and callback path without keeping a registry.
    The ID does not authenticate the local program. Consent and PKCE are still required.
    """
    # Interactive login adds a random segment. --no-browser uses the bare path.
    match = re.fullmatch(r'http://127\.0\.0\.1:([1-9][0-9]{0,4})/callback(?:/[A-Za-z0-9_-]{12})?', uri)
    if match and int(match[1]) <= 65535:
        return 'yoga-codex-' + digest(uri)
    return None


def client_of(client_id):
    name = REGISTERED.get(client_id)
    return name or next((n for n, (ids, _) in CLIENTS.items() if ids.fullmatch(client_id or '')), None)


def spent(waiting, place):
    """No more tries at this code from this place. Each place has its own (issue 2408): somebody else's wrong ones do not shut the owner out."""
    return waiting['tries'] >= TRIES_ALL or waiting.get('from', {}).get(digest(place), 0) >= TRIES


def wrong(waiting, place):
    where = waiting.get('from', {})
    return {**waiting, 'tries': waiting['tries'] + 1, 'from': {**where, digest(place): where.get(digest(place), 0) + 1}}


class Store:
    """What is kept between two starts. Two programs write it (the host, and the command line on the same Mac): each change reads it first."""

    def __init__(self, folder=HOME, name='cloud-remote', lasts=None):
        """lasts: a key not used for so many seconds is no good any more (None: it has no end)."""
        self.folder, self.path, self.lasts = folder, os.path.join(folder, f'{name}.json'), lasts
        self.switch, self.pairing = os.path.join(folder, f'{name}.on'), os.path.join(folder, f'{name}-pair.json')
        self.lock = threading.RLock()

    @property
    def on(self):
        return os.path.exists(self.switch)

    def turn(self, on):
        if on:
            self._write(self.switch, {'on': True})
        elif self.on:
            os.remove(self.switch)

    def _write(self, path, value):
        os.makedirs(self.folder, mode=0o700, exist_ok=True)
        fd, temp = tempfile.mkstemp(dir=self.folder, prefix='.cloud-')  # 0600 from its birth
        with os.fdopen(fd, 'w') as f:
            json.dump(value, f)
        os.replace(temp, path)

    @staticmethod
    def _read(path):
        try:
            with open(path) as f:
                value = json.load(f)
            return value if isinstance(value, dict) else {}
        except (OSError, ValueError):
            return {}

    def read(self):
        return {'phone': None, 'logins': [], **self._read(self.path)}

    def change(self, how):
        with self.lock:
            value = self.read()
            result = how(value)
            now = time.time()
            value['logins'] = [g for g in value['logins'] if g['until'] > now]
            self._write(self.path, value)
            return result

    def pair_code(self, now=None):
        code = new_code()
        self._write(self.pairing, {'code': digest(code), 'until': (now or time.time()) + PAIR_LASTS, 'tries': 0})
        return code

    def pair(self, code, now=None, place=''):
        """The phone's own key for a right code, once; None for a wrong or an old one."""
        with self.lock:
            waiting = self._read(self.pairing)
            if not waiting or waiting['until'] < (now or time.time()) or spent(waiting, place):
                return None
            if not same(typed(code), waiting['code']):
                self._write(self.pairing, wrong(waiting, place))
                return None
            os.remove(self.pairing)
            return self.new_phone()

    def new_phone(self):
        """Another key for the phone; whoever was logged in is out, and so is the phone paired before."""
        key = secrets.token_urlsafe(32)

        def how(value):
            value.update(phone=digest(key), logins=[], **({'used': time.time()} if self.lasts else {}))
        self.change(how)
        return key

    def knows(self, key, now=None):
        """Is this the paired one's key? With an end to it (lasts), each use puts the end off."""
        value, now = self.read(), now or time.time()
        if not isinstance(key, str) or not same(key, value['phone']) or (self.lasts and value.get('used', 0) + self.lasts < now):
            return False
        if self.lasts:
            self.change(lambda kept: kept.update(used=now) if same(key, kept['phone']) else None)
        return True


class Socket:
    """One WebSocket, the server's end (RFC 6455): whole text messages, one writer at a time."""
    GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'

    def __init__(self, connection, reader, most=FRAME):
        self.connection, self.reader, self.lock, self.closed, self.most = connection, reader, threading.Lock(), False, most

    @classmethod
    def accept(cls, key):
        return base64.b64encode(hashlib.sha1((key + cls.GUID).encode()).digest()).decode()

    def _send(self, kind, data):
        size = len(data)
        head = bytes([0x80 | kind]) + (bytes([size]) if size < 126 else struct.pack('!BH', 126, size) if size < 65536 else struct.pack('!BQ', 127, size))
        with self.lock:
            self.connection.sendall(head + data)

    def send(self, value):
        self._send(1, json.dumps(value, ensure_ascii=False).encode())

    def close(self):
        if not self.closed:
            self.closed = True
            try:
                self._send(8, struct.pack('!H', 1000))
            except OSError:
                pass
            try:
                self.connection.shutdown(2)
            except OSError:
                pass

    def _exactly(self, n):
        data = self.reader.read(n)
        if len(data) != n:
            raise ConnectionError('gone')
        return data

    def receive(self):
        """The next whole text message as JSON ({}: a ping); ConnectionError when the other end is gone or breaks the rules."""
        whole = b''
        while True:
            first, second = self._exactly(2)
            kind, size = first & 15, second & 127
            if size == 126:
                size, = struct.unpack('!H', self._exactly(2))
            elif size == 127:
                size, = struct.unpack('!Q', self._exactly(8))
            if not second & 128 or first & 0x70 or len(whole) + size > self.most:
                raise ConnectionError('bad frame')
            mask, data = self._exactly(4), self._exactly(size)
            data = (int.from_bytes(data, 'big') ^ int.from_bytes((mask * (size // 4 + 1))[:size], 'big')).to_bytes(size, 'big') if size else b''
            if kind == 8:
                raise ConnectionError('closed')
            if kind == 9:
                self._send(10, data)
                if not whole:
                    return {}  # still there, and nothing said: whoever waits may look whether this is still on
            elif kind in (0, 1):
                whole += data
                if first & 128:
                    try:
                        value = json.loads(whole)
                    except ValueError as error:
                        raise ConnectionError('not JSON') from error
                    if not isinstance(value, dict):
                        raise ConnectionError('not an object')
                    return value
            elif kind != 10:
                raise ConnectionError('bad kind')


class CloudRemote:
    PATH, NAME = '/mcp', 'Yoga 3D City'
    AWAY = '手機現在連不到。請使用者在 iPhone 打開 Yoga 3D City，留在畫面上，再試一次。'
    WHERE = '''<p>在手機的 App 打開 ⋯ →「語音與 AI」→「AI 模式」，選「讓 Claude 或 ChatGPT 操作（MCP）」，再打開「讓雲端的 AI 操作」，按「登入碼」，把看到的字輸入這裡。</p>
<p><b>看不到「登入碼」按鈕？</b>App 還沒配對。先輸入 Mac 產生的配對碼（只要一次），按鈕就會出現。</p>'''

    def __init__(self, base, store=None, now=time.time, answer=ANSWER, again=3, web=None):
        """base: the one public address this is for, https://… without a slash at the end. web: the web page's way (WebRemote), or None."""
        self.base, self.host, self.resource, self.web = base.rstrip('/'), urlsplit(base).netloc.lower(), base.rstrip('/') + self.PATH, web
        self.store, self.now, self.answer = store or Store(), now, answer
        self.lock, self.phone, self.waiting = threading.Lock(), None, {}
        self.login, self.grants = None, {}   # the code the phone shows now; the codes on their way back to an AI
        self.kept, self.again = {}, again    # the phone's last answers to what an AI asks as it is set up; seconds till a page that still loads is asked again
        self.pairs, self.logins, self.asked, self.polled = HourDay(), HourDay(), HourDay(), HourDay()

    # ---- the phone ----

    def phone_in(self, socket):
        with self.lock:
            before, self.phone = self.phone, socket
        if before:
            before.close()

    def phone_out(self, socket):
        with self.lock:
            if self.phone is socket:
                self.phone = None  # the code it shows stays good for its minutes: whoever logs in on the same phone has left the app for the browser
                left, self.waiting = self.waiting, {}
            else:
                left = {}
        for question in left.values():
            question['done'].set()

    def serve_phone(self, socket):
        """The phone's line, till it is hung up. What it says: an answer { id, status, type, body, headers }, or a wish of its owner's { do }."""
        self.phone_in(socket)
        try:
            socket.send({'state': self.state()})
            threading.Thread(target=self.learn, args=(socket,), daemon=True).start()
            while self.store.on:
                said = socket.receive()
                if 'id' in said:
                    with self.lock:
                        question = self.waiting.pop(said['id'], None) if self.phone is socket else None
                    if question:
                        question['answer'] = said
                        question['done'].set()
                elif said.get('do') == 'code':
                    code = new_code()
                    with self.lock:
                        self.login = {'code': digest(code), 'until': self.now() + CODE_LASTS, 'tries': 0}
                    socket.send({'code': code, 'lasts': CODE_LASTS})
                elif said.get('do') == 'new-key':
                    key = self.store.new_phone()
                    with self.lock:
                        self.login, self.grants, self.kept = None, {}, {}
                    socket.send({'key': key, 'state': self.state()})
                    threading.Thread(target=self.learn, args=(socket,), daemon=True).start()
                elif said.get('do') == 'state':
                    socket.send({'state': self.state()})
        except (ConnectionError, OSError, KeyError, TypeError):
            pass
        finally:
            self.phone_out(socket)
            socket.close()

    def learn(self, socket):
        """What an AI asks as it is set up, asked of the phone each time it is there: an AI may log in while the phone is away, and the app may be a
        newer one than last time (an iPhone with 65 commands was still told of as the one with 45). The answer before stays till the new one is
        here. Not known yet (the app's page still loads): again in a few seconds, as long as this is the phone's line."""
        left = list(SETUP)
        for _ in range(100):
            for what in list(left):
                if self.phone is not socket:
                    return
                headers, params = SETUP[what]
                answer = self.ask({'method': 'POST', 'path': '/mcp', 'headers': headers, 'body': json.dumps({'jsonrpc': '2.0', 'id': 0, 'method': what, 'params': params})})
                if answer and answer.get('status') == 200 and isinstance(answer.get('body'), str):
                    self.kept[what] = answer['body']
                    left.remove(what)
                else:
                    break
            if not left:
                return
            time.sleep(self.again)

    def state(self):
        return {'url': self.resource, 'ais': sorted({g['name'] for g in self.store.read()['logins'] if g['until'] > self.now()})}

    def ask(self, request):
        """The phone's answer, or None: it is not on the line, or took too long."""
        question, number = {'done': threading.Event(), 'answer': None}, secrets.token_hex(8)
        with self.lock:
            socket = self.phone
            if not socket or len(self.waiting) >= TOGETHER:
                return None
            self.waiting[number] = question
        try:
            socket.send({'id': number, **request})
            question['done'].wait(self.answer)
        except OSError:
            pass
        with self.lock:
            self.waiting.pop(number, None)
        return question['answer']

    # ---- who the AI is ----

    def token(self, bearer):
        kind, _, secret = (bearer or '').partition(' ')
        if kind.lower() != 'bearer' or not secret.strip():
            return None
        return next((g for g in self.store.read()['logins'] if same(secret.strip(), g['access']) and g['access_until'] > self.now()), None)

    def right_code(self, code, place=''):
        """True once for the code the phone shows."""
        with self.lock:
            login = self.login
            if not login or login['until'] < self.now() or spent(login, place):
                return False
            if not same(typed(code), login['code']):
                self.login = wrong(login, place)
                return False
            self.login = None
            return True

    def request_wrong(self, q):
        """What is wrong with a login somebody was sent to: (who, words). Where it leads back to is looked at first: a wrong one is never led to."""
        client, uri = q.get('client_id'), q.get('redirect_uri', '')
        name = client_of(client)
        if client and client == codex_client(uri):
            name = 'Codex'
        elif not name or not CLIENTS[name][1].fullmatch(uri):
            return None, '登入要求的用戶端或回傳網址不符合規定。'
        if q.get('response_type') != 'code':
            return name, 'unsupported_response_type'
        if q.get('code_challenge_method') != 'S256' or not re.fullmatch(r'[\w-]{43}', q.get('code_challenge', '')):
            return name, 'invalid_request'
        if q.get('resource', self.resource).rstrip('/') != self.resource:
            return name, 'invalid_target'
        return name, None

    def back(self, q, **more):
        """The way back to the AI, with who this is (RFC 9207)."""
        uri = q['redirect_uri']
        return uri + ('&' if '?' in uri else '?') + urlencode({**more, **({'state': q['state']} if q.get('state') else {}), 'iss': self.base})

    def grant(self, name, q):
        code = secrets.token_urlsafe(32)
        with self.lock:
            now = self.now()
            self.grants = {k: g for k, g in self.grants.items() if g['until'] > now}
            self.grants[digest(code)] = {'name': name, 'client': q['client_id'], 'uri': q['redirect_uri'], 'challenge': q['code_challenge'], 'scope': ' '.join(s for s in SCOPES if s in q.get('scope', '').split()) or SCOPES[0], 'until': now + GRANT_LASTS}
        return code

    def tokens(self, form):
        """(status, answer) of the token endpoint."""
        no = lambda error: (400, {'error': error})  # noqa: E731
        if form.get('resource', self.resource).rstrip('/') != self.resource:
            return no('invalid_target')
        access, refresh, now = secrets.token_urlsafe(32), secrets.token_urlsafe(32), self.now()
        fresh = {'access': digest(access), 'access_until': now + ACCESS_LASTS, 'refresh': digest(refresh), 'until': now + REFRESH_LASTS}
        # The scope is what was asked for: the official MCP client refuses a token that has more.
        good = lambda scope: (200, {'access_token': access, 'token_type': 'Bearer', 'expires_in': ACCESS_LASTS, 'refresh_token': refresh, 'scope': scope})  # noqa: E731
        if form.get('grant_type') == 'authorization_code':
            with self.lock:
                grant = self.grants.pop(digest(form.get('code', '')), None)  # once, right or wrong
            proof = base64.urlsafe_b64encode(hashlib.sha256(form.get('code_verifier', '').encode()).digest()).rstrip(b'=').decode()
            if not grant or grant['until'] < now or grant['client'] != form.get('client_id') or grant['uri'] != form.get('redirect_uri') or not hmac.compare_digest(proof, grant['challenge']):
                return no('invalid_grant')
            self.store.change(lambda value: value['logins'].append({'name': grant['name'], 'client': grant['client'], 'scope': grant['scope'], **fresh}))
            return good(grant['scope'])
        if form.get('grant_type') == 'refresh_token':
            def renew(value):
                for login in value['logins']:
                    if login['client'] != form.get('client_id') or login['until'] <= now:
                        continue
                    if same(form.get('refresh_token'), login['refresh']) or (same(form.get('refresh_token'), login.get('before')) and now - login.get('at', 0) < GRACE):
                        login.update(before=login['refresh'], at=now, **fresh)
                        return login['scope']
                    if same(form.get('refresh_token'), login.get('before')):  # an old one again: somebody has a copy, so nobody stays in by it
                        login['until'] = 0
                return None
            scope = self.store.change(renew)
            return good(scope) if scope else no('invalid_grant')
        return no('unsupported_grant_type')

    # ---- what is asked over https ----

    def metadata(self, path):
        if path in ('/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource' + self.PATH):
            return {'resource': self.resource, 'authorization_servers': [self.base], 'scopes_supported': ['yoga'], 'bearer_methods_supported': ['header'], 'resource_name': self.NAME}
        if path in ('/.well-known/oauth-authorization-server', '/.well-known/openid-configuration'):
            return {'issuer': self.base, 'authorization_endpoint': f'{self.base}/oauth/authorize', 'token_endpoint': f'{self.base}/oauth/token', 'registration_endpoint': f'{self.base}/oauth/register',
                    'response_types_supported': ['code'], 'grant_types_supported': ['authorization_code', 'refresh_token'], 'code_challenge_methods_supported': ['S256'],
                    'token_endpoint_auth_methods_supported': ['none'], 'client_id_metadata_document_supported': True, 'authorization_response_iss_parameter_supported': True, 'scopes_supported': SCOPES}
        return None

    ROUTES = re.compile(r'/mcp|/oauth/(authorize|token|register)|/\.well-known/(oauth-protected-resource(/mcp)?|oauth-authorization-server|openid-configuration)|/api/remote/(phone|pair)')

    LOGIN = re.compile(r'/oauth/(authorize|token|register)|/\.well-known/(oauth-authorization-server|openid-configuration)')  # one door for the phone's and the web page's

    def side(self, asked):
        """Whose login this is, the phone's or the web page's: by the address it is for (RFC 8707), or, not said, by what it brings. None: that one is off."""
        web = self.web if self.web and self.web.store.on else None
        if web and (asked['resource'].rstrip('/') == web.resource if 'resource' in asked else web.holds(asked)):
            return web
        return self if self.store.on else None

    def holds(self, form):
        """This way gave out the code or the refresh token in the form."""
        refresh = form.get('refresh_token')
        return digest(form.get('code', '')) in self.grants or any(same(refresh, g.get(which)) for g in self.store.read()['logins'] for which in ('refresh', 'before'))

    def handles(self, http):
        """Takes the request when it is one of these, on the one public address, and this is on. http: the server's handler."""
        path = http.path.split('?')[0]
        if self.web and self.web.handles(http):
            return True
        if not self.ROUTES.fullmatch(path) or (http.headers.get('Host') or '').lower() != self.host:
            return False
        if not self.store.on and not (self.web and self.web.store.on and self.LOGIN.fullmatch(path)):
            return False
        http.requestline = f'{http.command} {path}'  # the log has where, never what came with it
        try:
            self.route(http, path)
        except (BrokenPipeError, ConnectionResetError):
            pass
        return True

    def send(self, http, status, body, kind='application/json; charset=utf-8', headers=()):
        data = body if isinstance(body, bytes) else body.encode() if isinstance(body, str) else json.dumps(body, ensure_ascii=False).encode()
        http.send_response(status)
        for name, value in (('Content-Type', kind), ('Content-Length', str(len(data))), ('Cache-Control', 'no-store'), ('X-Content-Type-Options', 'nosniff'), ('Referrer-Policy', 'no-referrer'), *headers):
            http.send_header(name, value)
        http.end_headers()
        if http.command != 'HEAD':
            http.wfile.write(data)

    def body(self, http):
        """The request's body, or None after an answer that says why not."""
        try:
            length = int(http.headers.get('Content-Length') or 0)
        except ValueError:
            length = -1
        if not 0 <= length <= BODY:
            http.close_connection = True
            self.send(http, 413 if length > 0 else 400, {'error': 'invalid_request'})
            return None
        return http.rfile.read(length).decode('utf-8', 'replace')

    def route(self, http, path):
        method = http.command
        if path.startswith('/.well-known/'):
            return self.send(http, 200, self.metadata(path)) if method == 'GET' else self.send(http, 405, {'error': 'GET'}, headers=[('Allow', 'GET')])
        if path == '/api/remote/phone':
            return self.phone_line(http)
        if path == '/oauth/authorize' and method == 'GET':
            q = {k: v[0] for k, v in parse_qs(urlsplit(http.path).query).items()}
            side = self.side(q)
            return side.login_page(http, q) if side else self.send(http, 404, {'error': 'not found'})
        if method == 'POST':
            text = self.body(http)
            if text is None:
                return None
            if path in ('/oauth/authorize', '/oauth/token'):
                side = self.side({k: v[0] for k, v in parse_qs(text).items()})
                if not side:
                    return self.send(http, 404, {'error': 'not found'})
                return side.login_done(http, text) if path == '/oauth/authorize' else side.token_asked(http, text)
            return {'/mcp': self.mcp, '/oauth/register': self.register, '/api/remote/pair': self.pair}[path](http, text)
        return self.send(http, 405, {'error': 'POST'}, headers=[('Allow', 'POST')])

    def where_from(self, http):
        from server import client_ip
        return client_ip(http.headers, http.client_address[0])

    def pair(self, http, text):
        place = self.where_from(http)
        if self.pairs.take(place, 10, 2000):
            return self.send(http, 429, {'error': 'too many'})
        try:
            code = json.loads(text).get('code')
        except (ValueError, AttributeError):
            code = None
        key = self.store.pair(code, self.now(), place)
        with self.lock:
            line = self.phone if key else None
        if line:
            line.close()  # the phone paired before
        return self.send(http, 200, {'key': key}) if key else self.send(http, 403, {'error': 'wrong code'})

    def phone_line(self, http):
        key = http.headers.get('Sec-WebSocket-Key')
        if (http.headers.get('Upgrade') or '').lower() != 'websocket' or not key or http.command != 'GET' or http.headers.get('Origin'):
            return self.send(http, 400, {'error': 'a phone calls here'})
        kind, _, secret = (http.headers.get('Authorization') or '').partition(' ')
        if kind.lower() != 'bearer' or not same(secret.strip(), self.store.read()['phone']):
            return self.send(http, 401, {'error': 'not paired'})
        self.upgrade(http, key)
        return self.stay(http, Socket(http.connection, http.rfile))

    @staticmethod
    def upgrade(http, key):
        http.log_request(101)
        http.connection.sendall(('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
                                 f'Sec-WebSocket-Accept: {Socket.accept(key.strip())}\r\n\r\n').encode())
        http.close_connection = True

    def stay(self, http, socket):
        http.connection.settimeout(QUIET)
        getattr(http.server, 'stays', lambda _: None)(http.connection)  # for as long as the app is open
        return self.serve_phone(socket)

    def register(self, http, text):
        try:
            asked = json.loads(text)
            uris = asked.get('redirect_uris')
        except (ValueError, AttributeError):
            uris = None
        if not isinstance(uris, list) or not uris or not all(isinstance(u, str) for u in uris):
            return self.send(http, 400, {'error': 'invalid_redirect_uri'})
        client = codex_client(uris[0]) if len(uris) == 1 else None
        if client:
            name = 'Codex'
        else:
            name = next((n for n, (_, back) in CLIENTS.items() if all(back.fullmatch(u) for u in uris)), None)
            if not name:
                return self.send(http, 400, {'error': 'invalid_redirect_uri'})
            client = next(i for i, n in REGISTERED.items() if n == name)
        return self.send(http, 201, {'client_id': client, 'client_name': name, 'redirect_uris': uris, 'token_endpoint_auth_method': 'none', 'grant_types': ['authorization_code', 'refresh_token'], 'response_types': ['code']})

    def token_asked(self, http, text):
        status, answer = self.tokens({k: v[0] for k, v in parse_qs(text).items()})
        return self.send(http, status, answer)

    PAGE = '''<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>登入 Yoga 3D City</title>
<style>body{{font:17px/1.7 -apple-system,"PingFang TC","Noto Sans TC",sans-serif;max-width:26rem;margin:8vh auto;padding:0 1.2rem;color:#24302c;background:#f6f8f4}}h1{{font-size:1.4rem}}input,button{{font:inherit;box-sizing:border-box;width:100%;padding:.8rem;border-radius:12px;border:1px solid #b9c8bd}}input[name=code]{{font-size:1.5rem;letter-spacing:.2em;text-align:center;text-transform:uppercase}}button{{margin-top:1rem;background:#1f5c47;color:#fff;border:0}}.wrong{{color:#a12c2c}}</style>
<h1>{title}</h1>{body}</html>'''

    def page(self, http, status, title, body, callback=None):
        destinations = callback or 'https://claude.ai https://claude.com https://chatgpt.com'
        self.send(http, status, self.PAGE.format(title=html.escape(title), body=body), 'text/html; charset=utf-8',
                  [('Content-Security-Policy', f"default-src 'none'; style-src 'unsafe-inline'; form-action 'self' {destinations}; frame-ancestors 'none'; base-uri 'none'"), ('X-Frame-Options', 'DENY')])

    def login_page(self, http, q, wrong=''):
        name, error = self.request_wrong(q)
        if not name:
            return self.page(http, 400, '不能登入', f'<p>{html.escape(error)}</p>')
        if error:
            return self.lead(http, self.back(q, error=error))
        keep = ''.join(f'<input type="hidden" name="{k}" value="{html.escape(q[k], quote=True)}">' for k in ('client_id', 'redirect_uri', 'response_type', 'code_challenge', 'code_challenge_method', 'state', 'resource', 'scope') if k in q)
        callback = q['redirect_uri'] if name == 'Codex' else None
        notice = '<p><b>請確認你剛在這台電腦啟動 Codex 登入。</b>登入結果會交給這台電腦上的程式，主機無法驗證它的身分。若是別人傳來的連結，請關閉此頁。</p>' if callback else ''
        return self.page(http, 403 if wrong else 200, f'讓 {name} 操作你的 Yoga 3D City？', f'''{notice}<p>同意後，{name} 可以操作這個 App，也拿得到<b>這個 App 的所有資訊</b>：相機畫面（你本人）、你說的話（辨識出來的字）、你的姿勢和上課紀錄、設定和 3D 畫面。資料由那家 AI 公司照它自己的規定處理，隨時可以在 App 關掉。</p>
{self.WHERE}{f'<p class="wrong" role="alert">{wrong}</p>' if wrong else ''}
<form method="post" action="/oauth/authorize">{keep}<input name="code" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" maxlength="12" required autofocus aria-label="登入碼"><button>同意，讓 {name} 操作</button></form><p>不是你要登入的，關掉這一頁就好。</p>''', callback)

    def lead(self, http, where):
        self.send(http, 302, b'', 'text/plain', [('Location', where)])

    def login_done(self, http, text):
        q = {k: v[0] for k, v in parse_qs(text).items()}
        name, error = self.request_wrong(q)
        if not name or error:
            return self.login_page(http, q)
        place = self.where_from(http)
        wait = self.logins.take(place, 20, 5000)
        if wait:
            return self.login_page(http, q, f'試太多次了，約 {-(-wait // 60)} 分鐘後再試。')
        if not self.right_code(q.get('code'), place):
            return self.login_page(http, q, '登入碼不對，或過期了。在 App 裡再按一次「登入碼」，用新的。')
        return self.lead(http, self.back(q, code=self.grant(name, q)))

    def mcp(self, http, text):
        login = self.token(http.headers.get('Authorization'))
        if not login:
            return self.send(http, 401, {'error': 'invalid_token'}, headers=[('WWW-Authenticate', f'Bearer resource_metadata="{self.base}/.well-known/oauth-protected-resource{self.PATH}", scope="yoga"')])
        try:
            asked = json.loads(text)
            what, number = asked.get('method'), asked.get('id')
        except (ValueError, AttributeError):
            asked, what, number = None, None, None
        # What is new is asked for every 3 seconds, three kinds of it (remote-events.js): 3,600 an hour, counted by itself. With the commands' 1,200 it
        # used them up in 20 minutes, and every command after that was refused (issue 2658).
        if self.polled.take(login['client'], 4800, 60000) if what == 'events/poll' else self.asked.take(login['client'], 1200, 10000):
            return self.send(http, 429, {'error': 'too many'})
        # As the app's own server takes them: small letters, and never who is logged in.
        headers = {k.lower(): v for k, v in http.headers.items() if k.lower() in ('mcp-protocol-version', 'mcp-method', 'mcp-name', 'content-type', 'accept')}
        answer = self.ask({'method': 'POST', 'path': '/mcp', 'headers': headers, 'body': text})
        # As it is set up an AI asks who this is and what it can do: the phone's own last words, when it is away.
        setup = what if what in SETUP else None
        loading = bool(answer) and answer.get('status') == 503  # the app is there, its page is not (another course): no answer an MCP client can read
        if answer and not loading and isinstance(answer.get('status'), int) and isinstance(answer.get('body'), str):
            if setup and answer['status'] == 200:
                self.kept[setup] = answer['body']
            return self.send(http, answer['status'], answer['body'], str(answer.get('type') or 'application/json'))
        if number is None:
            return self.send(http, 202, b'')
        if setup in self.kept:
            try:
                kept = {**json.loads(self.kept[setup]), 'id': number}
                # The version is each AI's own: one that knows no newer than 2025-06-18 left when it was answered 2025-11-25.
                wants = (asked.get('params') or {}).get('protocolVersion') if what == 'initialize' else None
                if wants in OLDER:
                    kept['result']['protocolVersion'] = wants
                return self.send(http, 200, kept)
            except (ValueError, TypeError, KeyError, AttributeError):
                pass
        away = 'App 正在載入（例如換課程）。等 5 到 20 秒，再試一次。' if loading else self.AWAY
        if what == 'tools/call':
            modern = headers.get('mcp-protocol-version', '') >= '2026'
            return self.send(http, 200, {'jsonrpc': '2.0', 'id': number, 'result': {**({'resultType': 'complete'} if modern else {}), 'content': [{'type': 'text', 'text': away}], 'isError': True}})
        return self.send(http, 503, {'jsonrpc': '2.0', 'id': number, 'error': {'code': -32000, 'message': away}}, headers=[('Retry-After', '10')])


class WebRemote(CloudRemote):
    """The web page's way in (issue 2784, docs/REMOTE.md 「網頁版」): the same as the phone's, for one paired browser, and apart from it: an AI let in with the page's
    login code reaches the page and never the phone, and the page's key opens nothing of the phone's. What is different:
      - a page of another site is refused (Origin); that holds for browsers only, so the key is what counts;
      - a browser cannot send Authorization with a WebSocket: the key is the line's first message, never in an address or a header, and till it is right the line may
        say only a few hundred bytes for a few seconds;
      - a browser keeps the key where every page of the same site can read it, so an unused one ends after 30 days;
      - the page is told why it is refused (a browser does not see the status of a WebSocket that is turned away): the key is no good, or another tab took over."""
    PATH, NAME, ORIGINS = '/web/mcp', 'Yoga 3D City 網頁版', ('https://wangchengyeh.github.io',)
    KEY_LASTS, HELLO, HELLO_MOST, STRANGERS, STRANGERS_ALL = 30 * 86400, 10, 512, 4, 64  # seconds; seconds and bytes till the key is here; lines without one, from one place and in all
    AWAY = '網頁現在連不到。請使用者在瀏覽器打開 Yoga 3D City 網頁版，留在畫面上，再試一次。'
    WHERE = '''<p>在 Yoga 3D City 網頁版打開 ⋯ →「語音與 AI」→「AI 模式」，選「讓 Claude 或 ChatGPT 操作（MCP）」，再打開「經過主機」，按「登入碼」，把看到的字輸入這裡。資料會經過開發者的主機轉給 AI，主機不存。</p>
<p><b>看不到「登入碼」按鈕？</b>網頁還沒配對。先輸入 Mac 產生的配對碼（只要一次），按鈕就會出現。</p>'''
    ROUTES = re.compile(r'/web/mcp|/api/remote/web(/pair)?|/\.well-known/oauth-protected-resource/web/mcp')

    def __init__(self, base, store=None, origins=ORIGINS, **more):
        super().__init__(base, store or Store(name='web-remote', lasts=self.KEY_LASTS), **more)
        self.origins, self.calls, self.strangers = tuple(origins), HourDay(), []

    def metadata(self, path):
        return super().metadata(path) if path.endswith(self.PATH) else None

    def send(self, http, status, body, kind='application/json; charset=utf-8', headers=()):
        origin = http.headers.get('Origin')
        if origin in self.origins:
            headers = [*headers, ('Access-Control-Allow-Origin', origin), ('Vary', 'Origin')]
        super().send(http, status, body, kind, headers)

    def route(self, http, path):
        if not path.startswith('/api/remote/web'):
            return super().route(http, path) if path.startswith('/.well-known/') or http.command != 'POST' else self.mcp_asked(http)
        if http.headers.get('Origin') not in self.origins:
            http.close_connection = True  # what it sent is not read
            return self.send(http, 403, {'error': 'not from here'})
        if path.endswith('/pair'):
            if http.command != 'POST':
                return self.send(http, 405, {'error': 'POST'}, headers=[('Allow', 'POST')])
            text = self.body(http)
            return None if text is None else self.pair(http, text)
        if http.command != 'GET':
            http.close_connection = True
            return self.send(http, 405, {'error': 'GET'}, headers=[('Allow', 'GET')])
        if self.calls.take(self.where_from(http), 400, 20000):
            return self.send(http, 429, {'error': 'too many'})
        if (http.headers.get('Upgrade') or '').lower() != 'websocket':
            return self.send(http, 200, {'web': True})  # the page asks whether there is such a way here, before it offers it
        return self.phone_line(http)

    def mcp_asked(self, http):
        text = self.body(http)
        return None if text is None else self.mcp(http, text)

    def phone_line(self, http):
        key, place = http.headers.get('Sec-WebSocket-Key'), self.where_from(http)
        if not key:
            return self.send(http, 400, {'error': 'a page calls here'})
        with self.lock:
            full = self.strangers.count(place) >= self.STRANGERS or len(self.strangers) >= self.STRANGERS_ALL
            if not full:
                self.strangers.append(place)
        if full:
            return self.send(http, 503, {'error': 'too many'})
        socket = Socket(http.connection, http.rfile, self.HELLO_MOST)
        try:
            self.upgrade(http, key)
            http.connection.settimeout(self.HELLO)
            try:
                known = self.store.knows(socket.receive().get('key'), self.now())
                if not known:
                    socket.send({'refused': 'key'})
            except (ConnectionError, OSError):
                known = False
        finally:
            with self.lock:
                self.strangers.remove(place)
        if not known:
            return socket.close()
        socket.most = FRAME
        return self.stay(http, socket)

    def phone_in(self, socket):
        with self.lock:
            before = self.phone
        if before:
            try:
                before.send({'refused': 'moved'})  # else two tabs of one browser would take the line from each other for ever
            except OSError:
                pass
        super().phone_in(socket)


def public_address(path=os.path.expanduser('~/Documents/yoga2/ngrok.json')):
    """The one address that never changes (tunnel.py), or None: then this is off."""
    try:
        with open(path) as f:
            url = json.load(f)['url'].rstrip('/')
    except (OSError, ValueError, KeyError, AttributeError):
        return None
    return url if re.fullmatch(r'https://[a-z0-9.-]+', url) else None


def cloud_remote():
    """For server.py: always there when the address is, and shut until the switch is on."""
    base = public_address()
    return CloudRemote(base, web=WebRemote(base)) if base else None


def main(args=None):
    import argparse
    parser = argparse.ArgumentParser(description='An AI in the cloud works the owner\'s phone (docs/REMOTE.md)')
    parser.add_argument('command', choices=('on', 'off', 'pair', 'status', 'web-on', 'web-off', 'web-pair'))
    command, phone, web = parser.parse_args(args).command, Store(), Store(name='web-remote', lasts=WebRemote.KEY_LASTS)
    store, command, where = (web, command[4:], '網頁') if command.startswith('web-') else (phone, command, 'App ')
    if command in ('on', 'off'):
        store.turn(command == 'on')
    if command == 'pair':
        code = store.pair_code()
        print(f'配對碼（{PAIR_LASTS // 60} 分鐘內，在{where}裡輸入一次）：{code[:4]}-{code[4:]}')
        return
    for store, what, which, path in ((phone, '雲端的 AI', '手機', CloudRemote.PATH), (web, '網頁版', '瀏覽器', WebRemote.PATH)):
        kept = store.read()
        print(f"{what}：{'開著' if store.on else '關著'}；{which}：{'配對過' if kept['phone'] else '還沒配對'}；登入中：{'、'.join(sorted({g['name'] for g in kept['logins'] if g['until'] > time.time()})) or '沒有'}")
        print(f'網址：{public_address() or "沒有固定網址"}{path}')


if __name__ == '__main__':
    main()
