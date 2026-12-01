import { totalIncome, totalExpense, totalSavings, savingOf, categoryTotals, addMonths, monthLabel, dataMonths } from '../store.js';
import { CATEGORIES, catById } from '../categories.js';
import { pageHead, money, pct, esc, emptyState } from '../ui.js';
import { makeChart } from '../charts.js';

let cut = 15; // % de redução nas categorias flexíveis

export async function render(el, ctx) {
  const m = ctx.month;
  const hist = dataMonths().filter(k => k <= m && (totalIncome(k) || totalExpense(k))).slice(-12);
  if (!hist.length) {
    el.innerHTML = `${pageHead('projecoes')}<section class="card">${emptyState('🔭', 'Adicione renda e gastos para ver projeções.')}</section>`;
    return;
  }
  const n = hist.length;
  const incs = hist.map(totalIncome), exps = hist.map(totalExpense);
  const avgInc = mean(incs), avgExp = mean(exps), avgEco = avgInc - avgExp;
  const rate = avgInc ? avgEco / avgInc : NaN;
  const slope = n >= 3 ? regressionSlope(exps) : 0;
  const ecoSoFar = incs.reduce((s, v, i) => s + v - exps[i], 0);

  const catAvg = {};
  const tot = categoryTotals(hist);
  Object.entries(tot).forEach(([id, v]) => { catAvg[id] = v / n; });
  const flexIds = CATEGORIES.filter(c => c.flex).map(c => c.id);
  const flexAvg = flexIds.reduce((s, id) => s + (catAvg[id] || 0), 0);

  const scenario = (extra) => {
    let acc = ecoSoFar; const out = [];
    for (let k = 1; k <= 12; k++) { acc += avgInc - (avgExp + slope * k) + extra; out.push(acc); }
    return out;
  };
  const base = scenario(0);
  const extraPerMonth = () => flexAvg * cut / 100;

  el.innerHTML = `
  ${pageHead('projecoes', `Baseado nos últimos ${n} ${n === 1 ? 'mês' : 'meses'} com dados.`)}
  <div class="grid g4">
    <div class="kpi" style="--c:var(--renda)"><div class="lbl">💰 Renda média</div><div class="val num">${money(avgInc)}</div><div class="sub">por mês</div></div>
    <div class="kpi" style="--c:var(--gastos)"><div class="lbl">🧾 Gasto médio</div><div class="val num">${money(avgExp)}</div><div class="sub">${slope ? `${slope > 0 ? '▲' : '▼'} ${money(Math.abs(slope))}/mês de tendência` : 'por mês'}</div></div>
    <div class="kpi" style="--c:var(--economia)"><div class="lbl">💎 Economia média</div><div class="val num ${avgEco >= 0 ? 'good' : 'bad'}">${money(avgEco)}</div><div class="sub">${pct(rate)} da renda</div></div>
    <div class="kpi" style="--c:var(--projecoes)"><div class="lbl">🔭 Em 12 meses</div><div class="val num">${money(base[11])}</div><div class="sub">acumulado ao ritmo atual</div></div>
  </div>

  <section class="card">
    <div class="card-head"><h2>📈 Projeção do acumulado (12 meses)</h2></div>
    <div class="row" style="margin-bottom:10px">
      <label class="field" style="flex:1;min-width:220px"><span>✂️ Se reduzir <b id="cutLbl">${cut}%</b> nas categorias flexíveis (mercearia, restaurantes, transporte, lazer, vestuário)</span>
        <input type="range" id="cut" min="0" max="40" step="5" value="${cut}"></label>
      <div class="kpi" style="--c:var(--good);min-width:220px"><div class="lbl">Ganho extra em 12 meses</div><div class="val num good" id="extraVal">${money(extraPerMonth() * 12)}</div><div class="sub" id="extraSub">${money(extraPerMonth())}/mês</div></div>
    </div>
    <div class="chart-box tall"><canvas id="proj"></canvas></div>
  </section>

  <section class="card">
    <h2 style="margin-bottom:12px">💬 Comentários e conclusões</h2>
    <div class="insights">${insights({ n, avgInc, avgExp, avgEco, rate, slope, catAvg, hist, base, flexAvg, m }).map(([i, t]) => `<div class="insight"><span class="i">${i}</span><div>${t}</div></div>`).join('')}</div>
  </section>`;

  const labels = [...hist.map(k => monthLabel(k, true)), ...Array.from({ length: 12 }, (_, i) => monthLabel(addMonths(m, i + 1), true))];
  let acc = 0;
  const real = hist.map((k, i) => (acc += incs[i] - exps[i]));
  const pad = Array(n - 1).fill(null);
  const chart = await makeChart(el.querySelector('#proj'), {
    type: 'line',
    data: {
      labels,
      datasets: [
        { label: 'Real', data: real, borderColor: '#c792ff', backgroundColor: '#c792ff33', fill: true, tension: .3, pointRadius: 3 },
        { label: 'Ritmo atual', data: [...pad, real[n - 1], ...base], borderColor: '#ffc72c', borderDash: [6, 4], tension: .3, pointRadius: 0 },
        { label: 'Com redução', data: [...pad, real[n - 1], ...scenario(extraPerMonth())], borderColor: '#4cd964', tension: .3, pointRadius: 0 },
      ],
    },
    options: {
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { position: 'bottom', labels: { usePointStyle: true } }, tooltip: { callbacks: { label: c => c.raw == null ? null : ` ${c.dataset.label}: ${money(c.raw)}` } } },
      scales: { y: { ticks: { callback: v => money(v, { maximumFractionDigits: 0 }) } }, x: { grid: { display: false } } },
    },
  });

  el.querySelector('#cut').oninput = e => {
    cut = Number(e.target.value);
    el.querySelector('#cutLbl').textContent = cut + '%';
    el.querySelector('#extraVal').textContent = money(extraPerMonth() * 12);
    el.querySelector('#extraSub').textContent = money(extraPerMonth()) + '/mês';
    if (chart) { chart.data.datasets[2].data = [...pad, real[n - 1], ...scenario(extraPerMonth())]; chart.update(); }
  };
}

