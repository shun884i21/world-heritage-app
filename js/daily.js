"use strict";
// ===== 毎日の記録・今日の遺産・クイズ・カレンダー =====
// localStorage "wh_daily_v1": { days: { "2026-12-26": { site, read, quiz, more } }, quizOk, perfect, best }
//   site=その日の遺産ID / read=今日の遺産を読んだ / quiz=クイズの正解数 / more=もう1件読んだ / best=最長の連続日数

const DAILY_KEY = "wh_daily_v1";
let daily = (() => {
  try { return Object.assign({ days: {}, quizOk: 0, perfect: 0 }, JSON.parse(localStorage.getItem(DAILY_KEY))); }
  catch { return { days: {}, quizOk: 0, perfect: 0 }; }
})();
const saveDaily = () => {
  daily.best = Math.max(daily.best || 0, streak());
  localStorage.setItem(DAILY_KEY, JSON.stringify(daily));
};

const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const WD = ["日", "月", "火", "水", "木", "金", "土"];

// 日付から決まる乱数（同じ日は何度開いても同じ結果）
function rng(seedStr) {
  let h = 2166136261;
  for (const c of seedStr) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pickOne = (arr, r) => arr[Math.floor(r() * arr.length)];
function shuffle(arr, r) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const hasJa = (s) => /[぀-ヿ一-鿿]/.test(s.name);
const inRegion = (...rs) => (s) => s.countries.some((c) => rs.includes(regionOf(c)));

// 曜日ごとのテーマ
const THEMES = [
  { name: "日本", test: (s) => s.countries.includes("日本") },
  { name: "アジア", test: (s) => inRegion("アジア")(s) && !s.countries.includes("日本") },
  { name: "ヨーロッパ", test: inRegion("ヨーロッパ") },
  { name: "自然遺産", test: (s) => s.type === "natural" },
  { name: "アフリカと中東", test: inRegion("アフリカ", "中東") },
  { name: "南北アメリカ", test: inRegion("北米・中米", "南米") },
  { name: "オセアニアと複合遺産", test: (s) => s.type === "mixed" || inRegion("オセアニア")(s) },
];

// 今日の遺産。まだ読んでいないものを優先し、その日は固定
function todaySite() {
  const key = dayKey(), log = daily.days[key];
  if (log && log.site) { const s = siteById(log.site); if (s) return s; }
  const th = THEMES[new Date().getDay()];
  const base = SITES.filter((s) => s.image && hasJa(s) && th.test(s));
  const fresh = base.filter((s) => !isDone(s.id));
  const s = pickOne(fresh.length ? fresh : base, rng("site" + key));
  (daily.days[key] ??= {}).site = s.id;
  saveDaily();
  return s;
}
const todayLog = () => (daily.days[dayKey()] ??= {});
const isActive = (l) => !!(l && (l.read || l.more || l.quiz != null));
const isFull = (l) => !!(l && l.read && l.more && l.quiz != null);

// 連続記録。1日だけの休みでは途切れない
function streak() {
  let n = 0, miss = 0, d = new Date();
  if (!isActive(daily.days[dayKey(d)])) d = addDays(d, -1); // 今日はまだこれから
  for (let i = 0; i < 4000; i++, d = addDays(d, -1)) {
    if (isActive(daily.days[dayKey(d)])) { n++; miss = 0; }
    else if (++miss > 1) break;
  }
  return n;
}
const readToday = () => { const k = dayKey(); return SITES.filter((s) => isDone(s.id) && dayKey(new Date(collection.done[s.id])) === k).length; };
const activeDays = () => Object.values(daily.days).filter(isActive).length;

// 遺産を「閲覧済み」にした時に呼ばれる
function logRead(id) {
  const t = todaySite(), log = todayLog();
  if (id === t.id) log.read = 1; else log.more = 1;
  saveDaily();
}

// ===== きょうタブ =====
let sealShown = false; // 済の印を押すアニメーションは、そろった直後の1回だけ
function renderToday() {
  const now = new Date(), th = THEMES[now.getDay()], next = THEMES[(now.getDay() + 1) % 7];
  const s = todaySite(), log = todayLog();
  if (!log.read && isDone(s.id)) { log.read = 1; saveDaily(); }
  const st = streak(), full = isFull(log), fresh = full && !sealShown;
  const left = 3 - [log.read, log.quiz != null, log.more].filter(Boolean).length;
  const trivia = TRIVIA[Math.floor(rng("trivia" + dayKey())() * TRIVIA.length)];

  const task = (ok, attr, t1, t2) => `<button class="task ${ok ? "ok" : ""}" ${attr}>
      <span class="lamp" aria-hidden="true"></span>
      <span class="tt"><span class="t1">${t1}</span><span class="t2">${t2}</span></span>
      <svg class="ic"><use href="#i-right" /></svg></button>`;

  const week = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDays(now, -i), l = daily.days[dayKey(d)], ws = isActive(l) && l.site ? siteById(l.site) : null;
    week.push(`<div class="wd ${i ? "" : "now"}">${ws ? photo(ws, 120) : '<span class="none"></span>'}${i ? WD[d.getDay()] : "今日"}</div>`);
  }

  document.getElementById("tab-today").innerHTML = `
    <button class="hero" data-open="${s.id}">
      ${photo(s, 960, true)}
      <span class="hero-top"><span>世界遺産ずかん</span>${st ? `<span>連続 ${st}日</span>` : ""}</span>
      <span class="hero-text">
        <span class="hero-date" style="display:block">${now.getMonth() + 1}月${now.getDate()}日 ${WD[now.getDay()]}曜、${th.name}の日</span>
        <span class="hero-name ${s.name.length > 16 ? "long" : ""}" style="display:block">${esc(s.name)}</span>
        <span class="hero-sub" style="display:block">${esc(s.countries.join("・"))}${s.year ? `　${s.year}年登録` : ""}</span>
        <span class="hero-cta">${log.read ? "もう一度読む" : "今日の遺産を読む"}</span>
      </span>
    </button>
    <div class="today-body">
      <h2 class="h-sec">${full ? "今日の3つ、完了" : left === 3 ? "今日の3つ" : `今日の3つ、あと${left}つ`}</h2>
      <div class="tasks">
        ${task(log.read, `data-open="${s.id}"`, "今日の遺産を読む", log.read ? "読みました" : "解説の下の「閲覧済みにする」で完了")}
        ${task(log.quiz != null, 'data-act="quiz"', "クイズに3問こたえる", log.quiz != null ? `3問中 ${log.quiz}問 正解` : "写真と国名から出題")}
        ${task(log.more, 'data-act="random"', "もう1件、別の遺産を読む", log.more ? `今日は ${readToday()}件 読みました` : "おまかせで1件ひらきます")}
      </div>
      ${full ? `<div class="all-done"><span class="seal ${fresh ? "new" : ""}">済</span><p><b>今日のぶんは終わりです</b>明日は「${next.name}」の日。</p></div>` : ""}

      <h2 class="h-sec">この7日間</h2>
      <div class="week">${week.join("")}</div>
      <div class="week-foot"><span>連続 <b>${st}</b>日　のべ <b>${activeDays()}</b>日</span><button class="text-btn" data-act="calendar">カレンダーを見る</button></div>

      <button class="night" data-act="map">
        <span class="night-num">${doneTotal()}<small>/ ${SITES.length} の灯り</small></span>
        <span class="night-cap" style="display:block">読んだ遺産の場所に灯りがともります</span>
        <canvas id="homeMap" aria-label="読んだ遺産の世界地図"></canvas>
      </button>

      <h2 class="h-sec">もうすぐ届く目標</h2>
      ${goals().map((g) => `<div class="goal">
          <div class="goal-h"><div>${esc(g.title)}</div><span>あと<b>${g.need - g.now}</b>${g.unit}</span></div>
          <div class="track"><i style="width:${(g.now / g.need * 100).toFixed(1)}%"></i></div>
          <div class="trio">${g.pool.map((x) => mini(x)).join("")}</div>
        </div>`).join("")}

      <h2 class="h-sec">今日のうんちく</h2>
      <div class="fact"><h3>${trivia.h}</h3><p>${trivia.t}</p></div>
    </div>`;
  if (full) sealShown = true;
  drawHomeMap();
}
function drawHomeMap() {
  drawMap(document.getElementById("homeMap"), { view: viewBox("世界"), lit: (s) => isDone(s.id) });
}

