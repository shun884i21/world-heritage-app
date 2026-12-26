// Wikidataの生データを名寄せ・整形して sites.json を生成する
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const dataDir = path.resolve(import.meta.dirname, "..", "data");
const raw = JSON.parse(fs.readFileSync(path.join(dataDir, "wikidata_raw.json"), "utf8"));
const rows = raw.results.bindings;

// 現役の危機遺産リスト（UNESCO参照番号）。実在IDとの突合でノイズは自動除外される
const dangerRefs = new Set(JSON.parse(fs.readFileSync(path.join(dataDir, "danger_refs.json"), "utf8")));

// 写真の差し替え（id → Commonsのファイル名）。Wikidataに写真が無い・地図や紋章だった・元ファイルが消えたもの
const imageOverride = JSON.parse(fs.readFileSync(path.join(dataDir, "image_override.json"), "utf8"));
// 写真の実ファイル名と横幅（id → [ファイル名, 幅]）。Commons API で確認した値。無いIDは写真なし扱い
const imageMeta = JSON.parse(fs.readFileSync(path.join(dataDir, "image_meta.json"), "utf8"));
// サムネイルを直接指すための情報 [ファイル名, 幅, MD5の先頭2桁]（Commonsの保存先は MD5 で決まる）
function photoInfo(id) {
  if (!imageMeta[id]) return null;
  const f = imageMeta[id][0].replace(/ /g, "_");
  return [f, imageMeta[id][1], crypto.createHash("md5").update(f).digest("hex").slice(0, 2)];
}
const filePath = (f) => "http://commons.wikimedia.org/wiki/Special:FilePath/" + encodeURIComponent(f);

const v = (b, k) => (b[k] && b[k].value) || "";

// ローマ数字(i..x) → 数値
const roman = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };
function deriveType(critStr) {
  const nums = [...critStr.matchAll(/\(([ivx]+)\)/g)].map((m) => roman[m[1]] || 0);
  const cultural = nums.some((n) => n >= 1 && n <= 6);
  const natural = nums.some((n) => n >= 7 && n <= 10);
  if (cultural && natural) return "mixed";
  if (natural) return "natural";
  if (cultural) return "cultural";
  return "unknown";
}

// 歴史上の国家（P17に混入する。現代国フィルタから除外）
const HISTORICAL = new Set([
  "ローマ帝国","東ローマ帝国","オスマン帝国","ロシア帝国","ソビエト連邦","共和政ローマ",
  "アケメネス朝","セレウコス朝","プトレマイオス王国","ペルガモン王国","大セルジューク朝",
  "清","中華民国","フランス第三共和政","ポルトガル海上帝国","マフラ首長国","南イエメン","チベット",
]);
function cleanCountries(list) {
  const modern = list.filter((c) => !HISTORICAL.has(c));
  return modern.length ? modern : list; // 全部歴史国なら元のまま残す
}

// "Point(lon lat)" → {lat, lon}
function parseCoord(s) {
  const m = s.match(/Point\(([-\d.]+)\s+([-\d.]+)\)/);
  return m ? { lon: parseFloat(m[1]), lat: parseFloat(m[2]) } : null;
}

// 日本語名がWikidataに無い著名サイトの表示名上書き（id → 日本語名）
const NAME_OVERRIDE = {
  438: "万里の長城",
  1: "ガラパゴス諸島",
  86: "メンフィスとその墓地遺跡（ギザのピラミッド地帯）",
  83: "ヴェルサイユ宮殿と庭園",
  162: "アミアン大聖堂",
  29: "クラクフ歴史地区",
  80: "モン・サン＝ミシェルとその湾",
  95: "ドゥブロヴニクの旧市街",
  97: "スプリトの史跡群とディオクレティアヌス宮殿",
  64: "ティカル国立公園",
  728: "エディンバラの旧市街と新市街",
  383: "セビリアの大聖堂・アルカサル・インディアス古文書館",
  541: "ヴィリニュス旧市街",
  1504: "ステチュツィ中世墓碑群",
  1728: "ムーンス・クリント",
};

// Wikidataの登録年が明らかに誤っているサイトの上書き（id → 正しい登録年）
const YEAR_OVERRIDE = {
  156: 1981, // セレンゲティ国立公園（Wikidata値1960は国立公園指定年）
};

