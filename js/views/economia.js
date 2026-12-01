import { getState, totalIncome, totalExpense, savingOf, categoryTotals, addMonths, monthLabel, monthRange, dataMonths } from '../store.js';
import { CATEGORIES, catById, norm } from '../categories.js';
import { pageHead, money, pct, esc, emptyState } from '../ui.js';
import { makeChart } from '../charts.js';

let compare = null;     // mês de comparação
let range = '6';        // 1 | 2 | 6 | 12 | all
let priceQuery = '';

const RANGES = [['1', '1 Mês'], ['2', '2 Meses'], ['6', '6 Meses'], ['12', '12 Meses'], ['all', 'Até a data']];

export async function render(el, ctx) {
  const m = ctx.month;
  const cmp = compare && compare !== m ? compare : addMonths(m, -1);
  const inc = totalIncome(m), exp = totalExpense(m), sav = savingOf(m), eco = inc - exp;
  const months = dataMonths();
  const monthOpts = [...new Set([...months, addMonths(m, -1), cmp])].filter(k => k !== m).sort().reverse();

  el.innerHTML = `
  ${pageHead('economia', 'Quanto está a economizar — por secção e ao longo do tempo.')}
  <div class="grid g4">
    <div class="kpi" style="--c:var(--renda)"><div class="lbl">💰 Renda</div><div class="val num">${money(inc)}</div></div>
    <div class="kpi" style="--c:var(--gastos)"><div class="lbl">🧾 Gastos</div><div class="val num">${money(exp)}</div><div class="sub">${deltaTxt(exp, totalExpense(cmp), true)} vs ${esc(monthLabel(cmp, true))}</div></div>
    <div class="kpi" style="--c:var(--economia)"><div class="lbl">💎 Economizado</div><div class="val num ${eco >= 0 ? 'good' : 'bad'}">${money(eco)}</div><div class="sub">Renda − gastos</div></div>
    <div class="kpi" style="--c:var(--poupanca)"><div class="lbl">📐 Taxa de economia</div><div class="val num">${pct(inc ? eco / inc : NaN)}</div><div class="sub">Poupança declarada: ${money(sav)}</div></div>
  </div>

  <section class="card">
    <div class="card-head">
      <h2>🥧 Gastos por secção</h2>
      <label class="row"><span class="hint">Comparar com</span>
        <select id="cmpSel" style="width:auto">${monthOpts.map(k => `<option value="${k}" ${k === cmp ? 'selected' : ''}>${esc(monthLabel(k))}</option>`).join('')}</select>
      </label>
    </div>
    <div class="grid g2">
      ${pieBlock('pieA', m)}
      ${pieBlock('pieB', cmp)}
    </div>
    ${compareTable(m, cmp)}
  </section>

  <section class="card">
    <div class="card-head">
      <h2>📊 Gasto mensal por secções</h2>
      <div class="chips">${RANGES.map(([id, l]) => `<button class="chip ${range === id ? 'on' : ''}" data-range="${id}" style="--c:var(--economia)">${l}</button>`).join('')}</div>
    </div>
    <div class="chart-box tall"><canvas id="bars"></canvas></div>
  </section>

  <section class="card">
    <div class="card-head"><h2>🔎 Estudo de preços e inflação</h2></div>
    <p class="hint">Procure um artigo reconhecido nos recibos (ex.: "leite", "arroz", "gasolina") para ver a evolução do preço.</p>
    <input type="search" id="priceQ" placeholder="Procurar artigo…" value="${esc(priceQuery)}" style="margin:10px 0">
    <div id="priceOut">${priceStudy()}</div>
  </section>`;

  el.querySelector('#cmpSel').onchange = e => { compare = e.target.value; ctx.refresh(); };
  el.querySelectorAll('[data-range]').forEach(b => b.onclick = () => { range = b.dataset.range; ctx.refresh(); });
  const q = el.querySelector('#priceQ');
  q.oninput = () => { priceQuery = q.value; el.querySelector('#priceOut').innerHTML = priceStudy(); };

  drawPie(el.querySelector('#pieA'), m);
  drawPie(el.querySelector('#pieB'), cmp);
  drawBars(el.querySelector('#bars'), m, months);
}

function pieBlock(id, month) {
  const t = totalExpense(month);
  const cats = Object.entries(categoryTotals([month])).sort((a, b) => b[1] - a[1]);
  return `<div>
    <h3 style="text-align:center;margin-bottom:8px">${esc(monthLabel(month))}</h3>
    ${cats.length ? `<div class="pie-wrap"><canvas id="${id}"></canvas><div class="pie-center"><div><span class="hint">Acumulado do mês</span><b class="num">${money(t)}</b></div></div></div>
    <div class="legend">${cats.map(([c, v]) => { const k = catById(c); return `<div><i style="background:${k.color}"></i><span>${k.icon} ${esc(k.name)}</span><b class="num">${money(v)}</b><span class="hint" style="flex:none;width:48px;text-align:right">${pct(v / t, 0)}</span></div>`; }).join('')}</div>`
    : emptyState('🫙', 'Sem gastos neste mês')}
  </div>`;
}

