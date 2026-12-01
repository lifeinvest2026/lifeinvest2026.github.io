import { update, updateSettings, uid, today, expensesIn, sum, monthLabel } from '../store.js';
import { catById, categoryOptions, norm } from '../categories.js';
import { parseDocument, parseNote } from '../parser.js';
import { extractText } from '../ocr.js';
import { pageHead, money, esc, toast, readNum, emptyState } from '../ui.js';
import { isConnected, uploadReceipt } from '../google.js';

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
  <section class="card">
    <div class="card-head">
      <h2>🧾 Gastos de ${esc(monthLabel(m))}</h2>
      <span class="badge" style="font-size:1rem;padding:6px 12px">Total: <b class="num">${money(sum(all))}</b></span>
    </div>
    ${Object.keys(totals).length ? `<div class="chips" style="margin-bottom:10px">
      <button class="chip ${filterCat ? '' : 'on'}" data-filter="">Todos</button>
      ${Object.entries(totals).sort((a, b) => b[1] - a[1]).map(([id, v]) => { const c = catById(id); return `<button class="chip ${filterCat === id ? 'on' : ''}" data-filter="${id}" style="--c:${c.color}">${c.icon} ${esc(c.name)} · <span class="num">${money(v)}</span></button>`; }).join('')}
    </div>` : ''}
    ${list.length ? `<div class="list">${list.map(itemHtml).join('')}</div>` : emptyState('🧾', 'Sem gastos registados neste mês.')}
  </section>`;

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
          ${p.items?.length ? `<details><summary class="hint">Ver artigos</summary><table class="tbl">${p.items.map(i => `<tr><td>${esc(i.desc)}</td><td class="r num">${money(i.price)}</td></tr>`).join('')}</table></details>` : ''}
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
      ${e.items?.length ? `<details><summary>${e.items.length} artigos</summary>${e.items.map(i => `${esc(i.desc)} — ${money(i.price)}`).join('<br>')}</details>` : ''}
    </div>
    <div class="amt num">${money(e.amount)}</div>
    <button class="btn ghost sm" data-del="${e.id}" aria-label="Apagar">🗑️</button>
  </div>`;
}

function wire(el, ctx) {
  el.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { mode = b.dataset.mode; ctx.refresh(); });
  el.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { filterCat = b.dataset.filter; ctx.refresh(); });
  el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    if (confirm('Apagar este gasto?')) update(s => { s.expenses = s.expenses.filter(e => e.id !== b.dataset.del); });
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
    update(s => s.expenses.push({ id: uid(), date: man.date.value || today(), amount, category: man.category.value, desc: man.desc.value.trim() || catById(man.category.value).name, merchant: '', items: [], source: 'manual' }));
    toast('Gasto adicionado ✔', 'ok');
  };

  // Revisão
  el.querySelectorAll('[data-pid]').forEach(row => {
    const p = pending.find(x => x.id === row.dataset.pid);
    row.querySelectorAll('[data-f]').forEach(inp => inp.onchange = () => {
      const f = inp.dataset.f;
      p[f] = f === 'amount' ? readNum(inp) : inp.value;
      if (f === 'category') { p.categoryEdited = true; ctx.refresh(); }
    });
  });
  el.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { pending = pending.filter(p => p.id !== b.dataset.rm); ctx.refresh(); });
  el.querySelector('#discardAll')?.addEventListener('click', () => { pending = []; ctx.refresh(); });
  el.querySelector('#saveAll')?.addEventListener('click', e => saveAll(e.currentTarget));
}

async function saveAll(btn) {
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
    toSave.push({ id: uid(), date: p.date || today(), amount: p.amount, category: p.category, desc: p.desc || catById(p.category).name, merchant: p.merchant || '', items: p.items || [], source: p.source, fileName: p.fileName || '', link });
    // Aprende: comerciante → categoria escolhida pelo utilizador
    if (p.categoryEdited && p.merchant) {
      const key = norm(p.merchant).trim();
      if (key.length >= 3) updateSettings(s => { s.learned = { ...s.learned, [key]: p.category }; });
    }
  }
  const n = toSave.length;
  pending = [];
  update(s => s.expenses.push(...toSave));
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

