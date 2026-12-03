import { getState, updateSettings, savingOf, totalSavings, monthLabel } from '../store.js';
import { DEFAULT_ASSETS, fetchAll, getCached, clearCache, projectYear, isCryptoAsset, ttlOf } from '../invest.js';
import { suggestTickers } from '../tickers.js';
import { isConnected } from '../google.js';
import { pageHead, money, pct, esc, toast, readNum } from '../ui.js';
import { makeChart } from '../charts.js';

let base = 'acum';     // acum | mes | custom
let custom = 1000;
const results = {};    // id -> {data} | {error}
let lastCtx = null;    // para a atualização automática
let autoTimer = null;
let loading = false;
let openId = '';       // ativo com o detalhe (gráfico de desempenho) aberto
let adding = false;    // formulário "＋ Adicionar" aberto
let addKind = 'acao';  // acao | mercado | materia | cripto
let menuId = '';       // ativo com o menu "Eliminar" (aberto ao pressionar e manter)

// Tipos de opção que se podem acrescentar, com sugestões (símbolos do Google Finance).
const KINDS = {
  acao: { label: 'Ação', icon: '📊', color: '#7C3AED', hint: 'Símbolo da ação, ex.: MSFT, NVDA, AMZN, EPA:MC, ELI:EDP', presets: [
    ['MSFT', 'Microsoft', '🪟'], ['NVDA', 'Nvidia', '🟩'], ['AMZN', 'Amazon', '📦'], ['META', 'Meta', '👓'], ['ELI:EDP', 'EDP', '⚡'], ['ELI:GALP', 'Galp', '⛽'],
  ] },
  mercado: { label: 'Mercado', icon: '🌐', color: '#26c6da', hint: 'Índice ou ETF do mercado, ex.: INDEXSP:.INX (S&P 500)', presets: [
    ['INDEXSP:.INX', 'S&P 500', '🇺🇸'], ['INDEXNASDAQ:.IXIC', 'Nasdaq', '💻'], ['INDEXDJX:.DJI', 'Dow Jones', '🏦'], ['VT', 'Mundo (ETF VT)', '🌍'], ['FEZ', 'Euro Stoxx 50 (ETF)', '🇪🇺'], ['EWZ', 'Brasil (ETF EWZ)', '🇧🇷'],
  ] },
  materia: { label: 'Matéria-prima', icon: '🛢️', color: '#e8b63a', hint: 'ETF da matéria-prima, ex.: GLD (ouro)', presets: [
    ['GLD', 'Ouro', '🥇'], ['SLV', 'Prata', '🥈'], ['USO', 'Petróleo', '🛢️'], ['UNG', 'Gás natural', '🔥'], ['CPER', 'Cobre', '🟠'], ['DBA', 'Agricultura', '🌾'],
  ] },
  cripto: { label: 'Cripto', icon: '🪙', color: '#f7931a', hint: 'Código da criptomoeda (fica em euros) ou par do Google Finance, ex.: BTC, ETH, CURRENCY:BTCUSD', presets: [
    ['CURRENCY:BTCEUR', 'Bitcoin', '₿'], ['CURRENCY:ETHEUR', 'Ethereum', '💠'], ['CURRENCY:SOLEUR', 'Solana', '🟣'], ['CURRENCY:XRPEUR', 'XRP', '✖️'], ['CURRENCY:ADAEUR', 'Cardano', '🔷'], ['CURRENCY:DOGEEUR', 'Dogecoin', '🐕'],
  ] },
};

function assets() {
  const s = getState().settings;
  const hidden = new Set(s.hiddenAssets || []);
  const extra = (s.customAssets || []).map(x => {
    const o = typeof x === 'string' ? { symbol: x, name: x, kind: 'acao' } : x; // versões antigas guardavam só o símbolo
    const k = KINDS[o.kind] || KINDS.acao;
    return { id: o.symbol, name: o.name || o.symbol, symbol: o.symbol, icon: o.icon || k.icon, type: 'stock', color: k.color, kind: o.kind, custom: true };
  });
  return [...DEFAULT_ASSETS, ...extra].filter(a => !hidden.has(a.id));
}

