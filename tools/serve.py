"""Local development server: like `python -m http.server`, but
  • tells the browser not to cache (every change is visible on reload),
  • handles several requests at once (fast enough even from a Google Drive folder),
  • fills the %SITE_NAME% placeholders from src/config/settings.js, like the deploy step.
Run:  python tools/serve.py        then open http://localhost:8080/"""
import http.server
import re
import socketserver
import sys
from pathlib import Path

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
ROOT = Path(__file__).resolve().parent.parent
PLACEHOLDER_FILES = {"/", "/index.html", "/manifest.webmanifest", "/styleguide/", "/styleguide/index.html"}


def site_values():
    text = (ROOT / "src" / "config" / "settings.js").read_text(encoding="utf-8")
    site = text.split("site: Object.freeze({", 1)[-1]
    get = lambda key: (re.search(rf"\b{key}: '([^']*)'", site) or [None, ""])[1]
    desc = re.search(r"fr: '([^']*)'", site.split("description:", 1)[-1])
    return {
        "%SITE_NAME%": get("name"), "%SITE_SHORT_NAME%": get("shortName"),
        "%SITE_THEME_COLOR%": get("themeColor"), "%SITE_BACKGROUND_COLOR%": get("backgroundColor"),
        "%SITE_DESCRIPTION%": desc[1] if desc else "",
    }


class DevHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".mjs": "text/javascript",
                      ".webmanifest": "application/manifest+json", ".json": "application/json"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path in PLACEHOLDER_FILES:
            file = ROOT / (path.strip("/") or "index.html")
            if file.is_dir():
                file = file / "index.html"
            body = file.read_text(encoding="utf-8")
            for k, v in site_values().items():
                body = body.replace(k, v)
            data = body.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", self.guess_type(str(file)))
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        super().do_GET()


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


if __name__ == "__main__":
    with Server(("127.0.0.1", PORT), DevHandler) as httpd:
        print(f"Serving {ROOT} on http://localhost:{PORT}/", flush=True)
        httpd.serve_forever()
