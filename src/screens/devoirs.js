// DEVOIRS (#/devoirs, #/devoir/:id) — data: devoirs/catalog.json.
//   • « Préparer le devoir »        : a mixed practice test (no timer, no grade)
//   • « Préparer le devoir maison » : preliminary Sous-parties + link to Ressources
// Everything stays on this device; nothing is sent anywhere.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t, getLang } from '../i18n/i18n.js';
import { button, badge, notice, emptyState } from '../ui/components.js';
import { mathEl } from '../ui/math.js';
import { breadcrumb } from './courses.js';
import { loadPracticeChapter } from './training.js';
import { sortDevoirs, todayStr, parsePrelim, visibleDevoirs } from '../lib/devoirs.js';
import { buildMixedSteps, newSession, resumeCursor, spScope } from '../lib/practiceSession.js';
import { newSeed } from '../lib/shuffle.js';
import { loadProgress, updateProgress, saveSession, chapterKey, spKey } from '../courses/progress.js';
import { trainingRunner } from '../ui/trainingRunner.js';
import { resourcesLocked, resourcesLink } from './resources.js';

let currentTitle = '';
export function title() { return currentTitle || t('devoirs.title'); }

let cache = null;
export async function loadDevoirs() {
  if (!cache) {
    cache = fetch('devoirs/catalog.json').then((r) => {
      if (!r.ok) throw Object.assign(new Error('devoirs missing'), { code: 'not_found' });
      return r.json();
    }).catch((e) => { cache = null; throw e; });
  }
  return (await cache).items || [];
}

const fmtDate = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

function devoirCard(d, today) {
  const past = d.date < today;
  return h('a', { class: ['card card-link course-card', past && 'is-past'], href: `#/devoir/${d.id}` },
    h('span', { class: ['icon-tile', d.type === 'devoir-maison' && 'accent'] }, icon(d.type === 'devoir' ? 'pencil' : 'file')),
    h('div', { class: 'grow' },
      h('h3', null, d.title),
      h('p', { class: 'muted' }, t(`devoirs.type.${d.type}`), ' · ', fmtDate(d.date)),
      h('div', { class: 'row' }, d.demo ? badge(t('devoirs.demo'), 'warning') : null, past ? badge(t('devoirs.past')) : null)),
    icon('arrowRight'));
}

async function renderList() {
  const items = visibleDevoirs(await loadDevoirs());
  const today = todayStr();
  currentTitle = t('devoirs.title');
  return h('div', { class: 'container stack-lg' },
    breadcrumb([{ label: t('common.home'), href: '#/' }, { label: t('devoirs.title') }]),
    h('div', null, h('h1', null, t('devoirs.title')), h('p', { class: 'muted' }, t('devoirs.intro'))),
    items.length ? h('div', { class: 'stack' }, sortDevoirs(items, today).map((d) => devoirCard(d, today))) : emptyState(t('devoirs.empty'), 'calendar'));
}

async function renderDevoir(d) {
  const sKey = `devoir:${d.id}`;
  const back = '#/devoirs';
  const chapters = await Promise.all(d.chapters.map((c) => loadPracticeChapter(d.filiere, d.niveau, d.matiere, c)));
  const parts = chapters.flatMap((ch) => ch.parts);
  const query = new URLSearchParams(location.hash.split('?')[1] || '');
  const saved = query.get('refaire') ? null : loadProgress().sessions?.[sKey];
  const seed = saved?.seed || newSeed();
  const steps = buildMixedSteps(parts, d.count, seed);
  const session = saved ? { ...newSession(sKey, seed), ...saved, cursor: resumeCursor(saved, steps) } : newSession(sKey, seed);
  const info = { href: `#/devoir/${d.id}`, title: d.title };
  updateProgress((pr) => saveSession(pr, sKey, session, info));
  const partTitle = (id) => { const pt = parts.find((x) => x.id === id); return pt ? t('training.partie', { n: pt.entry.number }) : ''; };
  return [
    notice(t('devoirs.devoirIntro', { count: steps.length - 1 }), 'info', 'target'),
    saved ? h('p', null, button(t('devoirs.newTest'), { variant: 'outline', size: 'sm', iconName: 'rotate', href: `#/devoir/${d.id}?refaire=1` })) : null,
    trainingRunner({
      steps, session, partieTitle: partTitle, backHref: back, backLabel: t('devoirs.back'),
      onSave: (s) => updateProgress((pr) => saveSession(pr, sKey, s, info)),
      onFinish: () => updateProgress((pr) => saveSession(pr, sKey, null)),
    }),
  ];
}

