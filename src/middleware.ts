import { defineMiddleware } from 'astro:middleware';

// Keep every phone number in a page's text in one piece, so a narrow phone screen never
// splits "(803) 649-" from "1603" (or the area code from the rest) across two lines.
// Runs on each page as it is built. Only text between tags is touched: tags and their
// attributes, scripts (JSON-LD), styles, titles and comments pass through as they are.
// The share-card pages are left alone: they are drawn to fixed-size images.
const PHONE = /\(\d{3}\)[ \u00a0]\d{3}-\d{4}|\b\d{3}-\d{3}-\d{4}\b/g;
const OPAQUE = /<(script|style|title|textarea)\b[\s\S]*?<\/\1\s*>|<!--[\s\S]*?-->|<[^>]*>/gi;

// The part after the area code never splits; inside a button (.btn .tel in features.css)
// the area code may drop to its own line when the whole number cannot fit.
const NW = 'white-space:nowrap';
const keepWhole = (text: string) => text.replace(PHONE, (n) => {
  const cut = n.length - 8;
  return `<span class="tel" style="${NW}">${n.slice(0, cut)}<span style="${NW}">${n.slice(cut)}</span></span>`;
});

export function unbreakPhones(html: string) {
  let out = '';
  let last = 0;
  for (const m of html.matchAll(OPAQUE)) {
    out += keepWhole(html.slice(last, m.index)) + m[0];
    last = m.index! + m[0].length;
  }
  return out + keepWhole(html.slice(last));
}

export const onRequest = defineMiddleware(async (ctx, next) => {
  const res = await next();
  if (!(res.headers.get('content-type') || '').includes('text/html') || /\/card\/?$/.test(ctx.url.pathname)) return res;
  return new Response(unbreakPhones(await res.text()), { status: res.status, headers: res.headers });
});
