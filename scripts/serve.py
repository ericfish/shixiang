"""Loopback-only preview server with durable, local category/tag edits."""
import argparse
import json
import mimetypes
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse
from build_library import ROOT, build, read_json, write_json


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def allowed(self):
        pathname = unquote(urlparse(self.path).path)
        parts = Path(pathname).parts
        if any(p.startswith('.') or p in ('node_modules', '__pycache__', 'sources', 'scripts', 'tests') for p in parts):
            return False
        target = (ROOT / pathname.lstrip('/')).resolve()
        return target == ROOT or ROOT in target.parents

    def do_GET(self):
        if not self.allowed():
            self.send_error(403)
            return
        super().do_GET()

    def do_HEAD(self):
        if not self.allowed():
            self.send_error(403)
            return
        super().do_HEAD()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()

    def do_POST(self):
        if self.path != '/api/annotations':
            self.send_error(404)
            return
        origin = self.headers.get('Origin')
        if origin and origin != 'http://' + self.headers.get('Host', ''):
            self.send_error(403)
            return
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 1024 * 1024:
                raise ValueError('Invalid request size')
            payload = json.loads(self.rfile.read(size))
            item_id = payload['id']
            library = read_json(ROOT / 'data/library.json')
            if item_id not in {item['id'] for item in library['items']}:
                raise ValueError('Unknown material ID')
            record = {}
            for field in ('tags', 'categories'):
                values = payload[field]
                if not isinstance(values, list) or not all(isinstance(x, str) and 0 < len(x) <= 80 for x in values) or len(values) > 60:
                    raise ValueError('Invalid ' + field)
                record[field] = list(dict.fromkeys(values))
            if not record['categories']:
                raise ValueError('At least one category is required')
            annotations = read_json(ROOT / 'data/annotations.json', {})
            annotations[item_id] = record
            write_json(ROOT / 'data/annotations.json', annotations)
            build()
            data = json.dumps({'ok': True}).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        except (KeyError, TypeError, ValueError, json.JSONDecodeError) as error:
            self.send_error(400, str(error))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8765)
    args = parser.parse_args()
    build()
    server = ThreadingHTTPServer(('127.0.0.1', args.port), Handler)
    print(f'素材库已启动：http://127.0.0.1:{args.port}', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()
