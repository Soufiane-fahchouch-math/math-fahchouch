// PUBLIC practice space (no login, SPEC 6c): filters level / skill / difficulty,
// one question at a time, immediate answer + explanation + misconception +
// "Rappel de cours". Progress is stored ON THIS DEVICE ONLY (localStorage).
import { h, clear } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t, getLang } from '../i18n/i18n.js';
import { button, card, field, notice, modal, toast, emptyState, iconButton } from '../ui/components.js';
import { practiceRunner } from '../ui/practiceRunner.js';
import { orderByDifficulty } from '../lib/mastery.js';
import { getPref, setPref } from '../ui/prefs.js';

export function title() { return t('public.title'); }

const PROGRESS_KEY = 'publicProgress'; // { questionId: { ok: boolean, at: number } }

export function openReportDialog(api, questionRef, source) {
  const reason = field({ label: t('report.reason'), options: ['unclear', 'wrong_answer', 'typo', 'other'].map((r) => ({ value: r, label: t(`report.reasons.${r}`) })) });
  const comment = field({ label: `${t('report.comment')} (${t('common.optional')})`, multiline: true, attrs: { maxlength: '500' } });
  const m = modal({
    title: t('report.title'),
    body: h('div', { class: 'stack' }, reason, comment),
    actions: [button(t('report.send'), { variant: 'primary', iconName: 'send', onClick: async () => {
      try {
        await api.reportQuestion({ questionRef, source, reason: reason.control.value, comment: comment.control.value });
        m.close();
        toast(t('report.thanks'), 'success');
      } catch (err) { comment.setError(t(`errors.${err.code || 'generic'}`)); }
    } })],
  }).open();
}

export async function render({ api }) {
  const bank = await api.getPublicBank();
  const lang = getLang();
  const label = (obj) => obj?.[lang] || obj?.fr || '';
  const skillById = new Map(bank.skills.map((s) => [s.id, s]));
  const filters = getPref('publicFilters', { level: '', skill: '', difficulty: '' });
  const progress = () => getPref(PROGRESS_KEY, {});

  const root = h('div', { class: 'container stack-lg' });

  function matching(f = filters) {
    return orderByDifficulty(bank.questions.filter((q) => (!f.level || q.level === f.level) && (!f.skill || q.skill === f.skill) && (!f.difficulty || q.difficulty === f.difficulty)));
  }

  function renderFilters() {
    const level = field({ label: t('public.level'), value: filters.level, options: [{ value: '', label: t('public.all') }, ...bank.levels.map((l) => ({ value: l.id, label: label(l.label) }))] });
    const skill = field({ label: t('public.skill'), value: filters.skill, options: [] });
    const difficulty = field({ label: t('public.difficulty'), value: filters.difficulty, options: [{ value: '', label: t('public.all') }, ...['easy', 'medium', 'hard'].map((d) => ({ value: d, label: t(`difficulty.${d}`) }))] });
    const count = h('p', { class: 'muted', 'aria-live': 'polite' });
    const start = button(t('public.start'), { variant: 'primary', size: 'lg', iconName: 'play' });

    const fillSkills = () => {
      const lv = level.control.value;
      const opts = [{ value: '', label: t('public.all') }, ...bank.skills.filter((s) => !lv || s.level === lv).map((s) => ({ value: s.id, label: label(s.label) }))];
      clear(skill.control).append(...opts.map((o) => h('option', { value: o.value, selected: o.value === filters.skill }, o.label)));
    };
    const update = () => {
      filters.level = level.control.value; filters.skill = skill.control.value; filters.difficulty = difficulty.control.value;
      setPref('publicFilters', filters);
      const list = matching();
      const p = progress();
      const done = list.filter((q) => p[q.id]);
      count.textContent = `${t('public.count', { count: list.length })}${done.length ? ` · ${t('public.score', { correct: done.filter((q) => p[q.id].ok).length, done: done.length })}` : ''}`;
      start.disabled = list.length === 0;
    };
    fillSkills();
    level.control.addEventListener('change', () => { filters.skill = ''; fillSkills(); update(); });
    skill.control.addEventListener('change', update);
    difficulty.control.addEventListener('change', update);
    start.addEventListener('click', () => runSession(matching()));
    update();

    clear(root).append(
      h('div', null, h('h1', null, t('public.title')), h('p', { class: 'muted' }, t('public.intro'))),
      notice(t('public.deviceOnly'), 'info', 'lock'),
      card([h('div', { class: 'filters' }, level, skill, difficulty), count, h('div', { class: 'row between' },
        start,
        button(t('public.reset'), { variant: 'ghost', size: 'sm', iconName: 'refresh', onClick: () => { setPref(PROGRESS_KEY, {}); toast(t('public.resetDone')); update(); } }))]));
  }

  function runSession(list) {
    const runner = practiceRunner({
      items: list,
      // Public bank: answers are public by design, so checking happens on the device.
      check: async (q, value) => {
        const ok = value === q.answer;
        const p = progress(); p[q.id] = { ok, at: Date.now() }; setPref(PROGRESS_KEY, p);
        return { correct: ok, answer: q.answer, explanation: q.explanation, misconception: ok ? null : q.misconceptions?.[value] || null };
      },
      rappelFor: (q) => {
        const s = skillById.get(q.skill);
        return s ? { id: s.id, label: label(s.label), rappel: label(s.rappel) } : null;
      },
      extraFor: (q) => iconButton('flag', t('report.button'), { variant: 'ghost', size: 'sm', onClick: () => openReportDialog(api, q.id, 'public') }),
      onFinish: ({ correct, total }) => h('div', { class: 'card card-lg celebrate' },
        h('span', { class: 'big-icon' }, icon('sparkles')),
        h('h2', null, t('practice.finished')),
        h('p', null, t('practice.finishedText', { correct, total })),
        h('div', { class: 'row', style: { 'justify-content': 'center' } },
          button(t('practice.again'), { variant: 'outline', iconName: 'rotate', onClick: () => runSession(list) }),
          button(t('public.changeFilters'), { variant: 'primary', iconName: 'book', onClick: renderFilters }))),
    });
    clear(root).append(
      h('div', { class: 'row between' },
        h('h1', null, t('public.title')),
        button(t('public.changeFilters'), { variant: 'ghost', size: 'sm', iconName: 'arrowLeft', onClick: renderFilters })),
      list.length ? runner : emptyState(t('public.empty')));
  }

  renderFilters();
  return root;
}
