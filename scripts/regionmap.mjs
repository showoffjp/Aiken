// The home page's map of every concept: a regional map (towns, highways,
// rivers and lakes) and a close-up of downtown Aiken, drawn from OpenFreeMap's
// OpenStreetMap vector tiles, with a pin for each concept whose address was
// found (data/geo.json, from scripts/maps.mjs). Writes data/regionmap.json.
// Usage: node scripts/regionmap.mjs
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TILES = path.join(ROOT, '.cache', 'tiles');
const UA = 'aiken-web-refresh-maps/1.0 (static site build; cached)';
await mkdir(TILES, { recursive: true });

const geo = JSON.parse(await readFile(path.join(ROOT, 'data', 'geo.json'), 'utf8'));
const demos = [];
for (const f of (await readdir(path.join(ROOT, 'src', 'demos'))).filter((x) => x.endsWith('.json'))) demos.push(JSON.parse(await readFile(path.join(ROOT, 'src', 'demos', f), 'utf8')));
const points = demos.map((d) => ({ d, g: geo[d.slug] })).filter(({ g }) => g && !g.missing && g.exact);

let tileUrl;
async function tile(z, x, y) {
  const file = path.join(TILES, `${z}-${x}-${y}.pbf`);
  if (existsSync(file)) return readFile(file);
  if (!tileUrl) tileUrl = (await (await fetch('https://tiles.openfreemap.org/planet', { headers: { 'user-agent': UA } })).json()).tiles[0];
  const res = await fetch(tileUrl.replace('{z}', z).replace('{x}', x).replace('{y}', y), { headers: { 'user-agent': UA } });
  if (!res.ok) throw new Error(`tile ${z}/${x}/${y}: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(file, buf);
  return buf;
}
const toTile = (lat, lon, z) => {
  const n = 2 ** z, r = (lat * Math.PI) / 180;
  return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n];
};
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    let far = -1, best = tol;
    for (let i = a + 1; i < b; i++) { const dd = Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / len; if (dd > best) { best = dd; far = i; } }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const pathD = (pts, close) => 'M' + pts.map(([x, y]) => `${Math.round(x)} ${Math.round(y)}`).join('L') + (close ? 'Z' : '');

/** Draw the area around a set of points onto a W x H frame at zoom z. */
async function frame({ pts, W, H, z, pad, roads, placeClasses, minPlaceRank = 99, minSpan = 0, extent = [] }) {
  // `extent`: extra places ({ lat, lon }) the view must take in, so a frame with few pins still shows its whole area.
  const t = [...pts.map(({ g }) => g), ...extent].map((g) => toTile(g.lat, g.lon, z));
  let [x0, y0, x1, y1] = [Math.min(...t.map((p) => p[0])), Math.min(...t.map((p) => p[1])), Math.max(...t.map((p) => p[0])), Math.max(...t.map((p) => p[1]))];
  // A few pins close together would zoom in to street level: keep a minimum view.
  if (x1 - x0 < minSpan) { const m = (x0 + x1) / 2; x0 = m - minSpan / 2; x1 = m + minSpan / 2; }
  if (y1 - y0 < minSpan * (H / W)) { const m = (y0 + y1) / 2; y0 = m - (minSpan * H) / W / 2; y1 = m + (minSpan * H) / W / 2; }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const k = Math.min((W * (1 - pad)) / Math.max(x1 - x0, 1e-6), (H * (1 - pad)) / Math.max(y1 - y0, 1e-6)); // frame units per tile
  const fx = (tx) => (tx - cx) * k + W / 2, fy = (ty) => (ty - cy) * k + H / 2;
  const tx0 = Math.floor(cx - W / 2 / k), tx1 = Math.floor(cx + W / 2 / k), ty0 = Math.floor(cy - H / 2 / k), ty1 = Math.floor(cy + H / 2 / k);
  const M = 40, inside = ([x, y]) => x > -M && x < W + M && y > -M && y < H + M;
  const L = { water: [], green: [], major: [], mid: [], minor: [], waterway: [] };
  const places = [];
  for (let x = tx0; x <= tx1; x++) for (let y = ty0; y <= ty1; y++) {
    const vt = new VectorTile(new PbfReader(await tile(z, x, y)));
    const each = (name, fn) => { const l = vt.layers[name]; if (!l) return; for (let i = 0; i < l.length; i++) fn(l.feature(i), l.extent); };
    const project = (f, ext) => f.loadGeometry().map((ring) => ring.map((p) => [fx(x + p.x / ext), fy(y + p.y / ext)]));
    const poly = (bucket) => (f, ext) => { const rings = project(f, ext).map((r) => simplify(r, 1.4)).filter((r) => r.length > 2 && r.some(inside)); if (rings.length) L[bucket].push(rings.map((r) => pathD(r, true)).join('')); };
    each('water', poly('water'));
    each('park', poly('green'));
    each('waterway', (f, ext) => { if (!['river', 'canal'].includes(f.properties.class) && z < 13) return; for (const line of project(f, ext)) { const s = simplify(line, 1.2); if (s.some(inside)) L.waterway.push(pathD(s)); } });
    each('transportation', (f, ext) => {
      const tier = roads[f.properties.class];
      if (!tier || f.properties.brunnel === 'tunnel') return;
      for (const line of project(f, ext)) { const s = simplify(line, 1); if (s.some(inside)) L[tier].push(pathD(s)); }
    });
    each('place', (f, ext) => {
      const p = f.properties;
      if (!placeClasses.includes(p.class) || !p.name || (p.rank ?? 0) > minPlaceRank) return;
      const g = f.loadGeometry()[0][0]; const px = fx(x + g.x / ext), py = fy(y + g.y / ext);
      if (px > 40 && px < W - 40 && py > 20 && py < H - 20) places.push({ name: p.name, x: Math.round(px), y: Math.round(py), cls: p.class, rank: p.rank ?? 0 });
    });
  }
  // Keep the bigger places, without overlaps.
  const order = { city: 0, town: 1, village: 2, suburb: 3, neighbourhood: 4 };
  const labels = [];
  for (const p of places.sort((a, b) => (order[a.cls] ?? 9) - (order[b.cls] ?? 9) || a.rank - b.rank)) {
    if (labels.some((o) => Math.abs(o.x - p.x) < 120 && Math.abs(o.y - p.y) < 34) || labels.some((o) => o.name === p.name)) continue;
    labels.push({ name: p.name, x: p.x, y: p.y, big: (order[p.cls] ?? 9) <= 1 });
    if (labels.length >= 14) break;
  }
  const pins = pts.map(({ d, g }) => { const [a, b] = toTile(g.lat, g.lon, z); return { slug: d.slug, name: d.name, town: d.town, category: d.category, color: d.colors.primary, x: Math.round(fx(a)), y: Math.round(fy(b)) }; });
  // Move a place name off any dots it would cover: up first, then down.
  for (const l of labels) {
    const half = l.name.length * (l.big ? 6.2 : 4.6) + 6, hh = l.big ? 13 : 10;
    const covers = (y) => pins.some((p) => Math.abs(p.x - l.x) < half + 9 && Math.abs(p.y - (y - hh / 2)) < hh + 9);
    for (const dy of [0, -24, -46, 26, 48, -70, 72]) { if (!covers(l.y + dy)) { l.y += dy; break; } }
  }
  const j = (a) => a.join('');
  return { w: W, h: H, water: j(L.water), green: j(L.green), waterway: j(L.waterway), major: j(L.major), mid: j(L.mid), minor: j(L.minor), labels, pins };
}

// Region: every pin within FAR km of downtown Aiken, so one far-off business
// can't shrink the whole map; any farther out are listed under it instead.
// Close-up: the downtown Aiken cluster.
const center = { lat: 33.5604, lon: -81.7196 }; // Laurens Street and Richland Avenue
const km = ({ g }) => Math.hypot((g.lat - center.lat) * 111, (g.lon - center.lon) * 92.6);
const FAR = 35;
// The Lowcountry (Summerville, Charleston and around) gets its own panel.
const LOW = { lat: 32.93, lon: -80.05 }; // between Summerville and Charleston
const lowKm = ({ g }) => Math.hypot((g.lat - LOW.lat) * 111, (g.lon - LOW.lon) * 93.5);
const lowPts = points.filter((p) => km(p) > FAR && lowKm(p) <= 70);
// The Midlands (Columbia and around) gets its own panel too.
const MID = { lat: 34.0, lon: -81.03 }; // downtown Columbia
const midKm = ({ g }) => Math.hypot((g.lat - MID.lat) * 111, (g.lon - MID.lon) * 92);
const midPts = points.filter((p) => km(p) > FAR && lowKm(p) > 70 && midKm(p) <= 80);
// The Upstate (Greenville, Spartanburg and around) gets its own panel as well.
const UP = { lat: 34.88, lon: -82.2 }; // between Greenville and Spartanburg
const upKm = ({ g }) => Math.hypot((g.lat - UP.lat) * 111, (g.lon - UP.lon) * 91.2);
const upPts = points.filter((p) => km(p) > FAR && lowKm(p) > 70 && midKm(p) > 80 && upKm(p) <= 90);
const YK = { lat: 34.93, lon: -81.02 }; // Rock Hill
const ykKm = ({ g }) => Math.hypot((g.lat - YK.lat) * 111, (g.lon - YK.lon) * 91.4);
const ykPts = points.filter((p) => km(p) > FAR && lowKm(p) > 70 && midKm(p) > 80 && upKm(p) > 90 && ykKm(p) <= 50);
// The Grand Strand (Myrtle Beach, Conway, Georgetown and around) gets its own panel.
const GS = { lat: 33.69, lon: -78.89 }; // Myrtle Beach
const gsKm = ({ g }) => Math.hypot((g.lat - GS.lat) * 111, (g.lon - GS.lon) * 92.6);
const gsPts = points.filter((p) => km(p) > FAR && lowKm(p) > 70 && midKm(p) > 80 && upKm(p) > 90 && ykKm(p) > 50 && gsKm(p) <= 70);
// Hilton Head, Bluffton and Beaufort get their own panel.
const BF = { lat: 32.33, lon: -80.83 }; // between Bluffton and Beaufort
const bfKm = ({ g }) => Math.hypot((g.lat - BF.lat) * 111, (g.lon - BF.lon) * 94.1);
const bfPts = points.filter((p) => km(p) > FAR && lowKm(p) > 70 && midKm(p) > 80 && upKm(p) > 90 && ykKm(p) > 50 && gsKm(p) > 70 && bfKm(p) <= 60);
// North Georgia, from Ringgold and Dalton across to Gainesville, Athens and Elberton, gets its own wide panel.
const NG = { lat: 34.4, lon: -84.0 }; // between Gainesville and Canton
const ngKm = ({ g }) => Math.hypot((g.lat - NG.lat) * 111, (g.lon - NG.lon) * 91.9);
const ngPts = points.filter((p) => km(p) > FAR && lowKm(p) > 70 && midKm(p) > 80 && upKm(p) > 90 && ykKm(p) > 50 && gsKm(p) > 70 && bfKm(p) > 60 && ngKm(p) <= 170);
const outside = points.filter((p) => km(p) > FAR && lowKm(p) > 70 && midKm(p) > 80 && upKm(p) > 90 && ykKm(p) > 50 && gsKm(p) > 70 && bfKm(p) > 60 && ngKm(p) > 170).map(({ d }) => ({ slug: d.slug, name: d.name, town: d.town }));
const region = await frame({ pts: points.filter((p) => km(p) <= FAR), W: 1000, H: 640, z: 11, pad: 0.12, roads: { motorway: 'major', trunk: 'major', primary: 'major', secondary: 'mid', tertiary: 'minor' }, placeClasses: ['city', 'town', 'village'] });
const near = points.filter((p) => km(p) < 1.6);
const downtown = await frame({ pts: near, W: 640, H: 640, z: 14, pad: 0.16, roads: { motorway: 'major', trunk: 'major', primary: 'major', secondary: 'major', tertiary: 'mid', minor: 'minor', service: 'minor' }, placeClasses: [] });
// Always take in Summerville, Moncks Corner, Charleston and Mount Pleasant, however few pins there are.
const LOW_EXTENT = [{ lat: 33.018, lon: -80.176 }, { lat: 33.196, lon: -80.013 }, { lat: 32.776, lon: -79.931 }, { lat: 32.794, lon: -79.862 }];
const lowcountry = lowPts.length ? await frame({ pts: lowPts, extent: LOW_EXTENT, W: 1000, H: 640, z: 11, pad: 0.12, roads: { motorway: 'major', trunk: 'major', primary: 'major', secondary: 'mid', tertiary: 'minor' }, placeClasses: ['city', 'town', 'village'] }) : null;
// Always take in Columbia, Lexington, Irmo and Elgin.
const MID_EXTENT = [{ lat: 34.0, lon: -81.035 }, { lat: 33.982, lon: -81.236 }, { lat: 34.086, lon: -81.183 }, { lat: 34.172, lon: -80.794 }];
const midlands = midPts.length ? await frame({ pts: midPts, extent: MID_EXTENT, W: 1000, H: 640, z: 11, pad: 0.12, roads: { motorway: 'major', trunk: 'major', primary: 'major', secondary: 'mid', tertiary: 'minor' }, placeClasses: ['city', 'town', 'village'] }) : null;
// Always take in Greenville, Spartanburg, Easley and Simpsonville.
const UP_EXTENT = [{ lat: 34.852, lon: -82.394 }, { lat: 34.949, lon: -81.932 }, { lat: 34.837, lon: -82.601 }, { lat: 34.737, lon: -82.254 }];
const YK_EXTENT = [{ lat: 34.925, lon: -81.025 }, { lat: 35.007, lon: -80.945 }, { lat: 35.11, lon: -81.226 }, { lat: 34.994, lon: -81.242 }, { lat: 35.024, lon: -81.028 }];
const york = ykPts.length ? await frame({ pts: ykPts, extent: YK_EXTENT, W: 1000, H: 640, z: 11, pad: 0.12, roads: { motorway: 'major', trunk: 'major', primary: 'major', secondary: 'mid', tertiary: 'minor' }, placeClasses: ['city', 'town', 'village'] }) : null;
// Always take in Myrtle Beach, North Myrtle Beach, Conway, Murrells Inlet and Georgetown.
const GS_EXTENT = [{ lat: 33.689, lon: -78.887 }, { lat: 33.816, lon: -78.68 }, { lat: 33.836, lon: -79.048 }, { lat: 33.551, lon: -79.041 }, { lat: 33.376, lon: -79.294 }];
const grandstrand = gsPts.length ? await frame({ pts: gsPts, extent: GS_EXTENT, W: 1000, H: 640, z: 11, pad: 0.12, roads: { motorway: 'major', trunk: 'major', primary: 'major', secondary: 'mid', tertiary: 'minor' }, placeClasses: ['city', 'town', 'village'] }) : null;
// Always take in Hilton Head Island, Bluffton, Beaufort, Ridgeland and Hardeeville.
const BF_EXTENT = [{ lat: 32.216, lon: -80.752 }, { lat: 32.237, lon: -80.86 }, { lat: 32.432, lon: -80.67 }, { lat: 32.49, lon: -80.98 }, { lat: 32.287, lon: -81.08 }];
const beaufort = bfPts.length ? await frame({ pts: bfPts, extent: BF_EXTENT, W: 1000, H: 640, z: 11, pad: 0.12, roads: { motorway: 'major', trunk: 'major', primary: 'major', secondary: 'mid', tertiary: 'minor' }, placeClasses: ['city', 'town', 'village'] }) : null;
// Always take in Dalton, Blue Ridge, Toccoa, Athens and Roswell.
const NG_EXTENT = [{ lat: 34.77, lon: -84.97 }, { lat: 34.86, lon: -84.32 }, { lat: 34.58, lon: -83.33 }, { lat: 33.96, lon: -83.38 }, { lat: 34.02, lon: -84.36 }];
const northga = ngPts.length ? await frame({ pts: ngPts, extent: NG_EXTENT, W: 1000, H: 640, z: 9, pad: 0.12, roads: { motorway: 'major', trunk: 'major', primary: 'mid' }, placeClasses: ['city', 'town'] }) : null;
const upstate = upPts.length ? await frame({ pts: upPts, extent: UP_EXTENT, W: 1000, H: 640, z: 11, pad: 0.12, roads: { motorway: 'major', trunk: 'major', primary: 'major', secondary: 'mid', tertiary: 'minor' }, placeClasses: ['city', 'town', 'village'] }) : null;
// Where the close-up sits on the regional map, for the outline drawn there.
const xs = downtown.pins.length ? near.map(({ d }) => region.pins.find((p) => p.slug === d.slug)) : [];
const box = xs.length ? { x: Math.min(...xs.map((p) => p.x)) - 8, y: Math.min(...xs.map((p) => p.y)) - 8, w: Math.max(...xs.map((p) => p.x)) - Math.min(...xs.map((p) => p.x)) + 16, h: Math.max(...xs.map((p) => p.y)) - Math.min(...xs.map((p) => p.y)) + 16 } : null;
await writeFile(path.join(ROOT, 'data', 'regionmap.json'), JSON.stringify({ region, downtown, lowcountry, midlands, upstate, york, grandstrand, beaufort, northga, box, outside, made: new Date().toISOString().slice(0, 10) }) + '\n');
console.log(`regionmap: ${region.pins.length} pins across the region (${region.labels.map((l) => l.name).join(', ')}); ${downtown.pins.length} in downtown Aiken; ${lowcountry ? lowcountry.pins.length : 0} in the Lowcountry; ${midlands ? midlands.pins.length : 0} in the Midlands; ${upstate ? upstate.pins.length : 0} in the Upstate; ${york ? york.pins.length : 0} in York County; ${grandstrand ? grandstrand.pins.length : 0} on the Grand Strand; ${beaufort ? beaufort.pins.length : 0} around Hilton Head and Beaufort; ${northga ? northga.pins.length : 0} in north Georgia; ${(JSON.stringify({ region, downtown }).length / 1024).toFixed(0)} KB`);
