// Write a first-contact kit for every concept: an email draft, a short text
// message and a voicemail script, each using that business's own findings.
// Output goes to ./outreach (not committed). Nothing is sent.
//   node scripts/outreach.mjs
import { execFileSync } from 'node:child_process';
import { promises as dns } from 'node:dns';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { XMAS, xmasLive, xmasOff } from '../src/lib/christmas.ts';
import { regionWords } from './lib/region.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const siteTs = await readFile(path.join(ROOT, 'src', 'lib', 'site.ts'), 'utf8');
// A setting's value in single or double quotes (an address may hold an apostrophe: "Goin' Postal").
const pick = (k) => { const m = siteTs.match(new RegExp(`${k}:\\s*(?:'([^']*)'|"([^"]*)")`)); return (m && (m[1] ?? m[2])) || ''; };
const studio = pick('name');
const base = pick('url').replace(/\/$/, '');
// The mailing address can be a home address, and this repository is public, so it can stay out of
// git: the MAILING_ADDRESS environment variable wins, then a gitignored .mailing-address file at the
// repository root, then mailingAddress in src/lib/site.ts (for a PO box you're happy to publish).
const localAddress = (await readFile(path.join(ROOT, '.mailing-address'), 'utf8').catch(() => '')).trim();
const mailingAddress = (process.env.MAILING_ADDRESS || '').trim() || localAddress || pick('mailingAddress');
const me = { name: pick('contactName') || '[YOUR NAME]', phone: pick('contactPhone') || '[YOUR PHONE]', email: pick('contactEmail') || '[YOUR EMAIL]', address: mailingAddress || '[YOUR MAILING ADDRESS]', office: pick('officePhone') };
// The signature's phone line: both numbers, labelled, when there is an office line.
const phoneLine = me.office ? `Mobile ${me.phone} · Office ${me.office}\n${me.email}` : `${me.phone} · ${me.email}`;

