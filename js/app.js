"use strict";

// ===== 状態 =====
let SITES = [];
let SITE_MAP = new Map();
let DESCRIPTIONS = {}; // id -> { background, people, highlights, source_url, … }
let filtered = [];
let renderedCount = 0;
let dirty = false; // シートを閉じた時に下のタブを描き直す必要があるか
const PAGE = 30;
const siteById = (id) => SITE_MAP.get(id);

const state = { q: "", types: new Set(), danger: false, collected: false, unread: false, wish: false, region: "", country: "", sort: "name" };

// 地域マッピング（国 → 地域）。未登録国は「その他」
const REGION_MAP = {
  "アジア": ["日本","中華人民共和国","中国","大韓民国","韓国","朝鮮民主主義人民共和国","インド","タイ","ベトナム","カンボジア","ラオス","ミャンマー","マレーシア","インドネシア","フィリピン","スリランカ","ネパール","バングラデシュ","パキスタン","モンゴル","ブータン","シンガポール","ウズベキスタン","カザフスタン","トルクメニスタン","キルギス","タジキスタン","アフガニスタン","タイ王国","モンゴル国"],
  "中東": ["イラン","イラク","トルコ","サウジアラビア","イスラエル","ヨルダン","レバノン","シリア","イエメン","オマーン","アラブ首長国連邦","バーレーン","カタール","クウェート","パレスチナ","パレスチナ国"],
  "ヨーロッパ": ["イタリア","フランス","ドイツ","スペイン","イギリス","ロシア","ポルトガル","ギリシャ","オーストリア","スイス","ベルギー","オランダ","ポーランド","チェコ","ハンガリー","スウェーデン","ノルウェー","フィンランド","デンマーク","アイスランド","アイルランド","クロアチア","セルビア","ブルガリア","ルーマニア","ウクライナ","スロバキア","スロベニア","リトアニア","ラトビア","エストニア","ベラルーシ","北マケドニア","アルバニア","ボスニア・ヘルツェゴビナ","モンテネグロ","ルクセンブルク","マルタ","キプロス","ジョージア","アルメニア","アゼルバイジャン","サンマリノ","アンドラ","バチカン","チェコ共和国","モルドバ"],
  "アフリカ": ["エジプト","モロッコ","チュニジア","アルジェリア","リビア","南アフリカ","エチオピア","ケニア","タンザニア","セネガル","マリ","ガーナ","ナイジェリア","ジンバブエ","ザンビア","ウガンダ","マダガスカル","ボツワナ","ナミビア","モーリタニア","スーダン","コンゴ民主共和国","カメルーン","ベナン","ブルキナファソ","コートジボワール","モザンビーク","マラウイ","セーシェル","モーリシャス","カーボベルデ","トーゴ","ガボン","中央アフリカ共和国","チャド","ニジェール","ガンビア","エリトリア","アンゴラ","マリ共和国","南アフリカ共和国","コンゴ共和国","ギニア","ギニアビサウ共和国","レソト","ルワンダ","シエラレオネ"],
  "北米・中米": ["アメリカ合衆国","カナダ","メキシコ","キューバ","グアテマラ","パナマ","コスタリカ","ベリーズ","ホンジュラス","エルサルバドル","ニカラグア","ドミニカ共和国","ハイチ","ジャマイカ","セントルシア","ドミニカ国","セントクリストファー・ネイビス","バルバドス","グリーンランド","キュラソー","アンティグア・バーブーダ"],
  "南米": ["ブラジル","ペルー","アルゼンチン","チリ","コロンビア","ボリビア","エクアドル","ベネズエラ","ウルグアイ","パラグアイ","スリナム"],
  "オセアニア": ["オーストラリア","ニュージーランド","パプアニューギニア","フィジー","ソロモン諸島","バヌアツ","ミクロネシア連邦","パラオ","キリバス","マーシャル諸島"],
};
const REGION_OF = new Map(Object.entries(REGION_MAP).flatMap(([r, list]) => list.map((c) => [c, r])));
const regionOf = (country) => REGION_OF.get(country) || "その他";

// ===== localStorage（コレクション） =====
// done[id] は読んだ日時（ミリ秒）。旧版で記録したものは 1
const LS_KEY = "wh_collection_v1";
let collection = loadCollection();
function loadCollection() {
  try { return Object.assign({ done: {}, wish: {} }, JSON.parse(localStorage.getItem(LS_KEY))); }
  catch { return { done: {}, wish: {} }; }
}
function saveCollection() { localStorage.setItem(LS_KEY, JSON.stringify(collection)); }
const isDone = (id) => !!collection.done[id];
const isWish = (id) => !!collection.wish[id];
const doneTotal = () => SITES.reduce((n, s) => n + (isDone(s.id) ? 1 : 0), 0);