function addAsset(symbol, name, kind, icon) {
  let sym = symbol.trim().toUpperCase();
  if (kind === 'cripto' && /^[A-Z0-9]{2,10}$/.test(sym)) sym = `CURRENCY:${sym}EUR`; // "BTC" → par em euros
  if (!/^[A-Z0-9.:\-]{1,24}$/.test(sym)) { toast('Símbolo inválido', 'error'); return false; }
  const st = getState().settings;
  if (DEFAULT_ASSETS.some(a => a.id === sym)) {
    if (!(st.hiddenAssets || []).includes(sym)) { toast('Já está na lista'); return false; }
    updateSettings(x => { x.hiddenAssets = x.hiddenAssets.filter(h => h !== sym); }); // volta a mostrar um ativo padrão
    return true;
  }
  if (assets().some(a => a.id === sym)) { toast('Já está na lista'); return false; }
  updateSettings(x => { x.customAssets = [...(x.customAssets || []), { symbol: sym, name: name.trim() || sym, kind, ...(icon ? { icon } : {}) }]; });
  toast(`${name.trim() || sym} adicionado ✔`, 'ok');
  return true;
}

function removeAsset(id) {
  if (openId === id) openId = '';
  menuId = '';
  updateSettings(st => {
    if (DEFAULT_ASSETS.some(a => a.id === id)) st.hiddenAssets = [...new Set([...(st.hiddenAssets || []), id])];
    else st.customAssets = (st.customAssets || []).filter(x => (typeof x === 'string' ? x : x.symbol) !== id);
  });
  toast('Opção eliminada', 'ok');
}

