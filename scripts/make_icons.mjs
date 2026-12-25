// 依存なしで世界遺産アプリ用アイコンPNGを生成（夜の紺地に点描の地球と、ひとつの灯り）。先に make_landgrid.mjs が必要
import fs from "node:fs";
import zlib from "node:zlib";
import path from "node:path";

const outDir = path.resolve(import.meta.dirname, "..", "icons");
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = (crc ^ buf[i]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const t = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}
function png(size, draw) {
  const px = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [r, g, b, a] = draw(x, y);
    const o = (y * size + x) * 4;
    px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = a;
  }
  // フィルタバイト(0)を各行頭に
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8bit, RGBA
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

// 陸地マス（1度ごと）。アプリの世界地図と同じデータを使う
const grid = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "..", "data", "landgrid.json"), "utf8"));
const bits = Buffer.from(grid.bits, "base64");
const isLand = (lat, lon) => {
  const r = Math.floor(grid.lat1 - lat), c = Math.floor(lon + 180) % 360, n = r * grid.w + c;
  return r >= 0 && r < grid.h && ((bits[n >> 3] >> (n & 7)) & 1) === 1;
};

function draw(size) {
  const c = size / 2, R = size * 0.37, rad = Math.PI / 180;
  const lat0 = 24 * rad, lon0 = 112 * rad; // アジアを正面に
  // 点の位置：緯度4.2度ごと、経度は間隔がそろうように
  const dots = [];
  for (let la = -84; la <= 84; la += 4.2) {
    const step = 4.2 / Math.cos(la * rad);
    for (let lo = -180; lo < 180; lo += step) {
      if (!isLand(la, lo)) continue;
      const p = la * rad, l = lo * rad - lon0;
      const z = Math.sin(lat0) * Math.sin(p) + Math.cos(lat0) * Math.cos(p) * Math.cos(l);
      if (z < 0.12) continue;
      dots.push([c + R * Math.cos(p) * Math.sin(l), c - R * (Math.cos(lat0) * Math.sin(p) - Math.sin(lat0) * Math.cos(p) * Math.cos(l)), z]);
    }
  }
  const jp = 36 * rad, jl = 138 * rad - lon0;
  const lx = c + R * Math.cos(jp) * Math.sin(jl), ly = c - R * (Math.cos(lat0) * Math.sin(jp) - Math.sin(lat0) * Math.cos(jp) * Math.cos(jl));
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const at = (x, y) => {
    let col = [12, 20, 48];
    const d = Math.hypot(x - c, y - c);
    if (d < R * 1.06) col = mix(col, [31, 49, 110], 1 - Math.min(1, Math.max(0, (d - R * 1.04) / (R * 0.02))));
    for (const [px, py, z] of dots) {
      const r = R * 0.031 * (0.55 + 0.45 * z);
      if (Math.abs(x - px) < r && Math.abs(y - py) < r && Math.hypot(x - px, y - py) < r) { col = mix(col, [214, 224, 252], 0.35 + 0.65 * z); break; }
    }
    const g = Math.hypot(x - lx, y - ly) / R;
    col = mix(col, [255, 185, 56], 0.8 * Math.exp(-((g / 0.17) ** 2)));
    if (g < 0.1) col = [255, 196, 84];
    if (g < 0.05) col = [255, 238, 200];
    return col;
  };
  return (x, y) => { // 3x3で平均して輪郭をなめらかに
    const s = [0, 0, 0];
    for (const a of [1, 3, 5]) for (const b of [1, 3, 5]) at(x + a / 6, y + b / 6).forEach((v, i) => { s[i] += v / 9; });
    return [...s.map(Math.round), 255];
  };
}

for (const size of [192, 512]) {
  fs.writeFileSync(path.join(outDir, `icon-${size}.png`), png(size, draw(size)));
  console.log("wrote icon-" + size + ".png");
}
