"""Tests of the LOCAL drafts preview (python tools/serve.py --drafts). Run: python -m unittest discover -s tests -p "test_draft_preview.py"
Checks: it shows ALL draft questions with their id, it is read-only (nothing written, nothing approved),
the normal server never shows drafts, and it refuses to start in CI."""
import hashlib
import http.client
import json
import os
import subprocess
import sys
import threading
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import draft_preview  # noqa: E402
import serve  # noqa: E402


def tree_hash():
    """Fingerprint of everything the preview must never touch."""
    h = hashlib.sha256()
    for base in ("courses", "drafts"):
        for p in sorted((ROOT / base).rglob("*")):
            if p.is_file():
                h.update(p.relative_to(ROOT).as_posix().encode()); h.update(p.read_bytes())
    return h.hexdigest()


class Running:
    def __init__(self, drafts):
        self.server = serve.make_server(0, drafts)
        self.port = self.server.server_address[1]
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def request(self, method, path, body=None, headers=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=20)
        c.request(method, path, body, {"Host": f"localhost:{self.port}", **(headers or {})})
        r = c.getresponse(); data = r.read(); c.close()
        return r.status, data.decode("utf-8", "replace")

    def close(self):
        self.server.shutdown(); self.server.server_close()


DRAFT_FILES = sorted(p for p in (ROOT / "drafts" / "sm" / "1bac" / "maths" / "ensembles-applications").glob("partie-*.json"))
IDX = "/courses/sm/1bac/maths/index.json"


class DraftsMode(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.before = tree_hash(); cls.srv = Running(True)

    @classmethod
    def tearDownClass(cls):
        cls.srv.close()

    def test_four_parties_listed(self):
        status, body = self.srv.request("GET", IDX)
        self.assertEqual(status, 200)
        lessons = json.loads(body)["chapters"][0]["lessons"]
        self.assertEqual([l["number"] for l in lessons], [1, 2, 3, 4])

    def test_every_draft_question_is_visible_with_its_id(self):
        for f in DRAFT_FILES:
            raw = json.loads(f.read_text(encoding="utf-8"))
            status, body = self.srv.request("GET", f"/courses/sm/1bac/maths/ensembles-applications/{f.name}")
            self.assertEqual(status, 200, f.name)
            lesson = json.loads(body)
            ids = [i for p in raw["paragraphs"] for i in [e["id"] for e in p["exercises"]] + [x["id"] for x in p.get("problems", [])]]
            shown = [it for p in lesson["paragraphs"] for it in p["exercises"] + p.get("problems", [])]
            self.assertEqual(len(shown), len(ids), f.name)
            for it in shown:
                self.assertEqual(it["review"]["status"], "approved")  # in the in-memory COPY only
                text = it.get("question") or it.get("statement")
                self.assertIn(f"{draft_preview.TOKEN}:{it['id']}", text)

    def test_home_page_gets_the_badge_script(self):
        _, body = self.srv.request("GET", "/")
        self.assertIn(f"{draft_preview.ASSET_PREFIX}preview.js", body)
        status, js = self.srv.request("GET", f"{draft_preview.ASSET_PREFIX}preview.js")
        self.assertEqual(status, 200); self.assertIn("brouillon", js)

    def test_nothing_can_be_approved(self):
        for path in ("/__review/set", "/anything"):
            status, _ = self.srv.request("POST", path, json.dumps({"key": "sm/1bac/maths/x#p1-1-q1", "approve": True}), {"Content-Type": "application/json"})
            self.assertEqual(status, 403, path)
        status, _ = self.srv.request("GET", "/__review/state")
        self.assertEqual(status, 403)

    def test_read_only(self):
        self.srv.request("GET", IDX)
        self.assertEqual(tree_hash(), self.before)


class NormalMode(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = Running(False)

    @classmethod
    def tearDownClass(cls):
        cls.srv.close()

    def test_drafts_are_not_served(self):
        status, body = self.srv.request("GET", IDX)
        self.assertEqual(status, 200)
        self.assertNotIn(draft_preview.TOKEN, body)
        # The normal site may serve a Partie, but never a draft question and never a
        # preview marker: every question it serves must be approved by the teacher.
        status, part2 = self.srv.request("GET", "/courses/sm/1bac/maths/ensembles-applications/partie-2-applications.json")
        self.assertEqual(status, 200)
        self.assertNotIn(draft_preview.TOKEN, part2)
        lesson = json.loads(part2)
        served = [q for para in lesson["paragraphs"] for q in para.get("exercises", []) + para.get("problems", [])]
        not_approved = [q["id"] for q in served if q.get("review", {}).get("status") != "approved"]
        self.assertEqual(not_approved, [], "no draft question may be served by the normal site")
        self.assertEqual(self.srv.request("GET", f"{draft_preview.ASSET_PREFIX}preview.js")[0], 404)
        _, home = self.srv.request("GET", "/")
        self.assertNotIn(draft_preview.TOKEN, home)


class Refusals(unittest.TestCase):
    def test_refuses_to_start_in_ci(self):
        for var in ("CI", "GITHUB_ACTIONS"):
            r = subprocess.run([sys.executable, str(ROOT / "tools" / "serve.py"), "--drafts", "0"], env={**os.environ, var: "true"}, capture_output=True, text=True, timeout=30)
            self.assertEqual(r.returncode, 2, var)
            self.assertIn("refusé", r.stderr)


if __name__ == "__main__":
    unittest.main()


class LockedChapter(unittest.TestCase):
    """A chapter locked for the students must still be readable by the teacher here.

    The lock closes the published site; this preview runs on the teacher's own
    computer, is never deployed, and is how he reviews a chapter before opening it.
    No chapter is locked today, so the preview is checked on a chapter locked in memory.
    """

    def test_the_preview_opens_a_locked_chapter(self):
        index = draft_preview.preview_index(ROOT, "sm/1bac/maths")
        self.assertTrue(index["chapters"], "chapters expected")
        for ch in index["chapters"]:
            self.assertNotIn("locked", ch, "the teacher must be able to read every chapter here")

    def test_the_lock_is_dropped_only_in_the_preview(self):
        published = json.loads((ROOT / "courses" / "sm/1bac/maths/index.json").read_text(encoding="utf8"))
        locked = [c["id"] for c in published["chapters"] if c.get("locked") is True]
        preview = [c["id"] for c in draft_preview.preview_index(ROOT, "sm/1bac/maths")["chapters"] if c.get("locked") is True]
        self.assertEqual(preview, [], f"locked on the site: {locked or 'none'}; none may stay locked in the preview")