// ===== 写真 =====
// ph = [ファイル名, 元画像の幅, ハッシュの先頭2桁]。Commonsのサムネイルを直接指定する
// （Special:FilePath は毎回リダイレクトが入り、続けて開くとアクセス制限で写真が欠けるため）
// 遺産そのものの写真が無く、別の写真で代用しているもの
const PHOTO_NOTE = {
  130: "1910年より前に撮影された写真です。",
  575: "資料館にある、発掘現場の再現展示です。",
  711: "写真はこの地域を流れるアトラト川の空撮です。公園の中かどうかは確かめられていません。",
  887: "遺跡のある一帯を写した衛星写真です。",
  1213: "成都の繁育研究基地で撮影されたパンダです。保護区の中の写真ではありません。",
  1396: "写真はレンゴンの谷を走る道です。遺跡そのものの写真ではありません。",
  1414: "天山山脈の中央部を飛行機から写したものです。国境の外側の山も写っています。",
  1511: "1745年に出版された本の版画です。遺跡の写真は見つかっていません。",
  1699: "ルブアルハリ砂漠の写真です。保護区の中かどうかは確かめられていません。",
  1745: "写真は遺跡のあるマンダラ山地です。遺跡そのものの写真は見つかっていません。",
};
const THUMB_STEPS = [120, 250, 330, 500, 960, 1280];
function imgUrl(s, width) {
  if (!s.ph) return "";
  const [file, w, h] = s.ph, f = encodeURIComponent(file), dir = `${h[0]}/${h}/${f}`;
  const step = THUMB_STEPS.find((x) => x >= width) || 1280, svg = /\.svg$/i.test(file);
  if (!svg && w <= step) return `https://upload.wikimedia.org/wikipedia/commons/${dir}`;
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${dir}/${step}px-${f}${svg ? ".png" : ""}`;
}
function photo(s, width, eager) {
  return `<span class="ph" data-c="${esc(s.name.replace(/^[「'"]/, "")[0])}">${s.ph
    ? `<img src="${imgUrl(s, width)}" data-fb="${esc(s.image.replace(/^http:/, "https:"))}?width=${width}" alt="" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} />` : ""}</span>`;
}
document.addEventListener("error", (e) => {
  const i = e.target;
  if (i.tagName !== "IMG") return;
  if (i.dataset.fb) { i.src = i.dataset.fb; delete i.dataset.fb; } else i.classList.add("broken");
}, true);

const TYPE_LABEL = { cultural: "文化遺産", natural: "自然遺産", mixed: "複合遺産", unknown: "" };
const TYPE_SHORT = { cultural: "文化", natural: "自然", mixed: "複合" };

// ===== 初期化 =====
async function init() {
  try {
    const [sites] = await Promise.all([fetch("data/sites.json").then((r) => r.json()), loadLand().catch(() => {})]);
    SITES = sites;
  } catch (e) {
    document.getElementById("tab-today").innerHTML = '<p class="empty" style="padding:80px 24px">データを読み込めませんでした。通信状況を確かめて、もう一度開いてください。</p>';
    return;
  }
  SITE_MAP = new Map(SITES.map((s) => [s.id, s]));

  // うんちく。since（解禁日）が今日以前のものだけを採用＝毎週自動で増える
  try {
    const pool = await fetch("data/trivia.json").then((r) => (r.ok ? r.json() : null));
    const avail = (pool || []).filter((t) => !t.since || t.since <= dayKey());
    if (avail.length) TRIVIA = avail;
  } catch { /* 内蔵の12本を使う */ }

  document.getElementById("totalCount").textContent = SITES.length;
  buildSelects();
  bindUI();
  applyFilters();
  setupInfiniteScroll();
  setupHistory();
  renderToday();

  // 解説（2MB超）は画面を出してから裏で読む
  try { DESCRIPTIONS = await fetch("data/descriptions.json").then((r) => (r.ok ? r.json() : {})); } catch { DESCRIPTIONS = {}; }
  const cur = history.state && history.state.detail;
  if (cur != null) renderDetail(cur);
}

// ===== 履歴管理（スマホの戻るボタンでアプリ内を戻れるように） =====
// state = { tab, quiz, detail, dd } … dd は重なっている詳細の枚数（×で一気に閉じるため）
let activeTab = "today";
let suppressHistory = false;
function setupHistory() {
  history.replaceState({ tab: "today" }, "");
  window.addEventListener("popstate", (e) => {
    const st = e.state || { tab: "today" };
    suppressHistory = true;
    try {
      if (st.tab !== activeTab) switchTab(st.tab);
      if (st.detail != null) renderDetail(st.detail); else hideSheet("detail");
      if (st.quiz) { if (qz) showSheet("quiz"); } else hideSheet("quiz");
    } finally { suppressHistory = false; }
  });
}
function pushUIState(st) { if (!suppressHistory) history.pushState(st, ""); }
function navTab(tab) {
  if (tab !== activeTab) pushUIState({ tab });
  switchTab(tab);
}
function showSheet(id) { document.getElementById(id).hidden = false; document.body.classList.add("locked"); }
function hideSheet(id) {
  const el = document.getElementById(id);
  if (el.hidden) return;
  el.hidden = true;
  if (document.getElementById("quiz").hidden && document.getElementById("detail").hidden) {
    document.body.classList.remove("locked");
    if (dirty) { dirty = false; const y = window.scrollY; renderTab(activeTab); window.scrollTo(0, y); }
  }
}
function showQuiz() {
  hideCelebrate();
  if (document.getElementById("quiz").hidden) pushUIState({ tab: activeTab, quiz: 1 });
  showSheet("quiz");
}
function closeQuiz() { if (history.state && history.state.quiz) history.back(); else hideSheet("quiz"); }

// ===== さがす =====
function buildSelects() {
  const rs = document.getElementById("regionSelect");
  ["アジア", "中東", "ヨーロッパ", "アフリカ", "北米・中米", "南米", "オセアニア"].forEach((r) => rs.add(new Option(r, r)));
  const cs = document.getElementById("countrySelect");
  countryProgress().sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "ja")).forEach((c) => cs.add(new Option(`${c.name} (${c.total})`, c.name)));
}
function countryProgress() {
  const by = new Map();
  for (const s of SITES) for (const c of s.countries) {
    const o = by.get(c) || by.set(c, { name: c, total: 0, done: 0 }).get(c);
    o.total++; if (isDone(s.id)) o.done++;
  }
  return [...by.values()];
}

function applyFilters() {
  const q = state.q.trim().toLowerCase();
  filtered = SITES.filter((s) => {
    if (q && !(s.name + " " + (s.name_en || "") + " " + s.countries.join(" ")).toLowerCase().includes(q)) return false;
    if (state.types.size && !state.types.has(s.type)) return false;
    if (state.danger && !s.danger) return false;
    if (state.collected && !isDone(s.id)) return false;
    if (state.unread && isDone(s.id)) return false;
    if (state.wish && !isWish(s.id)) return false;
    if (state.region && !s.countries.some((c) => regionOf(c) === state.region)) return false;
    if (state.country && !s.countries.includes(state.country)) return false;
    return true;
  });
  filtered.sort((a, b) => {
    if (state.sort === "year_desc") return (b.year || 0) - (a.year || 0);
    if (state.sort === "year_asc") return (a.year || 9999) - (b.year || 9999);
    return hasJa(b) - hasJa(a) || a.name.localeCompare(b.name, "ja"); // 日本語名を先に
  });
  document.getElementById("resultCount").textContent = filtered.length;
  const list = document.getElementById("list");
  list.innerHTML = filtered.length ? "" : '<p class="empty" style="grid-column:1/-1">条件に合う遺産がありません。「条件をクリア」で最初に戻せます。</p>';
  renderedCount = 0;
  renderMore();
}
function renderMore() {
  const slice = filtered.slice(renderedCount, renderedCount + PAGE);
  document.getElementById("list").insertAdjacentHTML("beforeend", slice.map(cardHTML).join(""));
  renderedCount += slice.length;
}
function cardHTML(s) {
  const pins = (isWish(s.id) ? '<span class="pin-wish" title="行きたい"><svg class="ic"><use href="#i-mark" /></svg></span>' : "") + (isDone(s.id) ? '<span class="pin-lit" title="閲覧済み"></span>' : "");
  return `<button class="card" data-open="${s.id}">
    <span style="position:relative;display:block">${photo(s, 330)}${pins ? `<span class="pins">${pins}</span>` : ""}</span>
    <span class="name">${esc(s.name)}</span>
    <span class="facts" style="display:block">${TYPE_SHORT[s.type] ? `<span class="ty ${s.type}">${TYPE_SHORT[s.type]}</span>` : ""}${s.danger ? '<span class="ty danger">危機</span>' : ""}${esc(s.countries.slice(0, 2).join("・"))}${s.countries.length > 2 ? ` ほか${s.countries.length - 2}か国` : ""}</span>
  </button>`;
}
function mini(s, extra) {
  return `<button class="mini" data-open="${s.id}">${photo(s, 250)}<span class="mn">${esc(s.name)}</span>${extra ? `<span class="md">${extra}</span>` : ""}</button>`;
}
function setupInfiniteScroll() {
  new IntersectionObserver((en) => { if (en[0].isIntersecting && renderedCount < filtered.length) renderMore(); }, { rootMargin: "500px" })
    .observe(document.getElementById("sentinel"));
}

// ===== 詳細 =====
function openDetail(id) {
  hideCelebrate();
  const st = history.state || {};
  if (st.detail !== id) pushUIState({ tab: activeTab, quiz: st.quiz, detail: id, dd: (st.dd || 0) + 1 });
  renderDetail(id);
}
function closeDetail() {
  const st = history.state;
  if (st && st.detail != null) history.go(-(st.dd || 1)); else hideSheet("detail");
}
// 読みやすいよう、2〜3文ごとに段落を分ける
function paras(text) {
  const out = [];
  let buf = "";
  for (const m of String(text || "").match(/[^。]*。[」』）)]*|[^。]+$/g) || []) {
    buf += m;
    if (buf.length >= 90) { out.push(buf); buf = ""; }
  }
  if (buf) { if (buf.length < 40 && out.length) out[out.length - 1] += buf; else out.push(buf); }
  return out.map((p) => `<p>${esc(p)}</p>`).join("");
}
function kmBetween(a, b) {
  const r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lon - a.lon) * r;
  const h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
function renderDetail(id) {
  const s = siteById(id);
  if (!s) return;
  const d = DESCRIPTIONS[id];
  const facts = [["国", esc(s.countries.join("・"))]];
  if (TYPE_LABEL[s.type]) facts.unshift(["分類", `<span class="ty ${s.type}">${TYPE_LABEL[s.type]}</span>${s.danger ? '<span class="ty danger">危機遺産</span>' : ""}`]);
  if (s.year) facts.push(["登録", `${s.year}年`]);
  if (s.criteria) facts.push(["登録基準", esc(s.criteria)]);

  const near = s.lat == null ? [] : SITES.filter((x) => x.id !== id && x.lat != null).map((x) => [x, kmBetween(s, x)]).sort((a, b) => a[1] - b[1]).slice(0, 8)
    .sort((a, b) => isDone(a[0].id) - isDone(b[0].id) || a[1] - b[1]);
  const file = s.ph ? s.ph[0] : null, wiki = s.ja_wiki || s.en_wiki;

  document.getElementById("detailBody").innerHTML = `
    ${photo(s, 960, true).replace('class="ph"', 'class="ph d-hero"')}
    <div class="d-in">
      <h2>${esc(s.name)}</h2>
      ${s.name_en && s.name_en !== s.name ? `<p class="d-en" lang="en">${esc(s.name_en)}</p>` : ""}
      <dl class="d-facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>
      <div class="d-text">
        ${d ? `<h3>歴史的背景</h3>${paras(d.background)}<h3>関わった人々</h3>${paras(d.people)}<h3>見どころ</h3>${paras(d.highlights)}`
          : `<h3>解説</h3><p>${Object.keys(DESCRIPTIONS).length ? "この遺産の解説はまだありません。" : "解説を読み込んでいます…"}</p>`}
      </div>
      ${s.lat != null ? '<h3>場所</h3><div id="detailMap" class="d-map"></div>' : ""}
      ${near.length ? `<h3>近くの世界遺産</h3><div class="near">${near.map(([x, km]) => mini(x, `約${km < 10 ? Math.max(1, Math.round(km)) : (Math.round(km / 10) * 10).toLocaleString()}km${isDone(x.id) ? "　閲覧済み" : ""}`)).join("")}</div>` : ""}
      <div class="d-links">
        ${d && d.source_url ? `<span>解説の出典: <a href="${esc(d.source_url)}" target="_blank" rel="noopener">${esc(d.source_label || "Wikipedia")}</a>（${esc(d.retrieved || "")} 取得）</span>` : ""}
        ${file ? `<span>写真: <a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}" target="_blank" rel="noopener">Wikimedia Commons（作者とライセンス）</a>${PHOTO_NOTE[id] ? `<br>${PHOTO_NOTE[id]}` : ""}</span>` : ""}
        ${wiki ? `<span><a href="${esc(wiki)}" target="_blank" rel="noopener">Wikipediaで詳しく見る</a></span>` : ""}
      </div>
    </div>
    <div class="d-bar">
      <button class="btn" id="doneBtn"></button>
      <button class="btn quiet wish" id="wishBtn"></button>
    </div>`;
  const paintBar = () => {
    const done = document.getElementById("doneBtn"), wish = document.getElementById("wishBtn");
    done.className = "btn" + (isDone(id) ? " on" : "");
    done.innerHTML = isDone(id) ? '<svg class="ic"><use href="#i-check" /></svg>閲覧済み' : "閲覧済みにする";
    done.setAttribute("aria-pressed", isDone(id));
    wish.className = "btn quiet wish" + (isWish(id) ? " on" : "");
    wish.innerHTML = '<svg class="ic"><use href="#i-mark" /></svg>行きたい';
    wish.setAttribute("aria-pressed", isWish(id));
  };
  paintBar();
  document.getElementById("doneBtn").onclick = () => {
    if (isDone(id)) {
      delete collection.done[id];
      saveCollection();
      hideCelebrate();
    } else {
      const before = new Set(achievements().filter((a) => a.now >= a.need).map((a) => a.name)), rankB = currentRank(doneTotal()).cur.name;
      const fullB = isFull(todayLog());
      const cB = new Set(countryProgress().filter((c) => c.done === c.total).map((c) => c.name));
      collection.done[id] = Date.now();
      saveCollection();
      logRead(id);
      celebrate(s, before, rankB, cB, fullB);
    }
    afterChange(id); paintBar();
  };
  document.getElementById("wishBtn").onclick = () => {
    if (isWish(id)) delete collection.wish[id]; else collection.wish[id] = Date.now();
    saveCollection(); afterChange(id); paintBar();
  };

  showSheet("detail");
  document.querySelector("#detail .sheet").scrollTop = 0;
  if (s.lat != null) initMap(s);
}
function afterChange(id) {
  dirty = true;
  const card = document.querySelector(`#list [data-open="${id}"]`);
  if (card) card.outerHTML = cardHTML(siteById(id));
}

