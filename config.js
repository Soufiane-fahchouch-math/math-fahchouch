// ─────────────────────────────────────────────────────────────
// Runtime configuration (PUBLIC file — never put secrets here).
//
// Locally this file runs the site on DEMO data (no server).
// On GitHub Pages, the deploy workflow REWRITES this file from the
// repository variables SUPABASE_URL and SUPABASE_ANON_KEY.
// Only the public "anon" key may ever appear here — never the
// service_role key or the database password.
// ─────────────────────────────────────────────────────────────
export default {
  /** "demo" = in-browser mock data with a loud DEMO banner. "supabase" = real backend. */
  dataMode: 'demo',
  supabaseUrl: '',
  supabaseAnonKey: '',
};
