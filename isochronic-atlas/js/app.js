/* ============================================================
 * HOROLOGIUM — application shell
 * ============================================================ */
(function () {
  'use strict';

  const Engine = window.Engine, DATA = window.DATA, Render = window.Render;

  const els = {
    base: document.getElementById('base'),
    map: document.getElementById('map'),
    overlay: document.getElementById('overlay'),
    cityList: document.getElementById('city-list'),
    citySearch: document.getElementById('city-search'),
    tooltip: document.getElementById('tooltip'),
    stats: document.getElementById('stats'),
    legend: document.getElementById('legend'),
    toggles: {
      flights: document.getElementById('toggle-flights'),
      rail: document.getElementById('toggle-rail'),
      ground: document.getElementById('toggle-ground'),
    },
    btn1914: document.getElementById('btn-1914'),
    subtitle: document.getElementById('subtitle'),
    computing: document.getElementById('computing'),
  };

  const renderer = Render.createRenderer(els.base, els.map, els.overlay);
  const cache = new Map();
  let current = { cityId: 'london', flights: true, rail: true, ground: true };
  let result = null;

  // ---------- formatting ----------
  function fmtDur(mins) {
    if (!isFinite(mins) || mins >= Render.BIG - 1) return 'beyond the atlas';
    const h = Math.floor(mins / 60), m = Math.round(mins % 60);
    if (h === 0) return `${m} min`;
    if (h < 10) return `${h} h ${String(m).padStart(2, '0')} m`;
    return `${h} h`;
  }

  function localTime(tz) {
    try {
      return new Intl.DateTimeFormat([], { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(new Date());
    } catch { return ''; }
  }

  // ---------- city list ----------
  function buildCityList(filter) {
    els.cityList.innerHTML = '';
    const f = (filter || '').toLowerCase();
    for (const c of DATA.CITIES) {
      if (f && !c.name.toLowerCase().includes(f)) continue;
      const li = document.createElement('button');
      li.className = 'city' + (c.id === current.cityId ? ' active' : '');
      li.innerHTML = `<span class="city-name">${c.name}</span>` +
        `<span class="city-time">${localTime(c.tz)}</span>`;
      li.addEventListener('click', () => selectCity(c.id));
      els.cityList.appendChild(li);
    }
  }

  // ---------- computation ----------
  function keyOf() {
    return [current.cityId, current.flights, current.rail, current.ground].join('|');
  }

  function recompute() {
    const key = keyOf();
    els.computing.classList.add('visible');
    // let the spinner paint before the synchronous solve
    setTimeout(() => {
      let res = cache.get(key);
      if (!res) {
        res = Engine.compute(current.cityId, {
          flights: current.flights, rail: current.rail, ground: current.ground,
        });
        cache.set(key, res);
        if (cache.size > 12) cache.delete(cache.keys().next().value);
      }
      result = res;
      renderer.setResult(res);
      updateStats(res);
      els.computing.classList.remove('visible');
    }, 30);
  }

  function selectCity(id) {
    current.cityId = id;
    buildCityList(els.citySearch.value);
    const c = DATA.CITIES.find(x => x.id === id);
    els.subtitle.textContent =
      `Door-to-door travel time from ${c.name} — on foot, by road, rail & air.`;
    recompute();
  }

  // ---------- stats ----------
  function updateStats(res) {
    const s = Engine.stats(res);
    const rows = [
      ['within 6 h', s.pct6h], ['within 12 h', s.pct12h],
      ['within 24 h', s.pct24h], ['within 48 h', s.pct48h],
    ];
    let html = '<h3>Reach of the world’s land</h3>';
    for (const [label, pct] of rows) {
      html += `<div class="stat-row"><span>${label}</span>` +
        `<div class="bar"><div class="fill" style="width:${Math.min(100, pct).toFixed(1)}%"></div></div>` +
        `<b>${pct.toFixed(0)}%</b></div>`;
    }
    if (s.farthest) {
      html += `<p class="farthest">Remotest road-linked land: ` +
        `${fmtDur(s.farthest.mins)} away (${s.farthest.lat.toFixed(0)}°, ${s.farthest.lon.toFixed(0)}°)</p>`;
    }
    els.stats.innerHTML = html;
  }

  // ---------- legend ----------
  function buildLegend() {
    const hours = [1, 3, 6, 12, 24, 48, 72];
    let html = '<h3>Hours from origin</h3><div class="legend-scale">';
    const col = [0, 0, 0];
    for (let i = 0; i < 280; i++) {
      const h = Math.pow(72, i / 279); // log scale 1..72
      renderer.colourFor(h, col);
      html += `<i style="background:rgb(${col.map(Math.round).join(',')})"></i>`;
    }
    html += '</div><div class="legend-ticks">';
    for (const h of hours) {
      const pos = Math.log(h) / Math.log(72) * 100;
      html += `<span style="left:${pos}%">${h}</span>`;
    }
    html += '</div>';
    els.legend.innerHTML = html;
  }

  // ---------- tooltip ----------
  const segIcons = {
    'drive': '🚗', 'ferry': '⛴', 'fly': '✈', 'rail': '🚄',
    'board-air': '🛄', 'board-rail': '🎫', 'alight-rail': '🚉',
  };
  function segText(s) {
    if (s.kind === 'fly') return `✈ ${s.from} → ${s.to} · ${fmtDur(s.mins)}`;
    if (s.kind === 'rail') return `🚄 ${s.from} → ${s.to} · ${fmtDur(s.mins)}`;
    if (s.kind === 'board-air') return `🛄 check in ${s.label} · ${fmtDur(s.mins)}`;
    if (s.kind === 'board-rail') return `🎫 board at ${s.label} · ${fmtDur(s.mins)}`;
    if (s.kind === 'alight-rail') return null; // folded into rail leg visually
    return `${segIcons[s.kind] || '🚗'} ${s.kind} · ${fmtDur(s.mins)}`;
  }

  function nearestPlace(lon, lat) {
    let best = null, bestD = 350; // km
    for (const [name, plon, plat] of DATA.PLACES) {
      const d = Engine.gc(lon, lat, plon, plat);
      if (d < bestD) { bestD = d; best = name; }
    }
    for (const c of DATA.CITIES) {
      const d = Engine.gc(lon, lat, c.lon, c.lat);
      if (d < bestD) { bestD = d; best = c.name; }
    }
    return best;
  }

  let tooltipRaf = null;
  els.overlay.addEventListener('mousemove', (ev) => {
    if (tooltipRaf) return;
    tooltipRaf = requestAnimationFrame(() => {
      tooltipRaf = null;
      const rect = els.overlay.getBoundingClientRect();
      const px = ev.clientX - rect.left, py = ev.clientY - rect.top;
      const proj = renderer.projection;
      const ll = proj && proj.inverse(px, py);
      if (!ll || !result) {
        els.tooltip.classList.remove('visible');
        renderer.setHover(null);
        return;
      }
      renderer.setHover({ px, py });
      const [lon, lat] = ll;
      const mins = renderer.sampleMins(lon, lat);
      const isLand = Engine.isLand(lon, lat);
      const place = nearestPlace(lon, lat);
      let html = '';
      const coords = `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(1)}°${lon >= 0 ? 'E' : 'W'}`;
      html += `<div class="tt-head"><b>${place || (isLand ? 'Terra incognita' : 'Open sea')}</b><span>${coords}</span></div>`;
      if (isFinite(mins) && mins < Render.BIG - 1) {
        html += `<div class="tt-time">${fmtDur(mins)}</div>`;
        const r = Engine.route(result, lon, lat);
        if (r && r.segs.length) {
          html += '<div class="tt-route">';
          for (const s of r.segs) {
            const txt = segText(s);
            if (txt) html += `<span>${txt}</span>`;
          }
          html += '</div>';
        }
      } else {
        html += `<div class="tt-time dim">beyond 72 hours</div>`;
      }
      els.tooltip.innerHTML = html;
      els.tooltip.classList.add('visible');
      const tw = els.tooltip.offsetWidth, th = els.tooltip.offsetHeight;
      let tx = px + 18, ty = py - th - 12;
      if (tx + tw > rect.width - 8) tx = px - tw - 18;
      if (ty < 8) ty = py + 18;
      els.tooltip.style.transform = `translate(${tx}px, ${ty}px)`;
    });
  });
  els.overlay.addEventListener('mouseleave', () => {
    els.tooltip.classList.remove('visible');
    renderer.setHover(null);
  });

  // ---------- toggles ----------
  function sync1914Button() {
    els.btn1914.classList.toggle('active', !current.flights);
    els.btn1914.textContent = current.flights ? '1914 mode' : 'back to the jet age';
  }
  for (const [mode, el] of Object.entries(els.toggles)) {
    el.addEventListener('change', () => {
      current[mode] = el.checked;
      if (mode === 'flights') sync1914Button();
      recompute();
    });
  }
  els.btn1914.addEventListener('click', () => {
    current.flights = !current.flights;
    els.toggles.flights.checked = current.flights;
    sync1914Button();
    recompute();
  });

  els.citySearch.addEventListener('input', () => buildCityList(els.citySearch.value));

  window.addEventListener('resize', () => renderer.resize());

  // ---------- boot ----------
  renderer.resize();
  buildLegend();
  buildCityList('');
  selectCity('london');
})();