// もうすぐ届く目標（国の制覇・次の称号・いちばん近い実績）。それぞれ「次に読む候補」を3件つける
function goals() {
  const r = rng("goal" + dayKey()), used = new Set(), out = [];
  const three = (arr) => {
    const a = shuffle(arr.filter((s) => !isDone(s.id) && !used.has(s.id)), r).sort((x, y) => (y.image && hasJa(y) ? 1 : 0) - (x.image && hasJa(x) ? 1 : 0)).slice(0, 3);
    a.forEach((s) => used.add(s.id));
    return a;
  };
  const by = countryProgress();
  const near = by.filter((c) => c.total >= 2 && c.done > 0 && c.done < c.total).sort((a, b) => (a.total - a.done) - (b.total - b.done) || b.total - a.total)[0]
    || by.find((c) => c.name === "日本" && c.done < c.total);
  if (near) out.push({ title: `${near.name}の世界遺産を制覇`, now: near.done, need: near.total, unit: "件", pool: three(SITES.filter((s) => s.countries.includes(near.name))) });
  const n = doneTotal(), { next } = currentRank(n);
  if (next) out.push({ title: `称号「${next.name}」`, now: n, need: next.need, unit: "件", pool: three(SITES) });
  const a = achievements().filter((x) => x.pool && x.now < x.need && !(near && x.country === near.name)).sort((x, y) => y.now / y.need - x.now / x.need)[0];
  if (a) out.push({ title: `実績「${a.name}」　${a.desc}`, now: a.now, need: a.need, unit: a.unit || "件", pool: three(SITES.filter(a.pool)) });
  return out.filter((g) => g.pool.length);
}

