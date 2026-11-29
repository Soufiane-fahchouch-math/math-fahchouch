// Course search — runs entirely on the device (no server, works offline).
// Pure functions, tested in tests/courses.test.js.

/** Lower case, no accents, no LaTeX commands/symbols: "Définition de $\\dfrac{a}{b}$" → "definition de a b". */
export function normalize(str) {
  return String(str ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\\[a-zA-Z]+/g, ' ')        // \frac, \lim…
    .replace(/[$^_{}\\*]/g, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9؀-ۿ]+/g, ' ')  // keep Latin letters, digits (and Arabic, for later)
    .trim();
}

/**
 * One entry per lesson and per paragraph.
 * @param {Array<{key, href, matiereLabel, chapterLabel, lesson}>} lessons
 */
export function buildIndex(lessons) {
  const out = [];
  for (const L of lessons) {
    const context = [L.matiereLabel, L.chapterLabel].filter(Boolean).join(' · ');
    out.push({
      type: 'lesson', key: L.key, href: L.href, title: L.lesson.title, context,
      title_n: normalize(L.lesson.title),
      text_n: normalize([L.lesson.summary, ...(L.lesson.objectives || [])].join(' ')),
    });
    for (const p of L.lesson.paragraphs || []) {
      const blocksText = (p.blocks || []).map((b) => [b.title, b.text, ...(b.items || [])].join(' ')).join(' ');
      const exText = (p.exercises || []).map((e) => e.question).join(' ');
      out.push({
        type: 'paragraph', key: `${L.key}#${p.id}`, href: L.href, paragraphId: p.id,
        title: `§${p.number} ${p.title}`, context: `${L.lesson.title} · ${context}`,
        title_n: normalize(p.title), text_n: normalize(`${blocksText} ${exText}`),
      });
    }
  }
  return out;
}

/** All words must match (start of a word); title matches rank first. */
export function searchIndex(index, query, limit = 30) {
  const terms = normalize(query).split(' ').filter((w) => w.length >= 2);
  if (!terms.length) return [];
  const hasWord = (hay, term) => (` ${hay}`).includes(` ${term}`);
  return index
    .map((e) => {
      let score = 0;
      for (const term of terms) {
        if (hasWord(e.title_n, term)) score += 3;
        else if (hasWord(e.text_n, term)) score += 1;
        else return null;
      }
      return { ...e, score: score + (e.type === 'lesson' ? 0.5 : 0) };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, limit);
}
