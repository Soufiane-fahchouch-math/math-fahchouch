// E-mail links to the teacher. On a computer they open the Gmail website, because `mailto:` opens
// the default mail program (often Outlook, not set up). On a phone or tablet they stay `mailto:`:
// the mail app opens, and Gmail's compose address does not work well in a mobile browser.
// The address is also written as text next to the links, for students without Gmail.

/** Address of the link. `computer`: true → Gmail website, false → mail app. */
export function mailHref(email, subject = '', computer = false) {
  const s = encodeURIComponent(subject);
  if (computer) return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}${s ? `&su=${s}` : ''}`;
  return `mailto:${email}${s ? `?subject=${s}` : ''}`;
}

/** True when the main pointer is a mouse or a touchpad. */
export const isComputer = () => typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;

/** Link attributes for h('a', …): Gmail opens in a new tab, so the exercise stays open. */
export function mailProps(email, subject = '', computer = isComputer()) {
  const href = mailHref(email, subject, computer);
  return computer ? { href, target: '_blank', rel: 'noopener noreferrer' } : { href };
}