export async function render(el, ctx) {
  const m = ctx.month;
  const s = getState().settings;
  const principal = base === 'acum' ? totalSavings(m) : base === 'mes' ? savingOf(m) : custom;
  const list = assets();
  list.forEach(a => { if (!results[a.id]) { const c = getCached(a.id); if (c) results[a.id] = { data: c }; } });

  const rateOf = a => {
    if (a.type === 'private') { const r = parseFloat(s.manualRates?.[a.id]); return isFinite(r) ? r / 100 : null; }
    return results[a.id]?.data ? results[a.id].data.avgBi : null;
  };

  el.innerHTML = `
  ${pageHead('investimentos', 'E se aplicasse a sua Poupança? Simulação a 1 ano com o rendimento médio bimestral dos últimos 12 meses.')}
  <section class="card">
    <div class="card-head"><h2>🐷 Valor a investir</h2><button class="btn primary" id="load" ${loading ? 'disabled' : ''}>${loading ? '⏳ A consultar…' : '🔄 Atualizar cotações online'}</button></div>
    <div class="chips">
      <button class="chip ${base === 'acum' ? 'on' : ''}" data-base="acum" style="--c:var(--invest)">Poupança acumulada · ${money(totalSavings(m))}</button>
      <button class="chip ${base === 'mes' ? 'on' : ''}" data-base="mes" style="--c:var(--invest)">Poupança de ${esc(monthLabel(m))} · ${money(savingOf(m))}</button>
      <button class="chip ${base === 'custom' ? 'on' : ''}" data-base="custom" style="--c:var(--invest)">Outro valor</button>
    </div>
    ${base === 'custom' ? `<input type="text" inputmode="decimal" id="customVal" class="big-input" style="margin-top:12px;max-width:260px" value="${String(custom).replace('.', ',')}">` : ''}
    ${!isConnected() ? `<p class="notice" style="margin-top:12px">🔗 As cotações das ações vêm do <b>Google Finance</b> através do seu Google Sheet: ligue a conta Google (no topo ou em <a href="#definicoes">Definições</a>). O Tesouro Selic funciona sem ligação.</p>` : ''}
    <p class="hint" style="margin-top:10px">👆 Toque num ativo para ver o gráfico de desempenho · pressione e mantenha para eliminar · ＋ para adicionar.</p>
  </section>

  <div class="grid g3">
    ${list.map(a => assetCard(a, principal, rateOf(a))).join('')}
    ${addCard()}
  </div>
  ${openId && list.some(a => a.id === openId) ? detailHtml(list.find(a => a.id === openId), principal, rateOf(list.find(a => a.id === openId))) : ''}

  <section class="card">
    <div class="card-head"><h2>🏁 Valor final após 1 ano</h2></div>
    <div class="chart-box"><canvas id="cmpChart"></canvas></div>
    <p class="hint" style="margin-top:12px">ℹ️ Simulação educativa: rendimento médio de 6 bimestres (últimos 12 meses) aplicado aos próximos 6 bimestres. Rendimentos passados não garantem rendimentos futuros; ações em USD e Tesouro em BRL — câmbio e impostos não incluídos. Não é aconselhamento financeiro.</p>
  </section>`;

  el.querySelectorAll('[data-base]').forEach(b => b.onclick = () => { base = b.dataset.base; ctx.refresh(); });
  const cv = el.querySelector('#customVal');
  if (cv) cv.onchange = () => { const v = readNum(cv); if (v >= 0) { custom = v; ctx.refresh(); } };
  el.querySelector('#load').onclick = () => loadAll(ctx, true);
  el.querySelectorAll('[data-rate]').forEach(inp => inp.onchange = () => updateSettings(st => { st.manualRates = { ...st.manualRates, [inp.dataset.rate]: inp.value.replace(',', '.') }; }));
  wireLongPress(el, ctx);
  wireAdd(el, ctx);
  el.querySelectorAll('[data-open]').forEach(c => {
    const toggle = e => {
      if (c.dataset.lp === '1') { c.dataset.lp = ''; return; } // foi um "pressionar e manter"
      if (menuId || e.target.closest('input, button, a, label')) return;
      openId = openId === c.dataset.open ? '' : c.dataset.open;
      Promise.resolve(ctx.refresh()).then(() => el.querySelector('#assetDetail')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    };
    c.onclick = toggle;
    c.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(e); } };
  });
  el.querySelector('#closeDetail')?.addEventListener('click', () => { openId = ''; ctx.refresh(); });
  drawDetail(el, list.find(a => a.id === openId));

  const rows = list.map(a => [a, rateOf(a)]).filter(([, r]) => r != null);
  if (rows.length && principal > 0) {
    makeChart(el.querySelector('#cmpChart'), {
      type: 'bar',
      data: {
        labels: ['Hoje', ...rows.map(([a]) => `${a.icon} ${a.name}`)],
        datasets: [{ data: [principal, ...rows.map(([, r]) => projectYear(principal, r))], backgroundColor: ['#94A3B8', ...rows.map(([a]) => a.color)], borderRadius: 10 }],
      },
      options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ' ' + money(c.raw) } } }, scales: { y: { ticks: { callback: v => money(v, { maximumFractionDigits: 0 }) } }, x: { grid: { display: false } } } },
    });
  }

  lastCtx = ctx;
  if (!loading && needsLoad(list)) loadAll(ctx, false);
  // Atualização automática enquanto a secção está aberta (cripto a cada 5 min, ações a cada 15 min).
  autoTimer ??= setInterval(() => {
    if (!location.hash.startsWith('#investimentos') || loading || adding || menuId || !lastCtx || document.hidden) return;
    if (needsLoad(assets())) loadAll(lastCtx, false);
  }, 60e3);
}

/** Há cotações em falta ou antigas? (os erros não se repetem sozinhos: use "Atualizar") */
/** CURRENCY:BTCEUR → BTC · EUR (mais curto nos cartões) */
const showSym = sym => (sym || '').replace(/^CURRENCY:([A-Z0-9]+?)(EUR|USD)$/, '$1 · $2');

function needsLoad(list) {
  return list.some(a => {
    if (a.type === 'private') return false;
    const r = results[a.id];
    if (!r) return a.type === 'selic' || isCryptoAsset(a) || isConnected();
    return !!r.data && Date.now() - (r.data.at || 0) > ttlOf(a) && (a.type === 'selic' || isCryptoAsset(a) || isConnected());
  });
}

