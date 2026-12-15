"""LOCAL "drafts preview" overlay used by `python tools/serve.py --drafts`.

It lets the teacher read ALL draft questions (Parties 1 to 4) exactly as students
would see them, with a small « brouillon » badge and the question id.

Safety (this file is NEVER deployed: tools/ is not copied by tools/build-site.sh):
  • read-only: nothing is written to disk — not drafts/, not courses/, not approved.json;
  • the overlay is built in memory and only answered by the local dev server;
  • nothing gets approved by this mode (the approval endpoints are disabled);
  • the marker token below must never appear in the published site (CI check:
    tools/check-no-draft-preview.sh, test: tests/draft-preview.node.test.js).
"""
import json
import re
from pathlib import Path

TOKEN = "mcf-draft-preview"          # also the URL prefix of the preview assets
MARK_OPEN, MARK_CLOSE = "⟦", "⟧"   # ⟦ ⟧ around "TOKEN:question-id"
ASSET_PREFIX = f"/__{TOKEN}/"
COURSE_JSON = re.compile(r"^/courses/([a-z0-9][a-z0-9/_-]*)\.json$")


def _read(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


# Les deux modes que le professeur relit ici : « entrainement » (questions seules)
# et « cours » (blocs de lecon + QCM). Un chapitre verrouille pour les eleves
# reste ouvert dans cet apercu, qui est sa copie de lecture, jamais publiee.
MODES_LUS = ("entrainement", "cours")


def draft_lessons(root):
    """[(relative path without .json, lesson)] for every draft practice lesson (not drafts/legacy/)."""
    drafts = Path(root) / "drafts"
    out = []
    for p in sorted(drafts.rglob("*.json")):
        rel = p.relative_to(drafts).as_posix()
        if rel.startswith("legacy/") or rel == "approved.json":
            continue
        try:
            data = _read(p)
        except (OSError, ValueError):
            continue
        if isinstance(data, dict) and data.get("schema") == "mcf-lesson/1" and data.get("mode") == "entrainement":
            out.append((rel[:-5], data))
    return out


def _mark(text, ident):
    return f"{MARK_OPEN}{TOKEN}:{ident}{MARK_CLOSE} {text}"


def preview_lesson(lesson):
    """Copy of a draft lesson where every question is visible to the student screens
    (review.status 'approved' in the COPY ONLY) and starts with the id marker."""
    out = json.loads(json.dumps(lesson))
    out["review"] = {"status": "approved"}
    for para in out.get("paragraphs", []):
        for ex in para.get("exercises", []):
            ex["question"] = _mark(ex.get("question", ""), ex.get("id", "?"))
            ex["review"] = {"status": "approved"}
        for pb in para.get("problems", []) or []:
            pb["statement"] = _mark(pb.get("statement", ""), pb.get("id", "?"))
            pb["review"] = {"status": "approved"}
    return out


def _entry_from_lesson(rel, lesson, phase_b):
    file = "/".join(rel.split("/")[3:]) + ".json"      # f/n/m/<file>
    for e in phase_b:
        if e.get("file") == file:
            return e
    m = re.match(r"^Partie (\d+)\s*[–—-]\s*(.*)$", str(lesson.get("title", "")))
    title = m.group(2) if m else str(lesson.get("title", rel))
    return {"id": lesson.get("id", rel.split("/")[-1]), "number": int(m.group(1)) if m else 99,
            "title": {"fr": title, "en": title}, "file": file}


def preview_index(root, rel_dir):
    """courses/<f>/<n>/<m>/index.json + the Parties that exist only in drafts/."""
    root = Path(root)
    index = _read(root / "courses" / rel_dir / "index.json")
    phase_b = []
    pb_file = root / "drafts" / rel_dir / "index-phase-b.json"
    if pb_file.exists():
        phase_b = _read(pb_file).get("lessons", [])
    for rel, lesson in draft_lessons(root):
        if not rel.startswith(rel_dir + "/"):
            continue
        for ch in index.get("chapters", []):
            if ch.get("mode") not in MODES_LUS or ch.get("id") != lesson.get("chapter"):
                continue
            listed = {l.get("file") for l in ch.get("lessons", [])}
            entry = _entry_from_lesson(rel, lesson, phase_b)
            if entry["file"] not in listed:
                ch.setdefault("lessons", []).append(entry)
    for ch in index.get("chapters", []):
        if ch.get("mode") in MODES_LUS:
            ch["lessons"] = sorted(ch.get("lessons", []), key=lambda l: l.get("number", 99))
            # A chapter locked for the students stays open HERE: this preview is the
            # teacher's own reading copy, on his computer only, and it is never published.
            ch.pop("locked", None)
    return index


def overlay_for(root, url_path):
    """JSON text to answer for a /courses/… request in drafts mode, or None (= serve the real file)."""
    m = COURSE_JSON.match(url_path)
    if not m:
        return None
    rel = m.group(1)
    root = Path(root)
    if rel.endswith("/index") and (root / "courses" / (rel + ".json")).exists():
        data = _read(root / "courses" / (rel + ".json"))
        if data.get("schema") == "mcf-matiere/1":
            return json.dumps(preview_index(root, rel[: -len("/index")]), ensure_ascii=False, indent=2)
    draft = root / "drafts" / (rel + ".json")
    if draft.resolve().is_relative_to((root / "drafts").resolve()) and draft.exists() and not rel.startswith("legacy/"):
        data = _read(draft)
        if data.get("schema") == "mcf-lesson/1" and data.get("mode") == "entrainement":
            return json.dumps(preview_lesson(data), ensure_ascii=False, indent=2)
    return None


def inject_into_index(html):
    """Adds the preview stylesheet + script to the home page (only served by --drafts)."""
    tags = (f'<link rel="stylesheet" href="{ASSET_PREFIX}preview.css">'
            f'<script src="{ASSET_PREFIX}preview.js" defer></script>')
    return html.replace("</body>", tags + "</body>", 1) if "</body>" in html else html + tags


SW_STUB = ("// mcf-draft-preview: no offline cache in drafts mode.\n"
           "self.addEventListener('install', () => self.skipWaiting());\n"
           "self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.map((n) => caches.delete(n)))).then(() => self.registration.unregister())));\n")