// Wikidataの行そのものがUNESCOの登録内容とずれているサイトの上書き（2026-12-26 の全件点検で判明）
// ・1035 は 1747 と同じ公園が二重に入っていた（本来はセラード保護地域）
// ・1100 と 1194 は、構成資産の1つ（森・寺院）の名前になっていた
const SITE_OVERRIDE = {
  1035: {
    name: "セラード保護地域：ヴェアデイロス平原国立公園とエマス国立公園",
    name_en: "Cerrado Protected Areas: Chapada dos Veadeiros and Emas National Parks",
    type: "natural", criteria: "(x),(ix)", year: 2001, lat: -14.00569444, lon: -47.68461111,
    en_wiki: "https://en.wikipedia.org/wiki/Chapada_dos_Veadeiros_National_Park", qid: null,
  },
  1100: {
    name: "リオデジャネイロ：山と海との間のカリオカの景観群",
    name_en: "Rio de Janeiro: Carioca Landscapes between the Mountain and the Sea",
    type: "cultural", criteria: "(vi),(v)", year: 2012,
  },
  1194: {
    name: "バリ州の文化的景観：トリ・ヒタ・カラナの哲学を表現したスバック・システム",
    name_en: "Cultural Landscape of Bali Province: the Subak System as a Manifestation of the Tri Hita Karana Philosophy",
    ja_wiki: "https://ja.wikipedia.org/wiki/" + encodeURIComponent("バリ州の文化的景観"),
  },
  1747: { name: "ペルアス川渓谷" },
};

// id ごとに最良の1アイテムを選ぶ
const byId = new Map();
for (const b of rows) {
  const id = v(b, "id");
  if (!id) continue;
  const item = {
    qid: v(b, "item").split("/").pop(),
    name_ja: v(b, "name_ja"),
    name_en: v(b, "name_en"),
    year: v(b, "year"),
    image: v(b, "image"),
    coord: v(b, "coord"),
    ja_wiki: v(b, "ja_wiki"),
    en_wiki: v(b, "en_wiki"),
    criteria: v(b, "criteria"),
    countries: v(b, "countries"),
    danger: v(b, "danger") === "1",
  };
  const score =
    (item.criteria ? 8 : 0) +
    (item.year ? 4 : 0) +
    (item.name_ja ? 2 : 0) +
    (item.image ? 1 : 0) +
    (item.ja_wiki ? 1 : 0);
  const cur = byId.get(id);
  if (!cur || score > cur._score) byId.set(id, { ...item, _score: score });
}

const sites = [];
for (const [id, it] of byId) {
  const coord = parseCoord(it.coord);
  sites.push({
    id: parseInt(id, 10),
    name: NAME_OVERRIDE[id] || it.name_ja || it.name_en || `世界遺産 No.${id}`,
    name_en: it.name_en,
    type: deriveType(it.criteria),
    criteria: it.criteria,
    year: YEAR_OVERRIDE[id] || (it.year ? parseInt(it.year, 10) : null),
    countries: cleanCountries(it.countries ? it.countries.split("|") : []),
    danger: dangerRefs.has(parseInt(id, 10)),
    lat: coord ? coord.lat : null,
    lon: coord ? coord.lon : null,
    image: imageOverride[id] ? filePath(imageOverride[id]) : it.image || null,
    ph: photoInfo(id),
    ja_wiki: it.ja_wiki || null,
    en_wiki: it.en_wiki || null,
    qid: it.qid,
    ...SITE_OVERRIDE[id],
  });
}
sites.sort((a, b) => a.id - b.id);

fs.writeFileSync(path.join(dataDir, "sites.json"), JSON.stringify(sites));

// 統計サマリ
const stat = (f) => sites.filter(f).length;
const byType = { cultural: stat((s) => s.type === "cultural"), natural: stat((s) => s.type === "natural"), mixed: stat((s) => s.type === "mixed"), unknown: stat((s) => s.type === "unknown") };
const countryCount = {};
for (const s of sites) for (const c of s.countries) countryCount[c] = (countryCount[c] || 0) + 1;
const topCountries = Object.entries(countryCount).sort((a, b) => b[1] - a[1]).slice(0, 10);

console.log("総物件数:", sites.length);
console.log("分類:", byType);
console.log("危機遺産:", stat((s) => s.danger));
console.log("写真あり:", stat((s) => s.ph));
console.log("日本語名あり:", stat((s) => s.name && /[぀-ヿ一-鿿]/.test(s.name)));
console.log("日本語Wikipediaあり:", stat((s) => s.ja_wiki));
console.log("座標あり:", stat((s) => s.lat !== null));
console.log("登録年あり:", stat((s) => s.year !== null));
console.log("国別TOP10:", topCountries.map(([c, n]) => `${c}:${n}`).join(", "));
console.log("type=unknownの例:", sites.filter((s) => s.type === "unknown").slice(0, 5).map((s) => `${s.id}/${s.name}`).join(", "));