function assetCard(a, principal, r) {
  const res = results[a.id];
  let body;
  if (a.type === 'private') {
    const s = getState().settings;
    body = `<p class="hint">Empresa privada — não está cotada em bolsa, por isso não há preço público. Pode simular com uma taxa bimestral estimada:</p>
      <label class="field"><span>Rendimento bimestral estimado (%)</span><input type="text" inputmode="decimal" data-rate="${a.id}" value="${esc(s.manualRates?.[a.id] || '')}" placeholder="ex.: 3"></label>`;
  } else if (res?.error) body = `<p class="bad">⚠️ ${esc(res.error)}</p>`;
  else if (!res) body = `<p class="hint">${loading ? '⏳ A consultar…' : 'Sem dados — clique em "Atualizar cotações".'}</p>`;
  else {
    const d = res.data;
    body = d.last != null
      ? `<div class="quote"><b class="num">${fmtPrice(d.last, d.currency)}</b>${d.changePct != null ? `<span class="num ${d.changePct >= 0 ? 'good' : 'bad'}">${d.changePct >= 0 ? '▲' : '▼'} ${pct(Math.abs(d.changePct), 2)} hoje</span>` : ''}</div>
        <p class="hint" style="margin-top:4px">${d.yearChange != null ? `12 meses: <span class="${d.yearChange >= 0 ? 'good' : 'bad'}">${d.yearChange >= 0 ? '+' : ''}${pct(d.yearChange)}</span> · ` : ''}${esc(d.source || 'Google Finance')}</p>`
      : `<div class="quote"><b class="num">${pct(d.history?.[d.history.length - 1]?.v / 100, 2)}</b><span class="hint">ao mês (${esc(d.lastDate || '')})</span></div>
        <p class="hint" style="margin-top:4px">Banco Central do Brasil</p>`;
  }
  const final = r != null && principal > 0 ? projectYear(principal, r) : null;
  const clickable = a.type !== 'private';
  const kindLbl = a.custom ? KINDS[a.kind]?.label || 'Ação' : '';
  return `<section class="card asset${clickable ? ' clickable' : ''}${openId === a.id ? ' sel' : ''}" style="--c:${a.color}" data-asset="${esc(a.id)}" ${clickable ? `data-open="${esc(a.id)}" tabindex="0" role="button" aria-expanded="${openId === a.id}"` : ''}>
    <div class="a-top"><span class="a-ico">${a.icon}</span><div style="flex:1;min-width:0"><h3>${esc(a.name)}</h3><span class="badge">${esc(showSym(a.symbol) || (a.type === 'selic' ? 'BCB · Selic' : 'privada'))}</span>${kindLbl ? ` <span class="badge">${esc(kindLbl)}</span>` : ''}</div></div>
    ${menuId === a.id ? `<div class="lp-menu" role="dialog" aria-label="Opções de ${esc(a.name)}">
      <p>Eliminar <b>${esc(a.name)}</b> dos Investimentos?</p>
      <div class="row"><button class="btn danger" type="button" data-del-asset="${esc(a.id)}">🗑️ Eliminar</button><button class="btn" type="button" data-lp-cancel>Cancelar</button></div>
    </div>` : ''}
    <div style="margin:12px 0">${body}</div>
    ${r != null ? `<div class="row" style="justify-content:space-between;align-items:flex-end">
      <div><span class="hint">Média bimestral</span><div class="num ${r >= 0 ? 'good' : 'bad'}" style="font-weight:800">${pct(r, 2)}</div></div>
      <div style="text-align:right"><span class="hint">Em 1 ano</span><div class="a-final num">${final != null ? money(final) : '—'}</div>
      ${final != null ? `<span class="num ${final >= principal ? 'good' : 'bad'}">${final >= principal ? '+' : ''}${money(final - principal)}</span>` : ''}</div>
    </div>` : ''}
  </section>`;
}

async function loadAll(ctx, force) {
  loading = true;
  if (force) { Object.keys(results).forEach(k => delete results[k]); clearCache(); }
  ctx.refresh();
  try { Object.assign(results, await fetchAll(assets())); }
  catch (e) { toast(e.message, 'error'); }
  loading = false;
  ctx.refresh();
}

