// Student login: class code + email + name, one-line data notice, language switch.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t, availableLanguages, getLang, setLang } from '../i18n/i18n.js';
import { button, field, notice, toast } from '../ui/components.js';

export function title() { return t('login.title'); }

export async function render({ api, navigate }) {
  if (await api.getStudentSession()) { navigate('/student', { replace: true }); return h('div'); }

  const code = field({ label: t('login.classCode'), name: 'code', hint: t('login.classCodeHint'), required: true, autocomplete: 'off', attrs: { autocapitalize: 'characters', spellcheck: 'false' } });
  const email = field({ label: t('login.email'), name: 'email', type: 'email', hint: t('login.emailHint'), required: true, autocomplete: 'email', inputmode: 'email' });
  const name = field({ label: t('login.name'), name: 'name', required: true, autocomplete: 'name' });
  const formError = h('div', { 'aria-live': 'polite' });
  const submit = button(t('login.submit'), { variant: 'primary', size: 'lg', block: true, type: 'submit', iconEnd: 'arrowRight' });

  const langSwitch = h('div', { class: 'row', role: 'group', 'aria-label': t('common.language') },
    icon('globe'),
    availableLanguages().map((l) => button(l.name, {
      variant: l.code === getLang() ? 'primary' : 'outline', size: 'sm',
      attrs: { 'aria-pressed': String(l.code === getLang()), lang: l.code },
      onClick: () => setLang(l.code),
    })));

  const form = h('form', { class: 'card card-lg', novalidate: true },
    h('div', null, h('h1', null, t('login.title')), h('p', { class: 'muted' }, t('login.intro'))),
    code, email, name,
    h('p', { class: 'data-note' }, icon('lock'), t('login.notice')),
    formError, submit,
    api.mode === 'demo' ? notice(t('login.demoHint', { code: api.demoClassCode }), 'info') : null,
    langSwitch);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    [code, email, name].forEach((f) => f.setError(''));
    formError.replaceChildren();
    submit.disabled = true;
    try {
      const res = await api.joinClass({ classCode: code.control.value, email: email.control.value, name: name.control.value });
      if (res.returning) toast(t('login.welcomeBack', { name: res.student.name }), 'success');
      navigate('/student');
    } catch (err) {
      const map = { invalid_code: code, email_required: email, email_invalid: email, name_required: name };
      const target = map[err.code];
      const msg = t(`errors.${err.code || 'generic'}`);
      if (target) { target.setError(msg); target.control.focus(); } else formError.append(notice(msg, 'danger'));
    } finally {
      submit.disabled = false;
    }
  });

  return h('div', { class: 'container auth' }, form);
}
