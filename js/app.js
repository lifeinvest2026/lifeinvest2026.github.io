import { CONFIG } from '../config.js';
import { getState, subscribe, thisMonth, addMonths, monthLabel } from './store.js';
import { SECTIONS, $, toast } from './ui.js';
import { destroyCharts } from './charts.js';
import { isConnected, isConfigured, onStatus } from './google.js';
import { startDailyCheck } from './updates.js';

const NAV = SECTIONS.filter(s => s.id !== 'definicoes');

export const ctx = {
  month: sessionStorage.getItem('lifeinvest.month') || thisMonth(),
  setMonth(m) { ctx.month = m; sessionStorage.setItem('lifeinvest.month', m); render(); },
  go(id) { location.hash = id; },
  refresh: () => render(),
};

function buildNav() {
  const link = s => `<a href="#${s.id}" data-id="${s.id}" style="--c:${s.color}"><span class="ico">${s.icon}</span><span>${s.label}</span></a>`;
  $('#sideNav').innerHTML = SECTIONS.map(link).join('');
  $('#bottomNav').innerHTML = NAV.filter(s => s.id !== 'inicio').map(link).join('');
  $('#appVersion').textContent = 'v' + CONFIG.APP_VERSION;
}

const current = () => {
  const id = location.hash.slice(1).split('?')[0];
  return SECTIONS.some(s => s.id === id) ? id : 'inicio';
};

let token = 0, lastRoute = null;
async function render() {
  const id = current();
  const my = ++token;
  let mod;
  try { mod = await import(`./views/${id}.js`); } catch (e) { console.error(e); toast('Erro ao abrir a página', 'error'); return; }
  if (my !== token) return;
  const same = lastRoute === id;
  const y = window.scrollY;
  destroyCharts();
  const main = $('#main');
  main.innerHTML = '';
  main.className = 'view view-' + id;
  try { await mod.render(main, ctx); } catch (e) { console.error(e); main.innerHTML = `<div class="card">Ocorreu um erro: ${e.message}</div>`; }
  document.querySelectorAll('[data-id]').forEach(a => a.classList.toggle('on', a.dataset.id === id));
  $('#monthLabel').textContent = monthLabel(ctx.month);
  $('#monthInput').value = ctx.month;
  window.scrollTo(0, same ? y : 0);
  lastRoute = id;
}

function syncPill(status) {
  const el = $('#syncStatus');
  if (!isConfigured()) { el.textContent = '☁️ Google por configurar'; return; }
  const map = { syncing: '🔄 A sincronizar…', error: '⚠️ Erro de sincronização' };
  el.textContent = map[status] || (isConnected() ? '✅ Google ligado' : '⭕ Google desligado');
}

function init() {
  const theme = getState().settings.theme;
  document.documentElement.dataset.theme = theme === 'light' ? 'light' : 'dark';
  buildNav();
  $('#prevMonth').onclick = () => ctx.setMonth(addMonths(ctx.month, -1));
  $('#nextMonth').onclick = () => ctx.setMonth(addMonths(ctx.month, 1));
  $('#monthInput').onchange = e => e.target.value && ctx.setMonth(e.target.value);
  window.addEventListener('hashchange', render);
  subscribe(() => render());
  onStatus(syncPill);
  syncPill();
  setInterval(() => syncPill(), 60_000);

  if (new URLSearchParams(location.search).has('share')) {
    sessionStorage.setItem('lifeinvest.share', '1');
    history.replaceState(null, '', location.pathname + '#gastos');
  }
  render();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(e => console.warn('SW', e));
  }
  startDailyCheck();
}

init();