// 閲覧済みにした瞬間：世界地図のその場所に灯りがともる
let celTimer = 0;
function celebrate(s, achBefore, rankBefore, countryBefore, fullBefore) {
  const n = doneTotal(), { cur, next } = currentRank(n);
  const ach = achievements().find((a) => a.now >= a.need && !achBefore.has(a.name));
  const ctry = countryProgress().find((c) => c.done === c.total && c.total > 1 && !countryBefore.has(c.name));
  const sub = cur.name !== rankBefore ? `称号が「${cur.name}」になりました`
    : ctry ? `${ctry.name}の世界遺産 ${ctry.total}件を制覇しました`
    : ach ? `実績「${ach.name}」を獲得しました`
    : isFull(todayLog()) && !fullBefore ? "今日の3つ、これで完了です"
    : next ? `あと${next.need - n}件で「${next.name}」` : "全件制覇、おめでとうございます";
  const el = document.getElementById("celebrate");
  el.innerHTML = `<canvas></canvas><p class="c1"><b>${n}</b>件目の灯りがともりました</p><p class="c2">${esc(sub)}</p>`;
  el.hidden = false;
  const cv = el.querySelector("canvas"), view = viewBox("世界");
  if (s.lat != null) animate(1500, (t) => drawMap(cv, { view, lit: (x) => isDone(x.id), pulse: { site: s, t } }), () => drawMap(cv, { view, lit: (x) => isDone(x.id) }));
  else drawMap(cv, { view, lit: (x) => isDone(x.id) });
  clearTimeout(celTimer);
  celTimer = setTimeout(hideCelebrate, 4200);
}
function hideCelebrate() { clearTimeout(celTimer); document.getElementById("celebrate").hidden = true; }

