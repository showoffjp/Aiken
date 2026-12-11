// Collect Birdeye's public town directories for the smaller towns around
// Aiken (reviews.birdeye.com/d/states/us/sc/<town>/), one business profile
// per page, read from each profile's schema.org data. Allowed by Birdeye's
// robots.txt; requests are cached and spaced out.
//
//   node scripts/collect-birdeye.mjs [town-slug | ga/town-slug ...]
//     a bare slug is a South Carolina town; prefix ga/ for Georgia.
//   node scripts/collect-birdeye.mjs --add <profile-url> ...
//     adds single profiles (say, from the Aiken or North Augusta directories,
//     too big to collect whole) to what is already on file.
import { writeFile, readFile } from 'node:fs/promises';
import { fetchUrl, sleep, pool } from './lib/http.mjs';

const ADD = process.argv[2] === '--add' ? process.argv.slice(3) : null;
const TOWNS = ADD ? [] : process.argv.slice(2).length ? process.argv.slice(2) : [
  'new-ellenton', 'graniteville', 'warrenville', 'beech-island', 'jackson', 'wagener', 'windsor', 'montmorenci',
  'salley', 'langley', 'bath', 'clearwater', 'gloverville', 'monetta', 'burnettown', 'vaucluse', 'ridge-spring',
  'trenton', 'johnston', 'williston',
];
// "Website" fields that point at a directory or a brand, not the business.
const NOT_THEIRS = /(^|\.)(sportsbars\.com|acdelco\.com|senioradvisor\.com|placenearme\.org|yelp\.com|facebook\.com|m\.facebook\.com|instagram\.com|google\.com|business\.site|birdeye\.com|yellowpages\.com|mapquest\.com|wellness\.com)$/i;
const OUT = new URL('../data/sources/birdeye.json', import.meta.url);

// "ga/athens" -> { state: 'ga', town: 'athens' }; "summerville" -> sc.
const place = (arg) => { const [a, b] = arg.split('/'); return b ? { state: a.toLowerCase(), town: b } : { state: 'sc', town: a }; };
const tag = ({ state, town }) => (state === 'sc' ? town : `${state}/${town}`);
const PLACES = TOWNS.map(place);
const TAGS = new Set(PLACES.map(tag));

// Birdeye now and then answers a good page with a 404 or a time-out, and the
// cache keeps failures: ask again (fresh) up to three times before giving up.
async function get(url) {
  let res = await fetchUrl(url, { bucket: 'birdeye', timeout: 40 });
  for (let i = 0; i < 3 && !res.ok; i++) {
    await sleep(3000 * (i + 1));
    res = await fetchUrl(url, { bucket: 'birdeye', timeout: 40, refresh: true });
  }
  return res;
}

const profiles = new Map();
for (const where of PLACES) {
  const { state, town } = where;
  let found = 0;
  // At most 60 directory pages (about 600 businesses) per town.
  for (let page = 1; page <= 60; page++) {
    const url = `https://reviews.birdeye.com/d/states/us/${state}/${town}/${page > 1 ? `?page=${page}` : ''}`;
    const res = await get(url);
    if (!res.ok) break;
    const links = [...new Set([...res.body.matchAll(/href="(https:\/\/reviews\.birdeye\.com\/[a-z0-9-]+-\d{9,})"/g)].map((m) => m[1]))];
    const fresh = links.filter((l) => !profiles.has(l));
    if (!fresh.length) break;
    for (const l of fresh) profiles.set(l, tag(where));
    found += fresh.length;
    await sleep(700);
  }
  console.log(`  ${tag(where)}: ${found} profiles`);
}

for (const url of ADD || []) profiles.set(url.replace(/\/$/, ''), null);

// Three at a time: each profile page takes a few seconds to serve, and each
// worker still pauses between requests, so the overall rate stays low.
const items = [];
let done = 0;
await pool([...profiles], 3, async ([url, listed]) => {
  const res = await get(url);
  if (++done % 100 === 0) console.log(`  ${done}/${profiles.size} profiles`);
  if (!res.ok) return;
  const blocks = [...res.body.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)].map((m) => { try { return JSON.parse(m[1]); } catch { return null; } }).filter(Boolean);
  const biz = blocks.find((b) => b.address && b.name);
  if (!biz) return;
  const crumbs = blocks.find((b) => b['@type'] === 'BreadcrumbList');
  const category = crumbs?.itemListElement?.find((e) => e.position === 2)?.name || '';
  const a = biz.address || {};
  const town = listed || (a.addressLocality || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');
  let website = (biz.url || '').replace(/&(opi|sa|ved|usg)=.*$/, '');
  try { if (NOT_THEIRS.test(new URL(website).hostname)) website = ''; } catch { website = ''; }
  items.push({
    name: biz.name.trim(),
    address: [a.streetAddress, a.addressLocality, [a.addressRegion, a.postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', '),
    phone: biz.telephone || '',
    website,
    categories: category ? [category] : [],
    rating: biz.aggregateRating?.ratingValue ?? null,
    reviews: biz.aggregateRating?.reviewCount ?? 0,
    town,
    detailUrl: url,
  });
  if (!res.cached) await sleep(700);
});

// Keep earlier runs' towns when collecting only some of them.
let prev = [];
if (process.argv.slice(2).length) {
  const added = new Set(items.map((i) => i.detailUrl));
  try { prev = JSON.parse(await readFile(OUT, 'utf8')).filter((p) => !TAGS.has(p.town) && !added.has(p.detailUrl)); } catch {}
}
const all = [...prev, ...items].sort((x, y) => x.town.localeCompare(y.town) || x.name.localeCompare(y.name));
await writeFile(OUT, `${JSON.stringify(all, null, 2)}\n`);
console.log(`birdeye: ${items.length} profiles from ${ADD ? 'the given links' : `${TOWNS.length} towns`} (${all.length} on file)`);
