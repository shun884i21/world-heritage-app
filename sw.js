// 世界遺産ずかん Service Worker
// 配信ファイルを1つでも変えたら CACHE の番号を必ず上げる（上げないと利用者に古い版が出続ける）
const CACHE = "wh-v18";
const FONTS = "wh-fonts-1";
const ASSETS = [
  "./",
  "./index.html",
  "./css/style.css",
  "./js/map.js",
  "./js/daily.js",
  "./js/app.js",
  "./data/sites.json",
  "./data/descriptions.json",
  "./data/trivia.json",
  "./data/landgrid.json",
  "./manifest.webmanifest",
];

self.addEventListener("install", (e) => {
  // cache:"reload" でブラウザのHTTPキャッシュを飛ばし、必ずネットワークから最新を取る。
  // 1つでも失敗したら入れ替えを中止し、新旧のファイルが混ざらないようにする
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(ASSETS.map((u) => fetch(u, { cache: "reload" }).then((res) => {
        if (!res.ok) throw new Error(u + " " + res.status);
        return c.put(u, res);
      }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("wh-") && k !== CACHE && k !== FONTS).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

const cacheFirst = (req, name) => caches.match(req).then((hit) => hit || fetch(req).then((res) => {
  // 成功レスポンスのみキャッシュ（404等の失敗を焼き付けない）
  if (res.ok) { const copy = res.clone(); caches.open(name).then((c) => c.put(req, copy)).catch(() => {}); }
  return res;
}));

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  // 見出しの書体は一度読んだら保存（オフラインでも同じ見た目になる）
  if (url.host === "fonts.googleapis.com" || url.host === "fonts.gstatic.com") {
    e.respondWith(cacheFirst(e.request, FONTS));
    return;
  }
  // ほかは同一オリジンのみキャッシュ対象（写真・地図タイル等の外部はネット直）
  if (url.origin !== location.origin) return;
  e.respondWith(cacheFirst(e.request, CACHE).catch((err) => {
    if (e.request.mode === "navigate") return caches.match("./index.html");
    throw err;
  }));
});
