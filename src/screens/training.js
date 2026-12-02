// ENTRAÎNEMENT — open to everyone, no code, no account, progress on this device.
//   #/entrainement/:f/:n/:m            practice chapters of a matière
//   #/entrainement/:f/:n/:m/:c         chapter: whole chapter, or one Partie / Sous-partie
//   #/entrainement/:f/:n/:m/:c/run?scope=…&refaire=1   the runner
// Chapters come from courses/<f>/<n>/<m>/index.json ("mode": "entrainement").
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { button, badge, card, emptyState, notice } from '../ui/components.js';
import { mathEl } from '../ui/math.js';
import { findMatiere, loadMatiere, loadLesson, prefetchAllCourses } from '../courses/repo.js';
import { breadcrumb, label } from './courses.js';
import { loadProgress, updateProgress, chapterKey, spKey, sessionKey, recordPractice, saveSession, partieStatus } from '../courses/progress.js';
import { buildSteps, newSession, resumeCursor, SCOPE_ALL, spScope, partieScope, parseScope } from '../lib/practiceSession.js';
import { newSeed } from '../lib/shuffle.js';
import { trainingRunner } from '../ui/trainingRunner.js';

let currentTitle = '';
export function title() { return currentTitle || t('training.title'); }

export const isPractice = (ch) => ch?.mode === 'entrainement';

/** Loads a practice chapter and its Parties: { mat, chapter, parts:[{id, entry, lesson}] }. */
export async function loadPracticeChapter(f, n, m, c) {
  const [mat, idx] = await Promise.all([findMatiere(f, n, m), loadMatiere(f, n, m)]);
  const chapter = (idx.chapters || []).find((ch) => ch.id === c && isPractice(ch));
  if (!chapter) throw Object.assign(new Error('chapter not found'), { code: 'not_found' });
  const entries = (chapter.lessons || []).slice().sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  const lessons = await Promise.all(entries.map((e) => loadLesson(f, n, m, e.file)));
  return { mat, chapter, parts: entries.map((entry, i) => ({ id: entry.id, entry, lesson: lessons[i] })) };
}

const base = (f, n, m) => `#/entrainement/${f}/${n}/${m}`;

function prefetchQuietly() {
  if (!navigator.onLine) return;
  (window.requestIdleCallback || ((fn) => setTimeout(fn, 400)))(() => prefetchAllCourses().catch(() => {}));
}

// ── chapters of a matière ────────────────────────────────────
async function renderChapters({ f, n, m }) {
  const [mat, idx] = await Promise.all([findMatiere(f, n, m), loadMatiere(f, n, m)]);
  const chapters = (idx.chapters || []).filter(isPractice).sort((a, b) => a.number - b.number);
  currentTitle = `${t('training.title')} · ${label(mat.niveau.label)}`;
  prefetchQuietly();
  return h('div', { class: 'container stack-lg' },
    breadcrumb([{ label: t('common.home'), href: '#/' }, { label: label(mat.niveau.label), href: `#/niveau/${f}/${n}` }, { label: t('training.title') }]),
    h('div', null, h('h1', null, t('training.title')), h('p', { class: 'muted' }, `${label(mat.matiere.label)} · ${label(mat.niveau.label)}`)),
    notice(t('training.intro'), 'info', 'target'),
    chapters.length
      ? h('div', { class: 'stack' }, chapters.map((ch) => h('a', { class: 'card card-link course-card', href: `${base(f, n, m)}/${ch.id}` },
        h('span', { class: 'icon-tile' }, String(ch.number)),
        h('div', { class: 'grow' }, h('h3', null, label(ch.title)), h('p', { class: 'muted' }, t('training.parts', { count: (ch.lessons || []).length }))),
        icon('arrowRight'))))
      : emptyState(t('training.soon'), 'calendar'));
}

