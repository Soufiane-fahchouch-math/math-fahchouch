// Renders the course blocks of a paragraph (see docs/GUIDE_COURS.md):
//   text · box (definition, theorem, property, method, example, remark, warning) · list · figure
import { h } from './dom.js';
import { icon } from './icons.js';
import { mathEl } from './math.js';
import { figure } from './components.js';

const BOX_ICON = { definition: 'book', theorem: 'sparkles', property: 'check', method: 'target', example: 'bulb', remark: 'info', warning: 'alert' };

export function renderBlock(block) {
  switch (block.type) {
    case 'text':
      return mathEl('p', block.text, { class: 'course-text' });
    case 'box':
      return h('div', { class: ['course-box', `box-${block.variant}`] },
        block.title ? h('div', { class: 'course-box-title' }, icon(BOX_ICON[block.variant] || 'info'), block.title) : null,
        mathEl('div', block.text));
    case 'list':
      return h('ul', { class: 'course-list' }, block.items.map((it) => mathEl('li', it)));
    case 'figure':
      return figure(block.svg, block.alt || '');
    default:
      return null; // unknown types are refused by the validator; ignore safely
  }
}

export function renderBlocks(blocks = []) {
  return h('div', { class: 'course-blocks stack' }, blocks.map(renderBlock));
}
