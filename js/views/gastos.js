import { getState, addExpenses, removeExpense, updateSettings, uid, today, thisMonth, expensesIn, sum, monthLabel } from '../store.js';
import { catById, categoryOptions, norm } from '../categories.js';
import { parseDocument, parseNote } from '../parser.js';
import { extractText } from '../ocr.js';
import { pageHead, money, esc, toast, readNum, emptyState } from '../ui.js';
import { isConnected, uploadReceipt } from '../google.js';
import { SUB, classifyItem, checkItems, breakdown } from '../subcategories.js';
import { makeChart } from '../charts.js';

let mode = 'foto';
let pending = [];     // gastos reconhecidos à espera de confirmação
let filterCat = '';
let busy = false;
let noteDraft = '';

const MODES = [['foto', '📷', 'Foto / Ficheiro'], ['nota', '✍️', 'Nota livre'], ['manual', '➕', 'Manual']];

export function render(el, ctx) {
  const m = ctx.month;
  const all = expensesIn(m).sort((a, b) => b.date.localeCompare(a.date));
  const totals = {};
  all.forEach(e => { totals[e.category] = (totals[e.category] || 0) + e.amount; });
  const list = filterCat ? all.filter(e => e.category === filterCat) : all;

  el.innerHTML = `
  ${pageHead('gastos', 'Fotografe, envie ou escreva — a app reconhece o valor e a categoria.')}
  <section class="card">
    <div class="seg">${MODES.map(([id, i, l]) => `<button class="seg-btn ${mode === id ? 'on' : ''}" data-mode="${id}">${i} <span>${l}</span></button>`).join('')}</div>
    ${modeBody(m)}
  </section>
  ${pending.length ? reviewHtml() : ''}
  <section class="card" id="expList">
    <div class="card-head">
      <h2>🧾 Gastos de ${esc(monthLabel(m))}</h2>
      <span class="badge" style="font-size:1rem;padding:6px 12px">Total: <b class="num">${money(sum(all))}</b></span>
    </div>
    ${Object.keys(totals).length ? `<div class="chips" style="margin-bottom:10px">
      <button class="chip ${filterCat ? '' : 'on'}" data-filter="">Todos</button>
      ${Object.entries(totals).sort((a, b) => b[1] - a[1]).map(([id, v]) => { const c = catById(id); return `<button class="chip ${filterCat === id ? 'on' : ''}" data-filter="${id}" style="--c:${c.color}">${c.icon} ${esc(c.name)} · <span class="num">${money(v)}</span></button>`; }).join('')}
    </div>` : ''}
    ${Object.keys(totals).length && !filterCat ? '<p class="hint" style="margin:-4px 0 10px">👆 Toque numa secção para ver o detalhe das suas sub-secções.</p>' : ''}
    ${list.length ? `<div class="list">${list.map(itemHtml).join('')}</div>` : emptyState('🧾', 'Sem gastos registados neste mês.')}
  </section>`;

  if (filterCat && list.length) {
    const parts = breakdown(list, filterCat);
    el.querySelector('#expList .chips')?.insertAdjacentHTML('afterend', subsectionHtml(filterCat, parts, sum(list)));
    const canvas = el.querySelector('#subPie');
    if (canvas && parts.length) {
      makeChart(canvas, {
        type: 'doughnut',
        data: { labels: parts.map(x => x.name), datasets: [{ data: parts.map(x => x.total), backgroundColor: parts.map(x => x.color), borderWidth: 2, borderColor: getComputedStyle(document.documentElement).getPropertyValue('--surface') }] },
        options: { cutout: '62%', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ` ${c.label}: ${money(c.raw)}` } } } },
      });
    }
  }

  wire(el, ctx);
  consumeShared(ctx);
}