let leaflet = null;
function initMap(s) {
  loadLeaflet().then(() => {
    const el = document.getElementById("detailMap");
    if (!el || el._leaflet_id) return;
    const map = L.map(el, { zoomControl: false, scrollWheelZoom: false }).setView([s.lat, s.lon], 5);
    map.attributionControl.setPrefix(false);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap" }).addTo(map);
    L.circleMarker([s.lat, s.lon], { radius: 9, color: "#0c1430", weight: 3, fillColor: "#ffb938", fillOpacity: 1 }).addTo(map);
    setTimeout(() => map.invalidateSize(), 250);
  }).catch(() => {});
}
function loadLeaflet() {
  return (leaflet ??= new Promise((resolve, reject) => {
    const css = document.createElement("link");
    css.rel = "stylesheet"; css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    document.head.appendChild(css);
    const js = document.createElement("script");
    js.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    js.onload = resolve;
    js.onerror = () => { leaflet = null; reject(); };
    document.head.appendChild(js);
  }));
}

// ===== 称号・実績 =====
const RANKS = [
  { need: 0, name: "冒険前夜" },
  { need: 1, name: "見習いトラベラー" },
  { need: 10, name: "かけだし探検家" },
  { need: 30, name: "世界を歩く人" },
  { need: 60, name: "ベテラン探検家" },
  { need: 100, name: "世界遺産ハンター" },
  { need: 200, name: "遺産マイスター" },
  { need: 400, name: "世界の賢者" },
  { need: 700, name: "レジェンド探検家" },
  { need: 1171, name: "世界遺産マスター" },
];
function currentRank(n) {
  let cur = RANKS[0], next = null;
  for (const r of RANKS) { if (n >= r.need) cur = r; else { next = r; break; } }
  return { cur, next, level: RANKS.indexOf(cur) + 1 };
}
// k=印の文字, pool=次に読む候補の条件（きょうタブの目標に出す）
function achievements() {
  const done = SITES.filter((s) => isDone(s.id)), n = done.length, of = (f) => done.filter(f).length;
  const jp = (s) => s.countries.includes("日本"), jpN = SITES.filter(jp).length;
  const cs = countryProgress(), countries = cs.filter((c) => c.done).length, conquered = cs.filter((c) => c.done === c.total).length;
  const doneRegions = new Set(done.flatMap((s) => s.countries.map(regionOf))), allRegions = new Set(SITES.flatMap((s) => s.countries.map(regionOf)));
  const doneC = new Set(cs.filter((c) => c.done).map((c) => c.name)), st = streak();
  return [
    { k: "初", name: "はじめの一歩", desc: "1件読む", now: n, need: 1 },
    { k: "十", name: "コレクター", desc: "10件読む", now: n, need: 10 },
    { k: "半百", name: "半世紀", desc: "50件読む", now: n, need: 50 },
    { k: "百", name: "3ケタの人", desc: "100件読む", now: n, need: 100 },
    { k: "三日", name: "三日坊主卒業", desc: "4日つづける", now: Math.max(st, daily.best || 0), need: 4, unit: "日" },
    { k: "週", name: "一週間", desc: "7日つづける", now: Math.max(st, daily.best || 0), need: 7, unit: "日" },
    { k: "月", name: "ひと月", desc: "30日つづける", now: Math.max(st, daily.best || 0), need: 30, unit: "日" },
    { k: "問", name: "クイズ好き", desc: "クイズに50問正解", now: daily.quizOk, need: 50, unit: "問" },
    { k: "満", name: "満点の常連", desc: "3問全問正解を10回", now: daily.perfect, need: 10, unit: "回" },
    { k: "文", name: "文化通", desc: "文化遺産を30件", now: of((s) => s.type === "cultural"), need: 30, pool: (s) => s.type === "cultural" },
    { k: "山", name: "自然派", desc: "自然遺産を10件", now: of((s) => s.type === "natural"), need: 10, pool: (s) => s.type === "natural" },
    { k: "複", name: "いいとこどり", desc: "複合遺産を5件", now: of((s) => s.type === "mixed"), need: 5, pool: (s) => s.type === "mixed" },
    { k: "守", name: "見守る人", desc: "危機遺産を5件", now: of((s) => s.danger), need: 5, pool: (s) => s.danger },
    { k: "和", name: "日本制覇", desc: `日本の${jpN}件すべて`, now: of(jp), need: jpN, pool: jp, country: "日本" },
    { k: "冠", name: "国を制する者", desc: "5か国を制覇", now: conquered, need: 5, unit: "か国" },
    { k: "旅", name: "10か国めぐり", desc: "10か国の遺産を読む", now: countries, need: 10, unit: "か国", pool: (s) => !s.countries.some((c) => doneC.has(c)) },
    { k: "周", name: "世界一周", desc: `全${allRegions.size}地域で1件ずつ`, now: doneRegions.size, need: allRegions.size, unit: "地域", pool: (s) => !doneRegions.has(regionOf(s.countries[0])) },
    { k: "夢", name: "夢見る人", desc: "行きたいを10件登録", now: SITES.filter((s) => isWish(s.id)).length, need: 10 },
  ];
}

