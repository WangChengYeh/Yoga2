# receives pictures the viewer page posts (data URLs) and writes them to ./look/<name>.jpg
import http.server, base64, os
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'look')
class H(http.server.BaseHTTPRequestHandler):
    def log_message(s, *a): pass
    def do_OPTIONS(s): s.send_response(200); s.send_header('Access-Control-Allow-Origin', '*'); s.send_header('Access-Control-Allow-Headers', '*'); s.end_headers()
    def do_POST(s):
        d = s.rfile.read(int(s.headers['Content-Length'])).decode(); open(os.path.join(D, os.path.basename(s.path) + '.jpg'), 'wb').write(base64.b64decode(d.split(',', 1)[1]))
        s.send_response(200); s.send_header('Access-Control-Allow-Origin', '*'); s.end_headers()
http.server.HTTPServer(('127.0.0.1', 8768), H).serve_forever()
