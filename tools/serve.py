#!/usr/bin/env python3
"""World Desk server: serves the project and stores notes. Local only.  tools/serve.py [port] [root]"""
import http.server, json, os, sys, threading, time
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def make(port=8090, root=HERE):
    results = {}
    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(s, *a, **k): super().__init__(*a, directory=root, **k)
        def end_headers(s): s.send_header('Cache-Control', 'no-store'); super().end_headers()
        def log_message(s, *a): pass
        def reply(s, code, obj):
            b = json.dumps(obj).encode(); s.send_response(code); s.send_header('Content-Type', 'application/json'); s.send_header('Content-Length', str(len(b))); s.end_headers(); s.wfile.write(b)
        def do_GET(s):
            if s.path == '/api/hold': time.sleep(7); return s.reply(200, {})  # keeps a page "loading" while tools/shot.sh waits for the picture
            super().do_GET()
        def do_POST(s):
            # only pages served from here may write
            if s.headers.get('Origin') not in (f'http://localhost:{s.server.server_port}', f'http://127.0.0.1:{s.server.server_port}'): return s.reply(403, {'error': 'origin'})
            n = int(s.headers.get('Content-Length', 0))
            if n > 4_000_000: return s.reply(413, {'error': 'too large'})
            try: d = json.loads(s.rfile.read(n))
            except ValueError: return s.reply(400, {'error': 'json'})
            if s.path.startswith('/api/result/'): results[s.path[12:]] = d; return s.reply(200, {})
            if s.path == '/api/note':
                text = str(d.get('text', '')).strip()[:4000]
                if not text: return s.reply(400, {'error': 'empty'})
                note = {'id': time.strftime('n%y%m%d-%H%M%S'), 'status': 'open', 'on': d.get('on'), 'at': d.get('at'), 'view': d.get('view'), 'text': text}
                p = os.path.join(root, 'world', 'feedback'); os.makedirs(p, exist_ok=True)
                with open(os.path.join(p, 'notes.jsonl'), 'a') as f: f.write(json.dumps(note, ensure_ascii=False) + '\n')
                return s.reply(200, note)
            s.reply(404, {'error': 'unknown'})
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), H); srv.results = results; return srv

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8090
    print(f'World Desk  http://localhost:{port}/tools/desk.html\nGame        http://localhost:{port}/', flush=True)
    make(port, sys.argv[2] if len(sys.argv) > 2 else HERE).serve_forever()
