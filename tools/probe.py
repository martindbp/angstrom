#!/usr/bin/env python3
"""Build the world in headless Chrome and return its measurements.  tools/probe.py [root] [plan]"""
import json, os, shutil, subprocess, sys, tempfile, threading, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import make, HERE
CHROME = os.environ.get('CHROME', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')

def probe(root=HERE, plan='', limit=45, audit=False):
    srv = make(0, root); threading.Thread(target=srv.serve_forever, daemon=True).start(); prof = tempfile.mkdtemp(prefix='angstrom-')
    c = subprocess.Popen([CHROME, '--headless=new', '--no-first-run', '--user-data-dir=' + prof, f'http://127.0.0.1:{srv.server_port}/tools/probe.html?' + (f'plan={plan}&' if plan else '') + ('audit' if audit else '')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        t = time.time()
        while 'probe' not in srv.results:
            if time.time() - t > limit: return {'error': 'no answer from the browser'}
            time.sleep(0.1)
        return srv.results['probe']
    finally: c.terminate(); c.wait(); srv.shutdown(); shutil.rmtree(prof, ignore_errors=True)

if __name__ == '__main__': json.dump(probe(*(os.path.abspath(a) if i == 0 else a for i, a in enumerate(sys.argv[1:]))), sys.stdout)
