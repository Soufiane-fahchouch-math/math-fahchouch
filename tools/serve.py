"""Local development server: like `python -m http.server`, but
  • tells the browser not to cache (every change is visible on reload),
  • handles several requests at once (fast enough even from a Google Drive folder),
  • fills the %SITE_NAME% placeholders from src/config/settings.js, like the deploy step.
  • LOCAL review page tools/review.html (approve questions one by one):
      GET  /__review/state   state of every draft question
      POST /__review/set     {"key": "...#id", "approve": true|false} → updates drafts/approved.json
                             and regenerates courses/ (approved questions only)
    Only from this computer (127.0.0.1, Host and Origin checked). Never deployed.
  • DRAFTS PREVIEW (read-only, local): python tools/serve.py --drafts
      serves the real site with ALL draft questions (Parties 1 to 4) visible, each with a
      « brouillon » badge and its id. Writes nothing, approves nothing, refuses to run in CI.
      See tools/draft_preview.py. Default address: http://localhost:8090/
Run:  python tools/serve.py        then open http://localhost:8080/"""
import http.server
import json
import re
import subprocess
import os
import socketserver
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import draft_preview  # noqa: E402  (local, never deployed)

DRAFTS_PORT = 8090   # another port than the normal site: separate browser storage, no mix-up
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

    drafts = False  # True only for `serve.py --drafts` (read-only preview of ALL draft questions)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _local_only(self):
        host = (self.headers.get("Host") or "").split(":")[0]
        origin = self.headers.get("Origin")
        ok_host = host in ("localhost", "127.0.0.1")
        ok_origin = origin is None or re.match(r"^http://(localhost|127\.0\.0\.1):\d+$", origin)
        return ok_host and ok_origin

    def _json(self, code, obj):
        data = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _node(self, *args):
        return subprocess.run(["node", "tools/publish-approved.mjs", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8")

    def do_POST(self):
        if self.drafts:
            return self._json(403, {"error": "mode brouillons : lecture seule, rien n'est approuvé ici"})
        if self.path != "/__review/set" or not self._local_only():
            return self._json(403, {"error": "interdit"})
        if self.headers.get("Content-Type", "").split(";")[0] != "application/json":
            return self._json(415, {"error": "JSON attendu"})
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)) or b"{}")
            key = str(body["key"])
            if not re.match(r"^[a-z0-9/-]+#[a-z0-9-]+$", key):
                raise ValueError("clé invalide")
        except Exception as exc:  # noqa: BLE001
            return self._json(400, {"error": str(exc)})
        r = self._node("--approve" if body.get("approve") else "--unapprove", key)
        if r.returncode != 0:
            return self._json(500, {"error": (r.stderr or r.stdout).strip()})
        s = self._node("--state")
        return self._json(200, json.loads(s.stdout))

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if self.drafts:
            if path.startswith("/__review/"):
                return self._json(403, {"error": "mode brouillons : relecture/approbation désactivées"})
            if self._serve_drafts_mode(path):
                return
        if path == "/__review/state":
            if not self._local_only():
                return self._json(403, {"error": "interdit"})
            r = self._node("--state")
            if r.returncode != 0:
                return self._json(500, {"error": (r.stderr or r.stdout).strip()})
            return self._json(200, json.loads(r.stdout))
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


    def _send_text(self, text, ctype):
        data = text.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _serve_drafts_mode(self, path):
        """Answers the drafts-only requests; False = let the normal handler serve the real file."""
        if path.startswith(draft_preview.ASSET_PREFIX):
            name = path[len(draft_preview.ASSET_PREFIX):]
            if name in ("preview.js", "preview.css"):
                text = (ROOT / "tools" / "draft-preview" / name).read_text(encoding="utf-8")
                self._send_text(text, "text/javascript" if name.endswith(".js") else "text/css")
            else:
                self.send_error(404)
            return True
        if path == "/sw.js":
            self._send_text(draft_preview.SW_STUB, "text/javascript")
            return True
        text = draft_preview.overlay_for(ROOT, path)
        if text is not None:
            self._send_text(text, "application/json")
            return True
        if path in ("/", "/index.html"):
            body = (ROOT / "index.html").read_text(encoding="utf-8")
            for k, v in site_values().items():
                body = body.replace(k, v)
            self._send_text(draft_preview.inject_into_index(body), "text/html; charset=utf-8")
            return True
        return False


def make_server(port, drafts=False):
    handler = type("DraftsHandler", (DevHandler,), {"drafts": True}) if drafts else DevHandler
    return Server(("127.0.0.1", port), handler)


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main(argv):
    drafts = "--drafts" in argv
    rest = [a for a in argv if a != "--drafts"]
    if drafts and (os.environ.get("CI") or os.environ.get("GITHUB_ACTIONS")):
        print("--drafts est un mode local : refusé dans la CI / le déploiement.", file=sys.stderr)
        return 2
    port = int(rest[0]) if rest else (DRAFTS_PORT if drafts else 8080)
    with make_server(port, drafts) as httpd:
        if drafts:
            print(f"MODE BROUILLONS (lecture seule, rien n'est approuvé) : http://localhost:{port}/", flush=True)
        else:
            print(f"Serving {ROOT} on http://localhost:{port}/", flush=True)
        httpd.serve_forever()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