function modeBody(m) {
  if (mode === 'foto') return `
    <div class="dropzone" id="drop">
      <div class="dz-icon">📸</div>
      <p><b>Arraste faturas, recibos ou PDFs para aqui</b>, cole uma imagem (Ctrl+V) ou use os botões.</p>
      <div class="row center" style="margin-top:12px">
        <label class="btn accent" style="--c:var(--gastos)">📷 Tirar foto<input type="file" accept="image/*" capture="environment" hidden data-files></label>
        <label class="btn">📁 Escolher ficheiros<input type="file" accept="image/*,application/pdf,text/plain,.pdf,.txt" multiple hidden data-files></label>
      </div>
      <p class="hint" style="margin-top:12px">📧 Recebeu por e-mail? No telemóvel: <b>Partilhar → Life Investment</b>. No PC: arraste o anexo para aqui.</p>
      <div id="ocrProgress" ${busy ? '' : 'hidden'}><div class="progress"><div style="width:0%"></div></div><p class="hint" id="ocrMsg">A processar…</p></div>
    </div>`;
  if (mode === 'nota') return `
    <label class="field"><span>Escreva livremente — uma despesa por linha</span>
      <textarea id="noteText" placeholder="Pingo Doce 54,30&#10;Conta da luz EDP 62,10 em 05/11/2026&#10;Farmácia 12,40 ontem&#10;Seguro do carro Fidelidade 180">${esc(noteDraft)}</textarea></label>
    <div class="row end" style="margin-top:10px"><button class="btn accent" style="--c:var(--gastos)" id="parseNote">🔍 Reconhecer gastos</button></div>`;
  return `
    <form id="manForm" class="grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));align-items:end">
      <label class="field"><span>Valor</span><input type="text" inputmode="decimal" name="amount" class="big-input" placeholder="0,00" required></label>
      <label class="field"><span>Categoria</span><select name="category">${categoryOptions('mercearia')}</select></label>
      <label class="field"><span>Data</span><input type="date" name="date" value="${m === today().slice(0, 7) ? today() : m + '-01'}"></label>
      <label class="field"><span>Descrição</span><input type="text" name="desc" placeholder="ex.: Compras Continente"></label>
      <button class="btn accent" style="--c:var(--gastos);height:52px">Adicionar</button>
    </form>`;
}

function reviewHtml() {
  return `<section class="card review">
    <div class="card-head"><h2>✅ Confirme os gastos reconhecidos (${pending.length})</h2>
      <div class="row"><button class="btn sm" id="discardAll">Descartar</button><button class="btn primary" id="saveAll">💾 Guardar todos</button></div></div>
    ${pending.map(p => { const c = catById(p.category); return `
      <div class="review-item" data-pid="${p.id}">
        <div class="ico" style="--c:${c.color};width:54px;height:54px;border-radius:14px;display:grid;place-items:center;font-size:26px;background:color-mix(in srgb,${c.color} 16%,transparent)">${c.icon}</div>
        <div>
          <div class="review-fields">
            <label class="field"><span>Valor</span><input type="text" inputmode="decimal" data-f="amount" value="${p.amount ? String(p.amount).replace('.', ',') : ''}" placeholder="?"></label>
            <label class="field"><span>Categoria</span><select data-f="category">${categoryOptions(p.category)}</select></label>
            <label class="field"><span>Data</span><input type="date" data-f="date" value="${esc(p.date)}"></label>
            <label class="field"><span>Descrição</span><input type="text" data-f="desc" value="${esc(p.desc)}"></label>
            <button class="btn ghost sm" data-rm="${p.id}" aria-label="Remover">✕</button>
          </div>
          <p class="hint" style="margin-top:6px">${p.fileName ? '📎 ' + esc(p.fileName) + ' · ' : ''}${p.items?.length ? `${p.items.length} artigos reconhecidos` : ''}${!p.amount ? ' ⚠️ Valor não encontrado — escreva-o.' : ''}</p>
          ${allocHtml(p)}
          ${p.items?.length ? checkHtml(p.amount, p.items, p.id) : ''}
          ${p.items?.length ? `<details open><summary class="hint">Ver artigos</summary>${itemsList(p.items, p.category)}</details>` : ''}
          ${p.raw ? `<details><summary class="hint">Texto lido</summary><pre style="white-space:pre-wrap;font-size:.75rem" class="muted">${esc(p.raw)}</pre></details>` : ''}
        </div>
      </div>`; }).join('')}
  </section>`;
}

