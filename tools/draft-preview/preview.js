// mcf-draft-preview — local drafts mode only (never deployed).
// The dev server prefixes every draft question with ⟦mcf-draft-preview:<id>⟧.
// This script turns that marker into a « brouillon » badge + the question id.
(() => {
  const RE = /⟦mcf-draft-preview:([A-Za-z0-9_-]+)⟧\s*/;
  const banner = document.createElement('div');
  banner.className = 'mcf-draft-banner';
  banner.textContent = 'MODE BROUILLONS — local, non publié · rien n\'est approuvé ici';
  document.body.prepend(banner);

  function decorate(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const hits = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (RE.test(n.nodeValue)) hits.push(n);
    for (const node of hits) {
      const m = node.nodeValue.match(RE);
      const frag = document.createDocumentFragment();
      const before = node.nodeValue.slice(0, m.index);
      const after = node.nodeValue.slice(m.index + m[0].length);
      if (before) frag.append(before);
      const badge = document.createElement('span'); badge.className = 'mcf-draft-badge'; badge.textContent = 'brouillon';
      const id = document.createElement('span'); id.className = 'mcf-draft-id'; id.textContent = m[1];
      frag.append(badge, id);
      if (after) frag.append(after);
      node.replaceWith(frag);
    }
  }
  let queued = false;
  new MutationObserver(() => {
    if (queued) return; queued = true;
    requestAnimationFrame(() => { queued = false; decorate(document.body); });
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  decorate(document.body);
})();
