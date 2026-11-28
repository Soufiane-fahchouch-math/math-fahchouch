// Student home: exam list (open / upcoming / done), progress chart,
// weak skills with a Practice button.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t, formatDateTime, formatNumber } from '../i18n/i18n.js';
import { button, card, badge, lineChart, emptyState, modal, field, toast } from '../ui/components.js';

export function title() { return t('student.exams'); }

const STATUS_VARIANT = { open: 'success', in_progress: 'warning', upcoming: 'info', done: 'primary', missed: '' };

export async function render({ api, navigate, isCurrent }) {
  const session = await api.getStudentSession();
  if (!session) { navigate('/class', { replace: true }); return h('div'); }
  const [exams, progress, weak] = await Promise.all([api.listMyExams(), api.getMyProgress(), api.getWeakSkills()]);

  const nameEl = h('span', null, session.student.name);
  const editName = () => {
    const f = field({ label: t('login.name'), value: session.student.name, required: true, autocomplete: 'name' });
    const m = modal({
      title: t('student.editName'), body: f,
      actions: [button(t('common.save'), { variant: 'primary', onClick: async () => {
        try {
          const res = await api.updateMyName(f.control.value);
          session.student.name = res.student.name;
          nameEl.textContent = res.student.name;
          m.close();
          toast(t('teacher.saved'), 'success');
        } catch (err) { f.setError(t(`errors.${err.code || 'generic'}`)); }
      } })],
    }).open();
  };

  const examItem = (e) => {
    let action = null;
    if (e.status === 'open') action = button(t('student.take'), { variant: 'primary', iconName: 'play', href: `#/exam/${e.id}/start` });
    if (e.status === 'in_progress') action = button(t('student.resume'), { variant: 'primary', iconName: 'play', href: `#/exam/${e.id}/start` });
    if (e.status === 'done') action = button(t('student.seeResult'), { variant: 'outline', size: 'sm', href: `#/result/${e.id}` });
    const when = e.status === 'upcoming' ? t('student.opensOn', { date: formatDateTime(e.opensAt) })
      : ['open', 'in_progress'].includes(e.status) ? t('student.closesOn', { date: formatDateTime(e.closesAt) })
        : formatDateTime(e.opensAt, { dateStyle: 'medium' });
    return h('li', { class: 'exam-item' },
      h('div', { class: 'meta' },
        h('b', null, e.title),
        h('small', { class: 'muted' }, `${when} · ${t('common.minutes', { count: e.durationMinutes })}`)),
      badge(t(`student.status.${e.status}`), STATUS_VARIANT[e.status]),
      e.status === 'done' ? h('span', { class: 'score-chip' }, `${formatNumber(e.score)}/20`) : null,
      action);
  };

  const weakList = weak.length
    ? h('ul', { class: 'list' }, weak.map((s) => h('li', { class: 'skill-item' },
      h('div', { class: 'meta' },
        h('b', null, s.label),
        h('small', { class: 'muted' }, t('student.missed', { count: s.missedCount }))),
      s.mastered ? badge(t('practice.mastered'), 'mastered', 'trophy') : null,
      button(t('student.practice'), { variant: s.mastered ? 'outline' : 'accent', size: 'sm', iconName: 'target', href: `#/train/${encodeURIComponent(s.skillId)}` }))))
    : emptyState(t('student.weakEmpty'), 'trophy');

  return h('div', { class: 'container stack-lg' },
    h('div', { class: 'row between' },
      h('div', null,
        h('h1', null, t('student.hello', { name: '' }).trim(), ' ', nameEl),
        h('p', { class: 'muted' }, session.class.name, ' · ', session.student.email)),
      h('div', { class: 'row' },
        button(t('student.editName'), { variant: 'ghost', size: 'sm', iconName: 'pencil', onClick: editName }),
        button(t('common.logout'), { variant: 'ghost', size: 'sm', iconName: 'logout', onClick: async () => { await api.signOutStudent(); navigate('/'); } }))),
    card(exams.length ? h('ul', { class: 'list' }, exams.map(examItem)) : emptyState(t('student.noExams')),
      { title: t('student.exams'), titleIcon: 'calendar' }),
    h('div', { class: 'grid-2' },
      card(progress.length
        ? lineChart(progress.map((p, i) => ({ value: p.score, label: `C${i + 1}` })), { ariaLabel: `${t('student.chartAria')} : ${progress.map((p) => `${p.title} ${formatNumber(p.score)}`).join(', ')}` })
        : emptyState(t('student.progressEmpty'), 'trend'), { title: t('student.progress'), titleIcon: 'trend' }),
      card([h('p', { class: 'muted' }, t('student.weakInfo')), weakList], { title: t('student.weakSkills'), titleIcon: 'target' })));
}
