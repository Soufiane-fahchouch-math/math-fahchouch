-- ════════════════════════════════════════════════════════════════
-- 0004_capacites.sql — link questions to the OFFICIAL PROGRAMME
-- Status: written, NOT yet executed.
--
-- Every exam question and practice item may name the capacités attendues
-- it targets (ids from sources-private/programme/*.json, e.g. '2bac.integrale.c3').
-- Structure only: no question, no student data. Capacité ids are public
-- (they come from the ministry programme), so no new secret here.
-- RLS is unchanged: both tables already allow the teacher only.
-- ════════════════════════════════════════════════════════════════

alter table public.questions
  add column capacites text[] not null default '{}'
  check (array_to_string(capacites, ',') ~ '^([a-z0-9]+\.[a-z0-9]+(-[a-z0-9]+)*\.c[1-9][0-9]*(,|$))*$');
comment on column public.questions.capacites is 'Capacités attendues targeted (ids of sources-private/programme/*.json, e.g. 2bac.integrale.c3).';

alter table public.practice_items
  add column capacites text[] not null default '{}'
  check (array_to_string(capacites, ',') ~ '^([a-z0-9]+\.[a-z0-9]+(-[a-z0-9]+)*\.c[1-9][0-9]*(,|$))*$');
comment on column public.practice_items.capacites is 'Capacités attendues targeted; inherited from the source question when the item gives none.';

create index on public.questions using gin (capacites);

-- jsonb list of strings → text[] (empty when absent or not a list)
create or replace function public._jsonb_text_array(p jsonb)
returns text[] language sql immutable set search_path = ''
as $$
  select coalesce(array_agg(x), '{}') from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) x
$$;

-- Same as 0003, plus: copies `capacites` from the draft to the question and its mini-bank.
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

  insert into public.questions (skill_id, difficulty, points, language, text, options, figure_svg, figure_alt, hint, review_status, capacites)
  values (p->>'skill', p->>'difficulty', coalesce((p->>'points')::numeric, 1), coalesce(p->>'language', 'fr'), p->>'text',
          (select jsonb_agg(jsonb_build_object('id', o->>'id', 'text', o->>'text')) from jsonb_array_elements(p->'options') o),
          p->>'figure', p->>'figureAlt', p->>'hint', 'approved', public._jsonb_text_array(p->'capacites'))
  returning id into v_qid;
  insert into public.answer_keys (question_id, correct_option, misconceptions, explanation)
  values (v_qid, p->>'answer', coalesce(p->'misconceptions', '{}'::jsonb), coalesce(p->'explanation', '[]'::jsonb));

  for item in select * from jsonb_array_elements(coalesce(p->'miniBank', '[]'::jsonb)) loop
    i := i + 1;
    insert into public.practice_items (skill_id, source_question_id, difficulty, position, text, options, correct_option, explanation, misconceptions, review_status, capacites)
    values (coalesce(item->>'skill', p->>'skill'), v_qid, item->>'difficulty', i, item->>'text',
            (select jsonb_agg(jsonb_build_object('id', o->>'id', 'text', o->>'text')) from jsonb_array_elements(item->'options') o),
            item->>'answer', coalesce(item->'explanation', '[]'::jsonb), coalesce(item->'misconceptions', '{}'::jsonb), 'approved',
            public._jsonb_text_array(coalesce(item->'capacites', p->'capacites')));
  end loop;

  update public.question_drafts set status = 'approved', reviewed_at = now(), approved_question_id = v_qid where id = d.id;
  return jsonb_build_object('ok', true, 'status', 'approved', 'questionId', v_qid);
end;
$$;

-- create or replace keeps teacher_review_draft's grants from 0003.
-- The new helper is internal: nobody calls it directly.
revoke execute on function public._jsonb_text_array(jsonb) from public, anon, authenticated;
