#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""由 manifest.json 生成根目录 index.html（学习地图）。

用法：python3 scripts/gen_index.py
页面自包含（内联 CSS/JS、内嵌数据），断网双击可开。
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

TEMPLATE = r"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>StarMall 前端培训课程包 · 学习地图</title>
<style>
  /* ===== 与课件 slides/style.css 同源配色：暖纸底 · 墨褐字 · 松绿主色 · 赭金/陶土辅色 ===== */
  :root{
    --bg:#fbfaf6; --bg-soft:#f4f1e8; --card:#ffffff; --card-soft:#fdfcf9;
    --line:rgba(60,45,20,.13); --line-2:rgba(60,45,20,.26);
    --t1:#2a2418; --t2:#5a5140; --t3:#8a7f68;
    --accent:#2d7d6e; --accent-soft:#eff7f5; --accent-deep:#236457;
    --gold:#d88a3a; --gold-deep:#9a6224; --gold-soft:#fff8ed;
    --clay:#c4593f; --clay-soft:#fdf0ec;
    --fe:#2d7d6e; --nd:#9a6224; --xd:#a34a33;
    --amber:var(--gold);
    --r:14px; --r-sm:9px;
    --shadow:0 10px 26px rgba(60,45,20,.065),0 1px 3px rgba(60,45,20,.04);
    --shadow-lg:0 18px 40px rgba(60,45,20,.11),0 3px 10px rgba(60,45,20,.05);
    --sans:"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans SC",system-ui,-apple-system,Helvetica,Arial,sans-serif;
    --serif:"Songti SC","Source Han Serif SC","Noto Serif SC",Georgia,"Times New Roman",serif;
    --mono:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;
  }
  *{box-sizing:border-box}
  html{scroll-behavior:smooth}
  body{margin:0;background:var(--bg);color:var(--t1);font-family:var(--sans);line-height:1.65;
    -webkit-font-smoothing:antialiased;background-image:
      radial-gradient(900px 460px at 10% -8%,rgba(45,125,110,.07),transparent 62%),
      radial-gradient(760px 440px at 92% -12%,rgba(216,138,58,.08),transparent 60%);}
  a{color:inherit;text-decoration:none}
  .wrap{max-width:1180px;margin:0 auto;padding:0 24px}
  .mono{font-family:var(--mono)}
  .exam{margin:20px 0 4px;display:flex;flex-wrap:wrap;gap:6px 16px;align-items:baseline;
    background:var(--bg-soft);border-left:3px solid var(--clay);border-radius:0 var(--r-sm) var(--r-sm) 0;
    padding:11px 16px;font-size:13.5px;color:var(--t2)}
  .exam b{color:var(--t1);font-weight:600}
  .exam a{color:var(--accent);font-weight:600;border-bottom:1px dotted var(--accent)}
  .exam a:hover{color:var(--accent-deep)}

  /* ---------- hero ---------- */
  header{padding:56px 0 26px}
  .eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:12px;letter-spacing:.16em;
    text-transform:uppercase;color:var(--t2);border:1px solid var(--line);border-radius:999px;
    padding:6px 14px;background:#fff;box-shadow:var(--shadow)}
  .dot{width:7px;height:7px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 3px rgba(45,125,110,.14)}
  h1{font-family:var(--serif);font-size:clamp(34px,5vw,52px);line-height:1.14;letter-spacing:-.02em;
    margin:20px 0 12px;font-weight:800;color:var(--t1)}
  h1 em{font-style:italic;color:var(--accent)}
  h1 em:nth-of-type(2){color:var(--gold-deep)}
  .lede{color:var(--t2);font-size:17px;max-width:720px;margin:0}
  .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:32px 0 8px}
  .stat{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:16px 18px;
    box-shadow:var(--shadow);position:relative;overflow:hidden}
  .stat::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--accent);opacity:.85}
  .stat b{display:block;font-family:var(--serif);font-size:30px;line-height:1.2;letter-spacing:-.02em;font-weight:800}
  .stat span{font-size:12px;color:var(--t3);letter-spacing:.04em}
  .stat:nth-child(1) b{color:var(--accent)}
  .stat:nth-child(2) b{color:var(--t1)}
  .stat:nth-child(3) b{color:var(--gold-deep)}
  .stat:nth-child(4) b{color:var(--clay)}

  /* ---------- paths ---------- */
  .paths{margin:40px 0 8px;padding:22px;border:1px solid var(--line);border-radius:var(--r);
    background:linear-gradient(180deg,#fff,#fdfcf9);box-shadow:var(--shadow)}
  .paths-head{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:14px}
  .paths-head h2{margin:0;font-family:var(--serif);font-size:19px;letter-spacing:0}
  .paths-head p{margin:0;color:var(--t3);font-size:13px}
  .chips{display:flex;gap:8px;flex-wrap:wrap}
  .chip{font-size:13px;padding:8px 14px;border-radius:999px;border:1px solid var(--line);
    background:#fff;color:var(--t2);cursor:pointer;transition:.18s;font-family:var(--sans)}
  .chip:hover{border-color:var(--accent);color:var(--accent);background:var(--accent-soft)}
  .chip[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:700}
  .path-body{margin-top:16px;display:none}
  .path-body.on{display:block}
  .path-note{font-size:13px;color:var(--t2);margin:0 0 14px}
  .steps{display:flex;flex-wrap:wrap;gap:8px;align-items:stretch}
  .step{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:var(--r-sm);
    background:#fff;padding:8px 12px;font-size:13px;transition:.18s}
  .step:hover{border-color:var(--accent);color:var(--accent);box-shadow:var(--shadow);transform:translateY(-1px)}
  .step i{font-style:normal;font-family:var(--mono);font-size:11px;color:var(--t3)}
  .step .bar{width:3px;height:18px;border-radius:2px;background:var(--t3)}
  .step.fe .bar{background:var(--fe)} .step.nd .bar{background:var(--nd)} .step.xd .bar{background:var(--xd)}
  .step-arrow{color:var(--t3);align-self:center;font-size:12px}
  .path-meta{margin-top:14px;font-size:12px;color:var(--t3);font-family:var(--mono)}

  /* ---------- courses ---------- */
  .toolbar{display:flex;align-items:center;gap:12px;margin:44px 0 18px;flex-wrap:wrap}
  .toolbar h2{margin:0;font-family:var(--serif);font-size:22px;letter-spacing:-.01em;flex:1}
  .search{background:#fff;border:1px solid var(--line);border-radius:999px;padding:9px 16px;
    color:var(--t1);font-size:13px;min-width:260px;outline:none;font-family:var(--sans);box-shadow:var(--shadow)}
  .search:focus{border-color:var(--accent);box-shadow:0 0 0 3px rgba(45,125,110,.12)}
  .search::placeholder{color:var(--t3)}
  .course{margin:26px 0 42px}
  .course-head{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;margin-bottom:6px}
  .course-head h3{margin:0;font-family:var(--serif);font-size:20px;letter-spacing:0;color:var(--t1)}
  .course-head .tag{font-size:11px;padding:3px 9px;border-radius:999px;border:1px solid var(--line);
    color:var(--gold-deep);background:var(--gold-soft)}
  .course-head .sum{margin-left:auto;font-size:12px;color:var(--t3);font-family:var(--mono)}
  .course-role{color:var(--t3);font-size:13px;margin:0 0 16px}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}
  .card{position:relative;border:1px solid var(--line);border-radius:var(--r);padding:18px 18px 14px;
    background:#fff;transition:.2s;overflow:hidden;box-shadow:var(--shadow)}
  .card::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--acc,var(--t3));opacity:.9}
  .card:hover{transform:translateY(-2px);border-color:var(--line-2);box-shadow:var(--shadow-lg)}
  .card .top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
  .no{font-family:var(--mono);font-size:11px;color:var(--t3);letter-spacing:.08em}
  .hrs{font-family:var(--mono);font-size:11px;color:var(--t2);border:1px solid var(--line);
    border-radius:999px;padding:2px 8px;white-space:nowrap;background:var(--bg-soft)}
  .card h4{margin:8px 0 6px;font-family:var(--serif);font-size:17px;line-height:1.4;letter-spacing:0}
  .card p{margin:0 0 12px;font-size:12.5px;color:var(--t2);line-height:1.65}
  .meta{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}
  .pill{font-size:11px;color:var(--t3);border:1px solid var(--line);border-radius:999px;padding:2px 8px;background:var(--card-soft)}
  .prereq{font-size:11px;color:var(--t3);margin:0 0 10px}
  .prereq b{color:var(--t2);font-weight:500}
  .acts{display:flex;gap:8px;flex-wrap:wrap}
  .btn{font-size:12.5px;padding:7px 12px;border-radius:var(--r-sm);border:1px solid var(--line-2);
    background:#fff;color:var(--t1);transition:.16s}
  .btn:hover{border-color:var(--accent);color:var(--accent);background:var(--accent-soft)}
  .btn.primary{border-color:transparent;background:var(--accent);color:#fff}
  .btn.primary:hover{background:var(--accent-deep);border-color:var(--accent-deep);color:#fff}
  .btn.task{border-style:dashed;color:var(--gold-deep);border-color:rgba(216,138,58,.55);background:#fff}
  .btn.task:hover{background:var(--gold-soft);border-color:var(--gold);color:var(--gold-deep)}
  .empty{color:var(--t3);font-size:13px;padding:24px 0}

  /* ---------- schedule ---------- */
  .sched{margin:8px 0 40px;border:1px solid var(--line);border-radius:var(--r);overflow:hidden;
    background:#fff;box-shadow:var(--shadow)}
  .sched-head{display:flex;align-items:center;gap:12px;padding:16px 20px;border-bottom:1px solid var(--line);flex-wrap:wrap;
    background:linear-gradient(180deg,#fff,#fdfcf9)}
  .sched-head h2{margin:0;font-family:var(--serif);font-size:18px;flex:1}
  .sched table{width:100%;border-collapse:collapse;font-size:13px}
  .sched th,.sched td{text-align:left;padding:10px 20px;border-bottom:1px solid rgba(60,45,20,.08);vertical-align:top}
  .sched th{font-size:11px;color:var(--t3);letter-spacing:.08em;text-transform:uppercase;font-weight:600;background:var(--bg-soft)}
  .sched td:first-child{font-family:var(--mono);color:var(--accent);white-space:nowrap;width:88px;font-weight:600}
  .sched td .note{color:var(--t3);font-size:12px}
  .sched tr:last-child td{border-bottom:none}
  .sched .mod{display:inline-block;margin:2px 6px 2px 0;font-size:11.5px;color:var(--t2);
    border:1px solid var(--line);border-radius:6px;padding:1px 7px;background:var(--card-soft)}
  .sched.hide{display:none}

  /* ---------- baseline / footer ---------- */
  .base{margin:10px 0 30px;padding:20px;border:1px solid var(--line);border-left:4px solid var(--gold);
    border-radius:var(--r);background:#fff;box-shadow:var(--shadow)}
  .base h2{margin:0 0 4px;font-family:var(--serif);font-size:18px}
  .base p{margin:0 0 14px;color:var(--t3);font-size:12.5px}
  .base .row{display:flex;flex-wrap:wrap;gap:8px}
  .kv{font-size:12px;border:1px solid var(--line);border-radius:8px;padding:5px 10px;color:var(--t2);background:var(--card-soft)}
  .kv b{color:var(--t1);font-weight:600}
  footer{border-top:1px solid var(--line);padding:28px 0 56px;color:var(--t3);font-size:12.5px}
  .docs{display:flex;gap:14px;flex-wrap:wrap;margin-bottom:10px}
  .docs a{color:var(--t2);border-bottom:1px dashed var(--line-2);padding-bottom:1px}
  .docs a:hover{color:var(--accent);border-bottom-color:var(--accent)}
  code{font-family:var(--mono);font-size:12px;background:rgba(60,45,20,.06);padding:2px 6px;border-radius:5px}

  @media (max-width:720px){
    header{padding:36px 0 18px}
    .stats{grid-template-columns:repeat(2,1fr)}
    .wrap{padding:0 16px}
    .search{min-width:100%}
  }
  @media print{
    body{background:#fff;color:#111;background-image:none}
    .stats,.card,.paths,.sched,.base,.stat{border-color:#ddd;background:#fff;box-shadow:none}
    .chip,.btn,.search{display:none}
    .card::before{background:#999}
    a{color:#111}
  }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <span class="eyebrow"><span class="dot"></span> StarMall · 前端培训课程包 · <span id="ver">v1.3.0</span></span>
    <h1>从<em>看得懂</em>，到<em>写得出</em></h1>
    <p class="lede"><span id="ledeNums">3 门课、22 篇、561 页</span>，一条 StarMall 电商主线贯穿。每篇都配互动实验、随堂自测和动手编码任务；纯静态、断网可开。</p>
    <div class="stats" id="stats"></div>
    <div class="exam" id="exam" hidden></div>
  </header>

  <section class="paths" aria-label="学习路径">
    <div class="paths-head">
      <div>
        <h2>按目标选一条路径</h2>
        <p>学时按「讲授 + 实验 + 自测」估算，不含大作业。</p>
      </div>
      <div class="chips" id="chips"></div>
    </div>
    <div class="path-body" id="pathBody">
      <p class="path-note" id="pathNote"></p>
      <div class="steps" id="steps"></div>
      <div class="path-meta" id="pathMeta"></div>
    </div>
  </section>

  <div class="toolbar">
    <h2>22 篇 · 全部课程</h2>
    <input class="search" id="search" type="search" placeholder="搜篇目、技术关键词：Vue / 事务 / 安全区 …" aria-label="搜索篇目">
  </div>
  <main id="courses"></main>
  <div class="empty" id="empty" hidden>没有匹配的篇目，换个关键词试试。</div>

  <section class="sched" id="sched">
    <div class="sched-head">
      <h2>排期建议</h2>
      <div class="chips" id="schedChips"></div>
    </div>
    <table>
      <thead><tr><th id="schedCol">Day</th><th>篇目</th><th>备注</th></tr></thead>
      <tbody id="schedBody"></tbody>
    </table>
  </section>

  <section class="base" aria-label="技术基线">
    <h2>技术基线</h2>
    <p id="baseNote"></p>
    <div class="row" id="baseRow"></div>
  </section>

  <footer>
    <div class="docs" id="docs"></div>
    <div>维护：<code>python3 scripts/check-links.py</code> 检查断链与外部请求 · <code>python3 scripts/gen_manifest.py</code> 重新生成数据 · <code>python3 scripts/gen_index.py</code> 重新生成本页</div>
    <div style="margin-top:8px">StarMall 为课程虚构业务案例；所有域名均为示例，不会联网。</div>
  </footer>
</div>

<script id="data" type="application/json">__DATA__</script>
<script>
const D = JSON.parse(document.getElementById('data').textContent);
const COURSE = Object.fromEntries(D.courses.map(c => [c.id, c]));
const BY_ID = {};
D.courses.forEach(c => c.modules.forEach(m => { BY_ID[m.id] = {...m, courseId: c.id, courseName: c.name}; }));
const COLOR = {fe:'var(--fe)', nd:'var(--nd)', xd:'var(--xd)'};

/* ---- exam ---- */
document.getElementById('ver').textContent = 'v' + D.version;
document.getElementById('ledeNums').textContent =
  `${D.counts.courses} 门课、${D.counts.modules} 篇、${D.counts.pages} 页`;
if (D.exam) {
  const ex = document.getElementById('exam');
  ex.hidden = false;
  ex.innerHTML = `<b>本期考核</b><span>${esc(D.exam.date)}${D.exam.status ? '（' + esc(D.exam.status) + '）' : ''} · ${esc(D.exam.mode)}</span>`
    + `<a href="${encodeURI(D.exam.schedule)}">4 周倒排期 →</a>`
    + `<a href="${encodeURI(D.exam.cards)}">答辩抽题卡 →</a>`;
}

/* ---- stats ---- */
const c0 = D.counts;
document.getElementById('stats').innerHTML = [
  [c0.modules + ' 篇', '课程篇目'],
  [c0.pages + ' 页', '正课讲义'],
  [c0.examples + ' 个', '互动实验'],
  [c0.totalHours + ' 学时', '含 ' + c0.projectHours + ' 学时项目'],
].map(([b, s]) => `<div class="stat"><b>${b}</b><span>${s}</span></div>`).join('');

/* ---- paths ---- */
const chips = document.getElementById('chips');
chips.innerHTML = D.learningPaths.map(p =>
  `<button class="chip" data-path="${p.id}" aria-pressed="false">${p.name}</button>`).join('')
  + `<button class="chip" data-path="" aria-pressed="true">看全部</button>`;

function esc(s){return String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}

function renderPath(id){
  const body = document.getElementById('pathBody');
  if (!id) { body.classList.remove('on'); return; }
  const p = D.learningPaths.find(x => x.id === id);
  body.classList.add('on');
  document.getElementById('pathNote').textContent = p.note;
  const steps = p.modules.map(id => BY_ID[id]).filter(Boolean);
  document.getElementById('steps').innerHTML = steps.map((m, i) =>
    `<a class="step ${m.courseId}" href="${encodeURI(m.slides)}" title="${esc(m.title)}">
       <i>${String(i + 1).padStart(2,'0')}</i><span class="bar"></span>${esc(m.title)}</a>`
  ).join('<span class="step-arrow">→</span>');
  const h = steps.reduce((s, m) => s + m.hours, 0);
  document.getElementById('pathMeta').textContent =
    `${steps.length} 篇 · 约 ${h.toFixed(1)} 学时 · 先修关系已排进顺序里`;
}

chips.addEventListener('click', e => {
  const b = e.target.closest('.chip'); if (!b) return;
  chips.querySelectorAll('.chip').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  renderPath(b.dataset.path);
});

/* ---- courses ---- */
function card(m){
  const c = COURSE[m.courseId];
  const pre = m.prereq.length
    ? `<p class="prereq">先修：<b>${m.prereq.map(id => BY_ID[id] ? BY_ID[id].title : id).join('、')}</b></p>` : '';
  const task = m.codingTask
    ? `<a class="btn task" href="${encodeURI(m.codingTask + '/README.md')}"> coding task</a>`
    : (m.codingTaskStatus === 'project'
      ? '<span class="btn task" style="opacity:.5;cursor:default" title="本篇由大作业承担，不配 coding task">大作业</span>'
      : '');
  return `<article class="card" style="--acc:${COLOR[m.courseId]}" data-search="${esc((m.title + ' ' + m.role + ' ' + m.focus.join(' ')).toLowerCase())}">
    <div class="top">
      <span class="no">${c.id.toUpperCase()} · ${String(m.order).padStart(2,'0')}</span>
      <span class="hrs">${m.hours}h${m.projectHours ? ' + 项目' + m.projectHours + 'h' : ''}</span>
    </div>
    <h4>${esc(m.title)}</h4>
    <p>${esc(m.role)}</p>
    <div class="meta">
      <span class="pill">${m.pages} 页</span>
      <span class="pill">${m.examplesCount} 实验</span>
      ${m.quiz ? `<span class="pill">${m.quiz} 题</span>` : ''}
      ${m.focus.slice(0, 2).map(f => `<span class="pill">${esc(f)}</span>`).join('')}
    </div>
    ${pre}
    <div class="acts">
      <a class="btn primary" href="${encodeURI(m.slides)}">进入课件</a>
      <a class="btn" href="${encodeURI(m.examples)}">互动实验</a>
      ${task}
    </div>
  </article>`;
}

document.getElementById('courses').innerHTML = D.courses.map(c => `
  <section class="course" data-course="${c.id}">
    <div class="course-head">
      <h3>${esc(c.name)}</h3>
      <span class="tag">${esc(c.audience)}</span>
      <span class="sum">${c.modules.length} 篇 · ${c.contactHours}h${c.projectHours ? ' + ' + c.projectHours + 'h 项目' : ''}</span>
    </div>
    <p class="course-role">${esc(c.role)}　<span style="color:var(--t3)">·</span>　
      <a href="${encodeURI(c.catalog)}" style="border-bottom:1px dashed var(--line-2)">该课程总目录 →</a></p>
    <div class="grid">${c.modules.map(m => card({...m, courseId: c.id})).join('')}</div>
  </section>`).join('');

/* ---- search ---- */
const search = document.getElementById('search');
search.addEventListener('input', () => {
  const q = search.value.trim().toLowerCase();
  let any = false;
  document.querySelectorAll('.course').forEach(sec => {
    let visible = 0;
    sec.querySelectorAll('.card').forEach(el => {
      const hit = !q || el.dataset.search.includes(q);
      el.style.display = hit ? '' : 'none';
      if (hit) visible++;
    });
    sec.style.display = visible ? '' : 'none';
    any = any || visible > 0;
  });
  document.getElementById('empty').hidden = any;
});

/* ---- schedules ---- */
const sChips = document.getElementById('schedChips');
sChips.innerHTML = D.schedules.map((s, i) =>
  `<button class="chip" data-i="${i}" aria-pressed="${i === 0 ? 'true' : 'false'}">${esc(s.name)}</button>`).join('');

function renderSched(i){
  const s = D.schedules[i];
  const key = s.totalDays ? 'day' : 'week';
  document.getElementById('schedCol').textContent = s.totalDays ? '天' : '周';
  document.getElementById('schedBody').innerHTML = s.plan.map(row => `
    <tr>
      <td>${s.totalDays ? 'D' + row[key] : 'W' + row[key]}</td>
      <td>${row.modules.map(id => BY_ID[id] ? `<span class="mod">${esc(BY_ID[id].title)}</span>` : '').join('')}</td>
      <td><span class="note">${row.note ? esc(row.note) : ''}</span></td>
    </tr>`).join('');
}
sChips.addEventListener('click', e => {
  const b = e.target.closest('.chip'); if (!b) return;
  sChips.querySelectorAll('.chip').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  renderSched(Number(b.dataset.i));
});
renderSched(0);

/* ---- baseline ---- */
const B = D.baseline;
document.getElementById('baseNote').textContent = B.note;
document.getElementById('baseRow').innerHTML = Object.entries(B)
  .filter(([k]) => k !== 'note')
  .map(([k, v]) => `<span class="kv">${esc(k)} · <b>${esc(v)}</b></span>`).join('');

/* ---- docs ---- */
const DOCS = D.documents;
document.getElementById('docs').innerHTML = [
  ['README.md', '使用说明'],
  [DOCS.assessment, '考核方案'],
  [DOCS.schedule, '考核倒排期'],
  [DOCS.defenseCards, '答辩抽题卡'],
  ['coding-tasks/README.md', '动手编码任务'],
  ['contracts/README.md', '接口契约'],
  ['课程优化分析报告.md', '优化分析报告'],
  ['manifest.json', '数据清单'],
].filter(([h]) => h).map(([h, t]) =>
  `<a href="${encodeURI(h)}">${esc(t)}</a>`).join('');
</script>
</body>
</html>
"""


def main():
    with open(os.path.join(ROOT, "manifest.json"), encoding="utf-8") as f:
        data = json.load(f)
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    html = TEMPLATE.replace("__DATA__", payload.replace("</", "<\\/"))
    out = os.path.join(ROOT, "index.html")
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"written {out} ({len(html) / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