async function renderMaison(d) {
  const p = loadProgress();
  const resLocked = await resourcesLocked();
  const groups = new Map();
  d.preliminary.forEach((ref) => { const r = parsePrelim(ref); if (!groups.has(r.chapter)) groups.set(r.chapter, []); groups.get(r.chapter).push(r); });
  const rows = [];
  for (const [c, refs] of groups) {
    const { parts } = await loadPracticeChapter(d.filiere, d.niveau, d.matiere, c);
    const chK = chapterKey(d.filiere, d.niveau, d.matiere, c);
    refs.forEach((r) => {
      const part = parts.find((x) => x.id === r.lessonId);
      const para = part?.lesson.paragraphs.find((x) => x.id === r.paraId);
      if (!para) return;
      const done = p.practice?.[spKey(chK, r.lessonId, r.paraId)];
      rows.push(h('li', { class: 'training-sp' },
        h('span', { class: ['toc-mark', done && 'understood'], 'aria-hidden': 'true' }, done ? '✓' : String(rows.length + 1)),
        h('div', { class: 'grow' }, mathEl('span', `${part.entry.number}.${para.number} ${para.title}`),
          done ? h('small', { class: 'muted', style: { display: 'block' } }, t('training.lastScore', { ok: done.last.ok, total: done.last.total })) : null),
        h('div', { class: 'row training-actions' },
          button(done ? t('training.redo') : t('training.start'), { variant: done ? 'outline' : 'primary', size: 'sm', iconName: done ? 'rotate' : 'play', href: `#/entrainement/${d.filiere}/${d.niveau}/${d.matiere}/${c}/run?scope=${encodeURIComponent(spScope(r.lessonId, r.paraId))}${done ? '&refaire=1' : ''}` }))));
    });
  }
  return [
    notice(t('devoirs.maisonIntro'), 'info', 'bulb'),
    h('section', { class: 'card stack-sm' }, h('h2', { class: 'card-title' }, icon('target'), t('devoirs.preliminary')), h('ol', { class: 'training-sps' }, rows)),
    h('section', { class: 'card stack-sm' },
      h('h2', { class: 'card-title' }, icon('file'), t('devoirs.subject')),
      h('p', null, t('devoirs.subjectText')),
      resLocked ? resourcesLink(true, { text: t('devoirs.toResources') }) : button(t('devoirs.toResources'), { variant: 'outline', iconName: 'file', href: '#/ressources' })),
  ];
}

export async function render({ params }) {
  if (!params.id) return renderList();
  const d = (await loadDevoirs()).find((x) => x.id === params.id);
  if (!d) throw Object.assign(new Error('devoir not found'), { code: 'not_found' });
  currentTitle = d.title;
  const body = d.type === 'devoir' ? await renderDevoir(d) : await renderMaison(d);
  return h('div', { class: 'container stack-lg' },
    breadcrumb([{ label: t('common.home'), href: '#/' }, { label: t('devoirs.title'), href: '#/devoirs' }, { label: d.title }]),
    h('header', { class: 'stack-sm' },
      h('h1', null, d.title),
      h('p', { class: 'muted' }, t(`devoirs.type.${d.type}`), ' · ', fmtDate(d.date)),
      d.demo ? notice(t('devoirs.demoNotice'), 'warning', 'info') : null),
    ...body);
}