const fmtPrice = (v, cur) => {
  const dec = Math.abs(v) >= 1 ? 2 : Math.abs(v) >= 0.01 ? 4 : 8; // cripto baratas (DOGE, SHIB) precisam de mais casas
  if (!cur) return new Intl.NumberFormat('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: dec }).format(v); // índices: pontos
  try { return new Intl.NumberFormat('pt-PT', { style: 'currency', currency: cur, minimumFractionDigits: 2, maximumFractionDigits: dec }).format(v); }
  catch { return `${v.toFixed(2)} ${cur}`; }
};

/** Cartão "＋": abre o formulário para acrescentar uma ação, um mercado, uma matéria-prima ou uma criptomoeda. */
function addCard() {
  if (!adding) return `<button type="button" class="card add-asset" id="addOpen" aria-label="Adicionar ação, mercado, matéria-prima ou cripto"><span class="ne-plus">+</span><span>Adicionar ação, mercado, matéria-prima ou cripto</span></button>`;
  const k = KINDS[addKind];
  const have = new Set(assets().map(a => a.id));
  const hidden = (getState().settings.hiddenAssets || []).map(id => DEFAULT_ASSETS.find(a => a.id === id)).filter(Boolean);
  return `<section class="card add-asset open" style="--c:${k.color}">
    <div class="card-head"><h3>＋ Adicionar</h3><button class="btn ghost sm" type="button" id="addClose" aria-label="Fechar">✕</button></div>
    <div class="seg" style="margin-bottom:10px">${Object.entries(KINDS).map(([id, x]) => `<button type="button" class="seg-btn ${id === addKind ? 'on' : ''}" data-kind="${id}">${x.icon} ${x.label}</button>`).join('')}</div>
    <div class="chips" style="margin-bottom:10px">${k.presets.filter(([sym]) => !have.has(sym)).map(([sym, name, ico]) => `<button type="button" class="chip" style="--c:${k.color}" data-preset="${esc(sym)}" data-pname="${esc(name)}" data-pico="${ico}">${ico} ${esc(name)}</button>`).join('')}</div>
    <form id="addForm" class="grid g2" style="gap:8px">
      <label class="field"><span>Símbolo (Google Finance)</span><input type="text" name="sym" placeholder="${esc(k.hint.split('ex.: ')[1]?.split(',')[0] || '')}" autocapitalize="characters" autocomplete="off" required></label>
      <label class="field"><span>Nome (escreva para ver sugestões)</span><input type="text" name="name" placeholder="ex.: ${addKind === 'cripto' ? 'Bitcoin' : addKind === 'materia' ? 'ouro' : addKind === 'mercado' ? 'S&P 500' : 'Microsoft'}" autocomplete="off"></label>
      <div class="sugg" id="addSugg" role="listbox" aria-label="Sugestões" style="grid-column:1/-1"></div>
      <button class="btn primary" style="grid-column:1/-1">Adicionar ${esc(k.label.toLowerCase())}</button>
    </form>
    <p class="hint" style="margin-top:8px">${esc(k.hint)}.</p>
    ${hidden.length ? `<p class="hint" style="margin-top:8px">Repor: ${hidden.map(a => `<button type="button" class="chip" data-restore="${esc(a.id)}">${a.icon} ${esc(a.name)}</button>`).join(' ')}</p>` : ''}
  </section>`;
}

function wireAdd(el, ctx) {
  el.querySelector('#addOpen')?.addEventListener('click', () => {
    adding = true; addKind = 'acao';
    Promise.resolve(ctx.refresh()).then(() => el.querySelector('#addForm [name=sym]')?.focus());
  });
  el.querySelector('#addClose')?.addEventListener('click', () => { adding = false; ctx.refresh(); });
  el.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => { addKind = b.dataset.kind; ctx.refresh(); });
  el.querySelectorAll('[data-preset]').forEach(b => b.onclick = () => { if (addAsset(b.dataset.preset, b.dataset.pname, addKind, b.dataset.pico)) { adding = false; ctx.refresh(); } });
  el.querySelectorAll('[data-restore]').forEach(b => b.onclick = () => { addAsset(b.dataset.restore, '', 'acao'); ctx.refresh(); });
  const f = el.querySelector('#addForm');
  const box = el.querySelector('#addSugg');
  if (f && box) {
    // Sugestões enquanto escreve o nome ou o símbolo (toque numa para a adicionar).
    const show = e => {
      const have = new Set(assets().map(a => a.id));
      const list = suggestTickers(e.target.value).filter(x => !have.has(x.symbol));
      box.innerHTML = list.map(x => `<button type="button" class="sugg-item" role="option" style="--c:${KINDS[x.kind].color}" data-sugg="${esc(x.symbol)}" data-sname="${esc(x.name)}" data-skind="${x.kind}">
        <span class="s-ico">${KINDS[x.kind].icon}</span><span class="s-name">${esc(x.name)}</span><span class="s-sym">${esc(x.symbol.replace(/^CURRENCY:/, '').replace(/EUR$/, ' · €'))}</span><span class="s-kind">${KINDS[x.kind].label}</span></button>`).join('')
        || (e.target.value.trim().length >= 2 ? `<p class="hint">Sem sugestões — pode escrever o símbolo exato do Google Finance.</p>` : '');
    };
    f.sym.addEventListener('input', show);
    f.name.addEventListener('input', show);
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-sugg]');
      if (b && addAsset(b.dataset.sugg, b.dataset.sname, b.dataset.skind)) { adding = false; ctx.refresh(); }
    });
  }
  if (f) f.onsubmit = e => { e.preventDefault(); if (addAsset(f.sym.value, f.name.value, addKind)) { adding = false; ctx.refresh(); } };
}

