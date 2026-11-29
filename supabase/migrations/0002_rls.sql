-- ════════════════════════════════════════════════════════════════
-- 0002_rls.sql — ROW LEVEL SECURITY on EVERY table
-- Status: written, NOT yet executed.
--
-- Roles in Supabase:
--   anon           = visitor not signed in (public practice space)
--   authenticated  = signed-in user: a STUDENT (anonymous sign-in, linked
--                    to a students row) or the TEACHER (listed in teachers)
--
-- Principle: deny by default. RLS is enabled everywhere; a table with no
-- policy for a role returns NOTHING to that role. Students never write
-- tables directly: every exam action goes through SECURITY DEFINER
-- functions (0003_functions.sql) that check time, ownership and rules.
-- Proof: supabase/tests/rls_isolation_test.sql
-- ════════════════════════════════════════════════════════════════

-- ── Helper functions ────────────────────────────────────────────
-- Is the current user the teacher?
create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.teachers t where t.user_id = auth.uid());
$$;

-- Which student is using this device? (null for teacher / visitors)
create or replace function public.my_student_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select d.student_id from public.student_devices d where d.auth_uid = auth.uid();
$$;

-- The class of the current student
create or replace function public.my_class_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.class_id from public.students s where s.id = public.my_student_id();
$$;

revoke execute on function public.is_teacher(), public.my_student_id(), public.my_class_id() from public;
grant execute on function public.is_teacher(), public.my_student_id(), public.my_class_id() to authenticated;

-- ── Enable RLS everywhere ───────────────────────────────────────
alter table public.teachers         enable row level security;
alter table public.classes          enable row level security;
alter table public.students         enable row level security;
alter table public.student_devices  enable row level security;
alter table public.skills           enable row level security;
alter table public.questions        enable row level security;
alter table public.answer_keys      enable row level security;
alter table public.exams            enable row level security;
alter table public.exam_questions   enable row level security;
alter table public.extra_time       enable row level security;
alter table public.attempts         enable row level security;
alter table public.attempt_answers  enable row level security;
alter table public.practice_items   enable row level security;
alter table public.practice_answers enable row level security;
alter table public.mastery          enable row level security;
alter table public.reports          enable row level security;
alter table public.question_drafts  enable row level security;

-- Visitors (anon) get no table access at all, except the public skills list.
revoke all on all tables in schema public from anon;
grant select on public.skills to anon;

-- Extra safety for the secret tables: even if a policy is added by mistake,
-- signed-in users cannot touch these columns/tables without the teacher policy.
revoke all on public.answer_keys from anon;

-- ── TEACHER: full access to every table (through RLS) ───────────
-- One policy per table, same rule: the user must be in public.teachers.
create policy teacher_all on public.classes          for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.students         for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.student_devices  for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.skills           for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.questions        for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.answer_keys      for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.exams            for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.exam_questions   for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.extra_time       for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.attempts         for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.attempt_answers  for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.practice_items   for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.practice_answers for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.mastery          for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.reports          for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.question_drafts  for all to authenticated using (public.is_teacher()) with check (public.is_teacher());

-- The teacher can see their own teachers row (to know they are a teacher).
-- Nobody can add a teacher through the API: rows are inserted by hand in the SQL editor.
create policy teacher_self_read on public.teachers for select to authenticated using (user_id = auth.uid());

-- ── STUDENTS: read-only, own data only ──────────────────────────
-- Own student row (name, email). Name changes go through update_my_name().
create policy student_read_self on public.students
  for select to authenticated using (id = public.my_student_id());

-- Own device link.
create policy student_read_own_device on public.student_devices
  for select to authenticated using (auth_uid = auth.uid());

-- Own class (name). The class code is already known to the student.
create policy student_read_own_class on public.classes
  for select to authenticated using (id = public.my_class_id());

-- PUBLISHED exams of their own class (title, window, duration, penalty).
-- Draft exams are invisible to students. This table contains no secret.
create policy student_read_published_exams on public.exams
  for select to authenticated using (state = 'published' and class_id = public.my_class_id());

-- Skills / "Rappel de cours": public for everybody.
create policy everyone_read_skills on public.skills
  for select to anon, authenticated using (true);

-- Own attempts only (score, times). Never other students'.
create policy student_read_own_attempts on public.attempts
  for select to authenticated using (not is_preview and student_id = public.my_student_id());

-- Own saved answers only.
create policy student_read_own_answers on public.attempt_answers
  for select to authenticated using (
    exists (select 1 from public.attempts a
            where a.id = attempt_answers.attempt_id
              and not a.is_preview
              and a.student_id = public.my_student_id()));

-- Own practice history and mastery badges.
create policy student_read_own_practice on public.practice_answers
  for select to authenticated using (student_id = public.my_student_id());
create policy student_read_own_mastery on public.mastery
  for select to authenticated using (student_id = public.my_student_id());

-- NO student policy (= no access at all) on:
--   questions, answer_keys, exam_questions, extra_time, practice_items,
--   reports, question_drafts, teachers (except own row, which a student does not have).
-- Exam questions reach students only through start_attempt(), WITHOUT keys,
-- and only after the attempt has started. Corrections only through
-- get_my_result() once the window is closed or the teacher releases them.