function itemHtml(e) {
  const c = catById(e.category);
  const src = { foto: '📷', nota: '✍️', manual: '➕' }[e.source] || '';
  return `<div class="item" style="--c:${c.color}">
    <div class="ico">${c.icon}</div>
    <div class="main"><b>${esc(e.desc || c.name)}</b>
      <small>${esc(e.date)} · ${esc(c.name)} ${src}${e.link ? ` · <a href="${esc(e.link)}" target="_blank" rel="noopener">recibo</a>` : ''}</small>
    </div>
    <div class="amt num">${money(e.amount)}</div>
    <button class="btn ghost sm" data-del="${e.id}" aria-label="Apagar">🗑️</button>
    ${e.items?.length ? `<details class="item-items"><summary>🧾 ${e.items.length} artigos${checkBadge(e.amount, e.items)}</summary>${itemsList(e.items, e.category)}</details>` : ''}
  </div>`;
}

function wire(el, ctx) {
  el.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { mode = b.dataset.mode; ctx.refresh(); });
  el.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { filterCat = b.dataset.filter; ctx.refresh(); });
  el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    const hasFile = !!getState().expenses.find(e => e.id === b.dataset.del)?.link;
    if (confirm(hasFile ? 'Apagar este gasto?\n\nA foto/PDF da fatura também vai para o lixo do Google Drive (pode recuperá-la lá durante 30 dias).' : 'Apagar este gasto?')) removeExpense(b.dataset.del);
  });

  // Foto / ficheiro
  el.querySelectorAll('[data-files]').forEach(inp => inp.onchange = () => { processFiles([...inp.files], ctx); inp.value = ''; });
  const drop = el.querySelector('#drop');
  if (drop) {
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); processFiles([...e.dataTransfer.files], ctx); };
  }
  document.onpaste = e => {
    if (location.hash !== '#gastos') return;
    const files = [...(e.clipboardData?.files || [])];
    if (files.length) { e.preventDefault(); processFiles(files, ctx); }
  };

  // Nota livre
  const note = el.querySelector('#noteText');
  if (note) note.oninput = () => { noteDraft = note.value; };
  el.querySelector('#parseNote')?.addEventListener('click', () => {
    const found = parseNote(note.value);
    if (!found.length) { toast('Não encontrei valores. Escreva, por ex.: "Lidl 23,50"', 'error'); return; }
    pending.push(...found.map(f => ({ ...f, id: uid(), source: 'nota', merchant: '' })));
    noteDraft = '';
    ctx.refresh();
  });

  // Manual
  const man = el.querySelector('#manForm');
  if (man) man.onsubmit = e => {
    e.preventDefault();
    const amount = readNum(man.amount);
    if (!(amount > 0)) { toast('Indique um valor válido', 'error'); return; }
    addExpenses([{ id: uid(), date: man.date.value || today(), amount, category: man.category.value, desc: man.desc.value.trim() || catById(man.category.value).name, merchant: '', items: [], source: 'manual' }]);
    toast('Gasto adicionado ✔', 'ok');
  };

  // Revisão
  el.querySelectorAll('[data-pid]').forEach(row => {
    const p = pending.find(x => x.id === row.dataset.pid);
    row.querySelectorAll('[data-f]').forEach(inp => inp.onchange = () => {
      const f = inp.dataset.f;
      p[f] = f === 'amount' ? readNum(inp) : inp.value;
      if (f === 'category') { p.categoryEdited = true; ctx.refresh(); }
      if (f === 'date') { p.alloc = ''; ctx.refresh(); }
    });
  });
  el.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { pending = pending.filter(p => p.id !== b.dataset.rm); ctx.refresh(); });
  el.querySelectorAll('[data-usesum]').forEach(b => b.onclick = () => {
    const p = pending.find(x => x.id === b.dataset.usesum);
    const c = checkItems(p.amount, p.items);
    if (c) { p.amount = c.sum; ctx.refresh(); toast('Total = soma dos artigos', 'ok'); }
  });
  el.querySelector('#discardAll')?.addEventListener('click', () => { pending = []; ctx.refresh(); });
  el.querySelectorAll('[data-alloc]').forEach(b => b.onclick = () => {
    const p = pending.find(x => x.id === b.dataset.pid);
    if (p) { p.alloc = b.dataset.alloc; ctx.refresh(); }
  });
  el.querySelector('#saveAll')?.addEventListener('click', e => saveAll(e.currentTarget));
}