// ===== 記録タブ =====
let collSection = "map";
let bigMap = null;
const barRow = (name, val, max, right, attr) => {
  const inner = `<span class="bn">${esc(name)}</span><span class="bt"><i style="width:${max ? (val / max * 100).toFixed(1) : 0}%"></i></span><span class="bv">${right}</span>`;
  return attr ? `<button class="bar" ${attr}>${inner}</button>` : `<div class="bar">${inner}</div>`;
};
function renderCollection() {
  const el = document.getElementById("collectionContent"), total = SITES.length;
  const doneSites = SITES.filter((s) => isDone(s.id)).sort((a, b) => collection.done[b.id] - collection.done[a.id]);
  const wishSites = SITES.filter((s) => isWish(s.id)).sort((a, b) => collection.wish[b.id] - collection.wish[a.id]);
  const n = doneSites.length, { cur, next, level } = currentRank(n);
  const best = Math.max(streak(), daily.best || 0);
  const ach = achievements(), earned = ach.filter((a) => a.now >= a.need).length;

  const NAV = [["map", "地図と称号"], ["calendar", "カレンダー"], ["badges", `実績 ${earned}/${ach.length}`], ["done", `閲覧済み ${n}`], ["wish", `行きたい ${wishSites.length}`]];
  const SEC = {
    map: () => {
      const cs = countryProgress(), rg = {}, ty = {};
      SITES.forEach((s) => {
        const r = (rg[regionOf(s.countries[0] || "")] ??= [0, 0]); r[1]++; if (isDone(s.id)) r[0]++;
        const t = (ty[s.type] ??= [0, 0]); t[1]++; if (isDone(s.id)) t[0]++;
      });
      const pr = ([a, b]) => `<b>${a}</b> / ${b}`;
      return `
        <div class="night" style="margin-top:8px">
          <p class="night-num">${n}<small>/ ${total} の灯り（${(n / total * 100).toFixed(1)}%）</small></p>
          <canvas id="bigMap" aria-label="読んだ遺産の世界地図"></canvas>
          <div class="scroll-row">${Object.keys(MAP_VIEWS).map((k) => `<button class="chip ${k === mapRegion ? "on" : ""}" data-view="${k}">${k}</button>`).join("")}</div>
          <div id="mapPick"></div>
        </div>
        <div class="rank"><div><p class="note">いまの称号（${level} / ${RANKS.length}）</p><p class="rn">${cur.name}</p></div></div>
        ${next ? `<div class="track"><i style="width:${((n - cur.need) / (next.need - cur.need) * 100).toFixed(1)}%"></i></div><p class="note">あと${next.need - n}件で「${next.name}」</p>` : ""}
        <div class="figs" style="grid-template-columns:repeat(3,1fr)">
          <div class="fig"><div class="n">${cs.filter((c) => c.done).length}<small>/${cs.length}</small></div><div class="l">読んだ国・地域</div></div>
          <div class="fig"><div class="n">${cs.filter((c) => c.done === c.total).length}</div><div class="l">制覇した国</div></div>
          <div class="fig"><div class="n">${best}<small>日</small></div><div class="l">最長の連続</div></div>
        </div>
        <h2 class="h-sec">地域ごとの進み具合</h2>
        ${Object.entries(rg).sort((a, b) => b[1][1] - a[1][1]).map(([k, v]) => barRow(k, v[0], v[1], pr(v))).join("")}
        <h2 class="h-sec">分類ごとの進み具合</h2>
        ${["cultural", "natural", "mixed"].map((t) => barRow(TYPE_LABEL[t], ty[t][0], ty[t][1], pr(ty[t]))).join("")}`;
    },
    calendar: calendarHTML,
    badges: () => `<p class="note" style="margin-top:8px">達成すると朱の印が押されます。</p><div class="seals">${ach.map((a) => {
      const ok = a.now >= a.need;
      return `<div class="ach"><div class="seal ${ok ? "" : "off"} ${a.k.length > 1 ? "two" : ""}">${a.k}</div><p class="an">${a.name}</p><p class="ad">${a.desc}${ok ? "" : `<br>${a.now} / ${a.need}`}</p></div>`;
    }).join("")}</div>`,
    done: () => n ? `<div class="card-grid" style="margin-top:8px">${doneSites.map(cardHTML).join("")}</div>`
      : '<div class="empty">まだありません。遺産の解説を読んで「閲覧済みにする」を押すと、ここに並びます。<br><button class="btn" data-act="random">おまかせで1件読む</button></div>',
    wish: () => wishSites.length ? `<div class="card-grid" style="margin-top:8px">${wishSites.map(cardHTML).join("")}</div>`
      : '<div class="empty">まだありません。いつか行ってみたい遺産で「行きたい」を押すと、ここに並びます。<br><button class="btn" data-act="search">遺産をさがす</button></div>',
  };
  el.innerHTML = `<div class="subnav scroll-row">${NAV.map(([k, l]) => `<button class="chip ${collSection === k ? "on" : ""}" data-coll="${k}">${l}</button>`).join("")}</div>${SEC[collSection]()}`;
  if (collSection === "map") {
    bigMap = mountBigMap(document.getElementById("bigMap"), (s) => {
      document.getElementById("mapPick").innerHTML = s
        ? `<button class="night-pick" data-open="${s.id}"><span><b>${esc(s.name)}</b>${esc(s.countries.join("・"))}</span><svg class="ic"><use href="#i-right" /></svg></button>`
        : '<p class="night-pick">点をタップすると遺産の名前が出ます</p>';
    });
    document.getElementById("mapPick").innerHTML = '<p class="night-pick">点をタップすると遺産の名前が出ます</p>';
    mapPick = null;
  }
}
function goSection(tab, sec) {
  if (tab === "collection") collSection = sec; else statsSection = sec;
  navTab(tab);
}

