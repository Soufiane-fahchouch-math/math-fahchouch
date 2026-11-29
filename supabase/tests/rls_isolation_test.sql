-- ════════════════════════════════════════════════════════════════
-- RLS ISOLATION TESTS — prove that a student cannot read another
-- student's data or the answer key, and that the exam rules hold.
--
-- HOW TO RUN: Supabase → SQL Editor → paste this whole file → Run.
--   • Everything happens inside ONE transaction that is ROLLED BACK at the
--     end: no test data stays in the database.
--   • Success = the message "ALL RLS TESTS PASSED" (Notices / Results).
--   • Failure = an error starting with "FAIL:" telling what leaked.
-- Run it after the 3 migrations, and again after any change to policies.
-- ════════════════════════════════════════════════════════════════
begin;

-- ── Test data (as the database owner) ───────────────────────────
insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'teacher@test.invalid'),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'authenticated', 'authenticated', null),
  ('00000000-0000-0000-0000-000000000000', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'authenticated', 'authenticated', null);

insert into public.teachers (user_id) values ('11111111-1111-1111-1111-111111111111');
insert into public.classes (id, name, code) values ('c0000000-0000-0000-0000-000000000001', 'Classe test', 'TEST-RLS-01');
insert into public.skills (id, label_fr) values ('test-skill', 'Compétence test');

-- two published exams + one draft
insert into public.exams (id, class_id, title, opens_at, closes_at, duration_minutes, state) values
  ('e0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Ouvert maintenant', now() - interval '1 minute',  now() + interval '2 hours', 30, 'published'),
  ('e0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'Ouvert depuis 10 min', now() - interval '10 minutes', now() + interval '2 hours', 30, 'published'),
  ('e0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', 'Brouillon', now() + interval '1 day', now() + interval '2 days', 30, 'draft');

insert into public.questions (id, skill_id, difficulty, points, text, options, review_status) values
  ('f0000000-0000-0000-0000-000000000001', 'test-skill', 'easy', 10, 'Q1', '[{"id":"a","text":"1"},{"id":"b","text":"2"},{"id":"c","text":"3"},{"id":"d","text":"4"},{"id":"e","text":"5"},{"id":"f","text":"6"}]', 'approved'),
  ('f0000000-0000-0000-0000-000000000002', 'test-skill', 'easy', 10, 'Q2', '[{"id":"a","text":"1"},{"id":"b","text":"2"},{"id":"c","text":"3"},{"id":"d","text":"4"},{"id":"e","text":"5"},{"id":"f","text":"6"}]', 'approved');
insert into public.answer_keys (question_id, correct_option, misconceptions, explanation) values
  ('f0000000-0000-0000-0000-000000000001', 'a', '{"b":"erreur type"}', '["étape"]'),
  ('f0000000-0000-0000-0000-000000000002', 'a', '{}', '["étape"]');
insert into public.exam_questions (exam_id, question_id, position) values
  ('e0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', 1),
  ('e0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000002', 2),
  ('e0000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000001', 1),
  ('e0000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000001', 1);

-- ids are passed between steps with a transaction-local setting (readable by every role)

-- ═══ STUDENT A ══════════════════════════════════════════════════
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
set local role authenticated;

do $$
declare v jsonb; r jsonb;
begin
  -- join with class code + email + name
  v := public.join_class('test-rls-01', 'Alice@Test.invalid', 'Alice Test');
  assert v->'student'->>'email' = 'alice@test.invalid', 'FAIL: email not normalised';

  -- secret tables are invisible
  assert (select count(*) from public.answer_keys) = 0, 'FAIL: student can read answer_keys';
  assert (select count(*) from public.questions) = 0, 'FAIL: student can read questions directly';
  assert (select count(*) from public.exam_questions) = 0, 'FAIL: student can read exam_questions';
  assert (select count(*) from public.question_drafts) = 0, 'FAIL: student can read the review queue';
  assert (select count(*) from public.exams where state = 'draft') = 0, 'FAIL: student can see a draft exam';
  assert (select count(*) from public.exams) = 2, 'FAIL: student should see the 2 published exams of the class';

  -- start the exam: questions arrive WITHOUT any key
  v := public.start_attempt('e0000000-0000-0000-0000-000000000001');
  perform set_config('test.attempt_a', v->>'attemptId', true);
  assert jsonb_array_length(v->'questions') = 2, 'FAIL: payload should contain 2 questions';
  assert v::text not like '%correct_option%' and v::text not like '%erreur type%' and v::text not like '%étape%',
         'FAIL: exam payload leaks key / misconception / explanation';
  assert not exists (select 1 from jsonb_array_elements(v->'questions') q
                     where q ? 'answer' or q ? 'misconceptions' or q ? 'explanation'),
         'FAIL: question object contains a correction field';

  -- reconnect returns the SAME attempt and the same order
  r := public.start_attempt('e0000000-0000-0000-0000-000000000001');
  assert r->>'attemptId' = v->>'attemptId', 'FAIL: reconnect created a second attempt';
  assert r->'questions' = v->'questions', 'FAIL: question/option order changed on reconnect';

  -- answers: Q1 right, Q2 wrong
  perform public.save_answer((v->>'attemptId')::uuid, 'f0000000-0000-0000-0000-000000000001', 'a');
  perform public.save_answer((v->>'attemptId')::uuid, 'f0000000-0000-0000-0000-000000000002', 'b');

  -- invalid option refused
  begin
    perform public.save_answer((v->>'attemptId')::uuid, 'f0000000-0000-0000-0000-000000000002', 'z');
    raise exception 'FAIL: invalid option accepted';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  -- direct writes are impossible (only through functions)
  begin
    insert into public.attempts (exam_id, student_id, seed, ends_at)
    values ('e0000000-0000-0000-0000-000000000002', public.my_student_id(), 'x', now() + interval '1 day');
    raise exception 'FAIL: student inserted an attempt directly';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.attempts set score = 20 where id = (v->>'attemptId')::uuid;
    if exists (select 1 from public.attempts where id = (v->>'attemptId')::uuid and score = 20) then
      raise exception 'FAIL: student changed their own score';
    end if;
  end;
end $$;

-- ═══ STUDENT B: cannot see or touch A's data ════════════════════
reset role;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true);
set local role authenticated;