function drawPie(canvas, month) {
  if (!canvas) return;
  const cats = Object.entries(categoryTotals([month])).sort((a, b) => b[1] - a[1]);
  makeChart(canvas, {
    type: 'doughnut',
    data: { labels: cats.map(([c]) => catById(c).name), datasets: [{ data: cats.map(([, v]) => v), backgroundColor: cats.map(([c]) => catById(c).color), borderWidth: 2, borderColor: getComputedStyle(document.documentElement).getPropertyValue('--surface') }] },
    options: { cutout: '66%', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ` ${c.label}: ${money(c.raw)}` } } } },
  });
}

function compareTable(a, b) {
  const ta = categoryTotals([a]), tb = categoryTotals([b]);
  const ids = [...new Set([...Object.keys(ta), ...Object.keys(tb)])].sort((x, y) => (ta[y] || 0) - (ta[x] || 0));
  if (!ids.length) return '';
  return `<div class="table-scroll" style="margin-top:16px"><table class="tbl">
    <thead><tr><th>Secção</th><th class="r">${esc(monthLabel(a, true))}</th><th class="r">${esc(monthLabel(b, true))}</th><th class="r">Diferença</th></tr></thead>
    <tbody>${ids.map(id => { const c = catById(id); return `<tr><td>${c.icon} ${esc(c.name)}</td><td class="r num">${money(ta[id] || 0)}</td><td class="r num">${money(tb[id] || 0)}</td><td class="r num">${deltaTxt(ta[id] || 0, tb[id] || 0, true)}</td></tr>`; }).join('')}</tbody>
  </table></div>`;
}

function deltaTxt(now, before, lowerIsGood) {
  if (!before && !now) return '—';
  if (!before) return '<span class="muted">novo</span>';
  const d = (now - before) / before;
  const good = lowerIsGood ? d <= 0 : d >= 0;
  return `<span class="${good ? 'good' : 'bad'}">${d > 0 ? '▲' : d < 0 ? '▼' : '='} ${pct(Math.abs(d), 0)}</span>`;
}

function drawBars(canvas, m, months) {
  const first = months[0] && months[0] < m ? months[0] : m;
  const span = range === 'all' ? monthRange(first, m) : monthRange(addMonths(m, -(Number(range) - 1)), m);
  const used = CATEGORIES.filter(c => getState().expenses.some(e => e.category === c.id && span.includes(e.date.slice(0, 7))));
  const money0 = v => money(v, { maximumFractionDigits: 0 });

  if (span.length === 1) {
    const t = categoryTotals(span);
    const rows = used.map(c => [c, t[c.id] || 0]).sort((a, b) => b[1] - a[1]);
    makeChart(canvas, {
      type: 'bar',
      data: { labels: rows.map(([c]) => `${c.icon} ${c.name}`), datasets: [{ label: monthLabel(m), data: rows.map(([, v]) => v), backgroundColor: rows.map(([c]) => c.color), borderRadius: 8 }] },
      options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ' ' + money(c.raw) } } }, scales: { x: { ticks: { callback: money0 } }, y: { grid: { display: false } } } },
    });
    return;
  }
  makeChart(canvas, {
    type: 'bar',
    data: {
      labels: span.map(k => monthLabel(k, true)),
      datasets: used.map(c => ({ label: `${c.icon} ${c.name}`, data: span.map(k => categoryTotals([k])[c.id] || 0), backgroundColor: c.color, borderRadius: 4, stack: 'g' })),
    },
    options: {
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, usePointStyle: true } }, tooltip: { mode: 'index', callbacks: { label: c => c.raw ? ` ${c.dataset.label}: ${money(c.raw)}` : null, footer: items => 'Total: ' + money(items.reduce((s, i) => s + i.raw, 0)) } } },
      scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, ticks: { callback: money0 } } },
    },
  });
}

function priceStudy() {
  const q = norm(priceQuery).trim();
  if (q.length < 2) return '<p class="hint">Escreva pelo menos 2 letras.</p>';
  const rows = [];
  for (const e of getState().expenses) for (const it of e.items || []) {
    if (norm(it.desc).includes(q)) rows.push({ date: e.date, where: e.merchant || e.desc, desc: it.desc, price: it.price });
  }
  if (!rows.length) return emptyState('🔍', 'Nenhum artigo encontrado nos recibos.');
  rows.sort((a, b) => a.date.localeCompare(b.date));
  const first = rows[0].price, last = rows.at(-1).price;
  const ch = first ? (last - first) / first : 0;
  return `<p>Evolução de <b>${rows.length}</b> registos: ${money(first)} → ${money(last)} <span class="${ch <= 0 ? 'good' : 'bad'}">(${ch > 0 ? '+' : ''}${pct(ch)})</span></p>
  <div class="table-scroll"><table class="tbl"><thead><tr><th>Data</th><th>Artigo</th><th>Loja</th><th class="r">Preço</th></tr></thead>
  <tbody>${rows.slice(-40).reverse().map(r => `<tr><td>${esc(r.date)}</td><td>${esc(r.desc)}</td><td>${esc(r.where)}</td><td class="r num">${money(r.price)}</td></tr>`).join('')}</tbody></table></div>`;
}