// ===== まなぶタブ =====
const TYPE_COLOR = { cultural: "var(--cultural)", natural: "var(--natural)", mixed: "var(--mixed)", unknown: "var(--sub)" };
const REGION_COLORS = ["#3d63c9", "#2f8f68", "#d08a1d", "#8c57b8", "#c4543f", "#2d93a8", "#8a7a55"];
let statsSection = "trivia";

function donut(segs, label) {
  const total = segs.reduce((a, s) => a + s.value, 0), R = 15.9155;
  let off = 25;
  const arcs = segs.map((g) => {
    const p = g.value / total * 100, c = `<circle r="${R}" cx="21" cy="21" fill="none" style="stroke:${g.color}" stroke-width="6" stroke-dasharray="${p} ${100 - p}" stroke-dashoffset="${off}" />`;
    off -= p;
    return c;
  }).join("");
  return `<div class="donut"><svg viewBox="0 0 42 42" role="img" aria-label="${label}">${arcs}</svg>
    <div class="lg">${segs.map((g) => `<div><i style="background:${g.color}"></i><span>${esc(g.label)}</span><b>${g.value}</b><small>${(g.value / total * 100).toFixed(1)}%</small></div>`).join("")}</div></div>`;
}
function decadesHTML() {
  const bins = {}, byYear = {};
  SITES.forEach((s) => { if (s.year) { const d = Math.floor(s.year / 10) * 10; bins[d] = (bins[d] || 0) + 1; byYear[s.year] = (byYear[s.year] || 0) + 1; } });
  const ds = Object.keys(bins).sort(), max = Math.max(...Object.values(bins)), peak = Object.entries(byYear).sort((a, b) => b[1] - a[1])[0];
  return `<div class="decades">${ds.map((d) => `<div><b>${bins[d]}</b><i style="height:${(bins[d] / max * 72).toFixed(1)}%"></i>${d}年代</div>`).join("")}</div>
    <p class="note" style="margin-top:10px">1年でいちばん多かったのは${peak[0]}年の${peak[1]}件です。</p>`;
}
function renderStats() {
  const el = document.getElementById("statsContent"), total = SITES.length;
  const basis = `このアプリに収録している${total}件での集計です。`; // 全登録物件ではない（取得できていないものがある）
  const NAV = [["trivia", "うんちく"], ["charts", "数とグラフ"], ["ranking", "国別ランキング"], ["records", "いちばん○○"]];
  const SEC = {
    trivia: () => {
      const i0 = Math.floor(rng("trivia" + dayKey())() * TRIVIA.length), list = [...TRIVIA.slice(i0), ...TRIVIA.slice(0, i0)];
      return `<h2 class="h-title" style="padding-top:12px">うんちく ${TRIVIA.length}話</h2>
        <div class="tcar" id="tcar">${list.map((t, i) => `<article class="tcard"><p class="tk">${i ? `第${(i0 + i) % TRIVIA.length + 1}話` : "今日のうんちく"}</p><h3>${t.h}</h3><p>${t.t}</p></article>`).join("")}</div>
        <div class="tc-ctl"><button class="round-btn" id="tcPrev" aria-label="前へ"><svg class="ic"><use href="#i-left" /></svg></button><span class="cnt" id="tcCnt">1 / ${TRIVIA.length}</span>
        <button class="round-btn" id="tcNext" aria-label="次へ"><svg class="ic"><use href="#i-right" /></svg></button><button class="btn quiet" id="tcRnd">おまかせ</button></div>
        <h2 class="h-sec">クイズ</h2>
        <p class="note" style="margin-bottom:12px">写真・国名・登録年から3問ずつ。何度でもあそべます。</p>
        <button class="btn" data-act="quiz-more">3問あそぶ</button>`;
    },
    charts: () => {
      const ty = {}, rg = {}, cs = countryProgress();
      SITES.forEach((s) => { ty[s.type] = (ty[s.type] || 0) + 1; const r = regionOf(s.countries[0] || ""); rg[r] = (rg[r] || 0) + 1; });
      const fig = (v, l) => `<div class="fig"><div class="n">${v}</div><div class="l">${l}</div></div>`;
      return `<div class="figs" style="margin-top:8px">${fig(total, "世界遺産")}${fig(cs.length, "国・地域")}${fig(SITES.filter((s) => s.danger).length, "危機遺産")}${fig(ty.cultural, "文化遺産")}${fig(ty.natural, "自然遺産")}${fig(ty.mixed, "複合遺産")}</div>
        <h2 class="h-sec">分類の内訳</h2>${donut([["文化遺産", "cultural"], ["自然遺産", "natural"], ["複合遺産", "mixed"], ["分類なし", "unknown"]].filter(([, k]) => ty[k]).map(([label, k]) => ({ label, value: ty[k], color: TYPE_COLOR[k] })), "分類の内訳")}
        <h2 class="h-sec">地域の内訳</h2>${donut(Object.entries(rg).sort((a, b) => b[1] - a[1]).map(([label, value], i) => ({ label, value, color: REGION_COLORS[i] || "var(--sub)" })), "地域の内訳")}
        <h2 class="h-sec">年代ごとの登録数</h2>${decadesHTML()}<p class="note">${basis}</p>`;
    },
    ranking: () => {
      const top = countryProgress().sort((a, b) => b.total - a.total).slice(0, 20);
      return `<h2 class="h-title" style="padding-top:12px">世界遺産が多い国</h2><p class="note" style="margin-bottom:8px">国をタップすると一覧が開きます。${basis}</p>
        ${top.map((c, i) => barRow(`${i + 1}. ${c.name}`, c.total, top[0].total, `<b>${c.total}</b>件`, `data-country="${esc(c.name)}"`)).join("")}`;
    },
    records: () => {
      const yr = SITES.filter((s) => s.year).sort((a, b) => a.year - b.year), first = yr[0].year, last = yr.at(-1).year, geo = SITES.filter((s) => s.lat != null);
      const multi = [...SITES].sort((a, b) => b.countries.length - a.countries.length)[0], long = [...SITES].sort((a, b) => b.name.length - a.name.length)[0];
      const north = geo.reduce((a, b) => (a.lat > b.lat ? a : b)), south = geo.reduce((a, b) => (a.lat < b.lat ? a : b));
      const inY = (y) => yr.filter((s) => s.year === y), withP = (a) => a.find((s) => s.ph && hasJa(s)) || a[0];
      return [
        ["最初の登録", withP(inY(first)), `${first}年。この年は${inY(first).length}件が登録されました`],
        ["いちばん新しい登録", withP(inY(last)), `${last}年に${inY(last).length}件が加わりました`],
        ["いちばん多くの国にまたがる", multi, `${multi.countries.length}か国で共有`],
        ["いちばん北", north, `北緯${north.lat.toFixed(1)}度、${north.countries.join("・")}`],
        ["いちばん南", south, `南緯${Math.abs(south.lat).toFixed(1)}度、${south.countries.join("・")}`],
        ["いちばん長い名前", long, `${long.name.length}文字`],
      ].map(([h, s, t]) => `<button class="rec" data-open="${s.id}">${photo(s, 250)}<span><span class="r1">${h}</span><span class="r2">${esc(s.name)}</span><span class="r3">${esc(t)}</span></span></button>`).join("") + `<p class="note" style="margin-top:14px">${basis}</p>`;
    },
  };
  el.innerHTML = `<div class="subnav scroll-row">${NAV.map(([k, l]) => `<button class="chip ${statsSection === k ? "on" : ""}" data-stat="${k}">${l}</button>`).join("")}</div>${SEC[statsSection]()}`;
  if (statsSection === "trivia") bindTrivia();
}
function bindTrivia() {
  const car = document.getElementById("tcar"), cnt = document.getElementById("tcCnt"), N = TRIVIA.length;
  let cur = 0;
  const w = () => car.firstElementChild.offsetWidth + 12;
  const go = (i) => car.scrollTo({ left: Math.max(0, Math.min(N - 1, i)) * w(), behavior: "smooth" });
  car.addEventListener("scroll", () => { cur = Math.min(N - 1, Math.round(car.scrollLeft / w())); cnt.textContent = `${cur + 1} / ${N}`; }, { passive: true });
  document.getElementById("tcPrev").onclick = () => go(cur - 1);
  document.getElementById("tcNext").onclick = () => go(cur + 1);
  document.getElementById("tcRnd").onclick = () => go((cur + 1 + Math.floor(Math.random() * (N - 1))) % N);
}