const rows = JSON.parse(await readFile(path.join(ROOT, 'data', 'prospects.json'), 'utf8'));
// Addresses `npm run contacts` found on the business's own pages or listings, for concepts whose research
// data has none (written to outreach/contacts.json; run contacts first).
const found = JSON.parse(await readFile(path.join(ROOT, 'outreach', 'contacts.json'), 'utf8').catch(() => '{}'));
// First names a personal mailbox can be greeted by (scripts/lib/first-names.txt).
const FIRST_NAMES = new Set((await readFile(path.join(ROOT, 'scripts', 'lib', 'first-names.txt'), 'utf8')).split('\n').filter((l) => !l.startsWith('#')).join(' ').split(/\s+/).filter(Boolean));
// Businesses checked against their Google listing (data/status.json) that are closed, have moved or are not a fit.
const status = JSON.parse(await readFile(path.join(ROOT, 'data', 'status.json'), 'utf8').catch(() => '{}'));
const a11y = JSON.parse(await readFile(path.join(ROOT, 'data', 'a11y.json'), 'utf8').catch(() => '{}'));
const weights = JSON.parse(await readFile(path.join(ROOT, 'data', 'weights.json'), 'utf8').catch(() => '{}'));
const lighthouse = JSON.parse(await readFile(path.join(ROOT, 'data', 'lighthouse.json'), 'utf8').catch(() => '{}'));
const filmstrip = JSON.parse(await readFile(path.join(ROOT, 'data', 'filmstrip.json'), 'utf8').catch(() => '{}'));
const rankings = JSON.parse(await readFile(path.join(ROOT, 'data', 'rankings.json'), 'utf8').catch(() => '{}'));
const typos = JSON.parse(await readFile(path.join(ROOT, 'data', 'typos.json'), 'utf8').catch(() => '{}'));
const firstScreen = JSON.parse(await readFile(path.join(ROOT, 'data', 'firstscreen.json'), 'utf8').catch(() => '{}'));
// A phone visitor who sees no phone number at all before scrolling (no call link, no number).
const readNote = (key) => {
  const f = firstScreen[key]?.site;
  if (!f || f.targets == null) return '';
  if (f.overflow) return 'On a phone the page is wider than the screen, so it slides sideways as people try to scroll';
  if (f.tinyText > 25) return `On a phone, ${f.tinyText}% of the text is smaller than 12 px, too small to read without zooming in`;
  return '';
};
const callNote = (key) => (firstScreen[key]?.site && !firstScreen[key].site.call && !firstScreen[key].site.number ? 'On a phone, the first screen shows no phone number or call button, so a customer has to scroll or open the menu to find it' : '');
// Not showing up for the obvious local search is the point owners feel most.
function rankNote(key) {
  const k = rankings[key]?.keywords?.find((r) => r.kind === 'service');
  if (!k || k.google) return '';
  return `When I searched "${k.keyword}" on a phone in ${(rankings[key].location || 'Aiken, SC').replace(/, SC$/, '')}, your site was not in Google's top ${k.googleDepth || 20}${k.maps ? '' : ' or the top 20 on Google Maps'}`;
}
// "Google's own test" is the most recognizable proof point, when the gap is real.
function lhNote(key) {
  const s = lighthouse[key]?.site, c = lighthouse[key]?.concept;
  if (!s || s.error || !c || c.error || typeof s.performance !== 'number' || typeof c.performance !== 'number' || s.performance >= 50 || c.performance < 90) return '';
  return `Google's own Lighthouse test scores the home page ${s.performance} out of 100 for performance on a phone (the concept scores ${c.performance})`;
}
// What a phone shows while the page loads (scripts/filmstrip.mjs): worth a line
// when today's page stays blank for 5 seconds or more and the concept is up in 2.
function blankNote(key) {
  const s = filmstrip[key]?.site, c = filmstrip[key]?.concept;
  if (!s || s.error || !c || c.error || c.first == null || c.first > 2000) return '';
  if (s.first == null) return `On a phone, the home page is still a blank screen ${s.frames.at(-1).t / 1000} seconds after it starts loading (the concept appears in under 2 seconds)`;
  if (s.first < 5000) return '';
  return `On a phone, the home page shows a blank screen for about ${Math.round(s.first / 1000)} seconds while it loads (the concept appears in under 2 seconds)`;
}
// Seconds to download a page on the 1.6 Mbps connection Lighthouse uses for phones.
// Two concepts that share one inbox get one email that links both.
const SHARED_INBOX = { 'restaurant-at-the-willcox': { slug: 'the-willcox', what: 'the inn itself', who: 'guests' } };
const slowSecs = (key, which = 'site') => { const b = weights[key]?.[which]?.bytes; return b ? (b * 8) / 1.6e6 : 0; };
const saySecs = (t) => (t < 1 ? 'under a second' : t < 90 ? `about ${Math.round(t)} seconds` : `about ${Math.round(t / 60)} minutes`);
// Plain-English names for the accessibility rules that come up most often.
const PLAIN = {
  'color-contrast': 'text too faint to read easily',
  'image-alt': 'photos with no description for blind visitors',
  'link-name': 'links that screen readers announce with no name',
  'button-name': 'buttons with no label',
  'label': 'form fields with no label',
  'link-in-text-block': 'links you can only spot by color',
  'html-has-lang': 'no page language set',
  'meta-viewport': 'zooming switched off on phones',
};
// The first typo on the current site (scripts/typos.mjs) that the concept's
// own findings don't already mention.
function typoNote(key, before) {
  const said = before.join(' ').toLowerCase();
  const t = (typos[key]?.found || []).find((x) => (x.kind === 'sample' ? !/lorem|sample text|placeholder|filler|template/.test(said) : !said.includes(x.word.toLowerCase())));
  if (!t) return '';
  const where = /^home$/i.test(t.label) ? 'the home page' : `the “${t.label}” page`;
  if (t.kind === 'sample') return `${where.charAt(0).toUpperCase() + where.slice(1)} still shows the website template’s sample text (“${t.context.split(/[.,]/)[0].slice(0, 40)}…”)`;
  if (t.kind === 'double') return `A doubled word on ${where}: “${t.word}”`;
  return `A typo on ${where}: “${t.word}” for “${t.fix}”`;
}

function a11yNote(key) {
  const r = a11y[key]?.site;
  if (!r || r.error) return '';
  const n = (r.critical || 0) + (r.serious || 0);
  if (n < 5) return '';
  const kinds = (r.top || []).filter((t) => PLAIN[t.id] && ['critical', 'serious'].includes(t.impact)).slice(0, 2).map((t) => PLAIN[t.id]);
  return `An automated accessibility check flags ${n} serious problems on the home page${kinds.length ? `, such as ${kinds.join(' and ')}` : ''}`;
}
const out = path.join(ROOT, 'outreach');
await mkdir(out, { recursive: true });

