// Collect the City of New Ellenton business directory: the city's own list of
// licensed businesses (name, address, category, phone), ten to a page.
// It has no websites; the merge decides which records are local businesses.
import { writeFile } from 'node:fs/promises';
import { fetchUrl, sleep, stripTags } from './lib/http.mjs';

const BASE = 'https://www.cityofnewellenton.sc.gov/business-directory';
// Entries filed under a person's own name are individual licence holders,
// not storefronts: leave them out rather than list a private person.
const PERSON = /^[A-Za-z'.-]+( [A-Z]\.?)?( [A-Za-z'.-]+){1,2}$/;
const BUSINESSY = /\b(llc|inc|co|company|service|services|shop|salon|store|market|repair|lawn|care|construction|properties|auto|heating|air|chapel|church|partners|enterprises|boutique|cafe|grill|place|sew|show)\b/i;

const items = new Map();
for (let page = 0; page < 30; page++) {
  const res = await fetchUrl(`${BASE}?page=${page}`, { bucket: 'newellenton', timeout: 40 });
  if (!res.ok) { console.log(`  page ${page}: failed ${res.status}`); break; }
  let found = 0;
  for (const tr of res.body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
    const tds = [...tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
    if (tds.length !== 4) continue;
    found++;
    const name = stripTags(tds[0]).replace(/\s+/g, ' ').trim();
    const address = stripTags(tds[1].replace(/<br\s*\/?>/gi, ', ')).replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ').replace(/, United States$/, '').trim();
    const category = stripTags(tds[2]).replace(/\s+/g, ' ').trim();
    const phone = stripTags(tds[3]).replace(/\s+/g, ' ').trim();
    if (!name) continue;
    if (category === 'Test Category' && PERSON.test(name) && !BUSINESSY.test(name)) continue;
    items.set(name.toLowerCase(), { name, address, phone, categories: category && category !== 'Test Category' ? [category] : [] });
  }
  if (!found) break;
  await sleep(300);
}

const list = [...items.values()];
await writeFile(new URL('../data/sources/newellenton.json', import.meta.url), `${JSON.stringify(list, null, 2)}\n`);
console.log(`newellenton: ${list.length} businesses`);