function clearFilters() {
  Object.assign(state, { q: "", danger: false, collected: false, unread: false, wish: false, region: "", country: "", sort: "name" });
  state.types.clear();
  document.getElementById("q").value = "";
  document.querySelectorAll("#typeFilters .chip").forEach((c) => c.classList.remove("on"));
  for (const id of ["regionSelect", "countrySelect"]) document.getElementById(id).value = "";
  document.getElementById("sortSelect").value = "name";
}
function gotoCountry(c) {
  clearFilters();
  state.country = c;
  document.getElementById("countrySelect").value = c;
  applyFilters();
  navTab("search");
}

// data/trivia.json が読めない時の予備
const TRIVIA_FALLBACK = [
  { h: "世界遺産のはじまり", t: "世界遺産条約は1972年に採択。1978年に最初の12件が登録されました。" },
  { h: "日本の最初", t: "日本初の登録は1993年。法隆寺地域の仏教建造物・姫路城（文化）と、屋久島・白神山地（自然）の4件です。" },
  { h: "3つの分類", t: "文化遺産・自然遺産、その両方の価値を持つ複合遺産の3種類。登録基準(i)〜(vi)が文化、(vii)〜(x)が自然です。" },
  { h: "危機遺産とは", t: "紛争・開発・災害などで価値が脅かされ、緊急の保護が必要と判断された遺産。リストは毎年見直されます。" },
  { h: "優劣はない", t: "すべての世界遺産は『顕著な普遍的価値』を持つものとして対等。公式な人気順位は存在しません。" },
  { h: "登録までの道のり", t: "まず各国が暫定リストに記載し、推薦書を提出。ICOMOS（文化）やIUCN（自然）といった諮問機関の審査を経て、年1回の世界遺産委員会で決まります。" },
  { h: "登録が消えることも", t: "価値が失われたと判断されると登録抹消されることも。これまでにアラビアオリックスの保護区（オマーン）などの例があります。" },
  { h: "国境を越える遺産", t: "複数の国が共同で持つ世界遺産もあります。シュトルーヴェの測地弧はなんと10か国にまたがっています。" },
  { h: "複合遺産はレア", t: "文化と自然の両方の価値を持つ複合遺産は全体のわずか3%ほど。とても貴重な存在です。" },
  { h: "無形文化遺産は別モノ", t: "和食やお祭りなどの「無形文化遺産」は世界遺産とは別の制度。世界遺産は不動産（建物や自然）が対象です。" },
  { h: "委員会は年に1回", t: "世界遺産委員会は毎年1回開催され、新規登録・危機遺産・登録抹消などを審議します。開催地は毎年変わります。" },
  { h: "暫定リストという待合室", t: "世界遺産を目指す物件は、まず各国の暫定リストに載る必要があります。日本にも登録を待つ候補があります。" },
];
let TRIVIA = TRIVIA_FALLBACK;