const lower = (s) => (/^(Google|Lighthouse|An automated|When I)/.test(s) ? s.replace(/^An /, 'an ').replace(/^When I searched/, 'when I searched') : s.charAt(0).toLowerCase() + s.slice(1));
const csv = [['Business', 'Town', 'Email', 'Phone', 'Subject', 'Concept link', 'Checkup link', 'Draft file']];
const index = [];

const demoFiles = (await readdir(path.join(ROOT, 'src', 'demos'))).filter((x) => x.endsWith('.json')).sort();
const demoList = await Promise.all(demoFiles.map(async (f) => JSON.parse(await readFile(path.join(ROOT, 'src', 'demos', f), 'utf8'))));
const rowOf = (d) => rows.find((r) => r.slug === (d.prospect || d.slug)) || {};
// Every address a draft could use, best source first: the concept's own, the research data, then contacts.json.
const candidates = (d) => [d.contact.email, rowOf(d).email, found[d.slug]?.email].filter(Boolean);

// Email domains that take no mail. An address there bounces, and bounces hurt a new sender's
// reputation (an old address on a domain the business has let go, for instance). Each domain is
// looked up once and remembered in data/mail-domains.json; a lookup that fails blocks nothing.
const mailFile = path.join(ROOT, 'data', 'mail-domains.json');
const mailDomains = JSON.parse(await readFile(mailFile, 'utf8').catch(() => '{}'));
const domainOf = (e) => (e.split('@')[1] || '').toLowerCase();
async function lookupMail(domain) {
  // Google's DNS over HTTPS first (some networks pass only address lookups), then the system resolver.
  try {
    const j = JSON.parse(execFileSync('curl', ['-s', '--max-time', '10', `https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=MX`], { encoding: 'utf8' }));
    if (j.Status === 3) return { mail: false, why: 'the domain does not exist' };
    if (j.Status === 0) {
      const mx = (j.Answer || []).filter((a) => a.type === 15).map((a) => a.data.split(' ').pop().replace(/\.$/, ''));
      return mx.length && !(mx.length === 1 && mx[0] === '') ? { mail: true, mx } : { mail: false, why: 'no mail servers' };
    }
  } catch {}
  try {
    const mx = await dns.resolveMx(domain);
    return mx.length ? { mail: true, mx: mx.map((m) => m.exchange) } : { mail: false, why: 'no mail servers' };
  } catch (e) {
    return e.code === 'ENOTFOUND' ? { mail: false, why: 'the domain does not exist' } : null;
  }
}
const unchecked = [...new Set(demoList.flatMap(candidates).map(domainOf).filter((x) => x && !mailDomains[x]))];
for (const domain of unchecked) {
  const r = await lookupMail(domain);
  if (r) mailDomains[domain] = { ...r, checked: new Date().toISOString().slice(0, 10) };
}
if (unchecked.length) await writeFile(mailFile, `${JSON.stringify(Object.fromEntries(Object.entries(mailDomains).sort()), null, 2)}\n`);
const takesMail = (e) => mailDomains[domainOf(e)]?.mail !== false;

