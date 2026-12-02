import { CONFIG } from '../config.js';
import { getState, subscribe, thisMonth, addMonths, monthLabel, isDemo, exitDemo } from './store.js';
import { SECTIONS, $, toast } from './ui.js';
import { destroyCharts } from './charts.js';
import { isConnected, isConfigured, onStatus, connect, sync, startAutoSync } from './google.js';
import { startDailyCheck, showBanner, clearBanner } from './updates.js';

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
  demoBar();
  syncPill();
}

// Faixa do Modo Demo (por cima do conteúdo, em todas as páginas).
function demoBar() {
  let bar = $('#demoBar');
  if (!isDemo()) { bar?.remove(); document.body.classList.remove('demo'); return; }
  document.body.classList.add('demo');
  if (bar) return;
  bar = document.createElement('div');
  bar.id = 'demoBar';
  bar.innerHTML = '<span>🎭 <b>Modo Demo</b> — dados fictícios. Nada é guardado nem enviado.</span><button class="btn sm" type="button">Sair do Modo Demo</button>';
  bar.querySelector('button').onclick = leaveDemo;
  $('#banner').before(bar);
}
export function leaveDemo() { exitDemo(); toast('Saiu do Modo Demo: os seus dados estão de volta', 'ok'); }

// Indicador de sincronização no topo (no telemóvel mostra só o ícone). Tocar: liga o Google ou sincroniza já.
let lastStatus = '';
function syncPill(status) {
  if (status) lastStatus = status;
  const el = $('#syncStatus');
  const m = getState().meta;
  let ico, txt;
  if (isDemo()) { ico = '🎭'; txt = 'Modo Demo — nada é guardado'; }
  else if (!isConfigured()) { ico = '☁️'; txt = 'Google por configurar'; }
  else if (lastStatus === 'syncing') { ico = '🔄'; txt = 'A sincronizar…'; }
  else if (lastStatus === 'error' && isConnected()) { ico = '⚠️'; txt = 'Erro de sincronização — tocar para tentar'; }
  else if (!isConnected()) { ico = m.dirty ? '⚠️' : '⭕'; txt = m.dirty ? 'Alterações por enviar — tocar para ligar' : 'Google desligado — tocar para ligar'; }
  else {
    ico = m.dirty ? '⏳' : '✅';
    txt = m.lastSync ? `Sincronizado às ${new Date(m.lastSync).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}` : 'Google ligado';
  }
  el.innerHTML = `<span class="sp-ico">${ico}</span><span class="sp-txt">${txt}</span>`;
  el.title = txt;
  el.classList.toggle('warn', ico === '⚠️');
}

async function onPillClick() {
  if (isDemo()) { if (confirm('Sair do Modo Demo e voltar aos seus dados?')) leaveDemo(); return; }
  if (!isConfigured()) { ctx.go('definicoes'); return; }
  try {
    if (!isConnected()) await connect();
    const r = await sync();
    toast({ pulled: '📥 Dados novos recebidos', pushed: '📤 Alterações enviadas', both: '🔄 Dados enviados e recebidos', same: '✅ Tudo sincronizado' }[r], 'ok');
  } catch (e) { toast(e.message, 'error'); }
}

// Dados que chegam do outro telemóvel não apagam o que está a ser escrito: espera que termine.
let renderLater = false;
const editing = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && $('#main').contains(a); };

function init() {
  const theme = getState().settings.theme;
  document.documentElement.dataset.theme = theme === 'light' ? 'light' : 'dark';
  buildNav();
  $('#prevMonth').onclick = () => ctx.setMonth(addMonths(ctx.month, -1));
  $('#nextMonth').onclick = () => ctx.setMonth(addMonths(ctx.month, 1));
  $('#monthInput').onchange = e => e.target.value && ctx.setMonth(e.target.value);
  window.addEventListener('hashchange', render);
  subscribe((s, reason) => {
    if (reason === 'remote' && editing()) { renderLater = true; return; }
    render();
  });
  document.addEventListener('focusout', () => setTimeout(() => { if (renderLater && !editing()) { renderLater = false; render(); } }, 400));
  $('#syncStatus').onclick = onPillClick;
  onStatus(status => {
    syncPill(status);
    if (status === 'pending' && !isConnected() && !isDemo()) {
      showBanner('⚠️ Há alterações por enviar para o Google (a sessão Google expira ao fim de 1 hora).', 'Ligar e enviar', onPillClick);
    } else if (status === 'synced' || status === 'connected') clearBanner();
  });
  syncPill();
  setInterval(() => syncPill(), 30_000);

  if (new URLSearchParams(location.search).has('share')) {
    sessionStorage.setItem('lifeinvest.share', '1');
    history.replaceState(null, '', location.pathname + '#gastos');
  }
  render();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(e => console.warn('SW', e));
  }
  startAutoSync();
  startDailyCheck();
}

init();
