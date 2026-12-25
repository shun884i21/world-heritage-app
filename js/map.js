"use strict";
// ===== 夜の世界地図（点描。読んだ遺産だけ灯りがともる） =====
// 日本が中央に来るよう、大西洋（西経30度。アゾレス諸島の西）で切ったミラー図法。

const MAP_CUT = -30;
let LAND = null; // { lat1, w, h, bits:Uint8Array }

async function loadLand() {
  const g = await fetch("data/landgrid.json").then((r) => r.json());
  LAND = { lat1: g.lat1, w: g.w, h: g.h, bits: Uint8Array.from(atob(g.bits), (c) => c.charCodeAt(0)) };
}
function isLand(lon, lat) {
  const r = Math.floor(LAND.lat1 - lat), c = ((Math.floor(lon + 180) % 360) + 360) % 360;
  if (r < 0 || r >= LAND.h) return false;
  const n = r * LAND.w + c;
  return (LAND.bits[n >> 3] >> (n & 7)) & 1;
}

const RAD = Math.PI / 180;
const mx = (lon) => (((lon - MAP_CUT) % 360) + 360) % 360 * RAD;
const my = (lat) => 1.25 * Math.asinh(Math.tan(0.8 * lat * RAD));
const invLat = (y) => (1.25 * Math.atan(Math.sinh(0.8 * y))) / RAD;

// 表示範囲（経度, 緯度）
const MAP_VIEWS = {
  "世界": [-30, 330, -56, 77],
  "ヨーロッパ": [-12, 46, 34, 66],
  "アジア": [64, 150, -11, 53],
  "中東": [25, 64, 11, 44],
  "アフリカ": [-19, 54, -36, 38],
  "北米・中米": [-128, -58, 7, 60],
  "南米": [-84, -33, -56, 14],
  "オセアニア": [110, 186, -50, 14],
};
function viewBox(name) {
  const [a, b, s, n] = MAP_VIEWS[name];
  return name === "世界" ? { x0: 0, x1: 2 * Math.PI, y0: my(s), y1: my(n) } : { x0: mx(a), x1: mx(a) + (b - a) * RAD, y0: my(s), y1: my(n) };
}
const WORLD_ASPECT = (2 * Math.PI) / (my(77) - my(-56));

// 灯りのにじみ（1度だけ描いて使い回す）
let glow = null;
function glowSprite() {
  if (glow) return glow;
  glow = document.createElement("canvas");
  glow.width = glow.height = 64;
  const c = glow.getContext("2d");
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,214,130,0.95)");
  g.addColorStop(0.18, "rgba(255,185,56,0.6)");
  g.addColorStop(1, "rgba(255,185,56,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return glow;
}

// canvas に描く。opt: { view, lit(site)->bool, pulse:{site,t}, pick:site, aspect }
function drawMap(canvas, opt) {
  if (!LAND || !canvas) return null;
  const cssW = canvas.clientWidth, cssH = Math.round(cssW / (opt.aspect || WORLD_ASPECT));
  if (!cssW) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
    canvas.style.height = cssH + "px";
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  // 範囲を縦横比に合わせて収める
  const v = opt.view;
  const k = Math.min(cssW / (v.x1 - v.x0), cssH / (v.y1 - v.y0));
  const cx = (v.x0 + v.x1) / 2, cy = (v.y0 + v.y1) / 2;
  const px = (x) => (x - cx) * k + cssW / 2, py = (y) => cssH / 2 - (y - cy) * k;

  // 陸地の点
  const step = 3.3;
  ctx.fillStyle = "rgba(142,162,220,0.30)";
  for (let y = step / 2; y < cssH; y += step) {
    const lat = invLat(cy - (y - cssH / 2) / k);
    if (lat > 77 || lat < -56) continue;
    for (let x = step / 2; x < cssW; x += step) {
      const u = cx + (x - cssW / 2) / k;
      if (u < 0 || u > 2 * Math.PI) continue;
      if (isLand(u / RAD + MAP_CUT, lat)) ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5);
    }
  }

  // 遺産の点（まだ＝淡い点、読んだ＝灯り）
  const zoom = Math.min(2.2, k / (cssW / (2 * Math.PI)));
  const pts = [], lit = [];
  for (const s of SITES) {
    if (s.lat == null) continue;
    const x = px(mx(s.lon)), y = py(my(Math.max(-56, Math.min(77, s.lat))));
    if (x < -8 || y < -8 || x > cssW + 8 || y > cssH + 8) continue;
    pts.push({ s, x, y });
    if (opt.lit(s)) lit.push([x, y]);
  }
  const r0 = 0.7 + 0.5 * zoom;
  ctx.fillStyle = "rgba(206,218,255,0.62)";
  for (const p of pts) if (!opt.lit(p.s)) { ctx.beginPath(); ctx.arc(p.x, p.y, r0, 0, 7); ctx.fill(); }
  const g = glowSprite(), gr = 6 + 2.5 * zoom;
  ctx.globalCompositeOperation = "lighter";
  for (const [x, y] of lit) ctx.drawImage(g, x - gr, y - gr, gr * 2, gr * 2);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#ffe3a6";
  for (const [x, y] of lit) { ctx.beginPath(); ctx.arc(x, y, r0 + 0.3, 0, 7); ctx.fill(); }

  if (opt.pulse) {
    const p = pts.find((q) => q.s.id === opt.pulse.site.id), t = opt.pulse.t;
    if (p) {
      const big = 6 + 30 * Math.min(1, t * 2.2) * (1 - 0.45 * t);
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(g, p.x - big, p.y - big, big * 2, big * 2);
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = `rgba(255,205,110,${Math.max(0, 1 - t)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, 4 + 30 * t, 0, 7); ctx.stroke();
    }
  }
  if (opt.pick) {
    const p = pts.find((q) => q.s.id === opt.pick.id);
    if (p) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, 7); ctx.stroke(); }
  }
  return pts;
}

const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function animate(ms, frame, done) {
  if (reduceMotion()) { frame(1); if (done) done(); return; }
  const t0 = performance.now();
  const tick = (now) => {
    const t = Math.min(1, (now - t0) / ms);
    frame(t);
    if (t < 1) requestAnimationFrame(tick); else if (done) done();
  };
  requestAnimationFrame(tick);
}

// 記録タブの地図：地域ボタンで寄り、点をタップすると遺産名が出る
let mapRegion = "世界";
let mapPick = null;
function mountBigMap(canvas, onPick) {
  let view = viewBox(mapRegion), pts = [];
  const draw = () => { pts = drawMap(canvas, { view, aspect: canvas.clientWidth > 600 ? 1.9 : 1.5, lit: (s) => isDone(s.id), pick: mapPick }) || pts; };
  draw();
  canvas.onclick = (e) => {
    const b = canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    let best = null, bd = 24 * 24;
    for (const p of pts) { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = p.s; } }
    mapPick = best; draw(); onPick(best);
  };
  return {
    draw,
    go(name) {
      mapRegion = name; mapPick = null; onPick(null);
      const a = view, b = viewBox(name);
      animate(450, (t) => {
        const e = 1 - (1 - t) ** 3;
        view = { x0: a.x0 + (b.x0 - a.x0) * e, x1: a.x1 + (b.x1 - a.x1) * e, y0: a.y0 + (b.y0 - a.y0) * e, y1: a.y1 + (b.y1 - a.y1) * e };
        draw();
      });
    },
  };
}
