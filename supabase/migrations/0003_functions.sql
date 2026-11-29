-- ════════════════════════════════════════════════════════════════
-- 0003_functions.sql — SERVER-SIDE RULES & GRADING (RPC)
-- Status: written, NOT yet executed.
--
-- Every function is SECURITY DEFINER with an empty search_path (all names
-- fully qualified) so it can read the secret tables while checking, itself,
-- WHO calls and WHEN. Errors are raised with a short code as message
-- ('not_logged', 'late', 'closed', …) that the site translates.
-- Times sent to the browser are milliseconds since epoch (like JS Date.now()).
-- The scoring rules are the same as src/lib/scoring.js (tested in JS):
--   correct +points · wrong −penalty×points · idk/blank 0 · floor 0 · /20 · 2 decimals
-- ════════════════════════════════════════════════════════════════

-- ── small helpers ───────────────────────────────────────────────
create or replace function public._ms(ts timestamptz)
returns bigint language sql immutable set search_path = ''
as $$ select (extract(epoch from ts) * 1000)::bigint $$;

create or replace function public._require_teacher()
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_teacher() then raise exception 'forbidden'; end if;
end;
$$;

-- Server clock (the source of truth for every timer)
create or replace function public.get_server_time()
returns bigint language sql stable set search_path = ''
as $$ select (extract(epoch from now()) * 1000)::bigint $$;  -- self-contained: callable by visitors

