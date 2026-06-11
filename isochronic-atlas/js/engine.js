/* ============================================================
 * HOROLOGIUM — multimodal travel-time engine
 *
 * Computes door-to-door travel time from an origin city to every
 * 0.5° cell on Earth with a single multi-source Dijkstra over:
 *   · a terrain-aware ground-cost raster (driving / ferries)
 *   · a real rail graph (published schedule times + boarding)
 *   · a flight network (real airports, tier-gated routes, real
 *     block times or a calibrated block-time model, check-in,
 *     layover and arrival overheads)
 * ============================================================ */
(function (global) {
  'use strict';

  const GEO = global.GEO || require('./geo.js');
  const DATA = global.DATA || require('./data.js');

  const W = 720, H = 360, RES = 0.5;       // grid: 0.5° cells
  const NCELLS = W * H;
  const CUTOFF = 72 * 60;                  // stop search at 72 h
  const KM_PER_DEG = 111.32;

  // door-to-door speed assumptions (km/h) per terrain class
  const SPEED = {
    0: 20,   // water: short-sea ferry incl. waiting
    1: 55,   // ordinary road network
    2: 85,   // dense motorway regions
    3: 22,   // desert / jungle / tundra tracks
    4: 8,    // icecap (no roads)
    5: 40,   // moderate national networks
  };

  // overheads (minutes)
  const AIR_CHECKIN = 90;        // at kerb → gate, short/medium-haul
  const AIR_LONGHAUL_EXTRA = 25; // additional for >3500 km sectors
  const AIR_ARRIVE = 45;         // gate → kerb (bags, immigration)
  const AIR_LAYOVER = 80;        // minimum realistic connection
  const AIR_GENERIC_ACCESS = 35; // reach a non-origin airport from its cell
  const RAIL_BOARD = 35;         // reach terminal + buy ticket + board
  const RAIL_LEG = 12;           // per-leg margin (transfer / wait)
  const RAIL_EXIT = 8;

  // walking / urban model for the near-field display refinement
  const WALK_KMH = 4.8;

  // parent-edge mode tags
  const M = { GROUND: 1, FERRY: 2, FLIGHT: 3, RAIL: 4,
              BOARD_AIR: 5, ALIGHT_AIR: 6, BOARD_RAIL: 7, ALIGHT_RAIL: 8 };

  // ------------------------------------------------------------------
  // grid helpers
  function colOf(lon) {
    let c = Math.floor((lon + 180) / RES);
    return ((c % W) + W) % W;
  }
  function rowOf(lat) {
    return Math.min(H - 1, Math.max(0, Math.floor((90 - lat) / RES)));
  }
  function cellOf(lon, lat) { return rowOf(lat) * W + colOf(lon); }
  function latOfRow(r) { return 90 - (r + 0.5) * RES; }
  function lonOfCol(c) { return -180 + (c + 0.5) * RES; }

  function gc(lon1, lat1, lon2, lat2) { // great-circle km
    const t = Math.PI / 180;
    const dLat = (lat2 - lat1) * t, dLon = (lon2 - lon1) * t;
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * t) * Math.cos(lat2 * t) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // ------------------------------------------------------------------
  // terrain raster: scanline-fill the hand-authored polygons
  const terrain = new Uint8Array(NCELLS); // 0 water

  function fillPolygon(pts, apply) {
    let minLat = 90, maxLat = -90;
    for (const p of pts) { if (p[1] < minLat) minLat = p[1]; if (p[1] > maxLat) maxLat = p[1]; }
    const r0 = Math.max(0, rowOf(maxLat)), r1 = Math.min(H - 1, rowOf(minLat));
    for (let r = r0; r <= r1; r++) {
      const lat = latOfRow(r);
      const xs = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        const y1 = a[1], y2 = b[1];
        if ((y1 <= lat && y2 > lat) || (y2 <= lat && y1 > lat)) {
          xs.push(a[0] + (lat - y1) / (y2 - y1) * (b[0] - a[0]));
        }
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const c0 = Math.ceil((xs[k] + 180) / RES - 0.5);
        const c1 = Math.floor((xs[k + 1] + 180) / RES - 0.5);
        for (let c = c0; c <= c1; c++) apply(r * W + (((c % W) + W) % W));
      }
    }
  }

  function buildTerrain() {
    for (const poly of GEO.LAND) fillPolygon(poly.pts, i => { terrain[i] = 1; });
    for (const hole of GEO.HOLES) fillPolygon(hole.pts, i => { terrain[i] = 0; });
    // terrain boxes by priority: 5 (moderate) < 2 < 3 < 4
    const byPriority = [5, 2, 3, 4];
    for (const cls of byPriority) {
      for (const box of GEO.TERRAIN_BOXES) {
        if (box[4] !== cls) continue;
        const [lo0, lo1, la0, la1] = box;
        const rTop = rowOf(la1), rBot = rowOf(la0);
        for (let r = rTop; r <= rBot; r++) {
          const c0 = colOf(lo0 + RES / 2), n = Math.round((lo1 - lo0) / RES);
          for (let k = 0; k < n; k++) {
            const i = r * W + ((c0 + k) % W);
            if (terrain[i] !== 0) terrain[i] = cls;
          }
        }
      }
    }
    for (const spine of GEO.SPINES) {
      for (const [lon, lat] of spine) {
        const i = cellOf(lon, lat);
        if (terrain[i] === 0) terrain[i] = 1;
      }
    }
  }
  buildTerrain();

  // ------------------------------------------------------------------
  // flight network
  const airports = DATA.AIRPORTS.map((a, idx) => ({
    iata: a[0], lon: a[1], lat: a[2], tier: a[3], idx,
    cell: cellOf(a[1], a[2]), routes: [],
  }));
  const airportByIata = {};
  for (const a of airports) airportByIata[a.iata] = a;

  const EXTRA_ROUTES = [
    ['LAX', 'PPT'], ['AKL', 'PPT'], ['HNL', 'PPT'], ['SYD', 'NAN'], ['AKL', 'NAN'],
    ['SYD', 'NOU'], ['SYD', 'POM'], ['BNE', 'POM'], ['SCL', 'IPC'],
  ];
  const extraSet = new Set(EXTRA_ROUTES.map(r => r.slice().sort().join('-')));

  function routeExists(a, b, d) {
    if (extraSet.has([a.iata, b.iata].sort().join('-'))) return true;
    if (d < 120) return false;
    const lo = Math.min(a.tier, b.tier), hi = Math.max(a.tier, b.tier);
    if (lo === 1 && hi === 1) return d <= 17000;
    if (lo === 1 && hi === 2) return d <= 9000;
    if (lo === 2 && hi === 2) return d <= 4500;
    if (hi === 3 && lo <= 2) return d <= 2500;
    return false; // no tier-3 ↔ tier-3
  }

  function blockMinutes(a, b, d) {
    const key1 = a.iata + '-' + b.iata, key2 = b.iata + '-' + a.iata;
    const ov = DATA.FLIGHT_OVERRIDES[key1] ?? DATA.FLIGHT_OVERRIDES[key2];
    return ov ?? (40 + d / 13); // calibrated: ~780 km/h cruise + taxi/climb
  }

  function buildFlights() {
    for (let i = 0; i < airports.length; i++) {
      for (let j = i + 1; j < airports.length; j++) {
        const a = airports[i], b = airports[j];
        const d = gc(a.lon, a.lat, b.lon, b.lat);
        if (!routeExists(a, b, d)) continue;
        const block = blockMinutes(a, b, d) + (d > 3500 ? AIR_LONGHAUL_EXTRA : 0);
        a.routes.push({ to: j, block });
        b.routes.push({ to: i, block });
      }
    }
  }
  buildFlights();

  // cell → airports located in that cell
  const airportsInCell = new Map();
  for (const a of airports) {
    if (!airportsInCell.has(a.cell)) airportsInCell.set(a.cell, []);
    airportsInCell.get(a.cell).push(a.idx);
  }

  // ------------------------------------------------------------------
  // rail network
  const stations = DATA.RAIL_STATIONS.map((s, idx) => ({
    id: s[0], lon: s[1], lat: s[2], idx, cell: cellOf(s[1], s[2]), edges: [],
  }));
  const stationById = {};
  for (const s of stations) stationById[s.id] = s;
  for (const [a, b, mins] of DATA.RAIL_EDGES) {
    const sa = stationById[a], sb = stationById[b];
    sa.edges.push({ to: sb.idx, mins });
    sb.edges.push({ to: sa.idx, mins });
  }
  const stationsInCell = new Map();
  for (const s of stations) {
    if (!stationsInCell.has(s.cell)) stationsInCell.set(s.cell, []);
    stationsInCell.get(s.cell).push(s.idx);
  }

  const NA = airports.length, NS = stations.length;
  const NODE_AIR0 = NCELLS, NODE_RAIL0 = NCELLS + NA;
  const NNODES = NCELLS + NA + NS;

  // ------------------------------------------------------------------
  // binary min-heap (lazy deletion)
  function makeHeap(cap) {
    let keys = new Float64Array(cap), vals = new Int32Array(cap), n = 0;
    return {
      get size() { return n; },
      push(k, v) {
        if (n === keys.length) {
          const k2 = new Float64Array(n * 2), v2 = new Int32Array(n * 2);
          k2.set(keys); v2.set(vals); keys = k2; vals = v2;
        }
        let i = n++;
        keys[i] = k; vals[i] = v;
        while (i > 0) {
          const p = (i - 1) >> 1;
          if (keys[p] <= keys[i]) break;
          const tk = keys[p], tv = vals[p];
          keys[p] = keys[i]; vals[p] = vals[i]; keys[i] = tk; vals[i] = tv;
          i = p;
        }
      },
      pop() {
        const k = keys[0], v = vals[0];
        n--;
        if (n > 0) {
          keys[0] = keys[n]; vals[0] = vals[n];
          let i = 0;
          for (;;) {
            const l = 2 * i + 1, r = l + 1;
            let m = i;
            if (l < n && keys[l] < keys[m]) m = l;
            if (r < n && keys[r] < keys[m]) m = r;
            if (m === i) break;
            const tk = keys[m], tv = vals[m];
            keys[m] = keys[i]; vals[m] = vals[i]; keys[i] = tk; vals[i] = tv;
            i = m;
          }
        }
        return { k, v };
      },
    };
  }

  // ------------------------------------------------------------------
  // main computation
  function compute(cityId, opts) {
    opts = Object.assign({ flights: true, rail: true, ground: true }, opts);
    const city = DATA.CITIES.find(c => c.id === cityId);
    if (!city) throw new Error('unknown city ' + cityId);

    // Float64 is required: heap keys are float64 and a float32 dist that
    // rounds down would make `t > dist[u]` skip the node's expansion.
    const dist = new Float64Array(NNODES).fill(Infinity);
    const parent = new Int32Array(NNODES).fill(-1);
    const pmode = new Uint8Array(NNODES);
    const via = new Int32Array(NNODES).fill(-1); // airport/station idx of labelled edges
    const heap = makeHeap(1 << 16);

    const originCell = cellOf(city.lon, city.lat);
    dist[originCell] = 0;
    heap.push(0, originCell);

    if (opts.flights) {
      for (const [iata, access] of city.airports) {
        const a = airportByIata[iata];
        if (!a) continue;
        const node = NODE_AIR0 + a.idx;
        const t = access + AIR_CHECKIN;
        if (t < dist[node]) {
          dist[node] = t; parent[node] = originCell; pmode[node] = M.BOARD_AIR;
          via[node] = a.idx;
          heap.push(t, node);
        }
      }
    }
    if (opts.rail && city.station && stationById[city.station]) {
      const s = stationById[city.station];
      const node = NODE_RAIL0 + s.idx;
      const t = 15 + 20; // urban access + board
      if (t < dist[node]) {
        dist[node] = t; parent[node] = originCell; pmode[node] = M.BOARD_RAIL;
        via[node] = s.idx;
        heap.push(t, node);
      }
    }

    const cosCache = new Float64Array(H);
    for (let r = 0; r < H; r++) cosCache[r] = Math.cos(latOfRow(r) * Math.PI / 180);

    while (heap.size > 0) {
      const { k: t, v: u } = heap.pop();
      if (t > dist[u] || t > CUTOFF) continue;

      if (u < NCELLS) {
        // ---- grid cell ----
        if (opts.ground) {
          const r = u / W | 0, c = u % W;
          const su = SPEED[terrain[u]];
          const dyKm = KM_PER_DEG * RES;
          const dxKm = Math.max(1, KM_PER_DEG * cosCache[r] * RES);
          for (let dr = -1; dr <= 1; dr++) {
            const nr = r + dr;
            if (nr < 0 || nr >= H) continue;
            for (let dc = -1; dc <= 1; dc++) {
              if (dr === 0 && dc === 0) continue;
              const nc = (c + dc + W) % W;
              const v = nr * W + nc;
              const sv = SPEED[terrain[v]];
              const speed = (su + sv) / 2;
              const dkm = (dr !== 0 && dc !== 0) ? Math.hypot(dxKm, dyKm)
                        : (dr !== 0 ? dyKm : dxKm);
              const nt = t + dkm / speed * 60;
              if (nt < dist[v]) {
                dist[v] = nt; parent[v] = u;
                pmode[v] = (terrain[v] === 0 || terrain[u] === 0) ? M.FERRY : M.GROUND;
                heap.push(nt, v);
              }
            }
          }
        }
        if (opts.flights && airportsInCell.has(u)) {
          for (const ai of airportsInCell.get(u)) {
            const node = NODE_AIR0 + ai;
            const nt = t + AIR_GENERIC_ACCESS + AIR_CHECKIN;
            if (nt < dist[node]) {
              dist[node] = nt; parent[node] = u; pmode[node] = M.BOARD_AIR;
              via[node] = ai;
              heap.push(nt, node);
            }
          }
        }
        if (opts.rail && stationsInCell.has(u)) {
          for (const si of stationsInCell.get(u)) {
            const node = NODE_RAIL0 + si;
            const nt = t + RAIL_BOARD;
            if (nt < dist[node]) {
              dist[node] = nt; parent[node] = u; pmode[node] = M.BOARD_RAIL;
              via[node] = si;
              heap.push(nt, node);
            }
          }
        }
      } else if (u < NODE_RAIL0) {
        // ---- airport (airside, ready to depart) ----
        const a = airports[u - NODE_AIR0];
        for (const rt of a.routes) {
          const b = airports[rt.to];
          // disembark into destination cell
          const tArr = t + rt.block + AIR_ARRIVE;
          if (tArr < dist[b.cell]) {
            dist[b.cell] = tArr; parent[b.cell] = u; pmode[b.cell] = M.FLIGHT;
            via[b.cell] = b.idx;
            heap.push(tArr, b.cell);
          }
          // or connect airside
          const node = NODE_AIR0 + b.idx;
          const tCon = t + rt.block + AIR_LAYOVER;
          if (tCon < dist[node]) {
            dist[node] = tCon; parent[node] = u; pmode[node] = M.FLIGHT;
            via[node] = b.idx;
            heap.push(tCon, node);
          }
        }
      } else {
        // ---- rail station ----
        const s = stations[u - NODE_RAIL0];
        for (const e of s.edges) {
          const v = NODE_RAIL0 + e.to;
          const nt = t + e.mins + RAIL_LEG;
          if (nt < dist[v]) {
            dist[v] = nt; parent[v] = u; pmode[v] = M.RAIL;
            via[v] = e.to;
            heap.push(nt, v);
          }
        }
        const exitT = t + RAIL_EXIT;
        if (exitT < dist[s.cell]) {
          dist[s.cell] = exitT; parent[s.cell] = u; pmode[s.cell] = M.ALIGHT_RAIL;
          via[s.cell] = s.idx;
          heap.push(exitT, s.cell);
        }
      }
    }

    return { city, dist, parent, pmode, via, originCell, opts };
  }

  // ------------------------------------------------------------------
  // sampling with near-field (walk / urban drive) refinement
  function localOriginMinutes(res, lon, lat) {
    const c = res.city;
    const d = gc(c.lon, c.lat, lon, lat);
    if (d > 130) return Infinity;
    const walk = d / WALK_KMH * 60;
    const drive = d <= 10 ? 4 + d * 2.2 : 26 + (d - 10) / 58 * 60; // urban → open road
    return Math.min(walk, drive);
  }

  function timeAt(res, lon, lat) {
    // bilinear over the four surrounding cell centres
    const x = (lon + 180) / RES - 0.5, y = (90 - lat) / RES - 0.5;
    const c0 = Math.floor(x), r0 = Math.floor(y);
    const fx = x - c0, fy = y - r0;
    let v = 0, wsum = 0, bad = false;
    let best = Infinity;
    for (let dr = 0; dr <= 1; dr++) {
      const r = Math.min(H - 1, Math.max(0, r0 + dr));
      for (let dc = 0; dc <= 1; dc++) {
        const c = ((c0 + dc) % W + W) % W;
        const t = res.dist[r * W + c];
        const w = (dr ? fy : 1 - fy) * (dc ? fx : 1 - fx);
        if (!isFinite(t)) { bad = true; if (w > 0.02) v = Infinity; continue; }
        if (t < best) best = t;
        v += t * w; wsum += w;
      }
    }
    let out;
    if (!isFinite(v) || wsum === 0) out = bad && wsum < 0.5 ? Infinity : best;
    else out = v / wsum;
    const local = localOriginMinutes(res, lon, lat);
    return Math.min(out, local);
  }

  // ------------------------------------------------------------------
  // route reconstruction for tooltips
  function nodeLabel(res, u) {
    if (u < NCELLS) return null;
    if (u < NODE_RAIL0) return airports[u - NODE_AIR0].iata;
    return stations[u - NODE_RAIL0].id;
  }

  function route(res, lon, lat) {
    const cell = cellOf(lon, lat);
    if (!isFinite(res.dist[cell])) return null;
    // walk parents to origin
    const chain = [];
    let u = cell, guard = 0;
    while (u !== -1 && guard++ < 100000) {
      chain.push(u);
      if (u === res.originCell) break;
      u = res.parent[u];
    }
    chain.reverse();

    const segs = [];
    let pendingGround = 0, pendingFerry = false;
    const flushGround = () => {
      if (pendingGround > 0.5) {
        segs.push({ kind: pendingFerry ? 'ferry' : 'drive', mins: pendingGround });
      }
      pendingGround = 0; pendingFerry = false;
    };
    const airName = i => airports[i] ? airports[i].iata : '?';
    const railName = i => stations[i] ? stations[i].id : '?';

    for (let i = 1; i < chain.length; i++) {
      const node = chain[i], prev = chain[i - 1];
      const m = res.pmode[node];
      const dt = res.dist[node] - res.dist[prev];
      switch (m) {
        case M.GROUND: pendingGround += dt; break;
        case M.FERRY: pendingGround += dt; pendingFerry = true; break;
        case M.BOARD_AIR:
          flushGround();
          segs.push({ kind: 'board-air', label: airName(res.via[node]), mins: dt });
          break;
        case M.BOARD_RAIL:
          flushGround();
          segs.push({ kind: 'board-rail', label: railName(res.via[node]), mins: dt });
          break;
        case M.FLIGHT: {
          flushGround();
          const from = prev >= NODE_AIR0 && prev < NODE_RAIL0
            ? airName(prev - NODE_AIR0) : '?';
          segs.push({ kind: 'fly', from, to: airName(res.via[node]), mins: dt });
          break;
        }
        case M.RAIL: {
          flushGround();
          const from = prev >= NODE_RAIL0 ? railName(prev - NODE_RAIL0) : '?';
          segs.push({ kind: 'rail', from, to: railName(res.via[node]), mins: dt });
          break;
        }
        case M.ALIGHT_RAIL:
          flushGround();
          segs.push({ kind: 'alight-rail', label: railName(res.via[node]), mins: dt });
          break;
        default: pendingGround += dt;
      }
    }
    flushGround();
    return { totalMins: res.dist[cell], segs, chain };
  }

  // which airports were actually flown through (for drawing arcs)
  function usedFlightArcs(res, maxArcs) {
    const used = new Map(); // 'i-j' → {a,b}
    for (let u = NCELLS; u < NODE_RAIL0; u++) {
      if (!isFinite(res.dist[u])) continue;
      const p = res.parent[u];
      if (p >= NCELLS && p < NODE_RAIL0 && res.pmode[u] === M.FLIGHT) {
        const a = airports[p - NODE_AIR0], b = airports[u - NODE_AIR0];
        used.set(a.idx + '-' + b.idx, { a, b, t: res.dist[u] });
      }
    }
    const arcs = [...used.values()].sort((x, y) => x.t - y.t);
    return maxArcs ? arcs.slice(0, maxArcs) : arcs;
  }

  function stats(res) {
    let land = 0, within = [0, 0, 0, 0]; // 6h, 12h, 24h, 48h
    const thresholds = [360, 720, 1440, 2880];
    let farthest = { t: -1, cell: -1 };
    for (let i = 0; i < NCELLS; i++) {
      const cls = terrain[i];
      if (cls === 0 || cls === 4) continue; // skip water & icecaps
      const r = i / W | 0;
      const wgt = Math.cos(latOfRow(r) * Math.PI / 180); // area weight
      land += wgt;
      const t = res.dist[i];
      if (isFinite(t)) {
        for (let k = 0; k < 4; k++) if (t <= thresholds[k]) within[k] += wgt;
        if (t > farthest.t) farthest = { t, cell: i };
      }
    }
    return {
      pct6h: within[0] / land * 100, pct12h: within[1] / land * 100,
      pct24h: within[2] / land * 100, pct48h: within[3] / land * 100,
      farthest: farthest.cell >= 0 ? {
        mins: farthest.t,
        lon: lonOfCol(farthest.cell % W), lat: latOfRow(farthest.cell / W | 0),
      } : null,
    };
  }

  const Engine = {
    W, H, RES, NCELLS, terrain, airports, stations, SPEED, M,
    cellOf, colOf, rowOf, latOfRow, lonOfCol, gc,
    compute, timeAt, route, usedFlightArcs, stats,
    isLand(lon, lat) { return terrain[cellOf(lon, lat)] !== 0; },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  else global.Engine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
