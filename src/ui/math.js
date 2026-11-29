// Math rendering with KaTeX + safe SVG figures.
//
// Content uses LaTeX between dollars:
//   inline  : "Soit $f(x)=x^2$."
//   display : "$$\int_0^1 x\,dx = \tfrac12$$"   (scrolls horizontally if long)
//   a literal dollar sign is written \$
import { h } from './dom.js';

/** Splits a string into text / inline-math / display-math segments (pure, testable). */
export function splitMath(input) {
  const s = String(input ?? '');
  const out = [];
  let buf = '';
  let i = 0;
  while (i < s.length) {
    if (s[i] === '\\' && s[i + 1] === '$') { buf += '$'; i += 2; continue; }
    if (s[i] === '$') {
      const display = s[i + 1] === '$';
      const open = display ? 2 : 1;
      const close = s.indexOf(display ? '$$' : '$', i + open);
      if (close === -1) { buf += s.slice(i); break; }
      if (buf) { out.push({ type: 'text', value: buf }); buf = ''; }
      out.push({ type: display ? 'display' : 'inline', value: s.slice(i + open, close) });
      i = close + open;
      continue;
    }
    buf += s[i];
    i += 1;
  }
  if (buf) out.push({ type: 'text', value: buf });
  return out;
}

function katexLib() {
  return typeof window !== 'undefined' ? window.katex : undefined;
}

function renderTex(tex, display) {
  const k = katexLib();
  const host = h(display ? 'div' : 'span', { class: display ? 'math-scroll' : 'math-inline' });
  if (!k) {
    host.append(h('code', { class: 'tex-fallback' }, display ? `$$${tex}$$` : `$${tex}$`));
    return host;
  }
  try {
    k.render(tex, host, { displayMode: display, throwOnError: false, strict: 'ignore', trust: false, output: 'htmlAndMathml' });
  } catch {
    host.append(h('code', { class: 'tex-fallback' }, tex));
  }
  return host;
}

/** Splits "**bold**" regions (they may contain $math$). Pure, testable. */
export function splitBold(input) {
  return String(input ?? '').split(/\*\*([\s\S]+?)\*\*/g)
    .map((value, i) => ({ bold: i % 2 === 1, value }))
    .filter((p) => p.value !== '');
}

function appendMath(target, text) {
  for (const seg of splitMath(text)) {
    if (seg.type === 'text') {
      seg.value.split('\n').forEach((line, idx) => {
        if (idx > 0) target.append(document.createElement('br'));
        if (line) target.append(document.createTextNode(line));
      });
    } else {
      target.append(renderTex(seg.value, seg.type === 'display'));
    }
  }
}

/** Returns a fragment with text, **bold** and rendered math. Newlines become line breaks. */
export function renderMath(text) {
  const frag = document.createDocumentFragment();
  for (const part of splitBold(text)) {
    if (part.bold) { const strong = h('strong'); appendMath(strong, part.value); frag.append(strong); }
    else appendMath(frag, part.value);
  }
  return frag;
}

/** Element of the given tag containing rendered math text. */
export function mathEl(tag, text, attrs = {}) {
  const el = h(tag, attrs);
  el.classList.add('math-content');
  el.append(renderMath(text));
  return el;
}

// ── SVG figures ───────────────────────────────────────────────
const FORBIDDEN_TAGS = ['script', 'foreignObject', 'iframe', 'object', 'embed', 'use', 'animate', 'set', 'image', 'a', 'style'];

/**
 * Parses an SVG string and removes anything dangerous (scripts, event
 * handlers, external links). Returns an <svg> element or null.
 */
export function sanitizeSvg(svgString) {
  if (!svgString || typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(svgString, 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) return null;
  FORBIDDEN_TAGS.forEach((tag) => root.querySelectorAll(tag).forEach((n) => n.remove()));
  const walk = (node) => {
    [...node.attributes].forEach((attr) => {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith('on') || name === 'href' || name === 'xlink:href' || val.startsWith('javascript:') || val.includes('url(http')) {
        node.removeAttribute(attr.name);
      }
    });
    [...node.children].forEach(walk);
  };
  walk(root);
  root.setAttribute('role', 'img');
  return document.importNode(root, true);
}
