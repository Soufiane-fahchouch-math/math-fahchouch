// Tiny test harness that runs the SAME tests in Node (CI) and in the browser (/tests/).
// No dependency to install.
const registry = [];
let currentFile = '';

export function describe(name, fn) { const prev = currentFile; currentFile = name; fn(); currentFile = prev; }
export function test(name, fn) { registry.push({ name: currentFile ? `${currentFile} › ${name}` : name, fn }); }

class AssertionError extends Error {}

function fmt(v) { try { return JSON.stringify(v); } catch { return String(v); } }

function deepEq(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a); const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => deepEq(a[k], b[k]));
}

export const assert = {
  ok(v, msg) { if (!v) throw new AssertionError(msg || `expected truthy, got ${fmt(v)}`); },
  equal(a, b, msg) { if (!Object.is(a, b)) throw new AssertionError(msg || `expected ${fmt(b)}, got ${fmt(a)}`); },
  notEqual(a, b, msg) { if (Object.is(a, b)) throw new AssertionError(msg || `did not expect ${fmt(b)}`); },
  deepEqual(a, b, msg) { if (!deepEq(a, b)) throw new AssertionError(msg || `expected ${fmt(b)}, got ${fmt(a)}`); },
  close(a, b, eps = 1e-9, msg) { if (Math.abs(a - b) > eps) throw new AssertionError(msg || `expected ≈${b}, got ${a}`); },
  throws(fn, msg) {
    try { fn(); } catch { return; }
    throw new AssertionError(msg || 'expected function to throw');
  },
  async rejects(fn, msg) {
    try { await fn(); } catch { return; }
    throw new AssertionError(msg || 'expected promise to reject');
  },
};

export async function runAll(onResult = () => {}) {
  const results = [];
  for (const t of registry) {
    try {
      await t.fn();
      results.push({ name: t.name, ok: true });
    } catch (err) {
      results.push({ name: t.name, ok: false, error: err?.stack || String(err) });
    }
    onResult(results[results.length - 1]);
  }
  return { passed: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, results };
}
