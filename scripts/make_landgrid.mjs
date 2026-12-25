// 世界地図（点描）の下地を作る。陸地を1度刻みのマス目で判定し、ビット列（base64）で data/landgrid.json に書き出す。
// 使い方: node scripts/make_landgrid.mjs <world-atlas の land-50m.json のパス>
//   land-50m.json は npm パッケージ world-atlas に同梱（元データは Natural Earth・パブリックドメイン）
import fs from "node:fs";
import path from "node:path";

const topo = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const { scale, translate } = topo.transform;
const arcs = topo.arcs.map((a) => {
  let x = 0, y = 0;
  return a.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]);
});
const ringOf = (idx) => idx.flatMap((i, k) => {
  const pts = i >= 0 ? arcs[i] : [...arcs[~i]].reverse();
  return k ? pts.slice(1) : pts;
});
const rings = topo.objects.land.geometries.flatMap((g) => (g.type === "Polygon" ? [g.arcs] : g.arcs)).flat().map(ringOf).map(unwrap);

// 日付変更線をまたぐ陸地（チュクチ半島・フィジーなど）は経度が360度飛ぶので、つながるように直す
function unwrap(ring) {
  let shift = 0;
  return ring.map(([x, y], i) => {
    if (i) { const d = x - ring[i - 1][0]; if (d > 180) shift -= 360; else if (d < -180) shift += 360; }
    return [x + shift, y];
  });
}

const LAT0 = -56, LAT1 = 78; // 南極を除く範囲
const W = 360, H = LAT1 - LAT0;
const bits = Buffer.alloc(Math.ceil((W * H) / 8));
for (let r = 0; r < H; r++) {
  const lat = LAT1 - 0.5 - r;
  // 走査線と海岸線の交点（輪ごとに偶奇規則で反転させる。内側の輪＝湖は打ち消されて海になる）
  for (const ring of rings) {
    const xs = [];
    for (let i = 1; i < ring.length; i++) {
      const [x1, y1] = ring[i - 1], [x2, y2] = ring[i];
      if ((y1 > lat) !== (y2 > lat)) xs.push(x1 + ((lat - y1) / (y2 - y1)) * (x2 - x1));
    }
    if (xs.length % 2) throw new Error("閉じていない陸地: 緯度" + lat);
    xs.sort((a, b) => a - b);
    for (let k = 0; k < xs.length; k += 2)
      for (let c = Math.ceil(xs[k] + 179.5); c - 179.5 <= xs[k + 1]; c++) {
        const n = r * W + ((c % W) + W) % W; bits[n >> 3] ^= 1 << (n & 7);
      }
  }
}
let land = 0;
for (let n = 0; n < W * H; n++) land += (bits[n >> 3] >> (n & 7)) & 1;
const out = path.resolve(import.meta.dirname, "..", "data", "landgrid.json");
fs.writeFileSync(out, JSON.stringify({ lat0: LAT0, lat1: LAT1, w: W, h: H, bits: bits.toString("base64") }));
console.log("陸地のマス:", land, "/", W * H, "サイズ:", fs.statSync(out).size);