async function saveAll(btn) {
  const undecided = pending.filter(p => needsMonthChoice(p) && !p.alloc);
  if (undecided.length) { toast(`Escolha em que mês guardar ${undecided.length === 1 ? 'a fatura' : `${undecided.length} faturas`} (mês da fatura ou mês atual)`, 'error'); return; }
  const bad = pending.filter(p => !(p.amount > 0));
  if (bad.length) { toast(`${bad.length} gasto(s) sem valor — preencha ou remova`, 'error'); return; }
  btn.disabled = true;
  const toSave = [];
  for (const p of pending) {
    let link = '';
    if (p.file && isConnected()) {
      btn.textContent = '☁️ A enviar recibo…';
      try { link = await uploadReceipt(p.file, p.date); } catch (e) { console.warn(e); }
    }
    // Mês atual: a fatura entra hoje; a data de emissão fica registada na descrição.
    const toCurrent = needsMonthChoice(p) && p.alloc === 'atual';
    const baseDesc = p.desc || catById(p.category).name;
    toSave.push({
      id: uid(), date: toCurrent ? today() : (p.date || today()), amount: p.amount, category: p.category,
      desc: toCurrent ? `${baseDesc} (fatura de ${fmtDate(p.date)})` : baseDesc,
      merchant: p.merchant || '', items: p.items || [], source: p.source, fileName: p.fileName || '', link,
    });
    // Aprende: comerciante → categoria escolhida pelo utilizador
    if (p.categoryEdited && p.merchant) {
      const key = norm(p.merchant).trim();
      if (key.length >= 3) updateSettings(s => { s.learned = { ...s.learned, [key]: p.category }; });
    }
  }
  const n = toSave.length;
  pending = [];
  addExpenses(toSave);
  toast(`${n} gasto(s) guardado(s) ✔`, 'ok');
}

async function processFiles(files, ctx) {
  if (!files.length) return;
  busy = true;
  const box = document.getElementById('ocrProgress');
  const bar = box?.querySelector('.progress > div');
  const msg = document.getElementById('ocrMsg');
  if (box) box.hidden = false;
  for (const [idx, f] of files.entries()) {
    const label = files.length > 1 ? `(${idx + 1}/${files.length}) ` : '';
    try {
      const text = await extractText(f, (p, t) => { if (bar) bar.style.width = p + '%'; if (msg) msg.textContent = `${label}${f.name}: ${t}`; });
      const doc = parseDocument(text);
      pending.push({
        id: uid(), date: doc.date || today(), amount: doc.total || 0, category: doc.category,
        desc: doc.merchant || f.name.replace(/\.[^.]+$/, ''), merchant: doc.merchant, items: doc.items,
        source: 'foto', file: f, fileName: f.name, raw: text.trim().slice(0, 3000),
      });
    } catch (e) {
      toast(`Não consegui ler ${f.name}: ${e.message}`, 'error');
    }
  }
  busy = false;
  if (mode !== 'foto') mode = 'foto';
  ctx.refresh();
}

/** Ficheiros/texto partilhados a partir de outra app (Android: Partilhar → Life Investment). */
async function consumeShared(ctx) {
  if (!sessionStorage.getItem('lifeinvest.share') || !('caches' in window)) return;
  sessionStorage.removeItem('lifeinvest.share');
  const c = await caches.open('lifeinvest-share');
  const files = [];
  for (const req of await c.keys()) {
    const r = await c.match(req);
    if ((r.headers.get('content-type') || '') === 'text/x-note') {
      const found = parseNote(await r.text());
      pending.push(...found.map(f => ({ ...f, id: uid(), source: 'nota', merchant: '' })));
    } else {
      const blob = await r.blob();
      files.push(new File([blob], decodeURIComponent(r.headers.get('x-name') || 'partilha'), { type: blob.type }));
    }
    await c.delete(req);
  }
  if (files.length) processFiles(files, ctx); else if (pending.length) ctx.refresh();
}

