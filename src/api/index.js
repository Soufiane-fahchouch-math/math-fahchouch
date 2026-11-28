// Chooses the data implementation from config.js.
//   dataMode 'demo'     → mock (in-browser), with the loud DEMO banner
//   dataMode 'supabase' → real backend; the mock is NEVER loaded
// The deploy workflow sets dataMode to 'supabase' as soon as the
// SUPABASE_URL repository variable exists, and deletes demo/ from the
// published site — so demo data cannot reach production by mistake.
import config from '../../config.js';
import { ApiError } from './contract.js';

let apiPromise = null;

export function isDemo() {
  return config.dataMode === 'demo';
}

export function getApi() {
  if (!apiPromise) apiPromise = load();
  return apiPromise;
}

async function load() {
  if (config.dataMode === 'supabase') {
    const { createSupabaseApi } = await import('./supabase.js');
    return createSupabaseApi(config);
  }
  if (config.dataMode === 'demo') {
    const { createMockApi } = await import('./mock.js');
    return createMockApi();
  }
  throw new ApiError('config', `Unknown dataMode: ${config.dataMode}`);
}
