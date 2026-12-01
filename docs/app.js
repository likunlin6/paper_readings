"use strict";
const $app = document.getElementById("app");
const KEY = "paper-readings-done-v1";
let PAPERS = {}, SCHED = {}, FIGURES = {};

function done() {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; }
  catch { return {}; }
}
function setDone(id, v) { const d = done(); if (v) d[id] = today(); else delete d[id]; localStorage.setItem(KEY, JSON.stringify(d)); }
function today() {
  const parts = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", dateStyle: "short" });
  return parts.format(new Date());
}
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Minimal formatter: paragraphs, "- " lists, **bold**. Math ($...$) is left for KaTeX.
function fmt(text) {
  const lines = esc(text).split(/\n/);
  let html = "", inList = false;
  for (const raw of lines) {
    const l = raw.trim();
    const li = l.match(/^[-•]\s+(.*)/);
    if (li) { if (!inList) { html += "<ul>"; inList = true; } html += `<li>${li[1]}</li>`; continue; }
    if (inList) { html += "</ul>"; inList = false; }
    if (l) html += `<p>${l}</p>`;
  }
  if (inList) html += "</ul>";
  return html.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
}

function math() {
  if (window.renderMathInElement) renderMathInElement($app, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], throwOnError: false });
}

function item(p, showDay) {
  const d = done()[p.id];
  return `<div class="card row ${d ? "done" : ""}">
    <input type="checkbox" data-id="${p.id}" ${d ? "checked" : ""} aria-label="标记已读">
    <div class="grow">
      <a class="title" href="#/paper/${p.id}">${esc(p.title)}</a>
      <div class="meta">${p.priority === 1 ? '<span class="tag p1">必读</span>' : p.priority === 2 ? '<span class="tag">重要</span>' : '<span class="tag">背景</span>'}${esc(p.venue)}${showDay ? " · 计划 " + p.day.slice(5) : ""}</div>
      ${p.tldr ? `<div class="meta">${esc(p.tldr)}</div>` : ""}
    </div></div>`;
}

function progress(t) {
  const s = SCHED[t], ids = Object.values(s.plan).flat(), d = done();
  const n = ids.filter(i => d[i]).length, left = daysBetween(today(), s.deadline);
  return `<div class="meta">${s.deadline_label} ${s.deadline}（${left > 0 ? "还剩 " + left + " 天" : left === 0 ? "今天" : "已过"}） · 已读 ${n}/${ids.length}</div>
    <div class="meta">会议 ${s.conference_start} 至 ${s.conference_end} · ${s.location} · <a href="${s.source}" target="_blank" rel="noopener">官方日期</a></div>
    <div class="bar"><div style="width:${ids.length ? 100 * n / ids.length : 0}%"></div></div>`;
}

function viewToday(day) {
  const now = today();
  const t = /^\d{4}-\d{2}-\d{2}$/.test(day || "") ? day : now;
  const d = done();
  let h = `<h1>${t === now ? "今天读什么" : "当日阅读"}</h1>
    <div class="date-picker"><label for="reading-date">阅读日期（北京时间）</label>
    <input id="reading-date" type="date" value="${t}"> <a href="#/">回到今天</a></div>`;
  for (const k of Object.keys(SCHED)) {
    const s = SCHED[k];
    const todays = (s.plan[t] || []).map(i => PAPERS[i]);
    const review = PAPERS[s.review[t]];
    const overdue = Object.entries(s.plan).filter(([day]) => day < t).flatMap(([, ids]) => ids).filter(i => !d[i]).map(i => PAPERS[i]);
    h += `<h2><a href="#/plan/${k}">${esc(s.name)}</a></h2><div data-progress="${k}">${progress(k)}</div>`;
    if (t > s.conference_end) h += `<p class="muted">会议已结束，可继续查阅论文与补读。</p>`;
    else if (review) h += `<p class="phase">投稿后复习</p>${item(review)}`;
    else h += todays.length ? todays.map(p => item(p)).join("") : `<p class="muted">今天没有安排。</p>`;
    if (overdue.length) h += `<details${t >= s.deadline && t <= s.conference_end ? " open" : ""}><summary>待补读 ${overdue.length} 篇</summary>${overdue.map(p => item(p, true)).join("")}</details>`;
  }
  return h;
}

