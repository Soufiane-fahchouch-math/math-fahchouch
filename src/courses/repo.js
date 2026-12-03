// Loads course files (static JSON in courses/). Works offline once cached:
// prefetchAllCourses() downloads every course file into the 'mcf-courses'
// cache, which the service worker serves when there is no network.
// Exams never go through here and are never cached.
import { listMatieres, isLocked } from '../lib/courses.js';

export const COURSES_CACHE = 'mcf-courses';
const BASE = 'courses/';
const memory = new Map();

async function getJson(path) {
  if (memory.has(path)) return memory.get(path);
  const promise = (async () => {
    let res;
    try {
      res = await fetch(BASE + path);
    } catch {
      res = await caches?.match?.(new URL(BASE + path, location.href).href); // offline fallback without service worker
    }
    if (!res || !res.ok) throw Object.assign(new Error(`course file missing: ${path}`), { code: res ? 'not_found' : 'network' });
    return res.json();
  })();
  memory.set(path, promise);
  promise.catch(() => memory.delete(path));
  return promise;
}

export const loadCatalog = () => getJson('catalog.json');
export const loadMatiere = (f, n, m) => getJson(`${f}/${n}/${m}/index.json`);
export const loadLesson = (f, n, m, file) => getJson(`${f}/${n}/${m}/${file}`);
export const loadFiche = (f, n, m, file) => getJson(`${f}/${n}/${m}/${file}`);
export const loadExamCatalog = () => getJson('examens/catalog.json');
export const loadPaper = (file) => getJson(`examens/${file}`);

/** Finds a matière in the catalog (labels for titles and breadcrumbs). */
export async function findMatiere(f, n, m) {
  const cat = await loadCatalog();
  const hit = listMatieres(cat).find((x) => x.key === `${f}/${n}/${m}`);
  if (!hit) throw Object.assign(new Error('unknown matière'), { code: 'not_found' });
  return hit;
}

/** Every course file path (catalog, indexes, lessons, fiches). */
export async function allCourseFiles() {
  const cat = await loadCatalog();
  const files = ['catalog.json', 'examens/catalog.json'];
  try {
    const ec = await loadExamCatalog();
    (ec.exams || []).filter((e) => e.published && e.file).forEach((e) => files.push(`examens/${e.file}`));
  } catch { /* no exam catalogue */ }
  for (const { key } of listMatieres(cat)) {
    const [f, n, m] = key.split('/');
    files.push(`${key}/index.json`);
    try {
      const idx = await loadMatiere(f, n, m);
      for (const ch of idx.chapters || []) {
        if (isLocked(ch)) continue; // locked chapter: nothing of it is cached for offline use
        (ch.lessons || []).forEach((l) => files.push(`${key}/${l.file}`));
        if (ch.fiche) files.push(`${key}/${ch.fiche}`);
      }
    } catch { /* missing index: skip */ }
  }
  return files;
}

/** Search index entries: one per lesson and one per paragraph. */
export async function loadAllLessons() {
  const cat = await loadCatalog();
  const out = [];
  for (const mat of listMatieres(cat)) {
    const [f, n, m] = mat.key.split('/');
    let idx;
    try { idx = await loadMatiere(f, n, m); } catch { continue; }
    for (const ch of idx.chapters || []) {
      if (isLocked(ch)) continue; // locked chapter: absent from the search index
      for (const l of ch.lessons || []) {
        try { out.push({ mat, chapter: ch, entry: l, lesson: await loadLesson(f, n, m, l.file) }); } catch { /* skip */ }
      }
    }
  }
  return out;
}

/**
 * Makes every course available offline (after the first visit).
 * Safe to call many times; does nothing without the Cache API or network.
 */
export async function prefetchAllCourses() {
  if (typeof caches === 'undefined' || !navigator.onLine) return { cached: 0 };
  try {
    const files = await allCourseFiles();
    const cache = await caches.open(COURSES_CACHE);
    await Promise.allSettled(files.map((p) => cache.add(new Request(BASE + p, { cache: 'no-cache' }))));
    return { cached: files.length };
  } catch {
    return { cached: 0 };
  }
}
