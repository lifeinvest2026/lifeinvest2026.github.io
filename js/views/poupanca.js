import { setSaving, totalIncome, totalExpense, savingOf, totalSavings, monthLabel, dataMonths } from '../store.js';
import { pageHead, money, pct, esc, toast, readNum } from '../ui.js';

// Quadro "Valor a poupar este mês": fechado por omissão, abre no retângulo Poupança (＋ à direita).
// O que se escreve fica guardado enquanto se está na secção (mesmo fechando o quadro) e é
// descartado ao sair da secção sem guardar.
let formOpen = false;
let draft = null; // {month, amount}
window.addEventListener('hashchange', () => {
  if (location.hash.slice(1).split('?')[0] !== 'poupanca') { formOpen = false; draft = null; }
});

export function render(el, ctx) {
  const m = ctx.month;
  const inc = totalIncome(m), exp = totalExpense(m), sav = savingOf(m);
  const ratio = inc > 0 ? sav / inc : NaN;
  const free = inc - exp - sav;
  const months = dataMonths().filter(k => k <= m).reverse().slice(0, 12);
  const target = inc * 0.2;
  if (draft && draft.month !== m) draft = null;
  const savedTxt = sav ? String(sav).replace('.', ',') : '';
  const hasDraft = draft && draft.amount !== savedTxt;

  el.innerHTML = `
  ${pageHead('poupanca', `Quanto vai guardar em ${monthLabel(m)}.`)}
  <div class="grid g2">
    <section class="card new-entry${formOpen ? ' open' : ''}" style="align-self:start">
      <button type="button" class="new-entry-toggle ne-right" id="savToggle" aria-expanded="${formOpen}" aria-controls="savBody" style="--c:var(--poupanca)">
        <span>🐷 Poupança</span>
        ${formOpen ? '' : hasDraft ? '<em class="hint">rascunho por guardar</em>' : `<em class="hint">${sav ? 'este mês: <b class="num">' + money(sav) + '</b>' : 'por definir este mês'}</em>`}
        <span class="ne-plus">${formOpen ? '−' : '+'}</span>
      </button>
      <div id="savBody" class="new-entry-body" ${formOpen ? '' : 'hidden'}>
      <p class="hint" style="margin:0 0 8px">Valor a poupar este mês</p>
      <form id="savForm" class="row" style="align-items:stretch">
        <input type="text" inputmode="decimal" name="amount" class="big-input" style="flex:1;min-width:140px" value="${esc(draft ? draft.amount : savedTxt)}" placeholder="0,00">
        <button class="btn accent" style="--c:var(--poupanca)">Guardar</button>
      </form>
      <div class="chips" style="margin-top:12px">
        ${[0.1, 0.15, 0.2, 0.3].map(p => `<button class="chip" data-p="${p}" style="--c:var(--poupanca)" ${inc ? '' : 'disabled'}>${p * 100}% da renda${inc ? ' · ' + money(inc * p) : ''}</button>`).join('')}
      </div>
      <p class="hint" style="margin-top:12px">💡 Regra prática: poupar pelo menos 20% da renda (${money(target)} este mês).</p>
      </div>
    </section>

    <section class="card" style="text-align:center">
      <h2 style="margin-bottom:14px">📊 Percentual perante as entradas</h2>
      <div class="ring" style="--p:${isFinite(ratio) ? Math.min(100, ratio * 100) : 0}">
        <div><div><b class="num">${pct(ratio)}</b><span class="hint">da renda</span></div></div>
      </div>
      <p style="margin-top:12px">${money(sav)} de ${money(inc)} em entradas</p>
      ${inc ? '' : '<p class="hint">Adicione entradas em <a href="#renda">Renda</a> para calcular a percentagem.</p>'}
    </section>
  </div>

  <div class="grid g3">
    <div class="kpi" style="--c:var(--renda)"><div class="lbl">💰 Renda do mês</div><div class="val num">${money(inc)}</div></div>
    <div class="kpi" style="--c:var(--gastos)"><div class="lbl">🧾 Gastos do mês</div><div class="val num">${money(exp)}</div></div>
    <div class="kpi" style="--c:${free >= 0 ? 'var(--good)' : 'var(--bad)'}"><div class="lbl">${free >= 0 ? '✅' : '⚠️'} Livre após poupança</div><div class="val num ${free >= 0 ? 'good' : 'bad'}">${money(free)}</div><div class="sub">${free < 0 ? 'A poupança + gastos excedem a renda' : 'Renda − gastos − poupança'}</div></div>
  </div>

  <section class="card">
    <div class="card-head"><h2>📅 Histórico de poupança</h2><span class="badge" style="font-size:.95rem;padding:6px 12px">Acumulado: <b class="num">${money(totalSavings(m))}</b></span></div>
    <div class="table-scroll"><table class="tbl">
      <thead><tr><th>Mês</th><th class="r">Renda</th><th class="r">Poupança</th><th class="r">% da renda</th></tr></thead>
      <tbody>${months.length ? months.map(k => { const i = totalIncome(k), s = savingOf(k); return `<tr><td>${esc(monthLabel(k))}</td><td class="r num">${money(i)}</td><td class="r num">${money(s)}</td><td class="r num">${pct(i ? s / i : NaN)}</td></tr>`; }).join('') : '<tr><td colspan="4" class="muted">Sem dados ainda.</td></tr>'}</tbody>
    </table></div>
  </section>`;

  const form = el.querySelector('#savForm');
  const keepDraft = () => { draft = { month: m, amount: form.amount.value }; };
  form.addEventListener('input', keepDraft);
  el.querySelector('#savToggle').onclick = () => {
    if (formOpen) keepDraft();
    formOpen = !formOpen;
    Promise.resolve(ctx.refresh()).then(() => { if (formOpen) el.querySelector('#savForm [name=amount]')?.focus(); });
  };
  const save = v => { draft = null; setSaving(m, v > 0 ? v : 0); toast('Poupança guardada ✔', 'ok'); };
  form.onsubmit = e => {
    e.preventDefault();
    const v = form.amount.value.trim() === '' ? 0 : readNum(form.amount);
    if (!(v >= 0)) { toast('Valor inválido', 'error'); return; }
    save(v);
  };
  el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => save(Math.round(inc * Number(b.dataset.p) * 100) / 100));
}
