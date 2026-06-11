/* Engine sanity checks: computed door-to-door times vs real-world
 * expectations. Run: node test/engine-test.js */
const Engine = require('../js/engine.js');
const DATA = require('../js/data.js');

function fmt(mins) {
  if (!isFinite(mins)) return '   ∞  ';
  const h = Math.floor(mins / 60), m = Math.round(mins % 60);
  return `${String(h).padStart(2)}h${String(m).padStart(2, '0')}`;
}

const CHECKS = [
  // [origin, destLon, destLat, label, expectLoHrs, expectHiHrs]
  ['london', 2.35, 48.86, 'Paris (door-to-door, Eurostar ~3.5h)', 2.5, 5],
  ['london', -73.99, 40.74, 'New York (~11-12h)', 9.5, 13.5],
  ['london', 13.40, 52.52, 'Berlin (~5-6h via air)', 4, 7.5],
  ['london', -3.19, 55.95, 'Edinburgh (~4.5-5h rail)', 4, 6.5],
  ['london', 151.21, -33.87, 'Sydney (~25-28h)', 22, 31],
  ['london', 139.76, 35.68, 'Tokyo (~16-18h)', 14, 21],
  ['london', 28.05, -26.20, 'Johannesburg (~13-15h)', 12, 17],
  ['london', -21.9, 64.15, 'Reykjavík (~6h)', 4.5, 8],
  ['london', -3.0, 16.77, 'Timbuktu (perfect-connection model, 10h+)', 10, 40],
  ['tokyo', 135.50, 34.69, 'Osaka (~3h Nozomi)', 2.5, 4.5],
  ['tokyo', 141.35, 43.07, 'Sapporo (~5-7h)', 4, 8],
  ['tokyo', -73.99, 40.74, 'New York (~16-18h)', 14, 21],
  ['newyork', -77.01, 38.90, 'Washington DC (~3.5h Acela)', 2.5, 5],
  ['newyork', -118.24, 34.05, 'Los Angeles (~8-9h)', 7, 11],
  ['newyork', -157.86, 21.31, 'Honolulu (~13-14h)', 11, 17],
  ['beijing', 121.47, 31.23, 'Shanghai (~5.5h HSR)', 4.5, 7],
  ['sydney', 144.96, -37.81, 'Melbourne (~4h door-to-door)', 3, 6],
  ['sydney', -0.12, 51.51, 'London (~26-29h)', 22, 32],
  ['paris', 5.37, 43.30, 'Marseille (~4h TGV)', 3, 5.5],
  ['paris', -109.35, -27.11, 'Easter Island (~30h+)', 24, 45],
  ['singapore', 101.69, 3.14, 'Kuala Lumpur (~4-5h)', 3, 7],
  ['losangeles', -149.57, -17.54, 'Papeete (~11-12h)', 9, 15],
];

let pass = 0, fail = 0;
let lastOrigin = null, res = null;
for (const [origin, lon, lat, label, lo, hi] of CHECKS) {
  if (origin !== lastOrigin) {
    const t0 = Date.now();
    res = Engine.compute(origin);
    console.log(`\n=== ${origin} (computed in ${Date.now() - t0} ms) ===`);
    lastOrigin = origin;
  }
  const mins = Engine.timeAt(res, lon, lat);
  const ok = mins >= lo * 60 && mins <= hi * 60;
  ok ? pass++ : fail++;
  console.log(`${ok ? ' ok ' : 'FAIL'}  ${fmt(mins)}  ${label}`);
  if (!ok) {
    const r = Engine.route(res, lon, lat);
    if (r) console.log('       route:', r.segs.map(s =>
      `${s.kind}${s.label ? ':' + s.label : ''}${s.from ? ':' + s.from + '→' + s.to : ''} ${fmt(s.mins)}`).join(' → '));
  }
}

// stats sample
const resL = Engine.compute('london');
const s = Engine.stats(resL);
console.log(`\nLondon stats: ≤6h ${s.pct6h.toFixed(1)}% · ≤12h ${s.pct12h.toFixed(1)}% · ≤24h ${s.pct24h.toFixed(1)}% · ≤48h ${s.pct48h.toFixed(1)}% of world land`);
if (s.farthest) console.log(`farthest land: ${fmt(s.farthest.mins)} at ${s.farthest.lon.toFixed(1)}, ${s.farthest.lat.toFixed(1)}`);

// surface-only mode (the 1914 view)
const res1914 = Engine.compute('london', { flights: false });
console.log(`\nLondon, no flights: NYC ${fmt(Engine.timeAt(res1914, -73.99, 40.74))} (should be ∞ or huge), Istanbul ${fmt(Engine.timeAt(res1914, 28.98, 41.01))} (~30-40h drive)`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
