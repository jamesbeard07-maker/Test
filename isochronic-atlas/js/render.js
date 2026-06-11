/* ============================================================
 * HOROLOGIUM — map renderer
 *
 * Layer stack (three <canvas> elements):
 *   #base    — night sky, stars, graticule       (on resize)
 *   #map     — warped isochrone field, land mask,
 *              coastlines, contours, arcs, labels (on result)
 *   #overlay — origin pulse, hover marker         (rAF)
 * ============================================================ */
(function (global) {
  'use strict';

  const Engine = global.Engine;
  const Projection = global.Projection;
  const GEO = global.GEO;
  const DATA = global.DATA;

  // ---- colour scale --------------------------------------------------
  // hours → colour stops, a luminous “ember” ramp
  const STOPS = [
    [0.0, [255, 248, 220]],
    [1.0, [255, 233, 168]],
    [3.0, [255, 209, 102]],
    [6.0, [255, 158, 100]],
    [9.0, [244, 115, 126]],
    [12.0, [226, 85, 153]],
    [18.0, [180, 74, 184]],
    [24.0, [126, 79, 201]],
    [36.0, [79, 79, 184]],
    [48.0, [52, 66, 126]],
    [72.0, [35, 44, 78]],
  ];
  const LAND_BASE = [22, 27, 43];      // unreached land
  const SEA_BASE = [9, 13, 26];

  const BIG = 4800; // sentinel minutes (≈80 h, "unreached")

  function colourFor(hours, out) {
    if (hours >= 73) { out[0] = LAND_BASE[0]; out[1] = LAND_BASE[1]; out[2] = LAND_BASE[2]; return false; }
    let i = 0;
    while (i < STOPS.length - 1 && STOPS[i + 1][0] < hours) i++;
    const [h0, c0] = STOPS[i], [h1, c1] = STOPS[Math.min(i + 1, STOPS.length - 1)];
    const f = h1 > h0 ? Math.min(1, Math.max(0, (hours - h0) / (h1 - h0))) : 0;
    out[0] = c0[0] + (c1[0] - c0[0]) * f;
    out[1] = c0[1] + (c1[1] - c0[1]) * f;
    out[2] = c0[2] + (c1[2] - c0[2]) * f;
    return true;
  }

  // ---- field sampling grid (0.25°) ------------------------------------
  const FW = 1441, FH = 721; // includes wrap column
  function buildField(res) {
    const F = new Float32Array(FW * FH);
    for (let j = 0; j < FH; j++) {
      const lat = 90 - j * 0.25;
      for (let i = 0; i < FW; i++) {
        const lon = -180 + i * 0.25;
        const t = Engine.timeAt(res, lon, lat);
        F[j * FW + i] = isFinite(t) ? Math.min(t, BIG) : BIG;
      }
    }
    return F;
  }
  function sampleField(F, lon, lat) {
    const x = (lon + 180) / 0.25, y = (90 - lat) / 0.25;
    const i0 = Math.max(0, Math.min(FW - 2, Math.floor(x)));
    const j0 = Math.max(0, Math.min(FH - 2, Math.floor(y)));
    const fx = x - i0, fy = y - j0;
    const a = F[j0 * FW + i0], b = F[j0 * FW + i0 + 1];
    const c = F[(j0 + 1) * FW + i0], d = F[(j0 + 1) * FW + i0 + 1];
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  }

  // ---- geometry helpers -----------------------------------------------
  function chaikin(pts, iterations) {
    let p = pts;
    for (let it = 0; it < iterations; it++) {
      const q = [];
      for (let i = 0; i < p.length; i++) {
        const a = p[i], b = p[(i + 1) % p.length];
        q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
        q.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
      }
      p = q;
    }
    return p;
  }

  // split polygons crossing the antimeridian into drawable rings
  function projectRing(proj, pts) {
    // duplicate for lon and lon-360 when polygon exceeds 180
    const maxLon = Math.max(...pts.map(p => p[0]));
    const versions = maxLon > 180 ? [0, -360] : [0];
    const rings = [];
    for (const shift of versions) {
      const ring = [];
      for (const [lon, lat] of pts) {
        let L = lon + shift;
        if (L > 180) L = 180; if (L < -180) L = -180;
        ring.push(proj.forward(L, lat));
      }
      rings.push(ring);
    }
    return rings;
  }

  function landPath(proj) {
    const path = new Path2D();
    for (const poly of GEO.LAND) {
      for (const ring of projectRing(proj, chaikin(poly.pts, 2))) {
        path.moveTo(ring[0][0], ring[0][1]);
        for (let i = 1; i < ring.length; i++) path.lineTo(ring[i][0], ring[i][1]);
        path.closePath();
      }
    }
    for (const hole of GEO.HOLES) {
      for (const ring of projectRing(proj, chaikin(hole.pts, 2))) {
        path.moveTo(ring[0][0], ring[0][1]);
        for (let i = 1; i < ring.length; i++) path.lineTo(ring[i][0], ring[i][1]);
        path.closePath();
      }
    }
    return path; // use with fill('evenodd')
  }

  // ---- marching squares contours ---------------------------------------
  function contourSegments(F, thresholdMins) {
    const segs = [];
    const step = 0.25;
    const val = (i, j) => F[j * FW + i];
    for (let j = 0; j < FH - 1; j++) {
      const lat0 = 90 - j * step, lat1 = lat0 - step;
      for (let i = 0; i < FW - 1; i++) {
        const lon0 = -180 + i * step, lon1 = lon0 + step;
        const a = val(i, j), b = val(i + 1, j), c = val(i + 1, j + 1), d = val(i, j + 1);
        let idx = 0;
        if (a < thresholdMins) idx |= 1;
        if (b < thresholdMins) idx |= 2;
        if (c < thresholdMins) idx |= 4;
        if (d < thresholdMins) idx |= 8;
        if (idx === 0 || idx === 15) continue;
        const top = () => [lon0 + step * (thresholdMins - a) / (b - a), lat0];
        const right = () => [lon1, lat0 - step * (thresholdMins - b) / (c - b)];
        const bottom = () => [lon0 + step * (thresholdMins - d) / (c - d), lat1];
        const left = () => [lon0, lat0 - step * (thresholdMins - a) / (d - a)];
        const table = {
          1: [left, top], 2: [top, right], 3: [left, right], 4: [right, bottom],
          5: [left, top, right, bottom], 6: [top, bottom], 7: [left, bottom],
          8: [bottom, left], 9: [bottom, top], 10: [top, right, bottom, left],
          11: [bottom, right], 12: [right, left], 13: [right, top], 14: [top, left],
        }[idx];
        for (let k = 0; k + 1 < table.length; k += 2) {
          segs.push([table[k](), table[k + 1]()]);
        }
      }
    }
    return segs;
  }

  // ---- great-circle arc -----------------------------------------------
  function gcArc(lon1, lat1, lon2, lat2, n) {
    const t = Math.PI / 180;
    const p1 = [Math.cos(lat1 * t) * Math.cos(lon1 * t), Math.cos(lat1 * t) * Math.sin(lon1 * t), Math.sin(lat1 * t)];
    const p2 = [Math.cos(lat2 * t) * Math.cos(lon2 * t), Math.cos(lat2 * t) * Math.sin(lon2 * t), Math.sin(lat2 * t)];
    const dot = Math.min(1, Math.max(-1, p1[0] * p2[0] + p1[1] * p2[1] + p1[2] * p2[2]));
    const om = Math.acos(dot);
    if (om < 1e-6) return [[lon1, lat1], [lon2, lat2]];
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      const A = Math.sin((1 - f) * om) / Math.sin(om), B = Math.sin(f * om) / Math.sin(om);
      const x = A * p1[0] + B * p2[0], y = A * p1[1] + B * p2[1], z = A * p1[2] + B * p2[2];
      pts.push([Math.atan2(y, x) / t, Math.atan2(z, Math.hypot(x, y)) / t]);
    }
    return pts;
  }

  // ---- renderer object --------------------------------------------------
  function createRenderer(baseCanvas, mapCanvas, overlayCanvas) {
    const dpr = Math.min(2, global.devicePixelRatio || 1);
    let proj = null, Wpx = 0, Hpx = 0;
    let result = null, field = null;
    let arcsCache = [];
    let hover = null; // {px, py}
    let pulseT0 = performance.now();

    function resize() {
      Wpx = baseCanvas.clientWidth; Hpx = baseCanvas.clientHeight;
      for (const c of [baseCanvas, mapCanvas, overlayCanvas]) {
        c.width = Wpx * dpr; c.height = Hpx * dpr;
      }
      proj = Projection.makeProjection(Wpx, Hpx, Math.min(28, Wpx * 0.02));
      drawBase();
      if (result) drawMap();
    }

    // ------- base layer: sky -------
    function drawBase() {
      const ctx = baseCanvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const g = ctx.createRadialGradient(Wpx / 2, Hpx * 0.42, 50, Wpx / 2, Hpx / 2, Math.max(Wpx, Hpx) * 0.75);
      g.addColorStop(0, '#101729');
      g.addColorStop(1, '#070a14');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, Wpx, Hpx);

      // deterministic star field
      let seed = 1234567;
      const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
      for (let i = 0; i < 220; i++) {
        const x = rnd() * Wpx, y = rnd() * Hpx, r = rnd() * 1.1 + 0.2;
        ctx.fillStyle = `rgba(190, 205, 255, ${0.04 + rnd() * 0.12})`;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      }

      // map plate: subtle vignette ellipse behind the projection
      ctx.save();
      ctx.translate(proj.cx, proj.cy);
      const pg = ctx.createRadialGradient(0, 0, proj.mapH * 0.2, 0, 0, proj.mapW * 0.62);
      pg.addColorStop(0, 'rgba(30, 40, 70, 0.5)');
      pg.addColorStop(1, 'rgba(30, 40, 70, 0)');
      ctx.fillStyle = pg;
      ctx.fillRect(-proj.mapW, -proj.mapH, proj.mapW * 2, proj.mapH * 2);
      ctx.restore();

      // graticule
      ctx.strokeStyle = 'rgba(150, 175, 235, 0.07)';
      ctx.lineWidth = 1;
      for (let lon = -150; lon <= 150; lon += 30) {
        ctx.beginPath();
        for (let lat = -88; lat <= 88; lat += 2) {
          const [x, y] = proj.forward(lon, lat);
          lat === -88 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      for (let lat = -60; lat <= 60; lat += 30) {
        ctx.beginPath();
        for (let lon = -180; lon <= 180; lon += 3) {
          const [x, y] = proj.forward(lon, lat);
          lon === -180 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // map edge (Robinson outline)
      ctx.strokeStyle = 'rgba(160, 185, 240, 0.18)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let lat = -90; lat <= 90; lat += 2) { const [x, y] = proj.forward(-180, lat); lat === -90 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
      for (let lat = 90; lat >= -90; lat -= 2) { const [x, y] = proj.forward(180, lat); ctx.lineTo(x, y); }
      ctx.closePath();
      ctx.stroke();
    }

    // ------- main map layer -------
    function drawMap() {
      const ctx = mapCanvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, Wpx, Hpx);
      if (!result) return;

      const land = landPath(proj);

      // 1. warped field raster (computed at half resolution, scaled up)
      const fw = Math.ceil(Wpx / 2), fh = Math.ceil(Hpx / 2);
      const img = ctx.createImageData(fw, fh);
      const px = img.data;
      const col = [0, 0, 0];
      for (let yj = 0; yj < fh; yj++) {
        for (let xi = 0; xi < fw; xi++) {
          const ll = proj.inverse(xi * 2 + 1, yj * 2 + 1);
          const o = (yj * fw + xi) * 4;
          if (!ll) { px[o + 3] = 0; continue; }
          const mins = sampleField(field, ll[0], ll[1]);
          const ok = colourFor(mins / 60, col);
          px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2];
          px[o + 3] = ok ? 255 : 0;
        }
      }
      const off = (typeof OffscreenCanvas !== 'undefined')
        ? new OffscreenCanvas(fw, fh)
        : Object.assign(document.createElement('canvas'), { width: fw, height: fh });
      off.getContext('2d').putImageData(img, 0, 0);

      // sea: faint glow version of the field
      ctx.save();
      ctx.globalAlpha = 0.20;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, 0, 0, fw, fh, 0, 0, Wpx, Hpx);
      ctx.restore();

      // land: base then full-strength field clipped to land vector
      ctx.save();
      ctx.clip(land, 'evenodd');
      ctx.fillStyle = `rgb(${LAND_BASE.join(',')})`;
      ctx.fillRect(0, 0, Wpx, Hpx);
      ctx.drawImage(off, 0, 0, fw, fh, 0, 0, Wpx, Hpx);
      ctx.restore();

      // 2. coastlines
      ctx.strokeStyle = 'rgba(170, 195, 245, 0.33)';
      ctx.lineWidth = 1;
      ctx.stroke(land);

      // 3. contour lines
      const contours = [
        [3 * 60, 'rgba(255, 226, 150, 0.85)', '3 h'],
        [6 * 60, 'rgba(255, 178, 120, 0.7)', '6 h'],
        [12 * 60, 'rgba(240, 110, 150, 0.6)', '12 h'],
        [24 * 60, 'rgba(160, 95, 215, 0.55)', '24 h'],
        [48 * 60, 'rgba(90, 100, 190, 0.5)', '48 h'],
      ];
      ctx.lineWidth = 1.1;
      const labelSpots = [];
      for (const [mins, colr, label] of contours) {
        const segs = contourSegments(field, mins);
        ctx.strokeStyle = colr;
        ctx.beginPath();
        let lastLabel = null;
        for (const [p, q] of segs) {
          const a = proj.forward(p[0], p[1]), b = proj.forward(q[0], q[1]);
          if (Math.abs(a[0] - b[0]) > 40) continue; // antimeridian guard
          ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
          if (!lastLabel || Math.hypot(a[0] - lastLabel[0], a[1] - lastLabel[1]) > 420) {
            lastLabel = a;
            labelSpots.push([a[0], a[1], label, colr]);
          }
        }
        ctx.stroke();
      }
      // contour labels (sparse)
      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const placed = [];
      for (const [x, y, label, colr] of labelSpots) {
        if (placed.some(p => Math.hypot(p[0] - x, p[1] - y) < 90)) continue;
        placed.push([x, y]);
        ctx.fillStyle = 'rgba(7, 10, 20, 0.75)';
        const w = ctx.measureText(label).width + 8;
        ctx.fillRect(x - w / 2, y - 8, w, 15);
        ctx.fillStyle = colr;
        ctx.fillText(label, x, y);
      }

      // 4. flight arcs actually used by the solution
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const arc of arcsCache) {
        const pts = gcArc(arc.a.lon, arc.a.lat, arc.b.lon, arc.b.lat, 36);
        ctx.strokeStyle = 'rgba(255, 215, 150, 0.045)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        let prev = null;
        for (const [lon, lat] of pts) {
          const pt = proj.forward(lon, lat);
          if (prev && Math.abs(pt[0] - prev[0]) > Wpx / 3) { ctx.stroke(); ctx.beginPath(); prev = null; }
          prev ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1]);
          prev = pt;
        }
        ctx.stroke();
      }
      ctx.restore();

      // 5. reference place labels with times
      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      const taken = [];
      for (const [name, lon, lat] of DATA.PLACES) {
        if (Math.abs(lon - result.city.lon) < 2 && Math.abs(lat - result.city.lat) < 2) continue;
        const [x, y] = proj.forward(lon, lat);
        if (taken.some(p => Math.hypot(p[0] - x, p[1] - y) < 46)) continue;
        taken.push([x, y]);
        const mins = Engine.timeAt(result, lon, lat);
        const txt = isFinite(mins) && mins < BIG - 1
          ? `${name} ${formatShort(mins)}` : `${name} —`;
        ctx.fillStyle = 'rgba(225, 232, 250, 0.66)';
        ctx.beginPath(); ctx.arc(x, y, 1.6, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(7, 10, 20, 0.55)';
        const tw = ctx.measureText(txt).width;
        ctx.fillRect(x + 4, y - 7, tw + 5, 13);
        ctx.fillStyle = 'rgba(208, 218, 245, 0.78)';
        ctx.fillText(txt, x + 6, y);
      }

      // 6. origin marker label
      const [ox, oy] = proj.forward(result.city.lon, result.city.lat);
      ctx.font = '600 12px Georgia, "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255, 244, 214, 0.95)';
      ctx.fillText(result.city.name.toUpperCase(), ox, oy - 14);
    }

    function formatShort(mins) {
      const h = mins / 60;
      if (h < 1) return Math.round(mins) + 'm';
      if (h < 10) return h.toFixed(1).replace(/\.0$/, '') + 'h';
      return Math.round(h) + 'h';
    }

    // ------- overlay: pulse + hover -------
    function drawOverlay(now) {
      const ctx = overlayCanvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, Wpx, Hpx);
      if (!result) return;
      const [ox, oy] = proj.forward(result.city.lon, result.city.lat);
      const t = ((now - pulseT0) % 2800) / 2800;
      for (const phase of [0, 0.5]) {
        const f = (t + phase) % 1;
        const r = 3 + f * 26;
        ctx.strokeStyle = `rgba(255, 226, 150, ${0.5 * (1 - f)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(ox, oy, r, 0, 7); ctx.stroke();
      }
      ctx.fillStyle = '#fff3cf';
      ctx.beginPath(); ctx.arc(ox, oy, 3.2, 0, 7); ctx.fill();

      if (hover) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(hover.px, hover.py, 7, 0, 7); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(hover.px - 11, hover.py); ctx.lineTo(hover.px - 4, hover.py);
        ctx.moveTo(hover.px + 4, hover.py); ctx.lineTo(hover.px + 11, hover.py);
        ctx.moveTo(hover.px, hover.py - 11); ctx.lineTo(hover.px, hover.py - 4);
        ctx.moveTo(hover.px, hover.py + 4); ctx.lineTo(hover.px, hover.py + 11);
        ctx.stroke();
      }
    }

    function animate(now) {
      drawOverlay(now);
      requestAnimationFrame(animate);
    }
    requestAnimationFrame(animate);

    return {
      resize,
      get projection() { return proj; },
      setResult(res) {
        result = res;
        field = buildField(res);
        arcsCache = Engine.usedFlightArcs(res);
        pulseT0 = performance.now();
        drawMap();
      },
      setHover(h) { hover = h; },
      sampleMins(lon, lat) { return field ? sampleField(field, lon, lat) : Infinity; },
      BIG,
      colourFor,
    };
  }

  const Render = { createRenderer, STOPS, BIG };
  if (typeof module !== 'undefined' && module.exports) module.exports = Render;
  else global.Render = Render;
})(typeof window !== 'undefined' ? window : globalThis);