function insights({ n, avgInc, avgExp, avgEco, rate, slope, catAvg, hist, base, flexAvg, m }) {
  const out = [];
  out.push(['💎', `Nos últimos <b>${n}</b> meses economizou em média <b>${money(avgEco)}</b> por mês (<b>${pct(rate)}</b> da renda).`]);
  if (isFinite(rate)) {
    if (rate >= 0.2) out.push(['🏆', 'Excelente: está acima da meta de 20% de economia. Considere investir o excedente (ver Investimentos).']);
    else if (rate > 0) out.push(['🎯', `Para chegar aos 20% faltam <b>${money(avgInc * 0.2 - avgEco)}</b> por mês.`]);
    else out.push(['⚠️', 'Os gastos estão acima da renda. Priorize cortar nas categorias com maior peso abaixo.']);
  }
  const top = Object.entries(catAvg).sort((a, b) => b[1] - a[1])[0];
  if (top) { const c = catById(top[0]); out.push([c.icon, `A maior secção é <b>${esc(c.name)}</b>: ${money(top[1])}/mês (${pct(avgExp ? top[1] / avgExp : NaN, 0)} dos gastos).`]); }
  if (hist.length >= 4) {
    const half = Math.floor(hist.length / 2);
    const a = categoryTotals(hist.slice(0, half)), b = categoryTotals(hist.slice(half));
    const growth = Object.keys(b).map(id => [id, (b[id] / (hist.length - half)) / ((a[id] || 0) / half || Infinity) - 1]).filter(([, g]) => isFinite(g) && g > 0.1).sort((x, y) => y[1] - x[1])[0];
    if (growth) { const c = catById(growth[0]); out.push(['📈', `<b>${esc(c.name)}</b> subiu ${pct(growth[1], 0)} na segunda metade do período — possível efeito de inflação ou hábito.`]); }
  }
  if (Math.abs(slope) > 1) out.push([slope > 0 ? '🔺' : '🔻', `Tendência: os gastos estão a ${slope > 0 ? 'subir' : 'descer'} cerca de <b>${money(Math.abs(slope))}</b> por mês.`]);
  out.push(['🔭', `Mantendo o ritmo, daqui a 12 meses terá acumulado <b>${money(base[11])}</b>. Cortar 15% nas categorias flexíveis acrescenta <b>${money(flexAvg * 0.15 * 12)}</b>.`]);
  const fund = avgExp * 6;
  const saved = totalSavings(m);
  if (avgEco > 0) {
    const months = Math.max(0, Math.ceil((fund - saved) / avgEco));
    out.push(['🛟', `Fundo de emergência recomendado (6 meses de gastos): <b>${money(fund)}</b>. ${saved >= fund ? 'Já o atingiu! ✔' : `Ao ritmo atual chega lá em ~<b>${months}</b> ${months === 1 ? 'mês' : 'meses'}.`}`]);
  }
  const declared = hist.reduce((s, k) => s + savingOf(k), 0) / n;
  if (declared > avgEco + 1) out.push(['🧐', `A poupança declarada (${money(declared)}/mês) é maior do que a economia real (${money(avgEco)}/mês) — reveja os gastos ou o valor a poupar.`]);
  return out;
}

const mean = a => a.reduce((s, x) => s + x, 0) / (a.length || 1);
function regressionSlope(ys) {
  const n = ys.length, xm = (n - 1) / 2, ym = mean(ys);
  let num = 0, den = 0;
  ys.forEach((y, x) => { num += (x - xm) * (y - ym); den += (x - xm) ** 2; });
  return den ? num / den : 0;
}
