# 캐시 없이 정적 서빙 (모듈 파일이 예전 것으로 남는 문제 방지): python tools/serve.py  → http://localhost:8081
import http.server, functools, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
http.server.ThreadingHTTPServer(('127.0.0.1', 8081), H).serve_forever()