do $$
declare v jsonb; v_a uuid := current_setting('test.attempt_a')::uuid;
begin
  -- before joining: no class, no exams
  assert (select count(*) from public.exams) = 0, 'FAIL: unlinked device sees exams';
  begin
    perform public.start_attempt('e0000000-0000-0000-0000-000000000001');
    raise exception 'FAIL: unlinked device started an exam';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    assert sqlerrm = 'not_logged', 'FAIL: expected not_logged, got ' || sqlerrm;
  end;

  perform public.join_class('TEST-RLS-01', 'bob@test.invalid', 'Bob Test');

  assert (select count(*) from public.students) = 1, 'FAIL: student B can see other students';
  assert (select count(*) from public.attempts where id = v_a) = 0, 'FAIL: student B can read A''s attempt';
  assert (select count(*) from public.attempt_answers where attempt_id = v_a) = 0, 'FAIL: student B can read A''s answers';

  begin
    perform public.save_answer(v_a, 'f0000000-0000-0000-0000-000000000001', 'b');
    raise exception 'FAIL: student B wrote into A''s attempt';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    assert sqlerrm = 'forbidden', 'FAIL: expected forbidden, got ' || sqlerrm;
  end;
  begin
    perform public.get_my_result('e0000000-0000-0000-0000-000000000001', v_a);
    raise exception 'FAIL: student B read A''s result';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  -- late-entry rule: exam 2 opened 10 minutes ago, late entry 5 minutes
  begin
    perform public.start_attempt('e0000000-0000-0000-0000-000000000002');
    raise exception 'FAIL: late entry accepted';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    assert sqlerrm = 'late', 'FAIL: expected late, got ' || sqlerrm;
  end;

  -- leave-tab rule: 1st leave = still open, 2nd = closed
  v := public.start_attempt('e0000000-0000-0000-0000-000000000001');
  assert (public.record_leave((v->>'attemptId')::uuid)->>'closed')::boolean = false, 'FAIL: 1st leave closed the attempt';
  assert (public.record_leave((v->>'attemptId')::uuid)->>'closed')::boolean = true, 'FAIL: 2nd leave did not close the attempt';
