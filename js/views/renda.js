import { getState, addIncomes, removeIncome, uid, today, incomesIn, totalIncome, addMonths, monthLabel } from '../store.js';
import { pageHead, money, esc, toast, readNum, emptyState } from '../ui.js';

// Descrições de partida; com o uso passam a ser as 5 descrições mais usadas nas entradas registadas.
const DEFAULT_DESCS = ['Salário Empresa', 'Salário', 'Venda', 'Subsídio Alimentação', 'Outros'];
const key = s => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** As 5 descrições mais usadas (as mais recentes desempatam), completadas com as de partida. */
function topDescriptions() {
  const count = new Map();
  for (const i of getState().incomes) {
    const d = (i.desc || '').trim();
    if (!d) continue;
    const k = key(d), c = count.get(k) || { desc: d, n: 0, last: '' };
    c.n++;
    if ((i.date || '') >= c.last) { c.last = i.date || ''; c.desc = d; }
    count.set(k, c);
  }
  const top = [...count.values()].sort((a, b) => b.n - a.n || b.last.localeCompare(a.last)).map(c => c.desc).slice(0, 5);
  for (const d of DEFAULT_DESCS) { if (top.length >= 5) break; if (!top.some(t => key(t) === key(d))) top.push(d); }
  return top;
}

// Formulário "Nova entrada": fechado por omissão. O que se escreve fica guardado enquanto se está
// na secção Renda (mesmo fechando o formulário) e é descartado ao sair da secção sem guardar.
let formOpen = false;
let draft = null; // {amount, desc, date}
window.addEventListener('hashchange', () => {
  if (location.hash.slice(1).split('?')[0] !== 'renda') { formOpen = false; draft = null; }
});

export function render(el, ctx) {
  const m = ctx.month;
  const list = incomesIn(m).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const prev = incomesIn(addMonths(m, -1));

  const sugs = topDescriptions();
  const defDate = m === today().slice(0, 7) ? today() : m + '-01';
  const d = draft || {};
  el.innerHTML = `
  ${pageHead('renda', `Dinheiro disponível em ${monthLabel(m)} — adicione quantas entradas quiser.`)}
  <section class="card new-entry${formOpen ? ' open' : ''}">
    <button type="button" class="new-entry-toggle" id="incToggle" aria-expanded="${formOpen}" aria-controls="incBody" style="--c:var(--renda)">
      <span class="ne-plus">${formOpen ? '−' : '+'}</span><span>Nova entrada</span>
      ${!formOpen && draft && (d.amount || d.desc) ? '<em class="hint">rascunho por guardar</em>' : ''}
    </button>
    <div id="incBody" class="new-entry-body" ${formOpen ? '' : 'hidden'}>
      <form id="incForm" class="form-grid">
        <label class="field"><span>Valor</span><input type="text" inputmode="decimal" name="amount" class="big-input" placeholder="0,00" value="${esc(d.amount || '')}" required></label>
        <label class="field"><span>Descrição</span><input type="text" name="desc" placeholder="ex.: ${esc(sugs[0] || 'Salário')}" list="incSug" value="${esc(d.desc || '')}" required></label>
        <label class="field"><span>Data</span><input type="date" name="date" value="${esc(d.date && d.date.startsWith(m) ? d.date : defDate)}"></label>
        <button class="btn accent" style="--c:var(--renda);height:52px">Adicionar</button>
        <datalist id="incSug">${sugs.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
      </form>
      <p class="hint" style="margin:12px 0 6px">As suas 5 descrições mais usadas:</p>
      <div class="chips">${sugs.map(s => `<button class="chip" type="button" data-sug="${esc(s)}" style="--c:var(--renda)">${esc(s)}</button>`).join('')}</div>
    </div>
  </section>

  <section class="card">
    <div class="card-head">
      <h2>💰 Entradas de ${esc(monthLabel(m))}</h2>
      <div class="row">
        ${prev.length ? `<button class="btn sm" id="copyPrev" title="Copiar entradas do mês anterior">📋 Copiar de ${esc(monthLabel(addMonths(m, -1), true))}</button>` : ''}
        <span class="badge" style="font-size:1rem;padding:6px 12px">Total: <b class="num">${money(totalIncome(m))}</b></span>
      </div>
    </div>
    ${list.length ? `<div class="list">${list.map(i => `
      <div class="item" style="--c:var(--renda)">
        <div class="ico">💵</div>
        <div class="main"><b>${esc(i.desc)}</b><small>${esc(i.date || '')}</small></div>
        <div class="amt num good">+${money(i.amount)}</div>
        <button class="btn ghost sm" data-del="${i.id}" aria-label="Apagar">🗑️</button>
      </div>`).join('')}</div>`
      : emptyState('💰', 'Sem entradas neste mês. Adicione o salário ou outra fonte de renda acima.')}
  </section>`;

  const form = el.querySelector('#incForm');
  const keepDraft = () => { draft = { amount: form.amount.value, desc: form.desc.value, date: form.date.value }; };
  form.addEventListener('input', keepDraft);
  form.addEventListener('change', keepDraft);
  el.querySelector('#incToggle').onclick = () => {
    if (formOpen) keepDraft();
    formOpen = !formOpen;
    Promise.resolve(ctx.refresh()).then(() => { if (formOpen) el.querySelector('#incForm [name=amount]')?.focus(); });
  };
  el.querySelectorAll('[data-sug]').forEach(b => b.onclick = () => { form.desc.value = b.dataset.sug; keepDraft(); form.amount.focus(); });
  form.onsubmit = e => {
    e.preventDefault();
    const amount = readNum(form.amount);
    if (!(amount > 0)) { toast('Indique um valor válido', 'error'); return; }
    const date = form.date.value || today();
    draft = null; // guardado: o formulário fica limpo para a entrada seguinte
    addIncomes([{ id: uid(), month: m, date, desc: form.desc.value.trim(), amount }]);
    toast('Entrada adicionada ✔', 'ok');
  };
  el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    if (confirm('Apagar esta entrada?')) removeIncome(b.dataset.del);
  });
  el.querySelector('#copyPrev')?.addEventListener('click', () => {
    addIncomes(prev.map(p => ({ ...p, id: uid(), month: m, date: m + (p.date || '').slice(7) })));
    toast(`${prev.length} entrada(s) copiada(s)`, 'ok');
  });
}
