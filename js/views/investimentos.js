import { getState, updateSettings, savingOf, totalSavings, monthLabel } from '../store.js';
import { DEFAULT_ASSETS, fetchAll, getCached, clearCache, projectYear } from '../invest.js';
import { isConnected } from '../google.js';
import { pageHead, money, pct, esc, toast, readNum } from '../ui.js';
import { makeChart } from '../charts.js';

let base = 'acum';     // acum | mes | custom
let custom = 1000;
const results = {};    // id -> {data} | {error}
let loading = false;
let openId = '';       // ativo com o detalhe (gráfico de desempenho) aberto

function assets() {
  const s = getState().settings;
  return [...DEFAULT_ASSETS, ...(s.customAssets || []).map(sym => ({ id: sym, name: sym, symbol: sym, icon: '📊', type: 'stock', color: '#7C3AED', custom: true }))];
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
    <p class="hint" style="margin-top:10px">👆 Toque num ativo para ver o gráfico de desempenho.</p>
  </section>

  <div class="grid g3">
    ${list.map(a => assetCard(a, principal, rateOf(a))).join('')}
  </div>
  ${openId && list.some(a => a.id === openId) ? detailHtml(list.find(a => a.id === openId), principal, rateOf(list.find(a => a.id === openId))) : ''}

  <section class="card">
    <div class="card-head"><h2>🏁 Valor final após 1 ano</h2>
      <form id="addTicker" class="row"><input type="text" name="sym" placeholder="Adicionar ação (ex.: MSFT)" style="width:200px"><button class="btn sm">➕</button></form>
    </div>
    <div class="chart-box"><canvas id="cmpChart"></canvas></div>
    <p class="hint" style="margin-top:12px">ℹ️ Simulação educativa: rendimento médio de 6 bimestres (últimos 12 meses) aplicado aos próximos 6 bimestres. Rendimentos passados não garantem rendimentos futuros; ações em USD e Tesouro em BRL — câmbio e impostos não incluídos. Não é aconselhamento financeiro.</p>
  </section>`;

  el.querySelectorAll('[data-base]').forEach(b => b.onclick = () => { base = b.dataset.base; ctx.refresh(); });
  const cv = el.querySelector('#customVal');
  if (cv) cv.onchange = () => { const v = readNum(cv); if (v >= 0) { custom = v; ctx.refresh(); } };
  el.querySelector('#load').onclick = () => loadAll(ctx, true);
  el.querySelectorAll('[data-rate]').forEach(inp => inp.onchange = () => updateSettings(st => { st.manualRates = { ...st.manualRates, [inp.dataset.rate]: inp.value.replace(',', '.') }; }));
  el.querySelectorAll('[data-rmasset]').forEach(b => b.onclick = e => { e.stopPropagation(); if (openId === b.dataset.rmasset) openId = ''; updateSettings(st => { st.customAssets = st.customAssets.filter(x => x !== b.dataset.rmasset); }); });
  el.querySelectorAll('[data-open]').forEach(c => {
    const toggle = e => {
      if (e.target.closest('input, button, a, label')) return;
      openId = openId === c.dataset.open ? '' : c.dataset.open;
      Promise.resolve(ctx.refresh()).then(() => el.querySelector('#assetDetail')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    };
    c.onclick = toggle;
    c.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(e); } };
  });
  el.querySelector('#closeDetail')?.addEventListener('click', () => { openId = ''; ctx.refresh(); });
  drawDetail(el, list.find(a => a.id === openId));
  el.querySelector('#addTicker').onsubmit = e => {
    e.preventDefault();
    const sym = e.target.sym.value.trim().toUpperCase();
    if (!/^[A-Z0-9.\-]{1,12}$/.test(sym)) { toast('Símbolo inválido', 'error'); return; }
    if (assets().some(a => a.id === sym)) { toast('Já está na lista'); return; }
    updateSettings(st => { st.customAssets = [...(st.customAssets || []), sym]; });
  };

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

  if (!loading && list.some(a => a.type !== 'private' && !results[a.id] && (a.type === 'selic' || isConnected()))) loadAll(ctx, false);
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
        <p class="hint" style="margin-top:4px">${d.yearChange != null ? `12 meses: <span class="${d.yearChange >= 0 ? 'good' : 'bad'}">${d.yearChange >= 0 ? '+' : ''}${pct(d.yearChange)}</span> · ` : ''}Google Finance</p>`
      : `<div class="quote"><b class="num">${pct(d.history?.[d.history.length - 1]?.v / 100, 2)}</b><span class="hint">ao mês (${esc(d.lastDate || '')})</span></div>
        <p class="hint" style="margin-top:4px">Banco Central do Brasil</p>`;
  }
  const final = r != null && principal > 0 ? projectYear(principal, r) : null;
  const clickable = a.type !== 'private';
  return `<section class="card asset${clickable ? ' clickable' : ''}${openId === a.id ? ' sel' : ''}" style="--c:${a.color}" ${clickable ? `data-open="${esc(a.id)}" tabindex="0" role="button" aria-expanded="${openId === a.id}"` : ''}>
    <div class="a-top"><span class="a-ico">${a.icon}</span><div style="flex:1"><h3>${esc(a.name)}</h3><span class="badge">${a.symbol || (a.type === 'selic' ? 'BCB · Selic' : 'privada')}</span></div>
      ${a.custom ? `<button class="btn ghost sm" data-rmasset="${a.id}" aria-label="Remover">✕</button>` : ''}</div>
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
  try { return new Intl.NumberFormat('pt-PT', { style: 'currency', currency: cur || 'USD' }).format(v); }
  catch { return `${v.toFixed(2)} ${cur || ''}`; }
};

/** Painel de detalhe: gráfico de desempenho dos últimos 12 meses e números principais. */
function detailHtml(a, principal, r) {
  const d = results[a.id]?.data;
  const isStock = a.type === 'stock';
  const gfLink = isStock && d?.exchange ? `https://www.google.com/finance/quote/${encodeURIComponent(a.symbol)}:${encodeURIComponent(d.exchange)}` : '';
  const stat = (lbl, val, cls = '') => `<div class="kpi" style="--c:${a.color}"><div class="lbl">${lbl}</div><div class="val num ${cls}" style="font-size:1.2rem">${val}</div></div>`;
  return `<section class="card asset-detail" id="assetDetail" style="--c:${a.color}">
    <div class="card-head"><h2>${a.icon} ${esc(d?.name || a.name)} <span class="badge">${esc(a.symbol || 'BCB · Selic')}</span></h2>
      <button class="btn ghost sm" id="closeDetail" aria-label="Fechar">✕</button></div>
    ${!d ? `<p class="hint">${results[a.id]?.error ? '⚠️ ' + esc(results[a.id].error) : loading ? '⏳ A consultar…' : 'Sem dados — toque em "Atualizar cotações online".'}</p>` : `
    <div class="grid g4" style="margin-bottom:14px">
      ${isStock ? `${stat('Cotação', fmtPrice(d.last, d.currency))}
      ${stat('Hoje', d.changePct != null ? (d.changePct >= 0 ? '+' : '') + pct(d.changePct, 2) : '—', d.changePct >= 0 ? 'good' : 'bad')}
      ${stat('12 meses', d.yearChange != null ? (d.yearChange >= 0 ? '+' : '') + pct(d.yearChange) : '—', d.yearChange >= 0 ? 'good' : 'bad')}
      ${stat('Mín. – máx. 12 meses', `<span style="font-size:.9rem">${d.low.toFixed(2).replace('.', ',')} – ${fmtPrice(d.high, d.currency)}</span>`)}`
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
