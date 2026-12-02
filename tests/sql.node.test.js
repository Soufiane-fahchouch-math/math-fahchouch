// Static checks of the SQL migrations (Node only). They cannot replace running
// supabase/tests/rls_isolation_test.sql on the real database, but they catch
// the most dangerous mistake early: a table without Row Level Security.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, test, assert } from './harness.js';

const dir = new URL('../supabase/migrations/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const sql = Object.fromEntries(files.map((f) => [f, readFileSync(new URL(f, dir), 'utf8')]));
const all = Object.values(sql).join('\n');
const tables = [...all.matchAll(/create table public\.(\w+)/g)].map((m) => m[1]);

describe('sql migrations', () => {
  test('migrations are numbered and ordered', () => {
    assert.deepEqual(files, ['0001_schema.sql', '0002_rls.sql', '0003_functions.sql', '0004_capacites.sql']);
  });
  test('EVERY table has Row Level Security enabled', () => {
    assert.ok(tables.length >= 15, `found ${tables.length} tables`);
    const missing = tables.filter((t) => !new RegExp(`alter table public\\.${t}\\s+enable row level security`).test(all));
    assert.deepEqual(missing, [], `tables without RLS: ${missing}`);
  });
  test('students have NO policy on the secret tables', () => {
    for (const t of ['answer_keys', 'questions', 'exam_questions', 'practice_items', 'question_drafts']) {
      const policies = [...all.matchAll(new RegExp(`create policy (\\w+) on public\\.${t}\\b`, 'g'))].map((m) => m[1]);
      assert.deepEqual(policies, ['teacher_all'], `${t}: ${policies}`);
    }
  });
  test('every SECURITY DEFINER function pins an empty search_path', () => {
    const blocks = all.split(/create or replace function /).slice(1);
    const bad = blocks.filter((b) => /security definer/.test(b.split('$$')[0]) && !/set search_path = ''/.test(b.split('$$')[0]))
      .map((b) => b.split('(')[0]);
    assert.deepEqual(bad, []);
  });
  test('dollar-quoted bodies are balanced', () => {
    Object.entries(sql).forEach(([f, s]) => assert.equal((s.match(/\$\$/g) || []).length % 2, 0, f));
  });
  test('the exam payload never selects the answer key', () => {
    const payload = all.split('function public._attempt_payload')[1].split('$$;')[0];
    assert.ok(!/answer_keys|correct_option|misconception|explanation/.test(payload));
  });
  test('no secret in the migrations', () => {
    assert.ok(!/service_role\s*key\s*[:=]|eyJhbGciOi|postgres(ql)?:\/\/[^\s]+:[^\s]+@/i.test(all));
  });
  test('SQL defaults match src/config/settings.js', async () => {
    const { SETTINGS } = await import('../src/config/settings.js');
    const cfg = (k) => Number(all.match(new RegExp(`when '${k}'\\s+then ([\\d.]+)`))[1]);
    assert.equal(cfg('default_penalty'), SETTINGS.exam.defaultPenalty);
    assert.equal(cfg('late_entry_minutes'), SETTINGS.exam.lateEntryMinutes);
    assert.equal(cfg('grace_seconds'), SETTINGS.exam.graceSeconds);
    assert.equal(cfg('leave_limit'), SETTINGS.exam.leaveLimit);
    assert.equal(cfg('minibank_easy'), SETTINGS.practice.miniBankSize.easy);
    assert.equal(cfg('minibank_medium'), SETTINGS.practice.miniBankSize.medium);
    assert.equal(cfg('minibank_hard'), SETTINGS.practice.miniBankSize.hard);
    assert.equal(cfg('mastery_need'), SETTINGS.practice.mastery.need);
    assert.equal(cfg('mastery_window'), SETTINGS.practice.mastery.window);
  });
});
