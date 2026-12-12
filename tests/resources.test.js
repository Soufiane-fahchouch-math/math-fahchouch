import { describe, test, assert } from './harness.js';
import { validateResources, featuredDevoir, devoirStatus, isNew, sortResources, filterResources, startOfDay } from '../src/lib/resources.js';

const pdf = (over = {}) => ({ id: 'fiche-1', type: 'pdf', niveau: '1bac', title: 'Fiche', date: '2026-12-01', file: 'files/1bac/fiche-1.pdf', ...over });
const devoir = (over = {}) => ({
  id: 'dm-1', type: 'devoir', niveau: '1bac', title: 'DM 1', date: '2026-12-01', dueDate: '2026-12-20',
  url: 'https://drive.google.com/file/d/abc/view', correction: { availableFrom: '2026-12-21', file: 'files/1bac/dm-1-correction.pdf' }, ...over,
});
const cat = (items) => ({ schema: 'mcf-ressources/1', items });

describe('resources', () => {
  test('valid catalogue: PDF in the repo and devoir with a Google Drive link', () => {
    assert.deepEqual(validateResources(cat([pdf(), devoir()])), []);
  });
  test('featured devoir: newest non-demo devoir of the level, never a demo', () => {
    const items = [
      devoir({ id: 'a', featured: true, date: '2026-12-01' }),
      devoir({ id: 'b', featured: true, date: '2026-12-10' }),
      devoir({ id: 'c', featured: true, date: '2026-12-11', demo: true }),
      devoir({ id: 'd', featured: true, date: '2026-12-12', niveau: '2bac' }),
      devoir({ id: 'e', date: '2026-12-12' }),
    ];
    assert.equal(featuredDevoir(cat(items), 'sm', '1bac').id, 'b');
    assert.equal(featuredDevoir(cat([devoir()]), 'sm', '1bac'), null);
    assert.equal(featuredDevoir(cat([devoir({ featured: true, filiere: 'pc' })]), 'sm', '1bac'), null);
    assert.ok(validateResources(cat([pdf({ featured: true })])).join().includes('featured'));
  });
  test('common mistakes are reported', () => {
    const e = validateResources(cat([
      pdf({ id: 'fiche-1', file: 'Mes Docs/fiche.pdf' }),
      pdf({ id: 'fiche-1', file: undefined, url: 'http://x.com/a.pdf' }),
      devoir({ id: 'dm-2', dueDate: '20/12/2026' }),
      devoir({ id: 'dm-3', correction: { availableFrom: '2026-12-19', file: 'files/c.pdf' } }),
      pdf({ id: 'both', url: 'https://x.com/a.pdf' }),
    ])).join('\n');
    ['files/…/nom.pdf', 'id en double', 'https://', 'dueDate', 'APRÈS la date de remise', 'un seul'].forEach((s) => assert.ok(e.includes(s), s));
  });
  test('devoir status: open until the end of the due day, correction from its date', () => {
    const d = devoir();
    const s1 = devoirStatus(d, new Date(2026, 11, 20, 22, 0).getTime());
    assert.ok(s1.open); assert.ok(!s1.correctionOpen);
    const s2 = devoirStatus(d, new Date(2026, 11, 21, 0, 1).getTime());
    assert.ok(!s2.open); assert.ok(s2.correctionOpen);
    assert.equal(devoirStatus(d, new Date(2026, 11, 18, 12).getTime()).daysLeft, 3);
  });
  test('"Nouveau" during 7 days', () => {
    assert.ok(isNew(pdf(), startOfDay('2026-12-03')));
    assert.ok(!isNew(pdf(), startOfDay('2026-12-09')));
  });
  test('open devoirs first (closest due date), then newest', () => {
    const now = startOfDay('2026-12-10');
    const items = [pdf({ id: 'a', date: '2026-12-09' }), devoir({ id: 'late', dueDate: '2026-12-30' }), devoir({ id: 'soon', dueDate: '2026-12-12' }), devoir({ id: 'past', dueDate: '2026-12-05', correction: undefined })];
    assert.deepEqual(sortResources(items, now).map((i) => i.id), ['soon', 'late', 'a', 'past']);
    assert.equal(filterResources(items, { type: 'pdf' }).length, 1);
  });
});
