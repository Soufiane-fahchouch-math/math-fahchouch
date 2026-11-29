-- ════════════════════════════════════════════════════════════════
-- 0001_schema.sql — Math Contrôle · Fahchouch — TABLES
-- Status: written, NOT yet executed (waiting for the Supabase project).
-- Run the migrations IN ORDER in the Supabase SQL editor:
--   0001_schema.sql → 0002_rls.sql → 0003_functions.sql
-- This file contains structure only: no questions, no student data.
--
-- Security model (SPEC §3):
--   • exam questions hold NO correct answer; keys live in answer_keys,
--     which students can never read (see 0002_rls.sql);
--   • students use Supabase ANONYMOUS sign-in (one auth user per device),
--     linked to a students row by join_class() (class code + email + name);
--   • the teacher is a normal Supabase Auth user listed in public.teachers.
-- ════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto with schema extensions;

-- ── Tunable defaults in ONE place (keep in sync with src/config/settings.js) ──
create or replace function public.cfg(p_key text)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case p_key
    when 'default_penalty'      then 0.25
    when 'late_entry_minutes'   then 5
    when 'grace_seconds'        then 30
    when 'leave_limit'          then 2
    when 'score_scale'          then 20
    when 'minibank_easy'        then 3
    when 'minibank_medium'      then 4
    when 'minibank_hard'        then 5
    when 'mastery_need'         then 2
    when 'mastery_window'       then 3
    when 'reports_per_hour_max' then 60
  end
$$;

-- ── People ───────────────────────────────────────────────────────
create table public.teachers (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);
comment on table public.teachers is 'Supabase Auth users who are teachers/admins. Added by hand in the SQL editor.';

create table public.classes (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(name) between 1 and 80),
  code         text not null unique check (code = upper(code) and length(code) between 6 and 20),
  school_year  text,
  archived     boolean not null default false,
  created_at   timestamptz not null default now()
);
comment on column public.classes.code is 'Class code given to students at exam time. Use at least 6 random characters.';

create table public.students (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes (id) on delete cascade,
  email       text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$'),
  name        text not null check (length(name) between 1 and 80),
  created_at  timestamptz not null default now(),
  unique (class_id, email)
);
comment on table public.students is 'Built from entries (class code + email + name). Email is fixed; the teacher can correct it.';

create table public.student_devices (
  auth_uid    uuid primary key references auth.users (id) on delete cascade,
  student_id  uuid not null references public.students (id) on delete cascade,
  linked_at   timestamptz not null default now()
);
comment on table public.student_devices is 'One anonymous auth user (device/browser) → one student. A student may use several devices.';

-- ── Content ─────────────────────────────────────────────────────
create table public.skills (
  id         text primary key check (id ~ '^[a-z0-9-]+$'),
  level      text,
  label_fr   text not null,
  label_en   text,
  rappel_fr  text,
  rappel_en  text
);
comment on table public.skills is 'Skills/lessons shared with the public practice bank (practice-bank/skills.json). Public by design.';