// ── one chapter ──────────────────────────────────────────────
async function renderChapter({ f, n, m, c }) {
  const { mat, chapter, parts } = await loadPracticeChapter(f, n, m, c);
  const chK = chapterKey(f, n, m, c);
  const p = loadProgress();
  const runHref = (scope, refaire) => `${base(f, n, m)}/${c}/run?scope=${encodeURIComponent(scope)}${refaire ? '&refaire=1' : ''}`;
  const inProgress = (scope) => p.sessions?.[sessionKey(chK, scope)];
  currentTitle = label(chapter.title);
  prefetchQuietly();

  const actions = (scope, done) => {
    const going = inProgress(scope);
    return h('div', { class: 'row training-actions' },
      going ? button(t('training.resume'), { variant: 'primary', size: 'sm', iconName: 'play', href: runHref(scope) }) : null,
      !going && !done ? button(t('training.start'), { variant: 'primary', size: 'sm', iconName: 'play', href: runHref(scope) }) : null,
      done || going ? button(t('training.redo'), { variant: 'outline', size: 'sm', iconName: 'rotate', href: runHref(scope, true) }) : null);
  };

  const spRow = (part, para) => {
    const r = p.practice?.[spKey(chK, part.id, para.id)];
    return h('li', { class: 'training-sp' },
      h('span', { class: ['toc-mark', r && 'understood'], 'aria-hidden': 'true' }, r ? '✓' : String(para.number)),
      h('div', { class: 'grow' },
        mathEl('span', `${part.entry.number}.${para.number} ${para.title}`),
        h('small', { class: 'muted', style: { display: 'block' } },
          t('training.spCounts', { qcm: (para.exercises || []).length, proofs: (para.problems || []).length }),
          r ? ` · ${t('training.lastScore', { ok: r.last.ok, total: r.last.total })}` : '')),
      actions(spScope(part.id, para.id), !!r));
  };

  const partCard = (part) => {
    const st = partieStatus(p, chK, part.id, part.lesson);
    return card(h('div', { class: 'stack-sm' },
      h('div', { class: 'row between' },
        h('p', { class: 'muted' }, t('training.partStatus', { done: st.done, total: st.total })),
        st.complete ? badge(t('training.partDone'), 'success', 'check') : null),
      actions(partieScope(part.id), st.complete),
      h('ol', { class: 'lesson-list training-sps' }, (part.lesson.paragraphs || []).map((para) => spRow(part, para)))),
    { title: `${t('training.partie', { n: part.entry.number })} · ${label(part.entry.title)}`, titleIcon: 'book' });
  };

  const draft = parts.some(({ lesson }) => lesson.review?.status !== 'approved');
  return h('div', { class: 'container stack-lg' },
    breadcrumb([{ label: t('common.home'), href: '#/' }, { label: label(mat.niveau.label), href: `#/niveau/${f}/${n}` }, { label: t('training.title'), href: base(f, n, m) }, { label: label(chapter.title) }]),
    h('div', null, h('h1', null, label(chapter.title)), h('p', { class: 'muted' }, t('training.chapterIntro'))),
    draft ? notice(t('training.draftNotice'), 'warning', 'pencil') : null,
    h('section', { class: 'card card-hero stack-sm' },
      h('h2', { class: 'card-title' }, icon('target'), t('training.wholeTitle')),
      h('p', null, t('training.wholeText')),
      actions(SCOPE_ALL, false)),
    h('h2', null, t('training.chooseTitle')),
    h('div', { class: 'stack' }, parts.map(partCard)));
}

// ── the runner ───────────────────────────────────────────────
async function renderRun({ f, n, m, c }, query) {
  const { mat, chapter, parts } = await loadPracticeChapter(f, n, m, c);
  const scope = query.scope || SCOPE_ALL;
  const chK = chapterKey(f, n, m, c);
  const sKey = sessionKey(chK, scope);
  const saved = query.refaire ? null : loadProgress().sessions?.[sKey];
  const seed = query.refaire ? newSeed() : (saved?.seed ?? null);
  const steps = buildSteps(parts, scope, seed);
  const session = saved ? { ...newSession(scope, seed), ...saved, cursor: resumeCursor(saved, steps) } : newSession(scope, seed);
  const chapterHref = `${base(f, n, m)}/${c}`;
  const partTitle = (id) => { const pt = parts.find((x) => x.id === id); return pt ? `${t('training.partie', { n: pt.entry.number })}` : ''; };
  const sc = parseScope(scope);
  const scopeLabel = sc.type === 'all' ? t('training.wholeTitle')
    : sc.type === 'partie' ? `${partTitle(sc.lessonId)} · ${label(parts.find((x) => x.id === sc.lessonId)?.entry.title)}`
      : (() => { const pt = parts.find((x) => x.id === sc.lessonId); const para = pt?.lesson.paragraphs.find((x) => x.id === sc.paraId); return para ? `${pt.entry.number}.${para.number} ${para.title}` : ''; })();
  currentTitle = `${label(chapter.title)} · ${t('training.title')}`;
  const info = { href: `${chapterHref}/run?scope=${encodeURIComponent(scope)}`, title: `${label(chapter.title)} — ${scopeLabel}` };
  if (query.refaire) updateProgress((pr) => saveSession(pr, sKey, session, info));

  return h('div', { class: 'container stack-lg' },
    breadcrumb([{ label: label(mat.niveau.label), href: `#/niveau/${f}/${n}` }, { label: label(chapter.title), href: chapterHref }, { label: t('training.title') }]),
    h('header', { class: 'stack-sm' }, mathEl('h1', scopeLabel), h('p', { class: 'muted' }, label(chapter.title))),
    trainingRunner({
      steps, session,
      partieTitle: partTitle,
      backHref: chapterHref, backLabel: t('training.backToChapter'),
      onSave: (s) => updateProgress((pr) => saveSession(pr, sKey, s, info)),
      onSummary: (step, score) => { if (step.para) updateProgress((pr) => recordPractice(pr, spKey(chK, step.lessonId, step.para.id), score)); },
      onFinish: () => updateProgress((pr) => saveSession(pr, sKey, null)),
    }));
}

export async function render({ params, query }) {
  if (params.c && /\/run\/?$/.test(location.hash.split('?')[0])) return renderRun(params, query || {});
  return params.c ? renderChapter(params) : renderChapters(params);
}
