// Short 3-line notice before the exam (duration, penalty, leaving rule) + Start.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t, formatDateTime, formatNumber } from '../i18n/i18n.js';
import { button, notice } from '../ui/components.js';

export function title() { return t('notice.title'); }

export async function render({ api, params, query, navigate }) {
  const preview = query.preview === '1';
  // Exams are ONLINE ONLY (courses work offline, exams never do).
  if (!navigator.onLine) throw Object.assign(new Error('offline'), { code: 'exam_online' });
  if (!preview && !(await api.getStudentSession())) { navigate('/class', { replace: true }); return h('div'); }
  const intro = await api.getExamIntro(params.id, { preview });
  if (intro.status === 'done') { navigate(`/result/${intro.id}`, { replace: true }); return h('div'); }

  const resuming = intro.status === 'in_progress';
  const blocked = ['upcoming', 'missed'].includes(intro.status);
  const penaltyText = intro.penalty === 0.25 ? '¼' : formatNumber(intro.penalty);
  const rule = (ic, text) => h('li', null, h('span', { class: 'icon-tile' }, icon(ic)), h('span', null, text));

  const start = button(resuming ? t('notice.resume') : t('notice.start'), {
    variant: 'primary', size: 'lg', block: true, iconName: 'play',
    attrs: { disabled: blocked },
    onClick: () => navigate(`/exam/${intro.id}${preview ? '?preview=1' : ''}`),
  });

  return h('div', { class: 'container auth' },
    h('section', { class: 'card card-lg stack' },
      h('p', { class: 'muted' }, intro.title),
      h('h1', null, t('notice.title')),
      preview ? notice(t('notice.previewInfo'), 'info', 'eye') : null,
      resuming ? notice(t('notice.resumeInfo'), 'warning', 'clock') : null,
      blocked ? notice(t(`errors.${intro.status === 'upcoming' ? 'not_open' : 'late'}`), 'danger') : null,
      h('ul', { class: 'rules' },
        rule('clock', t('notice.line1', { minutes: intro.durationMinutes, count: intro.questionCount })),
        rule('target', t('notice.line2', { penalty: penaltyText })),
        rule('alert', t('notice.line3'))),
      h('p', { class: 'muted' }, t('notice.window', { time: formatDateTime(intro.closesAt) })),
      start));
}
