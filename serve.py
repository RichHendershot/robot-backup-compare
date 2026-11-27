#!/usr/bin/env python3
"""Serve application assets locally; never serve the surrounding backup folders."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import argparse
import webbrowser

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--port', type=int, default=8800)
args = parser.parse_args()
root = Path(__file__).resolve().parent / 'dist'
try:
    server = ThreadingHTTPServer(('127.0.0.1', args.port), partial(SimpleHTTPRequestHandler, directory=str(root)))
except OSError as error:
    raise SystemExit(f'Cannot start on port {args.port}: {error}. Try --port {args.port + 1}.')
url = f'http://127.0.0.1:{args.port}/'
print(f'Robot Backup Compare: {url}\nKeep this terminal open. Press Ctrl+C to stop.', flush=True)
webbrowser.open(url)
try:
    server.serve_forever()
except KeyboardInterrupt:
    print('\nStopped.')
finally:
    server.server_close()
