// ─────────────────────────────────────────────────────────────
// REAL BACKEND (Supabase) — PLACEHOLDER, waiting for the Supabase project.
//
// Plan (next session, see CHANGELOG "Waiting for Supabase"):
//   • load supabase-js v2 from a pinned CDN URL (ES module)
//   • students: supabase.auth.signInAnonymously(), then rpc('join_class', …)
//   • every exam action is an RPC defined in supabase/migrations/0003_functions.sql:
//       start_attempt, save_answer, record_leave, submit_attempt, get_my_result,
//       list_my_exams, get_practice_set, check_practice_answer, report_question …
//   • teacher: supabase.auth.signInWithPassword(); tables read through RLS
//   • the browser only ever holds the public anon key (config.js)
//
// Every method exists already (same contract as mock.js) and throws
// 'not_implemented' so a misconfigured deploy fails loudly, never silently
// falling back to demo data.
// ─────────────────────────────────────────────────────────────
import { API_METHODS, ApiError, loadPublicBank } from './contract.js';

export function createSupabaseApi(config) {
  if (!config?.supabaseUrl || !config?.supabaseAnonKey) throw new ApiError('config');
  const api = { mode: 'supabase' };
  for (const name of API_METHODS) {
    api[name] = async () => { throw new ApiError('not_implemented', `${name}: Supabase implementation pending`); };
  }
  // Already works without a server: the public bank is static files.
  api.getPublicBank = () => loadPublicBank('');
  api.getStudentSession = async () => null;
  api.getTeacherSession = async () => null;
  return api;
}
