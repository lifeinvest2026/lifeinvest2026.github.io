import { totalIncome, totalExpense, savingOf, monthLabel, categoryTotals, totalSavings } from '../store.js';
import { SECTIONS, money, pct, esc, emptyState } from '../ui.js';
import { catById } from '../categories.js';
import { makeChart } from '../charts.js';

export async function render(el, ctx) {
  const m = ctx.month;
  const inc = totalIncome(m), exp = totalExpense(m), sav = savingOf(m);
  const free = inc - exp - sav;
  const tileVal = {
    renda: money(inc), poupanca: `${money(sav)} · ${pct(inc ? sav / inc : NaN)}`, gastos: money(exp),
    economia: `${money(inc - exp)} economizado`, projecoes: 'Ver o futuro', investimentos: `Simular ${money(totalSavings(m))}`,
  };
  const cats = Object.entries(categoryTotals([m])).sort((a, b) => b[1] - a[1]);

  el.innerHTML = `
  <section class="hero">
    <p style="margin:0;opacity:.9">Resumo de</p>
    <h1>${esc(monthLabel(m))}</h1>
    <div class="hero-kpis">
      <div class="hk"><span>💰 Renda</span><b class="num">${money(inc)}</b></div>
      <div class="hk"><span>🧾 Gastos</span><b class="num">${money(exp)}</b></div>
      <div class="hk"><span>🐷 Poupança</span><b class="num">${money(sav)}</b></div>
      <div class="hk"><span>${free >= 0 ? '✅' : '⚠️'} Livre</span><b class="num">${money(free)}</b></div>
    </div>
  </section>

  <section class="tiles">
    ${SECTIONS.filter(s => !['inicio', 'definicoes'].includes(s.id)).map(s => `
      <a class="tile" href="#${s.id}" style="--c:${s.color}">
        <span class="t-ico">${s.icon}</span><b>${s.label}</b><small>${s.desc}</small>
        <span class="t-val num">${tileVal[s.id] || ''}</span>
      </a>`).join('')}
  </section>

  <section class="card">
    <div class="card-head"><h2>🥧 Para onde foi o dinheiro este mês</h2><a class="btn sm" href="#economia">Análise completa →</a></div>
    ${cats.length ? `<div class="grid g2" style="align-items:center">
        <div class="pie-wrap"><canvas id="homePie"></canvas><div class="pie-center"><div><span class="hint">Total</span><b class="num">${money(exp)}</b></div></div></div>
        <div class="legend">${cats.slice(0, 8).map(([id, v]) => { const c = catById(id); return `<div><i style="background:${c.color}"></i><span>${c.icon} ${c.name}</span><b class="num">${money(v)}</b></div>`; }).join('')}</div>
      </div>`
      : emptyState('🧾', 'Ainda sem gastos este mês. <a href="#gastos">Adicione o primeiro recibo</a>.')}
  </section>`;

  if (cats.length) {
    makeChart(el.querySelector('#homePie'), {
      type: 'doughnut',
      data: { labels: cats.map(([id]) => catById(id).name), datasets: [{ data: cats.map(([, v]) => v), backgroundColor: cats.map(([id]) => catById(id).color), borderWidth: 2, borderColor: getComputedStyle(document.documentElement).getPropertyValue('--surface') }] },
      options: { cutout: '68%', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ` ${c.label}: ${money(c.raw)}` } } } },
    });
  }
}
