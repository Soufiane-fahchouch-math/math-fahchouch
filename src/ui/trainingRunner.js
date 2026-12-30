// ENTRAÎNEMENT runner: one step at a time (QCM with « Passer », proof
// exercise with « Voir la méthode » / « Voir la correction », Sous-partie
// summary). No timer, no grade /20: the score stays on this device.
import { h, clear } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/i18n.js';
import { button, notice, progressBar } from './components.js';
import { mathEl } from './math.js';
import { explanationSteps } from './question.js';
import { qcmCard } from './qcmCard.js';
import { recordAnswer, advance, isFinished, scoreFor, questionCounter } from '../lib/practiceSession.js';
import { SETTINGS } from '../config/settings.js';

/** « Signaler une erreur »: e-mail to the teacher (address: settings.js, one value). */
export function reportLink(ref) {
  const email = SETTINGS.site.author.email;
  if (!email) return null;
  const subject = encodeURIComponent(t('training.reportSubject', { ref }));
  return h('a', { class: 'btn btn-ghost btn-sm training-report', href: `mailto:${email}?subject=${subject}` }, icon('mail'), t('training.report'));
}

/** The invitation to write to the teacher; the address is shown so it can be copied without a mail app. */
export function reportNote(ref) {
  const link = reportLink(ref);
  return link && h('div', { class: 'report-note' }, h('p', null, t('training.reportInvite')), link,
    h('span', { class: 'report-email' }, SETTINGS.site.author.email));
}

/**
 * @param {object} o
 * @param {object[]} o.steps            from buildSteps / buildMixedSteps
 * @param {object} o.session            {scope, seed, cursor, results}
 * @param {(lessonId:string)=>string} o.partieTitle
 * @param {(session:object)=>void} o.onSave           after every step (Reprendre)
 * @param {(step:object, score:object)=>void} [o.onSummary]  end of a Sous-partie
 * @param {(session:object)=>void} o.onFinish
 * @param {string} o.backHref, o.backLabel
 * @param {(step:object)=>string} [o.reportRef]  reference put in the « Signaler une erreur » e-mail
 */
export function trainingRunner(o) {
  const { steps, session } = o;
  const root = h('div', { class: 'stack training-runner' });
  const bar = progressBar({ label: t('training.progress'), max: Math.max(1, questionCounter(steps, 0).total) });

  const go = () => { advance(session, steps); o.onSave(session); render(); };

  function context(step) {
    if (!step.para) return null;
    return h('p', { class: 'muted training-context' }, `${o.partieTitle(step.lessonId)} · `, mathEl('span', step.para.title));
  }

  function qcmView(step) {
    const ex = step.ex;
    return h('div', { class: 'stack-sm' },
      qcmCard(ex, questionCounter(steps, session.cursor).current, {
        heading: t('training.question', { n: questionCounter(steps, session.cursor).current }),
        onResult: (ok) => { recordAnswer(session, step, ok ? 'ok' : 'ko'); o.onSave(session); },
        onSkip: () => { recordAnswer(session, step, 'skip'); go(); },
        onNext: go,
        misconceptionLabel: t('training.mistake'), // practice notes are full sentences
      }));
  }

  function problemView(step) {
    const pb = step.pb;
    const method = h('div', { class: 'card card-flat stack-sm', hidden: true },
      h('h4', null, icon('bulb'), ' ', t('training.method')), explanationSteps(pb.method));
    const correction = h('div', { class: 'card card-flat stack-sm', hidden: true },
      h('h4', null, t('courses.correction')), explanationSteps(pb.correction));
    const toggle = (box, btn) => () => { box.hidden = !box.hidden; btn.setAttribute('aria-expanded', String(!box.hidden)); };
    const mBtn = button(t('training.showMethod'), { variant: 'outline', size: 'sm', iconName: 'bulb', attrs: { 'aria-expanded': 'false' } });
    const cBtn = button(t('training.showCorrection'), { variant: 'outline', size: 'sm', iconName: 'eye', attrs: { 'aria-expanded': 'false' } });
    mBtn.addEventListener('click', toggle(method, mBtn));
    cBtn.addEventListener('click', toggle(correction, cBtn));
    return h('section', { class: 'card stack training-problem' },
      h('div', { class: 'row between' },
        h('h3', { class: 'card-title' }, icon('pencil'), t('training.proof')),
        null),
      mathEl('h4', pb.title),
      mathEl('p', pb.statement),
      h('p', { class: 'muted' }, t('training.proofTip')),
      h('div', { class: 'row' }, mBtn, cBtn),
      method, correction,
      h('div', { class: 'row end' }, button(t('common.next'), { variant: 'primary', iconEnd: 'arrowRight', onClick: () => { recordAnswer(session, step, 'seen'); go(); } })));
  }

  function summaryView(step) {
    const score = scoreFor(session, steps, session.cursor);
    o.onSummary?.(step, score);
    const last = session.cursor === steps.length - 1;
    if (last) o.onFinish(session); // nothing left to resume
    return h('section', { class: 'card card-hero stack center training-summary', 'aria-live': 'polite' },
      h('span', { class: 'icon-tile accent' }, icon('check')),
      h('h2', null, step.final ? t('training.finalDone') : t('training.spDone')),
      step.para ? mathEl('p', step.para.title, { class: 'muted' }) : null,
      h('p', { class: 'training-score' }, t('training.score', { ok: score.ok, total: score.total })),
      score.skipped || score.ko ? h('p', { class: 'muted' }, t('training.scoreDetail', { ko: score.ko, skipped: score.skipped })) : null,
      h('p', null, t('training.noGrade')),
      h('div', { class: 'row center' },
        last
          ? button(o.backLabel, { variant: 'primary', iconName: 'arrowLeft', href: o.backHref })
          : button(t('common.continue'), { variant: 'primary', iconEnd: 'arrowRight', onClick: go })));
  }

  function render() {
    clear(root);
    if (isFinished(session, steps)) {
      o.onFinish(session);
      root.append(h('div', { class: 'stack center' },
        h('h2', null, t('training.allDone')),
        button(o.backLabel, { variant: 'primary', iconName: 'arrowLeft', href: o.backHref })));
      return;
    }
    const step = steps[session.cursor];
    const c = questionCounter(steps, session.cursor);
    bar.update(Math.min(c.current - (step.kind === 'summary' ? 0 : 1), c.total), c.total);
    root.append(
      h('div', { class: 'row between training-head' },
        h('span'),
        button(t('training.stop'), { variant: 'ghost', size: 'sm', iconName: 'x', href: o.backHref })),
      bar,
      context(step),
      step.kind === 'qcm' ? qcmView(step) : step.kind === 'problem' ? problemView(step) : summaryView(step),
      step.kind !== 'summary' && o.reportRef ? reportNote(o.reportRef(step)) : null);
    root.querySelector('h2, h3, h4')?.scrollIntoView?.({ block: 'nearest' });
  }

  if (!steps.length) root.append(notice(t('training.empty'), 'info'));
  else render();
  return root;
}