/** Pressionar e manter (ou clique direito) num cartão mostra a opção de o eliminar. */
function wireLongPress(el, ctx) {
  el.querySelectorAll('[data-asset]').forEach(c => {
    let timer = null, x0 = 0, y0 = 0;
    const show = () => { c.dataset.lp = '1'; menuId = c.dataset.asset; navigator.vibrate?.(30); ctx.refresh(); };
    c.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.closest('input, button, a, label, .lp-menu')) return;
      x0 = e.clientX; y0 = e.clientY; c.dataset.lp = '';
      timer = setTimeout(show, 600);
    });
    const cancel = () => { clearTimeout(timer); timer = null; };
    c.addEventListener('pointerup', cancel);
    c.addEventListener('pointerleave', cancel);
    c.addEventListener('pointercancel', cancel);
    c.addEventListener('pointermove', e => { if (timer && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) cancel(); });
    c.addEventListener('contextmenu', e => { if (e.target.closest('input, textarea')) return; e.preventDefault(); cancel(); show(); });
  });
  el.querySelectorAll('[data-del-asset]').forEach(b => b.onclick = e => { e.stopPropagation(); removeAsset(b.dataset.delAsset); });
  el.querySelectorAll('[data-lp-cancel]').forEach(b => b.onclick = e => { e.stopPropagation(); menuId = ''; ctx.refresh(); });
}

