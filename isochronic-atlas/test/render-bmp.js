/* Renders the terrain raster + an isochrone field to a BMP for visual
 * inspection without a browser. Run: node test/render-bmp.js [city] */
const fs = require('fs');
const path = require('path');
const Engine = require('../js/engine.js');

const W = Engine.W, H = Engine.H;
const SCALE = 2;
const IW = W * SCALE, IH = H * SCALE;

function writeBMP(file, w, h, getRGB) {
  const rowSize = Math.ceil(w * 3 / 4) * 4;
  const dataSize = rowSize * h;
  const buf = Buffer.alloc(54 + dataSize);
  buf.write('BM'); buf.writeUInt32LE(54 + dataSize, 2); buf.writeUInt32LE(54, 10);
  buf.writeUInt32LE(40, 14); buf.writeInt32LE(w, 18); buf.writeInt32LE(-h, 22);
  buf.writeUInt16LE(1, 26); buf.writeUInt16LE(24, 28);
  buf.writeUInt32LE(dataSize, 34);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b] = getRGB(x, y);
      const o = 54 + y * rowSize + x * 3;
      buf[o] = b; buf[o + 1] = g; buf[o + 2] = r;
    }
  }
  fs.writeFileSync(file, buf);
}

// --- terrain map ---
const terrainColors = {
  0: [14, 22, 40],    // water
  1: [82, 96, 80],    // land
  2: [120, 130, 100], // developed
  3: [140, 110, 70],  // rough
  4: [220, 225, 235], // icecap
  5: [100, 105, 78],  // moderate
};
writeBMP(path.join(__dirname, 'terrain.bmp'), IW, IH, (x, y) => {
  const c = Math.floor(x / SCALE), r = Math.floor(y / SCALE);
  return terrainColors[Engine.terrain[r * W + c]];
});
console.log('wrote test/terrain.bmp');

// --- isochrone field ---
const cityId = process.argv[2] || 'london';
const res = Engine.compute(cityId);
const BANDS = [
  [180, [255, 220, 120]], [360, [255, 170, 90]], [720, [245, 110, 90]],
  [1080, [220, 70, 110]], [1440, [170, 60, 140]], [2160, [110, 60, 160]],
  [2880, [70, 60, 150]], [4320, [45, 50, 110]],
];
writeBMP(path.join(__dirname, `iso-${cityId}.bmp`), IW, IH, (x, y) => {
  const lon = (x / SCALE / W) * 360 - 180 + 0.25;
  const lat = 90 - (y / SCALE / H) * 180 - 0.25;
  const c = Math.floor(x / SCALE), r = Math.floor(y / SCALE);
  const isLand = Engine.terrain[r * W + c] !== 0;
  const t = Engine.timeAt(res, lon, lat);
  if (!isFinite(t)) return isLand ? [40, 44, 56] : [14, 22, 40];
  for (const [thr, col] of BANDS) {
    if (t <= thr) return isLand ? col : col.map(v => Math.round(v * 0.35));
  }
  return isLand ? [40, 44, 56] : [14, 22, 40];
});
console.log(`wrote test/iso-${cityId}.bmp`);