create table public.questions (
  id                  uuid primary key default gen_random_uuid(),
  skill_id            text references public.skills (id),
  difficulty          text not null check (difficulty in ('easy', 'medium', 'hard')),
  points              numeric(6,2) not null default 1 check (points > 0),
  language            text not null default 'fr',
  text                text not null,
  options             jsonb not null check (jsonb_typeof(options) = 'array'),
  figure_svg          text,
  figure_alt          text,
  hint                text,
  review_status       text not null default 'draft' check (review_status in ('draft', 'approved', 'rejected')),
  is_public_released  boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
comment on column public.questions.options is '[{"id":"a","text":"..."}, …] — 6 options for exams. NEVER contains the correct answer.';
comment on column public.questions.review_status is 'Only approved questions may be used in exams and banks (SPEC §7 review queue).';

create table public.answer_keys (
  question_id     uuid primary key references public.questions (id) on delete cascade,
  correct_option  text not null,
  misconceptions  jsonb not null default '{}'::jsonb,
  explanation     jsonb not null default '[]'::jsonb
);
comment on table public.answer_keys is 'SECRET: correct answer, misconception notes and explanation. Students can never select this table.';

-- ── Exams ───────────────────────────────────────────────────────
create table public.exams (
  id                    uuid primary key default gen_random_uuid(),
  class_id              uuid not null references public.classes (id) on delete cascade,
  title                 text not null check (length(title) between 1 and 120),
  language              text not null default 'fr',
  opens_at              timestamptz not null,
  closes_at             timestamptz not null,
  duration_minutes      integer not null check (duration_minutes between 1 and 600),
  late_entry_minutes    integer not null default 5 check (late_entry_minutes >= 0),
  grace_seconds         integer not null default 30 check (grace_seconds between 0 and 600),
  penalty               numeric(4,3) not null default 0.25 check (penalty between 0 and 1),
  state                 text not null default 'draft' check (state in ('draft', 'published')),
  corrections_released  boolean not null default false,
  leaderboard_enabled   boolean not null default false,
  created_at            timestamptz not null default now(),
  check (closes_at > opens_at)
);

create table public.exam_questions (
  exam_id       uuid not null references public.exams (id) on delete cascade,
  question_id   uuid not null references public.questions (id),
  position      integer not null,
  cancelled     boolean not null default false,
  key_override  text,
  primary key (exam_id, question_id)
);
comment on column public.exam_questions.key_override is 'Rescoring: new correct option for THIS exam only (key error found after the exam).';

create table public.extra_time (
  exam_id     uuid not null references public.exams (id) on delete cascade,
  student_id  uuid not null references public.students (id) on delete cascade,
  seconds     integer not null default 0 check (seconds between 0 and 14400),
  primary key (exam_id, student_id)
);

create table public.attempts (
  id                   uuid primary key default gen_random_uuid(),
  exam_id              uuid not null references public.exams (id) on delete cascade,
  student_id           uuid references public.students (id) on delete cascade,
  is_preview           boolean not null default false,
  preview_teacher_uid  uuid references auth.users (id) on delete cascade,
  seed                 text not null,
  started_at           timestamptz not null default now(),
  ends_at              timestamptz not null,
  submitted_at         timestamptz,
  submit_reason        text check (submit_reason in ('manual', 'timeout', 'left')),
  leave_count          integer not null default 0,
  score                numeric(5,2),
  raw_points           numeric(10,3),
  correct_count        integer,
  wrong_count          integer,
  skipped_count        integer,
  reopened_count       integer not null default 0,
  check ((is_preview and student_id is null and preview_teacher_uid is not null)
      or (not is_preview and student_id is not null))
);
comment on column public.attempts.seed is 'Server-side seed: question and option order are derived from it (same order on reconnect).';
comment on column public.attempts.is_preview is 'Teacher preview: never counted in results, averages or rankings.';

-- One attempt per exam per student (previews excluded)
create unique index attempts_one_per_student on public.attempts (exam_id, student_id) where not is_preview;

create table public.attempt_answers (
  attempt_id   uuid not null references public.attempts (id) on delete cascade,
  question_id  uuid not null references public.questions (id),
  option_id    text,           -- option id, 'idk' (Je ne sais pas) or null (cleared)
  saved_at     timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

-- ── Practice ────────────────────────────────────────────────────
create table public.practice_items (
  id                  uuid primary key default gen_random_uuid(),
  skill_id            text not null references public.skills (id),
  source_question_id  uuid references public.questions (id) on delete set null,
  difficulty          text not null check (difficulty in ('easy', 'medium', 'hard')),
  position            integer not null default 0,
  text                text not null,
  options             jsonb not null check (jsonb_typeof(options) = 'array'),
  correct_option      text not null,
  explanation         jsonb not null default '[]'::jsonb,
  misconceptions      jsonb not null default '{}'::jsonb,
  review_status       text not null default 'draft' check (review_status in ('draft', 'approved', 'rejected'))
);
comment on table public.practice_items is 'Mini-bank items (easy 3 / medium 4 / hard 5 per missed question). Read only through RPCs.';

create table public.practice_answers (
  id           bigint generated always as identity primary key,
  student_id   uuid not null references public.students (id) on delete cascade,
  item_id      uuid not null references public.practice_items (id) on delete cascade,
  skill_id     text not null references public.skills (id),
  correct      boolean not null,
  answered_at  timestamptz not null default now()
);

create table public.mastery (
  student_id   uuid not null references public.students (id) on delete cascade,
  skill_id     text not null references public.skills (id),
  mastered_at  timestamptz not null default now(),
  primary key (student_id, skill_id)
);

-- ── Reports & review queue ──────────────────────────────────────
create table public.reports (
  id           bigint generated always as identity primary key,
  question_ref text not null check (length(question_ref) between 1 and 64),
  source       text not null check (source in ('public', 'exam', 'practice')),
  reason       text not null check (reason in ('unclear', 'wrong_answer', 'typo', 'other')),
  comment      text check (comment is null or length(comment) <= 500),
  student_id   uuid references public.students (id) on delete set null,
  status       text not null default 'open' check (status in ('open', 'resolved')),
  created_at   timestamptz not null default now()
);

create table public.question_drafts (
  id                    uuid primary key default gen_random_uuid(),
  payload               jsonb not null,
  errors                jsonb not null default '[]'::jsonb,
  warnings              jsonb not null default '[]'::jsonb,
  status                text not null default 'draft' check (status in ('draft', 'approved', 'rejected')),
  imported_by           uuid references auth.users (id) on delete set null,
  imported_at           timestamptz not null default now(),
  reviewed_at           timestamptz,
  approved_question_id  uuid references public.questions (id) on delete set null
);
comment on table public.question_drafts is 'SPEC §7 import & review queue. Drafts never reach students; approval creates questions + answer_keys + practice_items.';

-- ── Indexes ─────────────────────────────────────────────────────
create index on public.students (class_id);
create index on public.student_devices (student_id);
create index on public.exams (class_id, opens_at);
create index on public.exam_questions (question_id);
create index on public.attempts (exam_id);
create index on public.attempts (student_id);
create index on public.attempts (ends_at) where submitted_at is null;
create index on public.attempt_answers (question_id);
create index on public.practice_items (skill_id, review_status);
create index on public.practice_items (source_question_id);
create index on public.practice_answers (student_id, skill_id, answered_at);
create index on public.reports (status, created_at);
create index on public.question_drafts (status, imported_at);

-- keep questions.updated_at fresh
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger questions_touch before update on public.questions
  for each row execute function public.touch_updated_at();
