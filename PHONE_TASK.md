# PHONE_TASK.md — Work to do NOW (no computer, no Supabase account, no secrets)

Context: read `SPEC.md` and `CLAUDE.md` first. This file defines what to build **today**, in a session started from the teacher's phone. Everything below must work **without** any Supabase account, API key, or secret. Tomorrow the teacher will create the Supabase account and give more files; then the mock layer is swapped for the real one.

## Rules for this session
- Start in **plan mode**: show a short plan of this file's tasks, wait for approval, then implement in the order below. Commit after each task with a clear message.
- **Do not ask the teacher to create accounts, paste keys, or run anything.** If something needs that, skip it and list it under "Waiting for Supabase" in `CHANGELOG.md`.
- Never commit secrets. Public repo. Fake demo content only (see Task 6).
- Teacher speaks Darija; keep messages to him short and simple. Site UI is French (English selectable).
- At the end, write a short **"Where we stopped"** section in `CHANGELOG.md` listing what is done, what is mocked, and what needs Supabase, so work can continue on a computer.

## Task 1 — Project skeleton
- Folder structure, `.gitignore` (ignore `.env*`, node_modules, build output, local DB files), `README.md` (French, short: what the site is, how to run it, how to deploy), `CHANGELOG.md`.
- Pick the simplest stack that deploys on **GitHub Pages** without paid tools; justify the choice in 5 lines in the README.
- GitHub Actions workflow to build/deploy to GitHub Pages (no secrets needed; Supabase URL/anon key will be added later as repository variables).
- Scheduled **keep-alive** workflow written but **disabled/placeholder** until the Supabase URL exists (document how to enable).

## Task 2 — Design system (the site must look excellent)
Follow SPEC section 6 exactly: modern and colorful, indigo→violet-blue gradient, teal accent, semantic green/red/amber, rounded cards, clear icons, light + dark mode (follows system), mobile-first, accessible (WCAG AA contrast, focus states, reduced motion, large tap targets).
- Design tokens (colors, spacing, radius, shadows, type scale), base components: button, card, input, badge, progress bar, timer chip, question-number grid cell (answered / unanswered / current), toast/notice, modal, tabs.
- A **style guide page** (`/styleguide`) showing every component in light and dark.
- KaTeX integrated; long formulas scroll horizontally (never break); font-size +/- control; tap-to-zoom for figures.

## Task 3 — i18n foundation
- French default, English selectable, language switch saved locally; all texts in locale files; RTL-ready logical CSS (so Arabic can be added later with only a new locale file).
- Warm, respectful score-based encouragement messages in French and English (thresholds in config).

## Task 4 — Pure logic with unit tests (no backend needed)
Write framework-independent modules with thorough tests:
- Scoring: points per question, wrong-answer penalty (default 0.25, configurable), "Je ne sais pas" = 0, floor at 0, final score /20 rounded to 2 decimals.
- Deterministic shuffle of questions and options from a seed.
- Timer logic: individual countdown capped by window end, server-time offset handling, grace period, late-entry rule.
- Leave-tab rule state machine: 1st leave = warning, 2nd = close.
- Practice/mastery rules: mini-bank size by difficulty (easy 3, medium 4, hard 5); mastered when 2 of 3 correct.
- Rescoring (cancel a question / change key) recalculates a score set.
- Config file with all tunable values in one place.

## Task 5 — Screens running on a MOCK data layer
Create a data-access interface (e.g. `api/`) with a **mock implementation** (in-memory/local) so screens work end-to-end now; the real Supabase implementation will be added later behind the same interface. Build, mobile-first:
1. Login (class code + email + name), one-line data notice, language switch.
2. Short 3-line pre-exam notice with Start button.
3. **Exam page**: sticky countdown timer, progress bar, **question-number grid** (answered/unanswered, tap to jump), 6 options + "Je ne sais pas", autosave simulation, shuffle, font +/-, zoom on figures, leave-tab warning then close.
4. **Result screen**: big score /20, correct / wrong / skipped counts, warm encouragement.
5. **Student home**: exam list (upcoming/open/done), progress chart, weak skills with a Practice button.
6. **Practice screen**: explanation, then similar questions easier→harder, mastery badge.
7. **Teacher dashboard (computer-first, phone-usable)**: current/upcoming exams, latest results + class average, most-missed questions, results table, exam preview/draft mode, reopen attempt, extra time, rescoring controls, export button (CSV generated from mock data).
The mock layer must be **clearly separated** and impossible to ship to production by mistake (build flag, loud banner "DEMO DATA").

## Task 5b — Public practice space (read SPEC 6c and 6d)
- Home with two clear entries: "Entraînement libre" (public, no login) and "Espace classe" (class code).
- Public practice screen: filters (level / skill / difficulty), one question at a time, **immediate answer + step-by-step explanation + misconception note + "Rappel de cours"**, progress stored on the device only (local storage), "report a mistake" button (mock).
- Public bank is **static files in the repo** (invented demo content for now); exam content is never placed there.
- Also add to the exam result/practice flows: misconception notes ("Tu as probablement…") and the "Rappel de cours" card; PWA manifest + offline-tolerant answer queue (queued answers synced when back online, bounded by the timer).
- Add a **question import template** (simple CSV or JSON, with an example file using demo content) and a short guide in `docs/` on how to fill it.

## Task 6 — Fake demo content only
- A **demo exam of 8 questions** (mixed easy/medium/hard, LaTeX, one with a simple SVG figure, skill tags, explanations, mini-banks of 3/4/5). All content is **invented demo content** stored in a clearly named demo file, e.g. `demo/` — never the teacher's real questions. Document that real questions and answer keys must never be committed to this public repo.

## Task 7 — Backend plan files (written, NOT executed)
Prepare for tomorrow, without any account:
- `supabase/migrations/` versioned SQL: tables (classes, students, exams, questions, answer_keys, attempts, attempt_answers, skills, practice_items, mastery), indexes, **RLS policies**, and server-side grading/functions (start attempt, save answer, submit, reveal corrections after window, teacher actions). Include comments explaining each policy.
- `supabase/tests/` SQL or script tests describing how to prove RLS isolation (student cannot read other students' data or the answer key).
- `docs/SUPABASE_SETUP.md`: step-by-step setup for tomorrow in simple language (create project, where to find Project URL and anon key, how to run migrations, what NOT to share).
- Do not include real keys; use placeholders.

## Definition of done for this session
- App runs locally on mock data; all screens above usable on a phone-sized viewport and desktop, light and dark.
- Unit tests pass; build and deploy workflow valid.
- Nothing secret or real in the repo.
- `CHANGELOG.md` has "Where we stopped" and "Waiting for Supabase".
- Short final message to the teacher (Darija, simple): what was built, what to look at first, what tomorrow needs.
