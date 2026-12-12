import { describe, test, assert } from './harness.js';
import { cleanPath, shouldCount, pixelUrl } from '../src/lib/analytics.js';

const EP = 'https://soufiane-fahchouch.goatcounter.com/count';
const site = { endpoint: EP, hostname: 'soufiane-fahchouch-math.github.io', protocol: 'https:' };

describe('visit counter (GoatCounter): clean path, never personal data', () => {
  test('hash routes become clean paths', () => {
    assert.equal(cleanPath('#/niveau/sm/1bac'), '/niveau/sm/1bac');
    assert.equal(cleanPath('#/'), '/');
    assert.equal(cleanPath(''), '/');
    assert.equal(cleanPath('#/niveau/sm/1bac/devoir/maison'), '/niveau/sm/1bac/devoir/maison');
  });
  test('query strings, typed text and odd segments are never sent', () => {
    assert.equal(cleanPath('#/search?q=Ahmed Benali'), '/search');
    assert.equal(cleanPath('#/niveau/sm/1bac&nom=Sara'), '/niveau/sm/1bac');
    assert.equal(cleanPath('#/search/réponse fausse'), '/search/:x');
    assert.equal(cleanPath('#/x/' + 'a'.repeat(60)), '/x/:x');
    assert.equal(cleanPath('#/a/b/c/d/e/f/g/h'), '/a/b/c/d/e/f');
    assert.equal(cleanPath('#/bad/%E0%A4%A'), '/bad/:x');
  });
  test('not counted locally, in automated tests, with Do Not Track, or when switched off', () => {
    assert.equal(shouldCount(site), true);
    assert.equal(shouldCount({ ...site, hostname: 'localhost' }), false);
    assert.equal(shouldCount({ ...site, hostname: '127.0.0.1' }), false);
    assert.equal(shouldCount({ ...site, protocol: 'file:' }), false);
    assert.equal(shouldCount({ ...site, webdriver: true }), false);
    assert.equal(shouldCount({ ...site, doNotTrack: '1' }), false);
    assert.equal(shouldCount({ ...site, endpoint: '' }), false);
    assert.equal(shouldCount({ ...site, endpoint: 'http://x.goatcounter.com/count' }), false);
    assert.equal(shouldCount({}), false);
  });
  test('the pixel carries only the path and a random cache-buster', () => {
    const u = new URL(pixelUrl(EP, '/niveau/sm/1bac', 'abc'));
    assert.equal(u.origin + u.pathname, EP);
    assert.deepEqual([...u.searchParams.keys()], ['p', 'rnd']);
    assert.equal(u.searchParams.get('p'), '/niveau/sm/1bac');
  });
});
