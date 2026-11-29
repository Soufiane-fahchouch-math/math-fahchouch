// SEARCH + FAVORITES (#/search?q=…): searches every lesson and paragraph on
// the device (works offline once courses are cached). Favorites are listed
// when the search box is empty.
import { h, clear } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { badge, emptyState, card } from '../ui/components.js';
import { loadAllLessons } from '../courses/repo.js';
import { buildIndex, searchIndex } from '../courses/search.js';
import { loadProgress, updateProgress, toggleFavorite, lessonKey } from '../courses/progress.js';
import { label } from './courses.js';

export function title() { return t('search.title'); }

export function favoritesList({ emptyText = t('favorites.empty') } = {}) {
  const box = h('div');
  const render = () => {
    const favs = Object.entries(loadProgress().favorites).sort((a, b) => b[1].at - a[1].at);
    clear(box).append(favs.length
      ? h('ul', { class: 'lesson-list' }, favs.map(([key, f]) => h('li', { class: 'row' },
        h('a', { class: 'lesson-link grow', href: f.href },
          icon(f.type === 'paragraph' ? 'bulb' : 'book'),
          h('span', { class: 'grow' }, f.title, h('small', { class: 'muted', style: { display: 'block' } }, f.context || ''))),
        h('button', { type: 'button', class: 'btn btn-ghost btn-icon btn-sm', 'aria-label': t('favorites.remove'), title: t('favorites.remove'),
          onClick: () => { updateProgress((p) => toggleFavorite(p, key)); render(); } }, icon('x')))))
      : emptyState(emptyText, 'sparkles'));
  };
  render();
  return box;
}

export async function render({ query }) {
  const lessons = await loadAllLessons();
  const index = buildIndex(lessons.map(({ mat, chapter, entry, lesson }) => {
    const [f, n, m] = mat.key.split('/');
    return {
      key: lessonKey(f, n, m, chapter.id, entry.id),
      href: `#/lesson/${f}/${n}/${m}/${chapter.id}/${entry.id}`,
      matiereLabel: `${label(mat.matiere.label)} ${label(mat.niveau.label)}`,
      chapterLabel: label(chapter.title),
      lesson,
    };
  }));

  const input = h('input', { type: 'search', class: 'input search-input', value: query.q || '', placeholder: t('search.placeholder'), 'aria-label': t('search.label'), autocomplete: 'off', enterkeyhint: 'search' });
  const results = h('div', { 'aria-live': 'polite' });
  const favs = card(favoritesList(), { title: t('favorites.title'), titleIcon: 'sparkles' });

  const run = () => {
    const q = input.value.trim();
    history.replaceState(null, '', `#/search${q ? `?q=${encodeURIComponent(q)}` : ''}`);
    favs.hidden = !!q;
    clear(results);
    if (!q) return;
    if (q.length < 2) { results.append(h('p', { class: 'muted' }, t('search.hint'))); return; }
    const hits = searchIndex(index, q);
    if (!hits.length) { results.append(emptyState(t('search.none', { q }), 'eye')); return; }
    results.append(
      h('p', { class: 'muted' }, t('search.results', { count: hits.length })),
      h('ul', { class: 'lesson-list card' }, hits.map((r) => h('li', null,
        h('a', { class: 'lesson-link', href: r.type === 'paragraph' ? `${r.href}?p=${r.paragraphId}` : r.href },
          icon(r.type === 'paragraph' ? 'bulb' : 'book'),
          h('span', { class: 'grow' }, r.title, h('small', { class: 'muted', style: { display: 'block' } }, r.context)),
          badge(r.type === 'paragraph' ? t('search.paragraph') : t('search.lesson'), r.type === 'paragraph' ? '' : 'primary'))))));
  };
  let timer;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 150); });
  run();
  setTimeout(() => input.focus(), 50);

  return h('div', { class: 'container stack-lg' },
    h('h1', null, t('search.title')),
    h('div', { class: 'search-box' }, icon('zoom'), input),
    results,
    favs);
}
