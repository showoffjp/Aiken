// Measure each concept's hero headline: how many ems wide its longest word runs, in the
// headline's real font, weight, capitals, italics and letter spacing. The build caps the
// headline's size with it (heroTitle in src/lib/demos.ts, .h1-fit in features.css) so a
// long word shrinks the headline on a narrow phone instead of splitting across two lines.
//   node scripts/titlefit.mjs            (after `npm run build`; writes src/lib/titlefit.json)
// Run it again, then rebuild, whenever a concept's headline changes. A concept it has not
// measured falls back to an estimate from average letter widths.
import { createServer } from 'node:http';
import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'src', 'lib', 'titlefit.json');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

const server = createServer(async (req, res) => {
  try {
    let p = path.join(DIST, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if ((await stat(p).catch(() => null))?.isDirectory()) p = path.join(p, 'index.html');
    const data = await readFile(p);
    res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const slugs = (await readdir(path.join(ROOT, 'src', 'demos'))).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')).sort();
const browser = await chromium.launch();
const out = {};
const queue = [...slugs];
await Promise.all(Array.from({ length: 4 }, async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  while (queue.length) {
    const slug = queue.shift();
    await page.goto(`${base}/${slug}/`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const em = await page.evaluate(() => {
      const h = document.querySelector('.hero h1, .cine-hero h1');
      if (!h) return null;
      let widest = 0;
      // Each word is set on its own, unbreakable, where it stands (so it keeps any italic or
      // accent styling), and measured against its own font size. A line may break after a hyphen.
      const walk = (node) => [...node.childNodes].forEach((n) => {
        if (n.nodeType === 1) return walk(n);
        if (n.nodeType !== 3) return;
        for (const word of n.data.split(/\s+/).flatMap((w) => w.split(/(?<=-)/)).filter(Boolean)) {
          const probe = document.createElement('span');
          probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;left:0;top:0';
          probe.textContent = word;
          n.parentNode.insertBefore(probe, n);
          widest = Math.max(widest, probe.getBoundingClientRect().width / parseFloat(getComputedStyle(probe).fontSize));
          probe.remove();
        }
      });
      walk(h);
      return Math.round(widest * 100) / 100;
    });
    if (em) out[slug] = em;
  }
  await page.close();
}));
await browser.close();
server.close();
const sorted = Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
await writeFile(OUT, JSON.stringify(sorted, null, 1) + '\n');
console.log(`titlefit: measured ${Object.keys(out).length} of ${slugs.length} headlines -> src/lib/titlefit.json`);