function viewPlan(k) {
  const s = SCHED[k]; if (!s) return "<p>未找到。</p>";
  const t = today();
  let h = `<h1>${esc(s.name)}</h1><p class="muted">${esc(s.theme)}</p><div data-progress="${k}">${progress(k)}</div>
    ${s.abstract_deadline ? `<p class="meta">摘要投稿截止（AoE） ${s.abstract_deadline}</p>` : ""}
    <p>投稿前首读 · 投稿日开始每日复习至 ${s.conference_end}</p>
    <p><a href="#/day/${s.deadline}">查看第一天复习</a> · <a href="#/day/${s.conference_end}">查看会议最后一天</a></p>
    <h2>首读清单</h2>`;
  for (const [day, ids] of Object.entries(s.plan)) {
    h += `<div class="day ${day === t ? "today" : ""}" id="d${day}">${day}${day === t ? "（今天）" : ""}</div>` + ids.map(i => item(PAPERS[i])).join("");
  }
  return h;
}

const SECTIONS = [["motivation", "动机"], ["method", "方法"], ["implementation", "实现"], ["results", "实验结果"], ["future", "局限与未来展望"]];
function figureSection(p, kind) {
  const figures = FIGURES[p.id]?.[kind] || [];
  if (!figures.length) return '<p class="meta">尚未自动定位对应图，可通过 PDF 查看原文。</p>';
  return figures.map(f => `<figure class="paper-figure">
    <a href="${esc(f.src)}" target="_blank" rel="noopener"><img src="${esc(f.src)}" loading="lazy" alt="${esc(f.caption)}"></a>
    <figcaption>${esc(f.caption)}<br><a href="${esc(p.pdf)}#page=${f.page}" target="_blank" rel="noopener">论文原文第 ${f.page} 页</a> · 点击图片放大</figcaption>
  </figure>`).join('');
}
function viewPaper(id) {
  const p = PAPERS[id]; if (!p) return "<p>未找到。</p>";
  const d = done()[id];
  let h = `<p class="meta"><a href="#/plan/${p.topic}">${esc(SCHED[p.topic].name)}</a> · 计划 ${p.day}</p>
    <h1>${esc(p.title)}</h1>
    <div class="meta">${esc(p.authors)}</div>
    <div class="meta">出处：<b>${esc(p.venue)}</b>${p.priority === 1 ? ' <span class="tag p1">必读</span>' : ""}</div>
    <div class="btns">${p.pdf ? `<a href="${esc(p.pdf)}" target="_blank" rel="noopener">PDF</a>` : ""}${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">论文页面</a>` : ""}
    <a href="https://scholar.google.com/scholar?q=${encodeURIComponent(p.title)}" target="_blank" rel="noopener">Google Scholar</a>
    <button data-toggle="${id}">${d ? "✓ 已读（点击撤销）" : "标记已读"}</button></div>`;
  if (p.tldr) h += `<div class="card"><b>一句话：</b>${esc(p.tldr)}</div>`;
  if (p.abstract) h += `<h2>原文摘要</h2><div class="field abstract" lang="en">${fmt(p.abstract)}</div>`;
  if (p.abstract_zh) h += `<h2>中文摘要</h2><p class="meta">${esc(p.translation_source)}</p><div class="field abstract abstract-zh" lang="zh-CN">${fmt(p.abstract_zh)}</div>`;
  h += `<h2>解读</h2>`;
  h += '<p class="meta">图表裁自论文原文，图注附于下方。分类由图注关键词辅助匹配。</p>';
  for (const [k, name] of SECTIONS) {
    if (p[k] || ['motivation', 'method', 'results'].includes(k)) {
      h += `<h3>${name}</h3>${p[k] ? `<div class="field">${fmt(p[k])}</div>` : ''}`;
      if (k === 'method' && p.formula_notes) h += `<section class="formula-notes" aria-labelledby="formula-heading"><h4 id="formula-heading">公式与符号解读</h4><div class="field">${fmt(p.formula_notes)}</div></section>`;
      if (['motivation', 'method', 'results'].includes(k)) h += figureSection(p, k);
    }
  }
  if (FIGURES[p.id]?.other?.length) h += `<details><summary>更多原文图表</summary>${figureSection(p, 'other')}</details>`;
  if (!p.motivation) h += `<p class="muted">解读尚未生成。</p>`;
  return h;
}

function hits(q) {
  q = q.trim().toLowerCase();
  return q ? Object.values(PAPERS).filter(p => [p.title, p.venue, p.authors, p.tldr, p.abstract, p.abstract_zh].join(" ").toLowerCase().includes(q)).map(p => item(p, true)).join("") : "";
}
function viewSearch(q) {
  try { q = decodeURIComponent(q || ""); } catch { q = ""; }
  return `<h1>搜索</h1><input type="search" id="q" placeholder="标题、作者、会议、关键词" value="${esc(q)}"><div id="hits">${hits(q)}</div>`;
}

function route() {
  const [, view, arg] = location.hash.split("/");
  $app.innerHTML = view === "plan" ? viewPlan(arg) : view === "paper" ? viewPaper(arg) : view === "search" ? viewSearch(arg) : viewToday(view === "day" ? arg : "");
  if (view === "plan") { const el = document.getElementById("d" + today()); if (el) el.scrollIntoView(); } else scrollTo(0, 0);
  const q = document.getElementById("q");
  if (q) {
    q.focus();
    q.oninput = () => { history.replaceState(null, "", "#/search/" + encodeURIComponent(q.value)); document.getElementById("hits").innerHTML = hits(q.value); };
  }
  math();
}

$app.addEventListener("change", e => {
  if (e.target.id === "reading-date" && e.target.value) location.hash = "#/day/" + e.target.value;
  if (e.target.dataset.id) {
    setDone(e.target.dataset.id, e.target.checked);
    for (const input of $app.querySelectorAll(`[data-id="${e.target.dataset.id}"]`)) {
      input.checked = e.target.checked;
      input.closest(".card").classList.toggle("done", input.checked);
    }
    for (const key of Object.keys(SCHED)) {
      const target = document.querySelector(`[data-progress="${key}"]`);
      if (target) target.innerHTML = progress(key);
    }
  }
});
$app.addEventListener("click", e => { const id = e.target.dataset.toggle; if (id) { setDone(id, !done()[id]); route(); } });
addEventListener("hashchange", route);

const exportButton = document.getElementById("export-progress");
const importInput = document.getElementById("import-progress");
const progressMessage = document.getElementById("progress-message");
exportButton.onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(done(), null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `paper-readings-${today()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
importInput.onchange = async () => {
  if (!importInput.files.length) return;
  try {
    const file = importInput.files[0];
    if (file.size > 128 * 1024) throw new Error("文件过大");
    const incoming = JSON.parse(await file.text());
    if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) throw new Error("请选择本站导出的 JSON 文件");
    const entries = Object.entries(incoming);
    if (entries.some(([id, day]) => !/^[AI]\d{3,}$/.test(id) || typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day))) {
      throw new Error("阅读进度格式不正确");
    }
    const d = done();
    for (const [id, day] of entries) if (Object.hasOwn(PAPERS, id) && (!d[id] || day > d[id])) d[id] = day;
    localStorage.setItem(KEY, JSON.stringify(d));
    progressMessage.textContent = "阅读进度已合并";
    route();
  } catch (err) {
    progressMessage.textContent = "导入失败：" + err.message;
  } finally {
    importInput.value = "";
  }
};

Promise.all([fetch("data/papers.json").then(r => r.json()), fetch("data/schedule.json").then(r => r.json()), fetch("data/figures.json").then(r => { if (!r.ok) throw Error('图表数据加载失败'); return r.json(); }), fetch("data/abstracts.json").then(r => { if (!r.ok) throw Error('摘要翻译加载失败'); return r.json(); }), fetch("data/formula-notes.json").then(r => { if (!r.ok) throw Error('公式解读加载失败'); return r.json(); })]).then(([ps, s, figures, abstracts, formulas]) => {
  FIGURES = figures;
  for (const p of ps) PAPERS[p.id] = { ...p, ...abstracts[p.id], formula_notes: formulas[p.id] || '' }; SCHED = s;
  exportButton.disabled = importInput.disabled = false;
  if (document.readyState === "complete") route(); else addEventListener("load", route);
}).catch(err => { $app.innerHTML = `<p>数据加载失败：${esc(err)}</p>`; });
