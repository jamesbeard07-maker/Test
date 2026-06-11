/* ============================================================
 * HOROLOGIUM — Robinson projection (forward + inverse)
 * ============================================================ */
(function (global) {
  'use strict';

  // Robinson coefficients every 5° of latitude
  const LATS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90];
  const XX = [1.0000, 0.9986, 0.9954, 0.9900, 0.9822, 0.9730, 0.9600, 0.9427,
              0.9216, 0.8962, 0.8679, 0.8350, 0.7986, 0.7597, 0.7186, 0.6732,
              0.6213, 0.5722, 0.5322];
  const YY = [0.0000, 0.0620, 0.1240, 0.1860, 0.2480, 0.3100, 0.3720, 0.4340,
              0.4958, 0.5571, 0.6176, 0.6769, 0.7346, 0.7903, 0.8435, 0.8936,
              0.9394, 0.9761, 1.0000];

  function interp(table, absLat) {
    const i = Math.min(17, Math.floor(absLat / 5));
    const f = absLat / 5 - i;
    return table[i] + (table[i + 1] - table[i]) * f;
  }

  // inverse lookup: Y (0..1) → lat (0..90), precomputed fine table
  const INV_N = 512;
  const invLat = new Float64Array(INV_N + 1);
  {
    let j = 0;
    for (let i = 0; i <= INV_N; i++) {
      const y = i / INV_N;
      while (j < 17 && YY[j + 1] < y) j++;
      const f = (y - YY[j]) / (YY[j + 1] - YY[j] || 1);
      invLat[i] = LATS[j] + (LATS[j + 1] - LATS[j]) * f;
    }
  }

  function makeProjection(width, height, pad) {
    // Robinson full map: x ∈ ±0.8487·R·π, y ∈ ±1.3523·R
    pad = pad || 0;
    const aspect = (0.8487 * Math.PI) / 1.3523; // ≈ 1.9716 (half-extent ratio)
    let R;
    const availW = width - pad * 2, availH = height - pad * 2;
    if (availW / availH > aspect) R = availH / (2 * 1.3523);
    else R = availW / (2 * 0.8487 * Math.PI);
    const cx = width / 2, cy = height / 2;

    return {
      R, cx, cy,
      mapW: 2 * 0.8487 * Math.PI * R,
      mapH: 2 * 1.3523 * R,
      forward(lon, lat) {
        const absLat = Math.min(90, Math.abs(lat));
        const x = 0.8487 * R * interp(XX, absLat) * (lon * Math.PI / 180);
        const y = 1.3523 * R * interp(YY, absLat) * (lat < 0 ? -1 : 1);
        return [cx + x, cy - y];
      },
      // returns [lon, lat] or null when outside the map shape
      inverse(px, py) {
        const y = (cy - py) / (1.3523 * R);
        if (y < -1 || y > 1) return null;
        const absLat = invLat[Math.min(INV_N, Math.round(Math.abs(y) * INV_N))];
        const lat = y < 0 ? -absLat : absLat;
        const xs = 0.8487 * R * interp(XX, absLat);
        const lon = (px - cx) / xs * 180 / Math.PI;
        if (lon < -180 || lon > 180) return null;
        return [lon, lat];
      },
    };
  }

  const Projection = { makeProjection };
  if (typeof module !== 'undefined' && module.exports) module.exports = Projection;
  else global.Projection = Projection;
})(typeof window !== 'undefined' ? window : globalThis);
