import { getState, updateSettings, savingOf, totalSavings, monthLabel } from '../store.js';
import { DEFAULT_ASSETS, fetchAsset, getCached, projectYear } from '../invest.js';
import { pageHead, money, pct, esc, toast, readNum } from '../ui.js';
import { makeChart } from '../charts.js';

let base = 'acum';     // acum | mes | custom
let custom = 1000;
const results = {};    // id -> {data} | {error}
let loading = false;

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
    ${!s.alphaKey ? `<p class="notice" style="margin-top:12px">🔑 Para cotações de ações (Apple, Tesla, Google) adicione uma chave gratuita da <a href="https://www.alphavantage.co/support/#api-key" target="_blank" rel="noopener">Alpha Vantage</a> em <a href="#definicoes">Definições</a>. O Tesouro Selic funciona sem chave.</p>` : ''}
  </section>

  <div class="grid g3">
    ${list.map(a => assetCard(a, principal, rateOf(a))).join('')}
  </div>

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
  el.querySelectorAll('[data-rmasset]').forEach(b => b.onclick = () => updateSettings(st => { st.customAssets = st.customAssets.filter(x => x !== b.dataset.rmasset); }));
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

  if (!loading && list.some(a => a.type !== 'private' && !results[a.id] && (a.type === 'selic' || s.alphaKey))) loadAll(ctx, false);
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
    body = `<div class="row" style="justify-content:space-between"><span class="hint">${d.last != null ? `Cotação: <b>${d.last.toFixed(2)} ${d.currency}</b>` : 'Taxa Selic mensal'}</span><span class="hint">${esc(d.lastDate || '')}</span></div>
      <p class="hint" style="margin-top:6px">Bimestres (mais recente → antigo): ${d.bimonthly.map(x => `<span class="${x >= 0 ? 'good' : 'bad'}">${pct(x)}</span>`).join(' · ')}</p>`;
  }
  const final = r != null && principal > 0 ? projectYear(principal, r) : null;
  return `<section class="card asset" style="--c:${a.color}">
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
  const key = getState().settings.alphaKey;
  if (force) Object.keys(results).forEach(k => delete results[k]);
  if (force) Object.keys(localStorage).filter(k => k.startsWith('lifeinvest.mkt.')).forEach(k => localStorage.removeItem(k));
  ctx.refresh();
  for (const a of assets()) {
    if (a.type === 'private') continue;
    try { results[a.id] = { data: await fetchAsset(a, key) }; }
    catch (e) { results[a.id] = { error: e.message }; }
  }
  loading = false;
  ctx.refresh();
}