// ===== UI バインド =====
const ACTIONS = {
  quiz: () => startQuiz(false),
  "quiz-more": () => startQuiz(true),
  "quiz-next": () => { qz.i++; renderQuiz(); },
  "quiz-close": closeQuiz,
  random: openRandom,
  calendar: () => { calOffset = 0; goSection("collection", "calendar"); },
  map: () => goSection("collection", "map"),
  search: () => navTab("search"),
};
function bindUI() {
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-open],[data-act],[data-opt],[data-cal],[data-coll],[data-stat],[data-view],[data-country],[data-tab]");
    if (!t || t.disabled) return;
    const d = t.dataset;
    if (d.open) openDetail(+d.open);
    else if (d.act) ACTIONS[d.act]();
    else if (d.opt) answerQuiz(+d.opt);
    else if (d.cal) { calOffset = Math.min(0, calOffset + +d.cal); renderCollection(); }
    else if (d.coll) { collSection = d.coll; renderCollection(); keepNav("#collectionContent"); }
    else if (d.stat) { statsSection = d.stat; renderStats(); keepNav("#statsContent"); }
    else if (d.view) { document.querySelectorAll("[data-view]").forEach((x) => x.classList.toggle("on", x === t)); bigMap.go(d.view); }
    else if (d.country) gotoCountry(d.country);
    else if (d.tab) navTab(d.tab);
  });
  const keepNav = (root) => { window.scrollTo(0, 0); document.querySelector(root + " .chip.on")?.scrollIntoView({ inline: "center", block: "nearest" }); };

  const q = document.getElementById("q");
  let timer;
  q.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { state.q = q.value; applyFilters(); }, 200); };
  document.querySelectorAll("#typeFilters .chip[data-type]").forEach((c) => {
    c.onclick = () => { const on = c.classList.toggle("on"); state.types[on ? "add" : "delete"](c.dataset.type); applyFilters(); };
  });
  const toggles = { dangerChip: "danger", collectedChip: "collected", unreadChip: "unread", wishChip: "wish" };
  const opposite = { collectedChip: "unreadChip", unreadChip: "collectedChip" }; // 「閲覧済み」と「まだ」は同時に選べない
  for (const [id, key] of Object.entries(toggles)) {
    document.getElementById(id).onclick = (e) => {
      state[key] = e.currentTarget.classList.toggle("on");
      const o = opposite[id];
      if (state[key] && o) { state[toggles[o]] = false; document.getElementById(o).classList.remove("on"); }
      applyFilters();
    };
  }
  document.getElementById("regionSelect").onchange = (e) => { state.region = e.target.value; applyFilters(); };
  document.getElementById("countrySelect").onchange = (e) => { state.country = e.target.value; applyFilters(); };
  document.getElementById("sortSelect").onchange = (e) => { state.sort = e.target.value; applyFilters(); };
  document.getElementById("resetBtn").onclick = () => { clearFilters(); applyFilters(); };

  document.getElementById("detailClose").onclick = closeDetail;
  document.getElementById("quizClose").onclick = closeQuiz;
  document.getElementById("detail").onclick = (e) => { if (e.target.id === "detail") closeDetail(); };
  document.getElementById("quiz").onclick = (e) => { if (e.target.id === "quiz") closeQuiz(); };
  document.getElementById("celebrate").onclick = hideCelebrate;
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!document.getElementById("detail").hidden) closeDetail(); else if (!document.getElementById("quiz").hidden) closeQuiz();
  });

  let rt;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (activeTab === "today") drawHomeMap(); if (activeTab === "collection" && collSection === "map") bigMap.draw(); }, 150); });
  // 開きっぱなしで日付が変わったら「きょう」を更新
  let day = dayKey();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || dayKey() === day) return;
    day = dayKey(); sealShown = false;
    if (activeTab === "today") renderToday();
  });
}
function renderTab(tab) {
  if (tab === "today") renderToday();
  if (tab === "stats") renderStats();
  if (tab === "collection") renderCollection();
  if (tab === "search" && (state.collected || state.unread || state.wish)) applyFilters();
}
function switchTab(tab) {
  hideCelebrate();
  activeTab = tab;
  document.querySelectorAll(".tabbtn").forEach((x) => { const on = x.dataset.tab === tab; x.classList.toggle("active", on); x.setAttribute("aria-current", on ? "page" : "false"); });
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.id === "tab-" + tab));
  renderTab(tab);
  window.scrollTo(0, 0);
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

// SW登録。新しい版が入ったら知らせる
if ("serviceWorker" in navigator) {
  const had = !!navigator.serviceWorker.controller;
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!had) return;
    const t = document.getElementById("toast");
    t.innerHTML = '<span>新しい版になりました</span><button>更新する</button>';
    t.hidden = false;
    t.querySelector("button").onclick = () => location.reload();
  });
}

init();