function openRandom() {
  const pool = SITES.filter((s) => s.image && !isDone(s.id) && s.id !== todaySite().id);
  const s = pickOne(pool.length ? pool : SITES, Math.random);
  openDetail(s.id);
}

// ===== クイズ =====
let qz = null; // { list, i, ok, daily, answered }
const quizable = () => SITES.filter((s) => s.image && hasJa(s) && s.countries.length === 1 && !s.name.includes(s.countries[0].slice(0, 3)));

function makeQuiz(r) {
  const all = quizable(), used = new Set();
  const take = (f = () => true) => { const s = pickOne(all.filter((x) => !used.has(x.id) && f(x)), r); used.add(s.id); return s; };
  // 1. 写真 → 国
  const a = take(), ac = a.countries[0];
  const countries = [...new Set(all.map((s) => s.countries[0]))].filter((c) => c !== ac);
  const same = shuffle(countries.filter((c) => regionOf(c) === regionOf(ac)), r).slice(0, 2);
  const rest = shuffle(countries.filter((c) => !same.includes(c)), r).slice(0, 3 - same.length);
  const q1 = { q: "この遺産があるのは、どの国？", site: a, opts: shuffle([ac, ...same, ...rest], r).map((c) => ({ label: c, ok: c === ac })), ans: `「${a.name}」は${ac}の世界遺産です。` };
  // 2. 国 → 写真
  const b = take((s) => s.countries[0] !== ac), bc = b.countries[0];
  const others = [take((s) => s.countries[0] !== bc), take((s) => s.countries[0] !== bc), take((s) => s.countries[0] !== bc)];
  const q2 = { q: `${bc}の世界遺産は、どれ？`, site: b, photos: true, opts: shuffle([b, ...others], r).map((s) => ({ s, ok: s === b })), ans: `${bc}にあるのは「${b.name}」です。` };
  // 3. 登録の早さ
  const c = take((s) => s.year), d = take((s) => s.year && Math.abs(s.year - c.year) >= 6);
  const old = c.year < d.year ? c : d, neu = old === c ? d : c;
  const q3 = { q: "先に世界遺産になったのは、どっち？", site: old, photos: true, opts: shuffle([c, d], r).map((s) => ({ s, ok: s === old })), ans: `「${old.name}」は${old.year}年、「${neu.name}」は${neu.year}年の登録です。` };
  return [q1, q2, q3];
}
function startQuiz(extra) {
  const isDaily = !extra && todayLog().quiz == null;
  qz = { list: makeQuiz(isDaily ? rng("quiz" + dayKey()) : Math.random), i: 0, ok: 0, daily: isDaily, answered: false };
  showQuiz();
  renderQuiz();
}
function renderQuiz() {
  const body = document.getElementById("quizBody");
  body.parentElement.scrollTop = 0;
  if (qz.i >= qz.list.length) {
    const msg = ["次はきっと当たります", "1問せいかい", "あと1問で満点", "全問せいかい"][qz.ok];
    body.innerHTML = `<div class="qz"><div class="qz-end">
        ${qz.ok === 3 ? '<span class="seal new">満</span>' : ""}
        <p class="big">3問中 ${qz.ok}問</p><p>${msg}</p>
        <button class="btn" data-act="quiz-more">もう3問あそぶ</button>
        <button class="btn quiet" data-act="quiz-close">おわる</button></div></div>`;
    return;
  }
  const q = qz.list[qz.i];
  qz.answered = false;
  body.innerHTML = `<div class="qz">
      <p class="qz-step">${qz.daily ? "今日のクイズ" : "れんしゅう"}　${qz.i + 1} / 3</p>
      <h2 class="qz-q">${esc(q.q)}</h2>
      ${q.photos ? "" : `${photo(q.site, 960).replace('class="ph"', 'class="ph qz-photo"')}<p class="qz-cap">${esc(q.site.name)}</p>`}
      <div class="qz-opts ${q.photos ? "photos" : ""}">
        ${q.opts.map((o, i) => q.photos
          ? `<button class="opt photo" data-opt="${i}">${photo(o.s, 500)}<span class="on-cap">${esc(o.s.name)}</span></button>`
          : `<button class="opt" data-opt="${i}">${esc(o.label)}</button>`).join("")}
      </div>
      <div class="qz-ans" id="qzAns" hidden></div></div>`;
}
function answerQuiz(i) {
  if (!qz || qz.answered) return;
  qz.answered = true;
  const q = qz.list[qz.i], ok = q.opts[i].ok;
  if (ok) { qz.ok++; daily.quizOk++; }
  document.querySelectorAll("#quizBody .opt").forEach((el, k) => {
    el.classList.add(q.opts[k].ok ? "right" : k === i ? "wrong" : "dim");
    el.disabled = true;
  });
  if (qz.i === 2) {
    if (qz.ok === 3) daily.perfect++;
    if (qz.daily) todayLog().quiz = qz.ok;
  }
  saveDaily();
  dirty = true;
  const el = document.getElementById("qzAns");
  el.hidden = false;
  el.innerHTML = `<p class="verdict ${ok ? "ok" : "ng"}">${ok ? "せいかい" : "ざんねん"}</p><p>${esc(q.ans)}</p>
    <div class="qz-next"><button class="btn quiet" data-open="${q.site.id}">解説を読む</button>
    <button class="btn" data-act="quiz-next">${qz.i === 2 ? "結果を見る" : "次の問題"}</button></div>`;
  el.scrollIntoView({ block: "end", behavior: "smooth" });
}

