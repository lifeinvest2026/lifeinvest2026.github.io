import { update, uid, today, incomesIn, totalIncome, addMonths, monthLabel } from '../store.js';
import { pageHead, money, esc, toast, readNum, emptyState } from '../ui.js';

const SUGGESTIONS = ['Salário da empresa', 'Prestação de serviço', 'Freelance', 'Subsídio', 'Rendas recebidas', 'Venda', 'Outros'];

export function render(el, ctx) {
  const m = ctx.month;
  const list = incomesIn(m).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const prev = incomesIn(addMonths(m, -1));

  el.innerHTML = `
  ${pageHead('renda', `Dinheiro disponível em ${monthLabel(m)} — adicione quantas entradas quiser.`)}
  <section class="card">
    <h2 style="margin-bottom:12px">➕ Nova entrada</h2>
    <form id="incForm" class="form-grid">
      <label class="field"><span>Valor</span><input type="text" inputmode="decimal" name="amount" class="big-input" placeholder="0,00" required></label>
      <label class="field"><span>Descrição</span><input type="text" name="desc" placeholder="ex.: Salário da empresa" list="incSug" required></label>
      <label class="field"><span>Data</span><input type="date" name="date" value="${m === today().slice(0, 7) ? today() : m + '-01'}"></label>
      <button class="btn accent" style="--c:var(--renda);height:52px">Adicionar</button>
      <datalist id="incSug">${SUGGESTIONS.map(s => `<option value="${s}">`).join('')}</datalist>
    </form>
    <div class="chips" style="margin-top:12px">${SUGGESTIONS.map(s => `<button class="chip" type="button" data-sug="${esc(s)}" style="--c:var(--renda)">${esc(s)}</button>`).join('')}</div>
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
  el.querySelectorAll('[data-sug]').forEach(b => b.onclick = () => { form.desc.value = b.dataset.sug; form.amount.focus(); });
  form.onsubmit = e => {
    e.preventDefault();
    const amount = readNum(form.amount);
    if (!(amount > 0)) { toast('Indique um valor válido', 'error'); return; }
    const date = form.date.value || today();
    update(s => s.incomes.push({ id: uid(), month: m, date, desc: form.desc.value.trim(), amount }));
    toast('Entrada adicionada ✔', 'ok');
  };
  el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    if (confirm('Apagar esta entrada?')) update(s => { s.incomes = s.incomes.filter(i => i.id !== b.dataset.del); });
  });
  el.querySelector('#copyPrev')?.addEventListener('click', () => {
    update(s => prev.forEach(p => s.incomes.push({ ...p, id: uid(), month: m, date: m + (p.date || '').slice(7) })));
    toast(`${prev.length} entrada(s) copiada(s)`, 'ok');
  });
}
