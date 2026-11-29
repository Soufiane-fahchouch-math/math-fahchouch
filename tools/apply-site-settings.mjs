// Writes the site identity from src/config/settings.js into the static files
// of the published folder (they contain %SITE_NAME% placeholders in the repo).
// Called by tools/build-site.sh:   node tools/apply-site-settings.mjs _site
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { SETTINGS } from '../src/config/settings.js';

const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const escJson = (s) => JSON.stringify(String(s)).slice(1, -1);

export function applySiteSettings(text, { json = false } = {}) {
  const esc = json ? escJson : escHtml;
  const site = SETTINGS.site;
  return text
    .replaceAll('%SITE_NAME%', esc(site.name))
    .replaceAll('%SITE_SHORT_NAME%', esc(site.shortName))
    .replaceAll('%SITE_DESCRIPTION%', esc(site.description.fr))
    .replaceAll('%SITE_THEME_COLOR%', esc(site.themeColor))
    .replaceAll('%SITE_BACKGROUND_COLOR%', esc(site.backgroundColor));
}

export const FILES = ['index.html', 'styleguide/index.html', 'manifest.webmanifest'];

if (process.argv[1] && process.argv[1].endsWith('apply-site-settings.mjs')) {
  const dir = process.argv[2];
  if (!dir) { console.error('usage: node tools/apply-site-settings.mjs <folder>'); process.exit(1); }
  for (const f of FILES) {
    const p = join(dir, f);
    if (!existsSync(p)) continue;
    const out = applySiteSettings(readFileSync(p, 'utf8'), { json: f.endsWith('.webmanifest') });
    if (/%SITE_[A-Z_]+%/.test(out)) { console.error(`unknown placeholder left in ${f}`); process.exit(1); }
    writeFileSync(p, out);
  }
  console.log(`site name "${SETTINGS.site.name}" applied to ${dir}`);
}