end $$;

-- ═══ STUDENT A again: result, corrections locked, one attempt only ═
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
set local role authenticated;

do $$
declare v jsonb; v_a uuid := current_setting('test.attempt_a')::uuid;
begin
  v := public.submit_attempt(v_a, 'manual');
  -- (10 − 0.25×10) / 20 × 20 = 7.5
  assert (v->>'score')::numeric = 7.50, 'FAIL: wrong score, expected 7.50 got ' || (v->>'score');
  assert (v->>'correct')::int = 1 and (v->>'wrong')::int = 1, 'FAIL: wrong counts';

  v := public.get_my_result('e0000000-0000-0000-0000-000000000001');
  assert (v->>'correctionsAvailable')::boolean = false, 'FAIL: corrections available before the window closed';
  assert v->'corrections' = 'null'::jsonb, 'FAIL: corrections sent before release';
  assert v::text not like '%erreur type%', 'FAIL: result leaks misconception before release';

  begin
    perform public.start_attempt('e0000000-0000-0000-0000-000000000001');
    raise exception 'FAIL: second attempt allowed';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    assert sqlerrm = 'already_done', 'FAIL: expected already_done, got ' || sqlerrm;
  end;
end $$;

-- ═══ VISITOR (anon, not signed in) ══════════════════════════════
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;

do $$
begin
  assert (select count(*) from public.skills) >= 1, 'FAIL: visitors cannot read public skills';
  begin
    perform count(*) from public.exams;
    raise exception 'FAIL: visitor can read exams';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from public.answer_keys;
    raise exception 'FAIL: visitor can read answer_keys';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.start_attempt('e0000000-0000-0000-0000-000000000001');
    raise exception 'FAIL: visitor can call start_attempt';
  exception when insufficient_privilege then null;
  end;
  assert public.keep_alive() = 'ok', 'FAIL: keep_alive not callable';
end $$;

-- ═══ TEACHER ════════════════════════════════════════════════════
reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

do $$
declare v jsonb; v_a uuid := current_setting('test.attempt_a')::uuid;
begin
  assert (select count(*) from public.answer_keys) = 2, 'FAIL: teacher cannot read answer keys';
  assert (select count(*) from public.attempts where not is_preview) = 2, 'FAIL: teacher should see both attempts';

  -- preview attempts are not counted in results
  v := public.start_preview_attempt('e0000000-0000-0000-0000-000000000003');
  assert (select count(*) from public.attempts where not is_preview) = 2, 'FAIL: preview counted as a real attempt';

  -- rescoring: cancel Q2 → A gets 10/10 = 20
  v := public.teacher_rescore_exam('e0000000-0000-0000-0000-000000000001', array['f0000000-0000-0000-0000-000000000002']::uuid[]);
  assert (select score from public.attempts where id = v_a) = 20.00, 'FAIL: rescoring after cancel';

  -- release corrections → A can now see them
  perform public.teacher_set_corrections_released('e0000000-0000-0000-0000-000000000001', true);
end $$;

reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
set local role authenticated;
do $$
declare v jsonb;
begin
  v := public.get_my_result('e0000000-0000-0000-0000-000000000001');
  assert (v->>'correctionsAvailable')::boolean = true, 'FAIL: released corrections not available';
  assert jsonb_array_length(v->'corrections') = 2, 'FAIL: corrections missing';
  -- a student who is not the teacher cannot call teacher functions
  begin
    perform public.teacher_set_corrections_released('e0000000-0000-0000-0000-000000000001', false);
    raise exception 'FAIL: student used a teacher function';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    assert sqlerrm = 'forbidden', 'FAIL: expected forbidden, got ' || sqlerrm;
  end;
end $$;

reset role;
do $$ begin raise notice 'ALL RLS TESTS PASSED'; end $$;
select 'ALL RLS TESTS PASSED' as result;

rollback;  -- nothing is kept