-- ── grading ─────────────────────────────────────────────────────
create or replace function public._grade(p_attempt_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_penalty numeric;
  v_raw numeric := 0;
  v_max numeric := 0;
  v_c int := 0; v_w int := 0; v_s int := 0;
  r record;
begin
  select e.penalty into v_penalty
  from public.attempts a join public.exams e on e.id = a.exam_id
  where a.id = p_attempt_id;

  for r in
    select q.points, coalesce(eq.key_override, ak.correct_option) as key, aa.option_id
    from public.attempts a
    join public.exam_questions eq on eq.exam_id = a.exam_id and not eq.cancelled
    join public.questions q on q.id = eq.question_id
    join public.answer_keys ak on ak.question_id = q.id
    left join public.attempt_answers aa on aa.attempt_id = a.id and aa.question_id = q.id
    where a.id = p_attempt_id
  loop
    v_max := v_max + r.points;
    if r.option_id is null or r.option_id = 'idk' then
      v_s := v_s + 1;                                  -- "Je ne sais pas" or blank: 0
    elsif r.option_id = r.key then
      v_c := v_c + 1; v_raw := v_raw + r.points;       -- correct
    else
      v_w := v_w + 1; v_raw := v_raw - v_penalty * r.points;  -- wrong: penalty
    end if;
  end loop;

  update public.attempts
  set raw_points = v_raw, correct_count = v_c, wrong_count = v_w, skipped_count = v_s,
      score = case when v_max > 0 then round(greatest(v_raw, 0) / v_max * public.cfg('score_scale'), 2) else 0 end
  where id = p_attempt_id;
end;
$$;

-- Close an attempt whose time (+ grace) is over: scored on saved answers.
create or replace function public._finalize(p_attempt_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare a public.attempts; v_grace int;
begin
  select * into a from public.attempts where id = p_attempt_id;
  if not found or a.submitted_at is not null then return; end if;
  select grace_seconds into v_grace from public.exams where id = a.exam_id;
  if now() > a.ends_at + make_interval(secs => v_grace) then
    update public.attempts set submitted_at = a.ends_at, submit_reason = 'timeout' where id = a.id;
    perform public._grade(a.id);
  end if;
end;
$$;

create or replace function public._finalize_expired()
returns integer language plpgsql security definer set search_path = ''
as $$
declare r record; n int := 0;
begin
  for r in
    select a.id from public.attempts a join public.exams e on e.id = a.exam_id
    where a.submitted_at is null and now() > a.ends_at + make_interval(secs => e.grace_seconds)
  loop
    perform public._finalize(r.id);
    n := n + 1;
  end loop;
  return n;
end;
$$;

create or replace function public._submit(p_attempt_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare a public.attempts; v_grace int;
begin
  select * into a from public.attempts where id = p_attempt_id;
  if a.submitted_at is not null then return; end if;
  select grace_seconds into v_grace from public.exams where id = a.exam_id;
  update public.attempts
  set submitted_at = least(now(), a.ends_at + make_interval(secs => v_grace)),
      submit_reason = case when p_reason in ('manual', 'timeout', 'left') then p_reason else 'manual' end
  where id = a.id;
  perform public._grade(a.id);
end;
$$;

create or replace function public._summary(p_attempt_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('score', score, 'correct', correct_count, 'wrong', wrong_count,
         'skipped', skipped_count, 'total', coalesce(correct_count, 0) + coalesce(wrong_count, 0) + coalesce(skipped_count, 0),
         'reason', submit_reason)
  from public.attempts where id = p_attempt_id;
$$;

-- Corrections: released by the teacher, or window closed (+grace) and nobody still writing.
create or replace function public._corrections_available(p_exam_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select e.corrections_released
      or (now() > e.closes_at + make_interval(secs => e.grace_seconds)
          and not exists (select 1 from public.attempts a
                          where a.exam_id = e.id and not a.is_preview
                            and a.submitted_at is null and a.ends_at > now()))
  from public.exams e where e.id = p_exam_id;
$$;

-- Lock + ownership check: the caller must own the attempt (student) or the preview (teacher).
create or replace function public._my_attempt(p_attempt_id uuid)
returns public.attempts language plpgsql security definer set search_path = ''
as $$
declare a public.attempts;
begin
  select * into a from public.attempts where id = p_attempt_id for update;
  if not found then raise exception 'not_found'; end if;
  if a.is_preview then
    if a.preview_teacher_uid is distinct from auth.uid() then raise exception 'forbidden'; end if;
  elsif a.student_id is distinct from public.my_student_id() then
    raise exception 'forbidden';
  end if;
  return a;
end;
$$;

-- What the browser receives during an exam: NO key, NO misconception, NO explanation.
-- Question order and option order come from the attempt seed (same order on reconnect).
create or replace function public._attempt_payload(p_attempt_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'attemptId', a.id, 'examId', e.id, 'title', e.title, 'preview', a.is_preview,
    'serverNow', public._ms(now()), 'endsAt', public._ms(a.ends_at),
    'graceSeconds', e.grace_seconds, 'leaveCount', a.leave_count, 'leaveLimit', public.cfg('leave_limit'),
    'penalty', e.penalty, 'durationMinutes', e.duration_minutes,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', q.id, 'text', q.text, 'points', q.points, 'figure', q.figure_svg, 'figureAlt', q.figure_alt,
               'options', (select jsonb_agg(jsonb_build_object('id', o->>'id', 'text', o->>'text')
                                            order by md5(a.seed || q.id::text || (o->>'id')))
                           from jsonb_array_elements(q.options) o))
             order by md5(a.seed || q.id::text))
      from public.exam_questions eq join public.questions q on q.id = eq.question_id
      where eq.exam_id = e.id and not eq.cancelled), '[]'::jsonb),
    'answers', coalesce((select jsonb_object_agg(aa.question_id, aa.option_id)
                         from public.attempt_answers aa where aa.attempt_id = a.id), '{}'::jsonb))
  from public.attempts a join public.exams e on e.id = a.exam_id
  where a.id = p_attempt_id;
$$;

-- ── public (no account) ─────────────────────────────────────────
-- Called by the GitHub keep-alive workflow; also closes expired attempts.
create or replace function public.keep_alive()
returns text language plpgsql security definer set search_path = ''
as $$
begin
  perform public._finalize_expired();
  return 'ok';
end;
$$;

-- "Report a mistake" (public space and class space). Simple global rate limit.
create or replace function public.report_question(p_ref text, p_source text, p_reason text, p_comment text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from public.reports where created_at > now() - interval '1 hour') >= public.cfg('reports_per_hour_max') then
    raise exception 'generic';
  end if;
  insert into public.reports (question_ref, source, reason, comment, student_id)
  values (left(p_ref, 64), p_source, p_reason, nullif(left(coalesce(p_comment, ''), 500), ''), public.my_student_id());
  return jsonb_build_object('ok', true);
end;
$$;

-- ── student: session ────────────────────────────────────────────
-- Requires a signed-in (anonymous) user. Links this device to the student.
create or replace function public.join_class(p_code text, p_email text, p_name text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_class public.classes;
  v_student public.students;
  v_email text := lower(trim(coalesce(p_email, '')));
  v_name text := left(regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'), 80);
  v_returning boolean := true;
begin
  if auth.uid() is null then raise exception 'not_logged'; end if;
  select * into v_class from public.classes where code = upper(trim(coalesce(p_code, ''))) and not archived;
  if not found then raise exception 'invalid_code'; end if;
  if v_email = '' then raise exception 'email_required'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then raise exception 'email_invalid'; end if;

  select * into v_student from public.students where class_id = v_class.id and email = v_email;
  if not found then
    if v_name = '' then raise exception 'name_required'; end if;
    insert into public.students (class_id, email, name) values (v_class.id, v_email, v_name) returning * into v_student;
    v_returning := false;
  end if;
  -- Email is fixed after the first entry; an existing student keeps their stored name.
  insert into public.student_devices (auth_uid, student_id) values (auth.uid(), v_student.id)
  on conflict (auth_uid) do update set student_id = excluded.student_id, linked_at = now();

  return jsonb_build_object(
    'student', jsonb_build_object('id', v_student.id, 'name', v_student.name, 'email', v_student.email),
    'class', jsonb_build_object('id', v_class.id, 'name', v_class.name),
    'returning', v_returning);
end;
$$;

create or replace function public.update_my_name(p_name text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_name text := left(regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'), 80); s public.students;
begin
  if public.my_student_id() is null then raise exception 'not_logged'; end if;
  if v_name = '' then raise exception 'name_required'; end if;
  update public.students set name = v_name where id = public.my_student_id() returning * into s;
  return jsonb_build_object('student', jsonb_build_object('id', s.id, 'name', s.name, 'email', s.email));
end;
$$;

-- ── student: exams ──────────────────────────────────────────────
create or replace function public.list_my_exams()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_student uuid := public.my_student_id(); v jsonb;
begin
  if v_student is null then raise exception 'not_logged'; end if;
  perform public._finalize(a.id) from public.attempts a where a.student_id = v_student and a.submitted_at is null;
  select coalesce(jsonb_agg(x.j order by x.rank, x.opens_at), '[]'::jsonb) into v
  from (
    select e.opens_at,
      case st when 'in_progress' then 0 when 'open' then 1 when 'upcoming' then 2 when 'done' then 3 else 4 end as rank,
      jsonb_build_object('id', e.id, 'title', e.title, 'status', st,
        'opensAt', public._ms(e.opens_at), 'closesAt', public._ms(e.closes_at), 'durationMinutes', e.duration_minutes,
        'questionCount', (select count(*) from public.exam_questions eq where eq.exam_id = e.id and not eq.cancelled),
        'score', case when st = 'done' then a.score end) as j
    from public.exams e
    left join public.attempts a on a.exam_id = e.id and a.student_id = v_student and not a.is_preview
    cross join lateral (select case
        when a.id is not null and a.submitted_at is not null then 'done'
        when a.id is not null then 'in_progress'
        when now() < e.opens_at then 'upcoming'
        when now() < e.closes_at and now() <= e.opens_at + make_interval(mins => e.late_entry_minutes) then 'open'
        else 'missed' end as st) s
    where e.class_id = public.my_class_id() and e.state = 'published'
  ) x;
  return v;
end;
$$;

create or replace function public.start_attempt(p_exam_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_student uuid := public.my_student_id();
  e public.exams;
  a public.attempts;
  v_extra int;
begin
  if v_student is null then raise exception 'not_logged'; end if;
  select * into e from public.exams where id = p_exam_id and state = 'published' and class_id = public.my_class_id();
  if not found then raise exception 'not_found'; end if;

  -- Reconnect: same attempt, timer kept running on the server.
  select * into a from public.attempts where exam_id = e.id and student_id = v_student and not is_preview for update;
  if found then
    perform public._finalize(a.id);
    select * into a from public.attempts where id = a.id;
    if a.submitted_at is not null then raise exception 'already_done'; end if;
    return public._attempt_payload(a.id);
  end if;

  -- New attempt: window + late-entry rule (server time).
  if now() < e.opens_at then raise exception 'not_open'; end if;
  if now() >= e.closes_at then raise exception 'closed'; end if;
  if now() > e.opens_at + make_interval(mins => e.late_entry_minutes) then raise exception 'late'; end if;

  select seconds into v_extra from public.extra_time where exam_id = e.id and student_id = v_student;
  begin
    insert into public.attempts (exam_id, student_id, seed, ends_at)
    values (e.id, v_student, encode(extensions.gen_random_bytes(8), 'hex'),
            least(now() + make_interval(mins => e.duration_minutes), e.closes_at) + make_interval(secs => coalesce(v_extra, 0)))
    returning * into a;
  exception when unique_violation then
    -- two tabs pressed Start together: one attempt only
    select * into a from public.attempts where exam_id = e.id and student_id = v_student and not is_preview;
  end;
  return public._attempt_payload(a.id);
end;
$$;

-- Teacher preview: not stored in results (is_preview), works on drafts too.
create or replace function public.start_preview_attempt(p_exam_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare e public.exams; a public.attempts;
begin
  perform public._require_teacher();
  select * into e from public.exams where id = p_exam_id;
  if not found then raise exception 'not_found'; end if;
  insert into public.attempts (exam_id, is_preview, preview_teacher_uid, seed, ends_at)
  values (e.id, true, auth.uid(), encode(extensions.gen_random_bytes(8), 'hex'), now() + make_interval(mins => e.duration_minutes))
  returning * into a;
  return public._attempt_payload(a.id);
end;
$$;

create or replace function public.save_answer(p_attempt_id uuid, p_question_id uuid, p_option text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare a public.attempts; v_grace int; v_options jsonb;
begin
  a := public._my_attempt(p_attempt_id);
  perform public._finalize(a.id);
  select * into a from public.attempts where id = a.id;
  if a.submitted_at is not null then raise exception 'closed'; end if;
  select grace_seconds into v_grace from public.exams where id = a.exam_id;
  if now() > a.ends_at + make_interval(secs => v_grace) then raise exception 'expired'; end if;

  select q.options into v_options
  from public.exam_questions eq join public.questions q on q.id = eq.question_id
  where eq.exam_id = a.exam_id and eq.question_id = p_question_id and not eq.cancelled;
  if not found then raise exception 'not_found'; end if;
  if p_option is not null and p_option <> 'idk'
     and not exists (select 1 from jsonb_array_elements(v_options) o where o->>'id' = p_option) then
    raise exception 'not_found';
  end if;

  insert into public.attempt_answers (attempt_id, question_id, option_id, saved_at)
  values (a.id, p_question_id, p_option, now())
  on conflict (attempt_id, question_id) do update set option_id = excluded.option_id, saved_at = now();
  return jsonb_build_object('savedAt', public._ms(now()), 'serverNow', public._ms(now()));
end;
$$;

-- Leave-tab rule: 1st time = warning (client), 2nd time = attempt closed.
create or replace function public.record_leave(p_attempt_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare a public.attempts;
begin
  a := public._my_attempt(p_attempt_id);
  perform public._finalize(a.id);
  select * into a from public.attempts where id = a.id;
  if a.submitted_at is not null then
    return jsonb_build_object('leaveCount', a.leave_count, 'closed', true);
  end if;
  update public.attempts set leave_count = leave_count + 1 where id = a.id returning * into a;
  if a.leave_count >= public.cfg('leave_limit') then
    perform public._submit(a.id, 'left');
    return jsonb_build_object('leaveCount', a.leave_count, 'closed', true);
  end if;
  return jsonb_build_object('leaveCount', a.leave_count, 'closed', false);
end;
$$;

create or replace function public.submit_attempt(p_attempt_id uuid, p_reason text default 'manual')
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare a public.attempts;
begin
  a := public._my_attempt(p_attempt_id);
  perform public._finalize(a.id);
  perform public._submit(a.id, p_reason);
  return public._summary(a.id);
end;
$$;

-- Result + corrections (corrections ONLY when available; previews always).
create or replace function public.get_my_result(p_exam_id uuid, p_attempt_id uuid default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_att public.attempts;
  v_exam public.exams;
  v_available boolean;
  v_corrections jsonb := null;
  v_weak jsonb := '[]'::jsonb;
begin
  if p_attempt_id is not null then
    v_att := public._my_attempt(p_attempt_id);
  else
    select * into v_att from public.attempts
    where exam_id = p_exam_id and student_id = public.my_student_id() and not is_preview;
    if not found then raise exception 'not_found'; end if;
  end if;
  perform public._finalize(v_att.id);
  select * into v_att from public.attempts where id = v_att.id;
  if v_att.submitted_at is null then raise exception 'not_found'; end if;
  select * into v_exam from public.exams where id = v_att.exam_id;
  v_available := v_att.is_preview or public._corrections_available(v_exam.id);

  if v_available then
    with qs as (
      select q.id, q.text, q.points, q.figure_svg, q.figure_alt, q.options, q.skill_id, eq.cancelled,
             coalesce(eq.key_override, ak.correct_option) as key, ak.misconceptions, ak.explanation,
             aa.option_id as chosen,
             row_number() over (order by md5(v_att.seed || q.id::text)) as n
      from public.exam_questions eq
      join public.questions q on q.id = eq.question_id
      join public.answer_keys ak on ak.question_id = q.id
      left join public.attempt_answers aa on aa.attempt_id = v_att.id and aa.question_id = q.id
      where eq.exam_id = v_exam.id
    )
    select jsonb_agg(jsonb_build_object(
             'id', qs.id, 'number', qs.n, 'text', qs.text, 'points', qs.points,
             'figure', qs.figure_svg, 'figureAlt', qs.figure_alt,
             'options', (select jsonb_agg(jsonb_build_object('id', o->>'id', 'text', o->>'text')) from jsonb_array_elements(qs.options) o),
             'answer', qs.key, 'chosen', qs.chosen, 'cancelled', qs.cancelled,
             'status', case when qs.cancelled then 'cancelled' when qs.chosen is null then 'blank'
                            when qs.chosen = 'idk' then 'idk' when qs.chosen = qs.key then 'correct' else 'wrong' end,
             'explanation', qs.explanation,
             'misconception', case when qs.chosen is not null and qs.chosen <> 'idk' and qs.chosen <> qs.key
                                   then qs.misconceptions ->> qs.chosen end,
             'skill', (select jsonb_build_object('id', s.id, 'label', jsonb_build_object('fr', s.label_fr, 'en', s.label_en),
                                                 'rappel', jsonb_build_object('fr', s.rappel_fr, 'en', s.rappel_en))
                       from public.skills s where s.id = qs.skill_id))
           order by qs.n),
           coalesce((select jsonb_agg(distinct q2.skill_id) from qs q2
                     where not q2.cancelled and q2.chosen is distinct from q2.key and q2.skill_id is not null), '[]'::jsonb)
    into v_corrections, v_weak
    from qs;
  end if;

  return jsonb_build_object(
    'exam', jsonb_build_object('id', v_exam.id, 'title', v_exam.title, 'closesAt', public._ms(v_exam.closes_at)),
    'preview', v_att.is_preview, 'correctionsAvailable', v_available, 'corrections', v_corrections,
    'weakSkills', v_weak) || public._summary(v_att.id);
end;
$$;

-- ── student: progress & practice ────────────────────────────────
create or replace function public.get_my_progress()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('examId', e.id, 'title', e.title, 'date', public._ms(e.opens_at), 'score', a.score)
                            order by e.opens_at), '[]'::jsonb)
  from public.attempts a join public.exams e on e.id = a.exam_id
  where a.student_id = public.my_student_id() and not a.is_preview and a.submitted_at is not null;
$$;

-- Questions this student missed, in exams whose corrections are available.
create or replace function public._my_missed_questions(p_skill text default null)
returns table (question_id uuid, skill_id text, difficulty text)
language sql stable security definer set search_path = ''
as $$
  select distinct on (q.id) q.id, q.skill_id, q.difficulty
  from public.attempts a
  join public.exam_questions eq on eq.exam_id = a.exam_id and not eq.cancelled
  join public.questions q on q.id = eq.question_id
  join public.answer_keys ak on ak.question_id = q.id
  left join public.attempt_answers aa on aa.attempt_id = a.id and aa.question_id = q.id
  where a.student_id = public.my_student_id() and not a.is_preview and a.submitted_at is not null
    and public._corrections_available(a.exam_id)
    and (p_skill is null or q.skill_id = p_skill)
    and aa.option_id is distinct from coalesce(eq.key_override, ak.correct_option);
$$;

create or replace function public.get_weak_skills()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'skillId', m.skill_id, 'missedCount', m.n,
           'label', jsonb_build_object('fr', s.label_fr, 'en', s.label_en),
           'rappel', jsonb_build_object('fr', s.rappel_fr, 'en', s.rappel_en),
           'mastered', exists (select 1 from public.mastery ms where ms.student_id = public.my_student_id() and ms.skill_id = m.skill_id))
         order by m.n desc), '[]'::jsonb)
  from (select skill_id, count(*) as n from public._my_missed_questions() group by skill_id) m
  join public.skills s on s.id = m.skill_id;
$$;

-- Mini-banks of the missed questions (easy 3 / medium 4 / hard 5), easy → hard, WITHOUT answers.
create or replace function public.get_practice_set(p_skill text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_items jsonb;
begin
  if public.my_student_id() is null then raise exception 'not_logged'; end if;
  with missed as (select * from public._my_missed_questions(p_skill)),
  ranked as (
    select pi.*, m.difficulty as src_difficulty,
           row_number() over (partition by pi.source_question_id order by pi.position, pi.id) as rn
    from public.practice_items pi join missed m on m.question_id = pi.source_question_id
    where pi.review_status = 'approved'
  )
  select jsonb_agg(jsonb_build_object('id', r.id, 'difficulty', r.difficulty, 'text', r.text,
           'options', (select jsonb_agg(jsonb_build_object('id', o->>'id', 'text', o->>'text')) from jsonb_array_elements(r.options) o))
         order by array_position(array['easy', 'medium', 'hard'], r.difficulty), r.position)
  into v_items
  from ranked r
  where r.rn <= case r.src_difficulty when 'easy' then public.cfg('minibank_easy')
                                      when 'medium' then public.cfg('minibank_medium')
                                      else public.cfg('minibank_hard') end;

  if v_items is null then  -- nothing missed (or opened directly): approved items of the skill
    select jsonb_agg(jsonb_build_object('id', pi.id, 'difficulty', pi.difficulty, 'text', pi.text,
             'options', (select jsonb_agg(jsonb_build_object('id', o->>'id', 'text', o->>'text')) from jsonb_array_elements(pi.options) o))
           order by array_position(array['easy', 'medium', 'hard'], pi.difficulty), pi.position)
    into v_items
    from (select * from public.practice_items where skill_id = p_skill and review_status = 'approved' limit 12) pi;
  end if;
  return jsonb_build_object('skillId', p_skill, 'items', coalesce(v_items, '[]'::jsonb),
    'mastered', exists (select 1 from public.mastery where student_id = public.my_student_id() and skill_id = p_skill));
end;
$$;

-- Check one practice answer (no grade impact) + mastery rule: 2 of the last 3 correct.
create or replace function public.check_practice_answer(p_item_id uuid, p_option text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_student uuid := public.my_student_id();
  it public.practice_items;
  v_correct boolean;
  v_recent boolean[];
begin
  if v_student is null then raise exception 'not_logged'; end if;
  select * into it from public.practice_items where id = p_item_id and review_status = 'approved';
  if not found then raise exception 'not_found'; end if;
  v_correct := (p_option = it.correct_option);
  insert into public.practice_answers (student_id, item_id, skill_id, correct) values (v_student, it.id, it.skill_id, v_correct);

  select array_agg(x.correct order by x.answered_at, x.id) into v_recent
  from (select correct, answered_at, id from public.practice_answers
        where student_id = v_student and skill_id = it.skill_id
        order by answered_at desc, id desc limit public.cfg('mastery_window')::int) x;

  if (select count(*) from unnest(v_recent) c where c) >= public.cfg('mastery_need') then
    insert into public.mastery (student_id, skill_id) values (v_student, it.skill_id) on conflict do nothing;
  end if;

  return jsonb_build_object(
    'correct', v_correct, 'answer', it.correct_option, 'explanation', it.explanation,
    'misconception', case when v_correct then null else it.misconceptions ->> p_option end,
    'mastered', exists (select 1 from public.mastery where student_id = v_student and skill_id = it.skill_id),
    'progress', jsonb_build_object('recent', to_jsonb(v_recent), 'need', public.cfg('mastery_need'), 'window', public.cfg('mastery_window')));
end;
$$;

-- ── teacher actions ─────────────────────────────────────────────
-- Reopen: give back the time that was left when the attempt closed (at least 5 minutes).
create or replace function public.teacher_reopen_attempt(p_attempt_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare a public.attempts;
begin
  perform public._require_teacher();
  select * into a from public.attempts where id = p_attempt_id and not is_preview for update;
  if not found then raise exception 'not_found'; end if;
  if a.submitted_at is not null then
    update public.attempts
    set ends_at = now() + greatest(interval '5 minutes', a.ends_at - a.submitted_at),
        submitted_at = null, submit_reason = null, leave_count = 0,
        score = null, raw_points = null, correct_count = null, wrong_count = null, skipped_count = null,
        reopened_count = reopened_count + 1
    where id = a.id returning * into a;
  end if;
  return jsonb_build_object('ok', true, 'endsAt', public._ms(a.ends_at));
end;
$$;

create or replace function public.teacher_grant_extra_time(p_exam_id uuid, p_student_id uuid, p_minutes integer)
returns jsonb language plpgsql security definer set search_path = ''
as $$
begin
  perform public._require_teacher();
  if p_minutes is null or p_minutes < 1 or p_minutes > 240 then raise exception 'generic'; end if;
  insert into public.extra_time (exam_id, student_id, seconds) values (p_exam_id, p_student_id, p_minutes * 60)
  on conflict (exam_id, student_id) do update set seconds = public.extra_time.seconds + excluded.seconds;
  update public.attempts set ends_at = ends_at + make_interval(mins => p_minutes)
  where exam_id = p_exam_id and student_id = p_student_id and submitted_at is null;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.teacher_fix_email(p_student_id uuid, p_email text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_email text := lower(trim(coalesce(p_email, '')));
begin
  perform public._require_teacher();
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then raise exception 'email_invalid'; end if;
  update public.students set email = v_email where id = p_student_id;
  if not found then raise exception 'not_found'; end if;
  return jsonb_build_object('ok', true);
exception when unique_violation then
  raise exception 'email_invalid';
end;
$$;

create or replace function public.teacher_set_corrections_released(p_exam_id uuid, p_released boolean)
returns jsonb language plpgsql security definer set search_path = ''
as $$
begin
  perform public._require_teacher();
  update public.exams set corrections_released = coalesce(p_released, false) where id = p_exam_id;
  return jsonb_build_object('ok', true);
end;
$$;

-- Rescoring: cancel / restore questions, change keys (this exam only), then regrade every attempt.
create or replace function public.teacher_rescore_exam(
  p_exam_id uuid, p_cancel uuid[] default '{}', p_restore uuid[] default '{}', p_key_changes jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare r record; v_before numeric; v_after numeric; v_changed int := 0; k text; v text;
begin
  perform public._require_teacher();
  update public.exam_questions set cancelled = true  where exam_id = p_exam_id and question_id = any (p_cancel);
  update public.exam_questions set cancelled = false where exam_id = p_exam_id and question_id = any (p_restore);
  for k, v in select * from jsonb_each_text(coalesce(p_key_changes, '{}'::jsonb)) loop
    if not exists (select 1 from public.questions q, jsonb_array_elements(q.options) o
                   where q.id = k::uuid and o->>'id' = v) then
      raise exception 'not_found';
    end if;
    update public.exam_questions set key_override = v where exam_id = p_exam_id and question_id = k::uuid;
  end loop;
  for r in select id, score from public.attempts where exam_id = p_exam_id and submitted_at is not null and not is_preview loop
    v_before := r.score;
    perform public._grade(r.id);
    select score into v_after from public.attempts where id = r.id;
    if v_after is distinct from v_before then v_changed := v_changed + 1; end if;
  end loop;
  return jsonb_build_object('changed', v_changed);
end;
$$;

-- Review queue: approving a draft creates the question, its key and its mini-bank.
-- The server re-checks the essentials (never trust the browser alone).
create or replace function public.teacher_review_draft(p_draft_id uuid, p_decision text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  d public.question_drafts;
  p jsonb;
  v_qid uuid;
  item jsonb;
  i int := 0;
begin
  perform public._require_teacher();
  if p_decision not in ('approved', 'rejected', 'draft') then raise exception 'generic'; end if;
  select * into d from public.question_drafts where id = p_draft_id for update;
  if not found then raise exception 'not_found'; end if;

  if p_decision <> 'approved' then
    update public.question_drafts set status = p_decision, reviewed_at = now() where id = d.id;
    return jsonb_build_object('ok', true, 'status', p_decision);
  end if;

  p := d.payload;
  if jsonb_array_length(d.errors) > 0
     or coalesce(trim(p->>'text'), '') = ''
     or jsonb_typeof(p->'options') <> 'array' or jsonb_array_length(p->'options') <> 6
     or not exists (select 1 from jsonb_array_elements(p->'options') o where o->>'id' = p->>'answer')
     or coalesce(p->>'difficulty', '') not in ('easy', 'medium', 'hard')
     or not exists (select 1 from public.skills s where s.id = p->>'skill') then
    raise exception 'validation';
  end if;

  insert into public.questions (skill_id, difficulty, points, language, text, options, figure_svg, figure_alt, hint, review_status)
  values (p->>'skill', p->>'difficulty', coalesce((p->>'points')::numeric, 1), coalesce(p->>'language', 'fr'), p->>'text',
          (select jsonb_agg(jsonb_build_object('id', o->>'id', 'text', o->>'text')) from jsonb_array_elements(p->'options') o),
          p->>'figure', p->>'figureAlt', p->>'hint', 'approved')
  returning id into v_qid;
  insert into public.answer_keys (question_id, correct_option, misconceptions, explanation)
  values (v_qid, p->>'answer', coalesce(p->'misconceptions', '{}'::jsonb), coalesce(p->'explanation', '[]'::jsonb));

  for item in select * from jsonb_array_elements(coalesce(p->'miniBank', '[]'::jsonb)) loop
    i := i + 1;
    insert into public.practice_items (skill_id, source_question_id, difficulty, position, text, options, correct_option, explanation, misconceptions, review_status)
    values (coalesce(item->>'skill', p->>'skill'), v_qid, item->>'difficulty', i, item->>'text',
            (select jsonb_agg(jsonb_build_object('id', o->>'id', 'text', o->>'text')) from jsonb_array_elements(item->'options') o),
            item->>'answer', coalesce(item->'explanation', '[]'::jsonb), coalesce(item->'misconceptions', '{}'::jsonb), 'approved');
  end loop;

  update public.question_drafts set status = 'approved', reviewed_at = now(), approved_question_id = v_qid where id = d.id;
  return jsonb_build_object('ok', true, 'status', 'approved', 'questionId', v_qid);
end;
$$;

-- ── permissions on functions ────────────────────────────────────
-- By default PostgreSQL lets everybody execute functions: remove that first.
revoke execute on all functions in schema public from public, anon, authenticated;

-- RLS helper functions (used inside policies)
grant execute on function public.is_teacher(), public.my_student_id(), public.my_class_id() to authenticated;

-- Visitors without account (public practice space + keep-alive)
grant execute on function public.keep_alive(), public.get_server_time(),
  public.report_question(text, text, text, text) to anon, authenticated;

-- Students (anonymous sign-in) and teacher
grant execute on function
  public.join_class(text, text, text), public.update_my_name(text), public.list_my_exams(),
  public.start_attempt(uuid), public.save_answer(uuid, uuid, text), public.record_leave(uuid),
  public.submit_attempt(uuid, text), public.get_my_result(uuid, uuid), public.get_my_progress(),
  public.get_weak_skills(), public.get_practice_set(text), public.check_practice_answer(uuid, text)
  to authenticated;

-- Teacher actions (each one checks is_teacher() itself)
grant execute on function
  public.start_preview_attempt(uuid), public.teacher_reopen_attempt(uuid),
  public.teacher_grant_extra_time(uuid, uuid, integer), public.teacher_fix_email(uuid, text),
  public.teacher_set_corrections_released(uuid, boolean),
  public.teacher_rescore_exam(uuid, uuid[], uuid[], jsonb), public.teacher_review_draft(uuid, text)
  to authenticated;

-- Internal helpers (_grade, _finalize, _attempt_payload, _corrections_available, …)
-- stay callable only by other functions: no grant.