// ---------- artigos, verificação da soma e sub-secções ----------
/** Lista de artigos: nome à esquerda, preço à direita, na mesma linha. */
function itemsList(items, category) {
  const showSub = category === 'mercearia';
  return `<div class="items-list">${items.map(i => {
    const s = showSub ? SUB[classifyItem(i.desc)] : null;
    return `<div class="it-row${i.price < 0 ? ' neg' : ''}">${s ? `<span class="it-ico" title="${esc(s.name)}">${s.icon}</span>` : ''}<span class="it-desc">${esc(i.desc)}</span><span class="it-price num">${money(i.price)}</span></div>`;
  }).join('')}</div>`;
}

/** Verificação na revisão: total da fatura vs soma dos artigos. */
function checkHtml(total, items, pid) {
  const c = checkItems(total, items);
  if (!c) return '';
  if (c.ok) return `<p class="check ok">✔ A soma dos ${items.length} artigos (${money(c.sum)}) confere com o total da fatura.</p>`;
  return `<p class="check bad">⚠️ A soma dos artigos é ${money(c.sum)}, o total da fatura é ${money(total || 0)} (diferença ${money(c.diff)}). Confira o total ou algum artigo que não foi lido.
    <button class="btn sm" type="button" data-usesum="${pid}">Usar a soma (${money(c.sum)}) como total</button></p>`;
}
function checkBadge(total, items) {
  const c = checkItems(total, items);
  if (!c) return '';
  return c.ok ? ' · <span class="good">✔ soma confere</span>' : ` · <span class="bad">⚠️ difere ${money(c.diff)}</span>`;
}

/** Cartão com a pizza das sub-secções da secção selecionada. */
function subsectionHtml(catId, parts, total) {
  const c = catById(catId);
  const title = catId === 'mercearia' ? 'Sub-secções' : 'Por comerciante';
  return `<div class="subsec" style="--c:${c.color}">
    <h3>${c.icon} ${esc(c.name)} — ${title}</h3>
    <div class="grid g2" style="align-items:center">
      <div class="pie-wrap"><canvas id="subPie"></canvas><div class="pie-center"><div><span class="hint">Total</span><b class="num">${money(total)}</b></div></div></div>
      <div class="legend">${parts.map(p => `
        <details class="sub-row">
          <summary><i style="background:${p.color}"></i><span>${p.icon} ${esc(p.name)}</span><b class="num">${money(p.total)}</b><em class="hint">${Math.round(p.total / total * 100)}%</em></summary>
          ${p.items?.length ? `<div class="items-list">${p.items.slice().sort((a, b) => b.price - a.price).map(i => `<div class="it-row"><span class="it-desc">${esc(i.desc)}${i.where ? ` <small class="hint">· ${esc(i.where)} · ${esc(i.date.slice(8, 10))}/${esc(i.date.slice(5, 7))}</small>` : ''}</span><span class="it-price num">${money(i.price)}</span></div>`).join('')}</div>` : '<p class="hint">Gastos registados sem lista de artigos.</p>'}
        </details>`).join('')}</div>
    </div>
  </div>`;
}

// ---------- mês em que a fatura é guardada ----------
/** A pergunta só aparece quando o mês da fatura é diferente do mês atual. */
const needsMonthChoice = p => !!p.date && p.date.slice(0, 7) !== thisMonth();
const fmtDate = d => (d && d.length >= 10 ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : d || '');

function allocHtml(p) {
  if (!needsMonthChoice(p)) return '';
  const inv = p.date.slice(0, 7), cur = thisMonth();
  return `<div class="alloc${p.alloc ? '' : ' ask'}">
    <p>📅 Esta fatura é de <b>${esc(monthLabel(inv))}</b> (emitida a ${esc(fmtDate(p.date))}). Em que mês a quer guardar?</p>
    <div class="seg">
      <button type="button" class="seg-btn ${p.alloc === 'fatura' ? 'on' : ''}" data-alloc="fatura" data-pid="${p.id}">${esc(monthLabel(inv))}<small>mês da fatura</small></button>
      <button type="button" class="seg-btn ${p.alloc === 'atual' ? 'on' : ''}" data-alloc="atual" data-pid="${p.id}">${esc(monthLabel(cur))}<small>mês atual</small></button>
    </div>
  </div>`;
}
