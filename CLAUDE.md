# CLAUDE.md — Math Contrôle · Fahchouch

Read `SPEC.md` first (the master brief). It holds every product, design and security decision plus the build steps. Do not change decisions without asking.

## How to work
- Start in **plan mode**. Plan one build step at a time, wait for approval, then implement and test before the next.
- Keep it **100% free**: GitHub Pages + Supabase free plan. No paid service, no credit card.
- The user is a teacher, not a developer, and speaks Moroccan Darija. Explain anything he must do (accounts, keys, dashboards) in simple language, one action at a time. Site UI and exam content stay in **French**.
- After each step, give a short checklist for him to test on phone and computer.

## Always
- The repo is PUBLIC: never commit **exam** questions, answers, student data, `service_role` key, DB password or `.env`. Only the public **practice bank** (SPEC 6c) may live in the repo. Only the public `anon` key in front-end code.
- Grade on the server; never send the answer key to the browser during an exam. RLS on every table, with tests.
- Server time is the source of truth; client timer/leave-tab are UX only.
- Mobile-first design, light + dark mode, accessible, KaTeX for math.
- **i18n from day one**: French default, English selectable, all texts in locale files, RTL-ready layout. Exam content language is set per exam.
- The site must stay easy to modify and extend for years: modular code, versioned SQL migrations, tests, `CHANGELOG.md`, and keep `SPEC.md` and this file updated whenever something changes.
- Verify math content programmatically where possible; AI-generated content is a **draft** until the teacher approves.
- Remind the teacher that the free plan has no automatic backups (Excel export after each exam).
- The site name is written ONLY in `src/config/settings.js` (`SETTINGS.site`); static files use `%SITE_NAME%` placeholders filled at deploy (`tools/apply-site-settings.mjs`).
- Courses are DATA: adding a filière, niveau, matière, chapter or lesson must only need JSON files in `courses/` (see `docs/GUIDE_COURS.md`), never code changes.
- Private source files (official pedagogical orientations and my own course PDFs) live in `sources-private/` and are NEVER committed or pushed. All course content must follow the official pedagogical orientations in `sources-private/orientations/`. (`.gitignore` hides the folder; `tools/check-repo-safety.sh` fails CI if any file under it is tracked.)
- **Programme officiel = base de tout contenu** : `sources-private/programme/tawjihat-sm-maths.json` (PRIVATE, never pushed; CI only checks capacité id format + niveau, the full existence check runs locally; capacités attendues + orientations pédagogiques, 1BAC & 2BAC SM, from the ministry Tawjihat PDF). Every lesson, QCM, exercise and contrôle must target listed capacités (cite their ids) and never use anything in `horsProgramme`. When the teacher sends a course PDF, check it against this file: what the capacités ask = important; what is hors programme = leave out or mark as such.
- Exam papers: publish ONLY the teacher's own bac-style papers (`license.status: own-work`, labelled "pas un sujet officiel"). Never publish official ministry papers (copyright decision of 2026-11-29).
- **A draft is NEVER published to students.** Practice questions are written in `drafts/` (never deployed) with `review.status: draft`; the teacher approves them one by one (`tools/review.html` via `python tools/serve.py`, or `node tools/publish-approved.mjs --approve <id>`); `node tools/publish-approved.mjs` regenerates `courses/` with approved questions only. Never approve a question yourself, never edit `drafts/approved.json` or `courses/**/partie-*.json` by hand. **One exception happened, on the teacher's explicit order**: on 2026-12-03 he asked for all the questions to be online at once (« kamal kolchi, bghitk questions kamlin ykono f site »), so the remaining 107 were approved in bulk with `--approve` after the assistant had checked every one; `drafts/approved.json` records this in `_historique`. This is NOT the normal way: keep approving one by one unless he says otherwise. CI: validator + `publish-approved.mjs --check` + build guard. Guide: `docs/GUIDE_RELECTURE.md`. Local preview of ALL drafts: `python tools/serve.py --drafts` (http://localhost:8090/, read-only, never in build/CI/deploy; CI checks it).
- Entraînement chapters (`"mode": "entrainement"`): lesson = Partie, paragraph = Sous-partie, `blocks` never shown, `origin` (new|prof) required, misconceptions are full sentences, `"semestre"` required. Locks are data: `"locked": true` on a level or semester in `courses/catalog.json`, or on a chapter in its `index.json` (a locked chapter is closed on its direct URL too, and absent from search and from the offline cache; the teacher reads it with `python tools/serve.py --drafts`). A lock is not a password: the site is public and static, so it only means nothing is sent.
- Contrôle is a DEMO gate only (code `DEMO`); never a real code in the repo. The teacher/class space is closed (« Bientôt disponible », no link); the real one needs Supabase Auth with ONE allowed account, RLS-enforced, plus MFA.
- Teacher email: one value, `SETTINGS.site.author.email` in `src/config/settings.js`. Resources with `demo: true` are never shown to students; the Ressources page is locked by `"locked": true` in `resources/catalog.json`. A correction file is never committed before its release date (validator).