for (const d of demoList) {
  const row = rowOf(d);
  const short = d.short || d.name;
  const host = new URL(d.source.url).hostname.replace(/^www\./, '');
  const link = `${base}/${d.slug}/`;
  const report = `${base}/${d.slug}/report/`;
  const email = candidates(d).find(takesMail) || '';
  // An address that would bounce is named in the draft, so nobody adds it back by hand.
  const deadEmail = email ? '' : candidates(d).find((e) => !takesMail(e)) || '';
  const phone = d.contact.phone || row.phone || '';
  // Only greet by name when the listed contact plausibly reads this inbox.
  // The export says whom to greet (a listed contact's first name, or an owner's chosen greeting).
  const contactFirst = row.greet ?? (row.contact || '').split(/\s+/)[0];
  const local = email.split('@')[0].toLowerCase();
  // A shared inbox, or a store inbox named after its town (aiken@…), is read by the owner.
  const shared = /^(info|contact|office|sales|admin|hello|mail|service|support|fun|insurance|aiken|northaugusta|augusta|graniteville|summerville|charleston|chs)\d*$/.test(local);
  // A personal inbox counts as the contact's when it holds their first name or their surname (cwallace@ for Coleen Wallace).
  // (Drop the first name before filtering, so a short one does not leave the surname looking first: "JD Jury".)
  const surname = (row.contact || '').split(',')[0].trim().split(/\s+/).slice(1).filter((w) => /^[A-Za-z'-]{4,}$/.test(w)).pop()?.toLowerCase().replace(/[^a-z]/g, '') || '';
  const listed = contactFirst && (!email || shared || local.includes(contactFirst.toLowerCase()) || (surname && local.includes(surname))) ? contactFirst : '';
  // A listing that names several people ("Brian Brittingham and George Claussen") greets no one, but a
  // personal inbox named after one of them (brian@…) is that person's.
  const people = (row.contact || '').split(/,|;|&|\band\b/).map((x) => x.trim().split(/\s+/)[0]).filter((w) => /^[A-Z][a-z'-]{2,}$/.test(w || ''));
  // A personal mailbox (tara@, john@) is read by the person it is named after; role inboxes and
  // addresses built from the business's own name (anshuaiken@) are not.
  const ROLE = /^(info|contact|office|sales|admin|hello|hi|mail|email|service|support|help|team|fun|insurance|orders?|bookings?|reservations?|events?|catering|manager|management|owner|store|shop|web|website|marketing|billing|accounts?|accounting|jobs|careers|hr|press|media|studio|design|print(?:ing)?|shipping|rentals?|tours?|tickets|cafe|bakery|pizza|grill|bar|pub|kitchen|farm|inn|hotel|spa|salon|clinic|dental|law|legal|realty|homes|auto|tires|roofing|church|aiken|augusta|northaugusta|graniteville|summerville|charleston|chs)$/;
  const bizWords = `${d.name} ${short}`.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 3);
  const mailboxName = email && FIRST_NAMES.has(local) && !ROLE.test(local) && !bizWords.some((w) => local.includes(w) || w.includes(local)) ? local[0].toUpperCase() + local.slice(1) : '';
  const first = listed || (email && !shared ? people.find((w) => local.startsWith(w.toLowerCase().replace(/[^a-z]/g, ''))) : '') || mailboxName || '';
  // A site that only moved (data/status.json) still works for its visitors: no "your site is down" pitch.
  const broken = row.tier === 'broken' && !status[row.slug];
  const lhLine = broken || d.source.none ? '' : lhNote(d.prospect || d.slug);
  const rankLine = broken || d.source.none ? '' : rankNote(d.prospect || d.slug);
  const callLine = broken || d.source.none ? '' : callNote(d.prospect || d.slug);
  const readLine = broken || d.source.none ? '' : readNote(d.prospect || d.slug);
  const blankLine = broken || d.source.none ? '' : blankNote(d.prospect || d.slug);
  // The blank-screen line says the speed problem more plainly than the score, so it replaces it.
  const lead = [rankLine, callLine, blankLine, readLine, blankLine ? '' : lhLine].filter(Boolean);
  // The concept's own first finding that says something no lead line says
  // (no second speed point, no tiny text twice).
  const topic = (x) => (/Lighthouse|blank screen|stays blank|seconds to appear/i.test(x) ? 'speed' : /\b12 (px|pixels)\b/.test(x) ? 'tiny' : /call button|tap to call/i.test(x) ? 'call' : x);
  const said = new Set(lead.map(topic));
  const extra = d.source.before.find((b) => !said.has(topic(b)));
  // One measured point and the concept's own first finding (usually the most
  // specific: a placeholder phone number, another company's name), then a
  // second measured point if there is no own finding to use.
  const findings = lead.length ? [lead[0], extra, lead[1]].filter(Boolean).slice(0, 2) : d.source.before.slice(0, broken ? 1 : 2);
  // A typo is concrete and quick to check, so it takes the third spot when there is one.
  const typo = broken || d.source.none ? '' : typoNote(d.prospect || d.slug, d.source.before);
  const access = broken || d.source.none ? '' : a11yNote(d.prospect || d.slug);
  const third = typo || (findings.some((x) => /accessib/i.test(x)) ? '' : access);
  if (third) findings.push(third);
  const none = !!d.source.none;
  const subject = none ? `A website for ${short}` : broken ? `${short}: your website is not loading for visitors` : `A new website idea for ${short}`;

  // Christmas Special line, the same numbers as the site's banner; it drops out after December 31.
  const usd = (n) => `$${n.toLocaleString('en-US')}`;
  const xmasPrice = usd(XMAS.down + XMAS.final);
  const xmasLine = xmasLive()
    ? `Through December 31 there is a Christmas Special: ${xmasOff}% off. The site is ${xmasPrice} instead of the regular ${usd(XMAS.regular)}, paid as ${usd(XMAS.down)} down and ${usd(XMAS.final)} when it is finished.\n\n`
    : '';
  const also = SHARED_INBOX[d.slug];
  const body = `Hi ${first || 'there'},

I'm ${me.name}. I build websites for small businesses ${regionWords(d.town).serve}. ${none
    ? `I went looking for ${short} online and could not find a website, only a listing and a social page. That means the first thing a new customer sees is something you do not control.`
    : `I was looking at ${host} and noticed ${broken ? 'a problem' : findings.length > 2 ? 'a few things' : 'a couple of things'}:\n\n${findings.map((x) => `  - ${x}`).join('\n')}`}

So I went ahead and built a working concept of what a ${none ? 'first' : 'new'} site could look like for ${d.name.replace(/,? (LLC|Inc\.?|P\.?C\.?)$/i, '')}, using the words${d.hero.image || d.logo ? ' and photos' : ''} you already have online:

  ${link}
${also ? `\nI also built one for ${also.what}:\n\n  ${base}/${also.slug}/\n` : ''}
The Tour button at the top of ${also ? 'each page' : 'the page'} walks through what it does for your ${also ? also.who : 'customers'} in about a minute.

${xmasLine}It is free to look at and there is no obligation. If you like it, I can have it live on your own web address within a few days. If not, no hard feelings.

${me.name}
${studio}
${phoneLine}
${me.address}

Not interested? Reply "no thanks" and I will not contact you again.${row.listedPhone ? `

P.S. While checking, I noticed a local business directory lists your number as ${row.listedPhone}, while your website says ${row.phone}. ${/typo/.test(row.phoneNote || '') ? 'It looks like a typo, worth' : 'Worth'} a quick fix so callers reach you.` : ''}`;

  const text = `Hi${first ? ` ${first}` : ''}, this is ${me.name} with ${studio}, ${regionWords(d.town).from}. I built a free concept for a new ${short} website: ${link} No obligation. Happy to walk you through it. Reply STOP and I won't text again.`;
  // Many of these businesses answer Facebook messages faster than email.
  const messenger = `Hi! I'm ${me.name}, a web designer ${regionWords(d.town).from}. I put together a free concept for a ${none ? 'first ' : 'new '}${short} website, built from what you already have online. Here's a one-page look: ${report} (the concept itself: ${link}). No cost or obligation, just thought you might like to see it.`;
  // "I noticed that the menu still lists…", but "I noticed no street address anywhere…":
  // a finding that is only a noun phrase (no verb of its own) drops the "that".
  const noticed = (f) => (/^(?:(?:no|a|an|typos?|one|two|three)\b|["“])/i.test(f) && !/ (is|are|was|were|has|have|says?|shows?|lists?|reads?|points?|sends?) /.test(f) ? f : `that ${f}`);
  const voicemail = `Hi${first ? ` ${first}` : ''}, this is ${me.name}. I build websites for small businesses ${regionWords(d.town).serve}. ${none ? `I could not find a website for ${short}` : `I noticed ${noticed(lower(findings[0]).replace(/\.$/, ''))}`}, so I put together a free concept of a new site for ${short}. I'd love to send you the link. My number is ${me.phone}. Again, that's ${me.name} at ${me.phone}. Thanks.`;

  // The first email carries one link (the concept) so it reads like a person and stays out of
  // spam folders; the checkup goes in the follow-up, as something new to look at.
  // A short second note, a week later, with one new reason to look.
  const secs = none || broken ? 0 : slowSecs(d.prospect || d.slug);
  const nudge = none
    ? `When someone searches for ${short} today, they land on a listing or a social page. A site of your own puts your hours, phone and directions one tap away.`
    : broken
      ? `Visitors who try ${host} right now still hit the problem I mentioned, so every day it stays down is a few customers who may not call.`
      : secs >= 20
        ? `One more detail: on a slow phone connection, ${host} takes ${saySecs(secs)} to download in full. The concept takes ${saySecs(slowSecs(d.prospect || d.slug, 'concept'))}.`
        : `One more detail: the concept is built to be light on a phone and to pass the standard automated accessibility checks.`;
  const followup = `Hi ${first || 'there'},

Just following up on the website concept I sent last week for ${short}:

  ${link}

${nudge}

${none
    ? `I also put together a one-page summary of how ${short} shows up online today: ${report}`
    : broken
      ? `Here is a one-page checkup of what visitors see there: ${report}`
      : `I also put together a one-page checkup of ${host}, with what works and what I would fix, whether or not you use the concept: ${report}`}

${xmasLine.replace('there is a Christmas Special', 'the Christmas Special still runs')}Happy to change anything in it, or to take it down if you'd rather I didn't keep it online. Either way, a one-line reply helps.

${me.name}
${studio}
${phoneLine}
${me.address}

Not interested? Reply "no thanks" and I will not contact you again.`;

  const file = `${d.slug}.md`;
  await writeFile(path.join(out, file), `# ${d.name}
${row.holdNote ? `\n> **Hold before sending:** ${row.holdNote}\n` : ''}
| | |
| --- | --- |
| Town | ${d.town} |
| Email | ${email || (deadEmail ? `none that works: ${deadEmail} no longer takes mail (${mailDomains[domainOf(deadEmail)].why}). Call or visit` : 'none on file: call or visit')} |
| Phone | ${phone || 'none on file'} |
| Contact | ${row.contact || 'unknown'} |
| Current site | ${none ? 'none (listing: ' + d.source.url + ')' : `${d.source.url} (${row.siteState || 'not audited'})`} |
| Concept | ${link} |
| Checkup | ${report} |
| One-page summary | ${base}/${d.slug}/card/ (PDF to print and leave behind: print/one-page/${d.slug}.pdf) |
| Guided tour | ${base}/${d.slug}/?tour (a one-minute walk through what the concept does for customers) |
| SEO & social report | ${base}/${d.slug}/seo/ (PDF: print/seo/${d.slug}-seo-report.pdf) |

## Email

**Subject:** ${subject}

\`\`\`text
${body}
\`\`\`

## Follow-up email (about a week later, if no reply)

**Subject:** Re: ${subject}

\`\`\`text
${followup}
\`\`\`

## Text message

\`\`\`text
${text}
\`\`\`

## Facebook or Instagram message

Attach \`cards/${d.slug}.jpg\` (the before/after picture) with it.

\`\`\`text
${messenger}
\`\`\`

## Voicemail

\`\`\`text
${voicemail}
\`\`\`

## Before you send

- Open the concept and the checkup yourself first, on a phone.
- Check the findings still hold: sites change.${/verify/.test(row.siteState || '') ? '\n- This site was unreachable from our checker. Confirm in your own browser that it is really down.' : ''}
${me.address.startsWith('[') ? '- Replace every [BRACKETED] placeholder.\n' : ''}`);
  csv.push([d.name, d.town, email, phone, subject, link, report, file]);
  index.push(`| [${d.name}](${file}) | ${d.town} | ${email || '-'} | ${phone || '-'} |`);
}

// Before/after cards to attach to messages.
await mkdir(path.join(out, 'cards'), { recursive: true });
for (const f of await readdir(path.join(ROOT, 'public', 'cards')).catch(() => [])) {
  await writeFile(path.join(out, 'cards', f), await readFile(path.join(ROOT, 'public', 'cards', f)));
}

// Urgent calls: businesses whose site is down or whose web address has lapsed.
// No concept needed to call; the news itself is the reason.
const urgent = rows.filter((r) => !status[r.slug] && r.phone && (/^Lapsed|^On hold/.test(r.domainState || '') || ['Parked domain', 'Forwards to another website'].includes(r.siteState) || (r.tier === 'broken' && !/verify/.test(r.siteState))));
const poss = (n) => (/s$/i.test(n) ? `${n}'` : `${n}'s`);
const script = (r) => /^Lapsed/.test(r.domainState || '')
  ? `Hi, this is ${me.name}, a web designer ${regionWords(r.town).from}. I was checking local business websites and noticed ${r.domain} is no longer registered, so the address listed for ${r.name} in local directories leads nowhere, and anyone could buy it. I can help you get it back or set up a new one. Do you have a minute?`
  : /^On hold/.test(r.domainState || '')
    ? `Hi, this is ${me.name}, a web designer ${regionWords(r.town).from}. I noticed ${r.domain} has expired and is in its grace period at the registrar, so ${poss(r.name)} website address is about to be released. If you want to keep it, it needs renewing soon. Happy to help.`
    : /^Hacked/.test(r.siteState)
      ? `Hi, this is ${me.name}, a web designer ${regionWords(r.town).from}. I was checking local business websites and noticed that ${r.domain || r.website}, the address listed for ${r.name}, now shows a spam page instead of your business. That usually means the site was hacked or the address was taken over, and it can hurt how Google and customers see you. I can help you get it back. Do you have a minute?`
      : /^Opens a .* sign-in page/.test(r.siteState)
        ? `Hi, this is ${me.name}, a web designer ${regionWords(r.town).from}. I tried ${poss(r.name)} website (${r.domain || r.website}) and instead of your site it opens a ${/Google/.test(r.siteState) ? 'Google' : 'Microsoft'} sign-in page, so customers can't see anything. I can help get a real site up. Do you have a minute?`
      : /^Shows a "down for maintenance"/.test(r.siteState)
        ? `Hi, this is ${me.name}, a web designer ${regionWords(r.town).from}. I tried ${poss(r.name)} website (${r.domain || r.website}) and it only shows a "down for maintenance" page, so customers can't see anything about you. I can help get it back up. Do you have a minute?`
      : /^Shows a "Coming Soon"/.test(r.siteState)
        ? `Hi, this is ${me.name}, a web designer ${regionWords(r.town).from}. I tried ${poss(r.name)} website (${r.domain || r.website}) and it only shows a "Coming Soon" page. I can help get a real site up. Do you have a minute?`
      : r.siteState === 'Parked domain' || r.siteState === 'Forwards to another website'
        ? `Hi, this is ${me.name}, a web designer ${regionWords(r.town).from}. The web address local directories list for ${r.name} (${r.domain || r.website}) now shows someone else's page, not yours. I can help you get a working site back up. Do you have a minute?`
        : `Hi, this is ${me.name}, a web designer ${regionWords(r.town).from}. I tried ${poss(r.name)} website (${r.website}) and it isn't loading for visitors right now (${(r.siteState || '').toLowerCase()}). I can help get it back up. Do you have a minute?`;
await writeFile(path.join(out, 'urgent-calls.md'), `# Urgent calls

Businesses whose website is down, whose address now shows someone else's page, or whose domain has lapsed. Highest pitch score first. Call; these are time-sensitive, and the news is useful to the owner whether or not they hire you.

Check each one yourself in a browser first. Sites come back, and a domain can be renewed at any time.

${urgent.map((r) => `## ${r.name}

| | |
| --- | --- |
| Phone | ${r.phone} |
| Town | ${r.town || ''} |
| Website | ${r.website || '-'} |
| Status | ${r.siteState}${r.domainState ? ` · ${r.domainState}` : ''} |
| Concept | ${r.demo ? `${base}/${r.demo}/` : 'none yet'} |

\`\`\`text
${script(r)}
\`\`\`
`).join('\n')}`);

const cell = (v) => (/[",\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v);
await writeFile(path.join(out, 'outreach.csv'), `﻿${csv.map((r) => r.map(cell).join(',')).join('\n')}\n`);
await writeFile(path.join(out, 'README.md'), `# Outreach kit

One draft per concept: an email, a follow-up email for a week later, a text message, a Facebook/Instagram message and a voicemail script. Nothing here has been sent.

\`urgent-calls.md\` lists businesses whose website is down or whose web address has lapsed, with a short call script for each.

${me.address.startsWith('[') ? 'Fill in the [BRACKETED] placeholders (your name, phone, email and mailing address) before using any of it. ' : `Every draft is signed with your details from src/lib/site.ts and your mailing address. `}US law (CAN-SPAM) requires a real postal address and a working way to opt out in commercial email; both are in the template.

| Business | Town | Email | Phone |
| --- | --- | --- | --- |
${index.join('\n')}
`);
console.log(`outreach: ${index.length} drafts written to ./outreach (${csv.filter((r, i) => i && r[2]).length} with an email address); ${urgent.length} urgent calls`);
