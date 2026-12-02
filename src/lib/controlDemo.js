// CONTRÔLE — DEMO code only (no exam system in this phase).
// The demo code is public and shown on the screen. NEVER put a real exam
// code in this file or anywhere in the repo (it is public).
export const DEMO_CODE = 'DEMO';

/** Is this the demo code? (spaces and case ignored) */
export function isDemoCode(value) {
  return String(value || '').replace(/\s+/g, '').toUpperCase() === DEMO_CODE;
}
