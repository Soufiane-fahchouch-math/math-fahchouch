# MASTER BRIEF — Fahchouch Math

> Single source of truth for Claude Code. Read it fully, then work **step by step** through "Build steps". Do not change a decision without asking the teacher.

## 1. Big goal
Build a **free, safe, good-looking** web platform where a Moroccan high-school maths teacher (Soufiane Fahchouch, public education) runs timed multiple-choice exams ("contrôles") for any class. Students take the exam at home on phone or computer, see their score /20 immediately, get corrections after the window closes, and then **practice personally on the skills they missed**. Reusable every year for every class, built once and improved gradually.

Constraints: 100% free (GitHub Pages + Supabase free plan, no credit card, no paid service), secure, UI in **French by default with an English option** (i18n from day one), long-lived and easy to modify (see sections 6b and 12), teacher communicates in Moroccan Darija (explain actions to him simply, one at a time).

## 2. Stack (decided)
- Front end: static site on **GitHub Pages**, public repo `math-fahchouch` (GitHub Pages base path `/math-fahchouch/`), free `github.io` URL (custom domain possible later).
- Back end: **Supabase free plan**: Postgres + Auth + Row Level Security + RPC / Edge Functions.
- Math: **KaTeX** (LaTeX). Figures/curves: inline SVG or images in Supabase Storage.
- Framework: keep it simple and deployable on GitHub Pages without paid tools (decide in the plan: plain JS or a small build tool).
- Site name: **"Fahchouch Math"** (since 2026-12-31, teacher's decision), written only in `src/config/settings.js` (`SETTINGS.site`).

## 3. Security rules (non-negotiable)
- The repo is PUBLIC. Never commit: **exam** questions, options, correct answers, student data, `service_role` key, DB password, `.env`. Set `.gitignore` in the first commit. The ONLY question content allowed in the repo is the **public practice bank** (section 6c), which is public by design.
- **Exam** questions, options and answer keys live **only in Supabase**. The answer key table is unreadable by `anon`/students. Exam questions never move to the public bank until the teacher explicitly releases them after the exam.
- **Grading is server-side** (RPC / Postgres function). The browser never receives the key during an exam.
- Correct answers/explanations are returned only after the exam window closes (or when the teacher opens them).
- **RLS on every table**, explicit policies, and tests proving a student cannot read another student's data or the key.
- Only the public `anon` key appears in front-end code.
- Client checks (timer, leave-tab) are UX only; server time and server rules are the source of truth.

## 4. Roles and login
- **Students**: enter a **class code** (one per class, given by the teacher at exam time) + **email** + **name**. Email is fixed after the first entry (teacher can correct it); the student may edit their own name. Progress is tied to email. One attempt per exam per student.
- **Teacher/admin**: Supabase Auth email + password. **Decision 2026-12-02:** the real teacher space requires Supabase Auth with a **single allowed account** (the teacher's email), enforced **server-side by RLS**, plus **MFA**. No student data is ever shown without that. Until then the teacher/class routes show « Bientôt disponible » and nothing links to them (see 6g).
- Login page has one line: only name and email are collected, for assessment purposes.
- Keep all data; teacher exports Excel at the end of each school year. (Free plan has no automatic backups: remind the teacher to export after each exam.)

## 5. Exam rules
- Exam belongs to a class; fields: title, open/close window, duration, questions (fixed or random N from the bank), state **draft / published**, penalty.
- Teacher picks the window. Each student has an **individual countdown** (duration), never beyond window end.
- Late entry allowed only for a few minutes after window start (default 5).
- Each question: **6 options**, one correct, plus **"Je ne sais pas"** (0 pts, no penalty).
- Wrong answer = penalty (fraction of the question points, configurable per exam, default 0.25). Score floored at 0, final score /20 rounded to 2 decimals.
- Order of questions **and** options shuffled per student (server-side seed stored with the attempt).
- All questions on one page; student can change answers freely before the end.
- **Autosave** every selection to the server.
- Leaving the tab/app: **1st time = warning, 2nd time = attempt closed**, scored on answers saved so far.
- Network loss: student returns to the **same attempt** while the timer has not ended.
- Timer end (server time): auto-submit with saved answers; small grace period (default 30 s).
- Before the exam starts: a **short notice (3 lines)** with a Start button (rules: duration, penalty, leaving rule). No long rules page.

## 6. Design (the site must look excellent)
- Style: **modern and colorful**: soft gradients, rounded cards, clear icons, generous spacing, smooth but light animations. Not childish; teenagers and parents should find it trustworthy.
- **Design « cahier de maths » (decision 2026-12-17, replaces the indigo gradient)**: squared paper background, ink blue-black text, blue pen for links and selection, red margin colour for numerals and markers, serif headings (system fonts only, no web font), square-ish corners (2–4 px), hard offset shadows, no gradient, no glass, no emoji, no coloured icon tiles. Lists (home levels, level choices, chapters) are numbered lines / a table of contents with dotted leaders, not cards. Semantic green (correct), red (wrong), amber (warning). Verify contrast (WCAG AA). All values live in `src/styles/tokens.css`.
- **Light and dark modes**, following the phone/system setting.
- Typography: a clean modern sans-serif with excellent legibility; math always crisp via KaTeX.
- **Mobile-first**, fully usable on phones; teacher dashboard optimised for **computer**, usable on phone.
- Exam page: sticky **countdown timer**, **progress bar**, and a **question-number grid** for navigation showing answered / unanswered (tap to jump).
- Readability of equations on phones: **font-size +/- button**, **horizontal scroll** for long formulas (never break them), **tap to zoom** on figures and curves.
- Result screen: big **score /20**, counts of **correct / wrong / skipped**, and a **warm, respectful French encouragement** matched to the score. Corrections show as locked until released.
- Student home: list of **weak skills with a Practice button**; also exam list (upcoming / open / done) and progress chart.
- Teacher home: **current & upcoming exams**, **latest results with class average**, **most-missed questions needing review**.
- Tone of every message in French: warm, respectful, never sarcastic.
- Accessibility: keyboard navigation, focus states, reduced-motion respect, large tap targets.

## 6b. Languages (i18n)
- **French is the default** UI language; **English is a selectable option** (language switch on the login page and in settings, choice remembered per user/device).
- All UI texts live in locale files (`fr`, `en`), never hard-coded in components. Adding a language later (e.g. Arabic) must only need a new locale file; build the layout **RTL-ready** (logical CSS properties) so Arabic can be added without redesign.
- Exam content language is set **per exam** (e.g. French exam, English exam): question text, explanations and encouragement messages exist per language. UI language and exam language are independent.
- Encouragement messages by score range are translatable and warm in both languages.
- Teacher dashboard also available in French and English.

## 6c. Two spaces: public practice and the teacher's own students
- **Public space (open to all students, no account):** practice questions shown with the **answer and step-by-step explanation immediately after each question** (learning mode). No login, no personal data collected. Progress is stored **on the device only** (local storage), not in the database. Works offline when installed (PWA).
- **Private space (the teacher's students only):** class code + email + name; timed exams with hidden answers; scores, corrections after the window, personalized practice, progress in the database (everything in sections 4–8).
- The two banks are **separate**: the public practice bank is static content (e.g. JSON/Markdown files served by GitHub Pages, no Supabase load, free and light); exam questions live only in Supabase. The teacher can promote an exam question to the public bank after the exam, never before.
- Public content uses the same skill tags and difficulty as the private bank, so teacher's students can also use the public space for extra practice.
- No user-generated content or comments in the public space (no moderation burden). A "report a mistake" button is allowed (see 6d).
- ~~Home page offers two clear entries: "Entraînement libre" (public) and "Espace classe" (class code).~~ Replaced on 2026-12-02 by the navigation in 6g.

## 6d. Quality features (included from the first versions)
- **Error diagnosis (misconception-based distractors):** each wrong option can carry a short note naming the typical mistake it represents (e.g. sign error, confusing derivative and function). After the exam, when a student picked that option, show "Tu as probablement…". The teacher dashboard aggregates the most frequent misconceptions per class. In the public space the note shows right after answering.
- **"Rappel de cours" card:** each skill has a short reminder (key formulas in boxed form, 1–3 lines) shown before practice and next to explanations.
- **Report a question:** a student can flag a question as unclear or wrong (with an optional short comment); the teacher sees a review list and can fix or cancel and rescore.
- **Light + resilient:** installable **PWA**, small pages (no heavy fonts, images, or video; aim for very low data usage), and **offline-tolerant**: answers are queued on the device and synced when the connection returns, always bounded by the server timer.
- Data model must leave room for later features (parameterized questions with changing numbers, spaced revision of weak skills, 5-minute "flash" quizzes, pre-exam revision paths, numeric/expression answers, interactive graphs, student progress sheet, Arabic UI). Do not build these yet.

## 6f. Home page & resources (decision 2026-12-02, updated the same day — see 6g)
- Home page shows a **compact one-line teacher bar**: ✉ and the e-mail address (`SETTINGS.site.author.email`). The name was removed from it on 2026-12-31 (teacher's decision); it stays in the footer. No role line (removed 2026-12-30, teacher's decision), no school name, phone or address anywhere.
- **Email**: `soufiane.fahchouch.1@gmail.com`, a **single value** in `src/config/settings.js` (`SETTINGS.site.author.email`), used by the teacher bar, the footer and every « Signaler une erreur » link. Empty value → no mail link. (The old address remains in old git history only.)
- **Ressources** section: PDF documents and devoirs maison listed in `resources/catalog.json` (file in the repo or Google Drive link). Devoirs have a due date; their correction unlocks on a date (display only: add the correction file on that date). Public: never exam material. Guide: `docs/GUIDE_RESSOURCES.md`.

## 6g. Navigation, locks, practice and approval (decisions 2026-12-02)
**Navigation.** Home (teacher bar + levels + footer, nothing else) → Level → **three equal choices** (decision 2026-12-15): Entraînement de cours, Séries d'exercices (PDF per chapter, data `"series"` in `courses/catalog.json`, closed until the first one is added), Devoir. A choice with nothing to show says « Bientôt disponible » and is not a link. The Contrôle card is gone from this page (its demo address `#/controle/…` still exists). Details of the older cards:
- **Entraînement**: open, no code, no account; leads to **all the chapters of the level**, in chapter order → chapter page (whole chapter, or one Partie / Sous-partie) → Devoirs.
- **Contrôle 🔒**: since 2026-12-02 **closed** (`"controleLocked": true` on the level in `courses/catalog.json` → padlock + « Bientôt disponible », also on the direct URL; remove it to reopen the demo). Demo code screen, **DEMO only** (demo code `DEMO` shown on screen, nothing real behind it). **Never a real code in the repo.** No Supabase, timer, score, login or exam system in this phase.
- Levels: « 1ère Bac Sciences Mathématiques » (open), « 2ème Bac Sciences Mathématiques » (open since 2026-12-31, chapters added one by one). **There is no semester in the site** (removed 2026-12-09, teacher's decision): a level lists all its chapters, in order. Old addresses with a semester (`#/niveau/sm/1bac/s1…`) redirect to the new ones.
- **Locks are data, not code**: `"locked": true` on a level in `courses/catalog.json`, or on a **chapter** in its `index.json` → padlock + « Bientôt disponible », not clickable (typing the URL also shows « Bientôt disponible »). Remove the field to open.
- **Locked chapter** (since 2026-12-03): `"locked": true` on a chapter in `courses/<f>/<n>/<m>/index.json`. The chapter is listed with a padlock and cannot be opened; its address typed by hand shows « Bientôt disponible »; it is absent from the search index and from the offline cache; a devoir may not point at it (validator); and the Entraînement card of the level ignores it. The lock is **not** a password: this is a public static site with no account, so a locked chapter simply sends nothing. The teacher reads a locked chapter on his own computer with `python tools/serve.py --drafts` (http://localhost:8090/). **No chapter is locked today**: the teacher opened « Les fonctions numériques » on 2026-12-03 (see 6c). The mechanism and its tests stay, for the next chapter that must wait.
- **The semester is information only**: field `"semestre": "s1"` stays required on each practice chapter in `index.json` (its format is checked), but **the site no longer uses it**: chapters are listed by `number`, both semesters together. Progress keys (`f/n/m/chapter/partie#sous-partie`) never included the semester.
- Footer: teacher name · Ressources · « Signaler une erreur » (`src/lib/mail.js`: Gmail website in a new tab on a computer, mail app on a phone; teacher's request 2026-12-31).
- Removed from home: « Nouveautés », hero, links grid, progress card. **Ressources is locked for now**: `"locked": true` in `resources/catalog.json` → every link shows a padlock + « Bientôt disponible » (not clickable) and `#/ressources` shows « Bientôt disponible »; remove the flag to open. **Items with `demo: true` are never shown to students** (and their files are not deployed).
- **Teacher / class space**: closed in this phase. Routes `/teacher`, `/class`, `/student`, `/exam…`, `/result…`, `/practice`, `/train…` show « Bientôt disponible »; their code is kept for later; no link anywhere.

**Entraînement (practice chapters, `"mode": "entrainement"`).** No course text: lesson = Partie, paragraph = Sous-partie, `blocks` never shown. Each Sous-partie: QCMs (6 options a–f, one correct, « Passer », hint on request, detailed correction in the teacher's style, misconception note as a full sentence after « Erreur fréquente : »), then short proof exercises (statement → « Voir la méthode » → « Voir la correction »). Every question cites its capacités (Tawjihat) and is **new** (`origin: new|prof`; nothing copied from the teacher's PDFs or official papers). Progress on the device only: done mark ✓, last score, Reprendre, Refaire (reshuffled). No timer, no grade /20.

**Approval — a draft is NEVER published to students.**
- `drafts/` holds every question (drafts included); it is **never deployed** (`tools/build-site.sh` does not copy it, and refuses to build if `"status": "draft"` appears in the published folder).
- The teacher approves **question by question** on the local page `tools/review.html` (opened with `python tools/serve.py`, never deployed) or with `node tools/publish-approved.mjs --approve <id>`. Approvals live in `drafts/approved.json` with a fingerprint of the question: a question changed after approval goes back to « à relire ».
- `node tools/publish-approved.mjs` regenerates `courses/` with **approved questions only**. A Sous-partie with no approved question shows « Bientôt disponible ».
- Enforced by CI: the validator refuses any non-approved question/lesson/paper in `courses/`, and `publish-approved.mjs --check` fails if `courses/` differs from the approved version. The student screens also drop any non-approved question (second safety net).
- Old demo content that was a draft (the « Suites » demo lesson, the demo bac-style paper, the demo devoirs) was moved to `drafts/legacy/` (not published).
- **Local drafts preview** (2026-12-03): `python tools/serve.py --drafts` → http://localhost:8090/ shows the real site with ALL draft questions (Parties 1–4), each with a « brouillon » badge and its id. Read-only, approves nothing, refuses to run in CI, never deployed (token `mcf-draft-preview`; CI: `tools/check-no-draft-preview.sh` + `tests/test_draft_preview.py`).
- Guide: `docs/GUIDE_RELECTURE.md`.

**Chapters (1BAC SM).** Order = the table of contents of the teacher's own manual, 17 chapters (his decision of 2026-12-30, it replaces note 126; `docs/PLAN_1bac-sm.md` holds the current list); « Logique » (4 Parties, 48 QCM + 9 méthode, added 2026-12-30) is now chapter 1, « Produit scalaire dans l'espace et produit vectoriel » (6 Parties, 64 QCM + 16 méthode) added the same day, « Géométrie analytique de l'espace » (4 Parties, 40 QCM + 9 méthode) added the same day, « Vecteurs de l'espace » (4 Parties, 36 QCM + 7 méthode) added the same day, « Arithmétique dans ℤ » (4 Parties, 44 QCM + 8 méthode) added the same day, « Dénombrement » (4 Parties, 44 QCM + 8 méthode) added the same day, « Étude de fonctions » (4 Parties, 44 QCM + 7 méthode) added the same day, « Rotation » (4 Parties, 40 QCM + 8 méthode) added the same day, « Trigonométrie » (4 Parties, 40 QCM + 8 méthode) added the same day, « Produit scalaire : étude analytique » (4 Parties, 48 QCM + 8 méthode) added the same day, « Barycentre dans le plan » (5 Parties, 48 QCM + 9 méthode) added the same day and the numbers below move by one. 1. « Ensembles et applications » (4 Parties). 2. « Les fonctions numériques » (4 Parties). 3. « Généralités sur les suites numériques » (5 Parties, added 2026-12-06). All online: 158 QCM + 26 méthode. 4. « Limite d'une fonction numérique » (6 Parties, 72 QCM + 6 méthode, added 2026-12-10): **drafts only, chapter locked**, nothing sent to students until the teacher approves question by question. Adding a chapter = JSON files in `drafts/` + an entry in `courses/<f>/<n>/<m>/index.json`, then `node tools/publish-approved.mjs`; no code change.

**Phases.** Phase A (done 2026-12-02): navigation, locks, practice engine, progress, approval workflow, **Partie 1 (Ensembles) only** in the site (17 QCM + 2 proof exercises, all waiting for approval). Phase B (after the teacher says « continue »): Parties 2–4 (drafts already written before this decision, kept in `drafts/`, not in the site: `drafts/sm/1bac/maths/index-phase-b.json`) and Devoirs (« Préparer le devoir » mixed test, « Préparer le devoir maison » preliminary Sous-parties + Ressources link; engine done, data in `drafts/legacy/devoirs-phase-b.json`).

**Corrections and resources.** A correction file is never committed before its release date (validator: file present before `availableFrom` → error). Private sources (`sources-private/`) are reference only: their text is never copied into the site or any pushed file.

## 6e. Courses ("Cours" section)
- Structure: **Filière → Niveau → Matière → Chapitre → Leçon → Paragraphe (§) → QCM** under each §. Starts with Maths 1BAC SM and 2BAC SM. Adding Physique-Chimie or any level needs **data files only** (`courses/`), no code change.
- One JSON file per lesson (`mcf-lesson/1`), generated by the teacher's external agent: metadata, paragraphs with KaTeX text, QCM per paragraph (6 options, difficulty, hint, detailed correction). Schema, template, validator and French guide: `courses/schema/`, `templates/`, `tools/validate-courses.mjs`, `docs/GUIDE_COURS.md`. AI content stays **draft** until the teacher approves (`review.status`).
- QCM only, auto-graded on the device: hint, then detailed correction after answering. No grade impact.
- Courses work **offline after the first visit** (service worker). **Exams stay online-only.**
- Device-only extras (localStorage): "compris / pas compris" per § with progress on the home screen, favorites, search. Chapter summary sheets (fiches), printable.
- **Bac-style papers (decision 2026-11-29):** only the teacher's **own original papers** in the bac style are published (`license.status: own-work`, always labelled "pas un sujet officiel"). Official ministry papers are **not** published (copyright). The validator refuses to publish an entry without a clear licence.

## 7. Teacher features
- Exam builder (admin form) and import of questions from PDF/text prepared with Claude; teacher approval before publish.
- **Content import and review queue**: the teacher uploads an import file (CSV/JSON template in `templates/`, guide in `docs/`) of draft questions prepared outside the site. On import, a **validation report** lists problems per item (missing fields, wrong option count, answer key not among the options, misconception note on the correct option, unbalanced LaTeX, unknown skill, mini-bank size vs difficulty). Each draft appears in a **review list** with a full preview exactly as the student will see it, plus skill tag, difficulty, misconception notes, explanation and mini-bank. The teacher can **approve, edit or reject** each item; **only approved items** become available in the banks and exams (drafts and rejected items never reach students). Simple and usable on a phone.
- Classes: add any number; each with its own class code and students (built from entries).
- **Preview/test mode**: teacher takes the exam as a student; preview attempts are NOT stored in results/averages/rankings; draft exams invisible to students; optional preview link for a trusted tester.
- Dashboard: results per exam/class, **Excel/CSV export**, class average, ranking, per-question stats (% wrong), progress per student.
- **Reopen attempt**, **extra time** for a specific student, **fix student email**.
- **Rescoring**: cancel a question or change its key after the exam; all scores recalculated.
- **Suspicious signals** report (finished very fast; identical wrong-answer patterns) — neutral, for teacher judgment.
- Student leaderboard: **off by default**.

## 8. Question model and practice
- Question fields: LaTeX text, 6 options (each wrong option may have a **misconception note**), correct option, points, **skill/lesson tag**, **capacités** (ids of the official programme's capacités attendues, `sources-private/programme/tawjihat-sm-maths.json`; required for course/bac-style QCMs, recommended for exam imports), **difficulty (easy/medium/hard)**, step-by-step explanation, hint, optional figure, link to the skill's **"Rappel de cours"** card.
- Reusable **question bank** per lesson/skill.
- **Practice after the exam** (no grade impact): for each wrong question → explanation → **mini-bank** of similar questions from easier to harder. Mini-bank size: **easy 3, medium 4, hard 5**.
- Skill **mastered** when the student gets 2 of 3 practice questions right; optional simple badge "Compétence maîtrisée". Practice is optional.
- Teacher sees mastery per skill per class.
- **AI policy**: Phase A bank-only selection (no live AI). Phase B: AI generates mini-bank **drafts** in batch, checked by computation (e.g. SymPy), teacher approves before publish. Phase C (optional, later): live AI practice via Edge Function (key server-side, send only question text, never names/emails, practice-only, labeled "généré automatiquement, peut contenir des erreurs", cached, fallback to the bank). Free Gemini tier content may be used by Google to improve products — never send student data.

## 9. Operations
- Supabase free projects pause after ~7 days of inactivity: add a free keep-alive (scheduled GitHub Action pinging the DB) and verify it keeps running (scheduled workflows can be disabled after repo inactivity).
- Free limits (500 MB DB, 50k MAU, 5 GB bandwidth) are far above need (~50 students per class).
- GitHub Pages free requires a public repo (soft limits: ~100 GB/month bandwidth, 1 GB size).

## 10. Build steps (work in this order; plan first, approval before coding each step)
**Step 0 — Setup.** Repo structure, `.gitignore`, env handling, Supabase project connection (teacher gives Project URL + anon key only), GitHub Pages deploy workflow, keep-alive Action, design tokens (colors, type, spacing, dark/light), **i18n setup (fr default, en option, RTL-ready)**, migrations folder, CHANGELOG.md, test runner.
**Step 1 — Database + security.** Schema (classes, students, exams, questions, answer_keys, attempts, attempt_answers, skills, practice_items, mastery), RLS policies, grading RPCs, seed a **demo exam of 8 questions** (mix of difficulties, LaTeX, one with a figure). Tests proving RLS isolation.
**Step 2 — Student exam flow.** Home with two entries (public practice / class space), PWA install + offline-tolerant answer queue, class-code login, short pre-exam notice, exam page (timer, progress bar, question grid, font +/-, zoom figures), shuffle, autosave, leave-tab rule, reconnect, server timer, late-entry rule, result screen with score /20 and counts.
**Step 3 — Teacher dashboard.** Auth, home (current/upcoming exams, latest results + class average, most-missed questions), exam builder, preview mode + draft/publish, results table, Excel/CSV export, reopen attempt, extra time, fix email, rescoring, suspicious signals.
**Step 4 — Corrections and progress.** Release corrections after window closes, explanations, student progress chart, exam list.
**Step 5 — Practice.** Skill/difficulty tags, mini-banks (3/4/5), student home with weak skills + Practice button, mastery rule + optional badge, teacher mastery view.
**Step 5b — Public practice space.** Static practice bank (files in the repo), immediate answer + explanation + misconception note + "Rappel de cours", progress on device only, filters by level/skill/difficulty, "report a mistake", import template so the teacher can add public questions easily.
**Step 6 — Polish and hardening.** Accessibility pass, dark mode QA, performance, error states (offline, expired attempt), security review of every RLS policy, backup/export reminder, short teacher guide in Darija.
**Step 7 — AI-assisted bank drafts** (teacher approves) and, optionally later, live AI practice.

After each step: give the teacher a short checklist to test it himself (on phone and computer), then wait for his go-ahead.

## 12. Maintainability (the teacher will keep modifying this for years)
- The site is a long-term tool: the teacher must always be able to **change, add and extend** features with Claude Code. Favor clear, modular, well-commented code and a simple folder structure over clever tricks.
- Keep this brief (`SPEC.md`) and `CLAUDE.md` **up to date**: whenever a decision changes or a feature is added, update them in the same change.
- Database changes only through **versioned SQL migrations** in the repo (no schema content, no data); keep a `CHANGELOG.md`.
- Configuration in one place (default penalty, late-entry minutes, grace period, mini-bank sizes, encouragement thresholds) so values can be tuned without code surgery.
- Automated tests for scoring, shuffle, one-attempt rule, RLS isolation, and timer logic; run them before every deploy.
- A short `README` in Darija/French explaining how to deploy, export results, restore a paused Supabase project, and add a class/exam.
- New classes, exams, skills and languages must be addable without touching code (data-driven).

## 11. Definition of done (per step)
Works on phone and computer, light and dark mode; scoring math verified by tests; no answer key reachable by a student; nothing sensitive in the repo; teacher can test it with the demo exam.