// ===== カレンダー =====
let calOffset = 0; // 0=今月, -1=先月…
function calendarHTML() {
  const now = new Date(), m = new Date(now.getFullYear(), now.getMonth() + calOffset, 1);
  const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(), today = dayKey();
  const cells = WD.map((w) => `<div class="dow">${w}</div>`);
  for (let i = 0; i < m.getDay(); i++) cells.push("<div></div>");
  let act = 0, full = 0;
  for (let d = 1; d <= days; d++) {
    const key = dayKey(new Date(m.getFullYear(), m.getMonth(), d)), l = daily.days[key], on = isActive(l);
    const s = on && l.site ? siteById(l.site) : null;
    if (on) act++;
    if (isFull(l)) full++;
    const cls = `day ${key > today ? "future" : ""} ${key === today ? "now" : ""} ${s ? "has" : ""}`;
    cells.push(s
      ? `<button class="${cls}" data-open="${s.id}" aria-label="${d}日 ${esc(s.name)}">${photo(s, 120)}<span class="dn">${d}</span>${isFull(l) ? '<span class="full">済</span>' : ""}</button>`
      : `<div class="${cls}"><span class="dn">${d}</span></div>`);
  }
  return `
    <div class="cal-head">
      <button class="round-btn" data-cal="-1" aria-label="前の月"><svg class="ic"><use href="#i-left" /></svg></button>
      <h2>${m.getFullYear()}年 ${m.getMonth() + 1}月</h2>
      <button class="round-btn" data-cal="1" aria-label="次の月" ${calOffset >= 0 ? 'disabled style="opacity:.35"' : ""}><svg class="ic"><use href="#i-right" /></svg></button>
    </div>
    <div class="cal">${cells.join("")}</div>
    <div class="figs" style="grid-template-columns:repeat(3,1fr)">
      <div class="fig"><div class="n">${streak()}<small>日</small></div><div class="l">いまの連続</div></div>
      <div class="fig"><div class="n">${act}<small>日</small></div><div class="l">この月の記録</div></div>
      <div class="fig"><div class="n">${full}<small>日</small></div><div class="l">3つとも完了</div></div>
    </div>
    <p class="note" style="margin-top:12px">写真はその日の遺産です。1日だけの休みなら、連続記録は途切れません。</p>`;
}