/** Painel de detalhe: gráfico de desempenho dos últimos 12 meses e números principais. */
function detailHtml(a, principal, r) {
  const d = results[a.id]?.data;
  const isStock = a.type === 'stock';
  const [ex, tk] = a.symbol?.includes(':') ? a.symbol.split(':') : [d?.exchange, a.symbol];
  const pair = ex === 'CURRENCY' && tk?.length > 3 ? `${tk.slice(0, -3)}-${tk.slice(-3)}` : ''; // CURRENCY:BTCEUR → BTC-EUR
  const gfLink = !isStock ? '' : pair ? `https://www.google.com/finance/quote/${encodeURIComponent(pair)}`
    : ex && tk ? `https://www.google.com/finance/quote/${encodeURIComponent(tk)}:${encodeURIComponent(ex)}` : '';
  const stat = (lbl, val, cls = '') => `<div class="kpi" style="--c:${a.color}"><div class="lbl">${lbl}</div><div class="val num ${cls}" style="font-size:1.2rem">${val}</div></div>`;
  return `<section class="card asset-detail" id="assetDetail" style="--c:${a.color}">
    <div class="card-head"><h2>${a.icon} ${esc(d?.name || a.name)} <span class="badge">${esc(showSym(a.symbol) || 'BCB · Selic')}</span></h2>
      <button class="btn ghost sm" id="closeDetail" aria-label="Fechar">✕</button></div>
    ${!d ? `<p class="hint">${results[a.id]?.error ? '⚠️ ' + esc(results[a.id].error) : loading ? '⏳ A consultar…' : 'Sem dados — toque em "Atualizar cotações online".'}</p>` : `
    <div class="grid g4" style="margin-bottom:14px">
      ${isStock ? `${stat('Cotação', fmtPrice(d.last, d.currency))}
      ${stat('Hoje', d.changePct != null ? (d.changePct >= 0 ? '+' : '') + pct(d.changePct, 2) : '—', d.changePct >= 0 ? 'good' : 'bad')}
      ${stat('12 meses', d.yearChange != null ? (d.yearChange >= 0 ? '+' : '') + pct(d.yearChange) : '—', d.yearChange >= 0 ? 'good' : 'bad')}
      ${stat('Mín. – máx. 12 meses', `<span style="font-size:.9rem">${fmtPrice(d.low, '')} – ${fmtPrice(d.high, d.currency)}</span>`)}`
      : `${stat('Última taxa mensal', pct(d.history[d.history.length - 1]?.v / 100, 2))}
      ${stat('Acumulado 12 meses', pct(d.history.reduce((m, x) => m * (1 + x.v / 100), 1) - 1), 'good')}
      ${stat('Média bimestral', pct(d.avgBi, 2), 'good')}
      ${stat('Em 1 ano', principal > 0 ? money(projectYear(principal, d.avgBi)) : '—')}`}
    </div>
    <div class="chart-box"><canvas id="detailChart"></canvas></div>
    <p class="hint" style="margin-top:10px">Bimestres (mais recente → antigo): ${d.bimonthly.map(x => `<span class="${x >= 0 ? 'good' : 'bad'}">${pct(x)}</span>`).join(' · ')}
      ${r != null && principal > 0 && isStock ? ` · Simulação: ${money(principal)} → <b>${money(projectYear(principal, r))}</b> em 1 ano` : ''}</p>
    <p class="hint" style="margin-top:6px">Fonte: ${esc(d.source)}${gfLink ? ` · <a href="${gfLink}" target="_blank" rel="noopener">abrir no Google Finance ↗</a>` : ''}</p>`}
  </section>`;
}

function drawDetail(el, a) {
  const d = a && results[a.id]?.data;
  const canvas = el.querySelector('#detailChart');
  if (!d || !canvas || !d.history?.length) return;
  const isStock = a.type === 'stock';
  const labels = d.history.map(h => isStock ? `${h.d.slice(8, 10)}/${h.d.slice(5, 7)}/${h.d.slice(2, 4)}` : monthLabel(h.d.slice(0, 7), true));
  const up = isStock ? d.last >= d.history[0].v : true;
  const line = up ? '#4cd964' : '#ff5c8a';
  makeChart(canvas, isStock ? {
    type: 'line',
    data: { labels, datasets: [{ data: d.history.map(h => h.v), borderColor: line, backgroundColor: line + '22', fill: true, tension: 0.25, pointRadius: 0, pointHitRadius: 8, borderWidth: 2 }] },
    options: {
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ' ' + fmtPrice(c.raw, d.currency) } } },
      scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 7 } }, y: { ticks: { callback: v => fmtPrice(v, d.currency) } } },
    },
  } : {
    type: 'bar',
    data: { labels, datasets: [{ data: d.history.map(h => h.v), backgroundColor: a.color, borderRadius: 6 }] },
    options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ` ${String(c.raw).replace('.', ',')}% ao mês` } } }, scales: { x: { grid: { display: false } }, y: { ticks: { callback: v => v + '%' } } } },
  });
}
