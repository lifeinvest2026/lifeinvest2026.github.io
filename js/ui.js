import { getState } from './store.js';

export const SECTIONS = [
  { id: 'inicio', label: 'Início', icon: '🏠', color: '#1e90ff', desc: 'Resumo do mês' },
  { id: 'renda', label: 'Renda', icon: '💰', color: '#4cd964', desc: 'Entradas de dinheiro do mês' },
  { id: 'poupanca', label: 'Poupança', icon: '🐷', color: '#4fc3f7', desc: 'Quanto guarda e a % da renda' },
  { id: 'gastos', label: 'Gastos', icon: '🧾', color: '#ff5c8a', desc: 'Fotos, faturas, ficheiros e notas' },
  { id: 'economia', label: 'Economia', icon: '📊', color: '#c792ff', desc: 'Gráficos e comparação de meses' },
  { id: 'projecoes', label: 'Projeções', icon: '🔭', color: '#ffc72c', desc: 'O futuro das suas economias' },
  { id: 'investimentos', label: 'Investimentos', icon: '📈', color: '#00a39a', desc: 'Simular a poupança em ações' },
  { id: 'definicoes', label: 'Definições', icon: '⚙️', color: '#8a9eb0', desc: 'Google, moeda, backups' },
];

export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function money(v, opts = {}) {
  const s = getState().settings;
  try {
    return new Intl.NumberFormat(s.locale || 'pt-PT', { style: 'currency', currency: s.currency || 'EUR', ...opts }).format(Number(v) || 0);
  } catch { return (Number(v) || 0).toFixed(2); }
}
export const moneyShort = v => money(v, { maximumFractionDigits: 0 });
export const pct = (v, d = 1) => (isFinite(v) ? (v * 100).toFixed(d).replace('.', ',') + '%' : '—');

export function toast(msg, type = 'info') {
  const box = document.getElementById('toast');
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.classList.add('out'), 3400);
  setTimeout(() => el.remove(), 3900);
}

export function pageHead(sectionId, subtitle) {
  const s = SECTIONS.find(x => x.id === sectionId);
  return `<div class="page-head" style="--accent:${s.color}">
    <div class="page-icon">${s.icon}</div>
    <div><h1>${esc(s.label)}</h1><p>${esc(subtitle || s.desc)}</p></div>
  </div>`;
}

export function emptyState(icon, text) {
  return `<div class="empty"><span class="big">${icon}</span>${text}</div>`;
}

const scripts = new Map();
export function loadScript(src) {
  if (!scripts.has(src)) {
    scripts.set(src, new Promise((res, rej) => {
      const s = document.createElement('script');
      // Sem crossOrigin: o script de login da Google não envia cabeçalhos CORS e seria bloqueado.
      s.src = src; s.async = true;
      s.onload = res;
      s.onerror = () => { scripts.delete(src); rej(new Error('Sem ligação para carregar ' + src.split('/')[2])); };
      document.head.appendChild(s);
    }));
  }
  return scripts.get(src);
}

/** Lê o valor numérico de um input (aceita vírgula). */
export function readNum(input) {
  const v = parseFloat(String(input.value).replace(/\s/g, '').replace(',', '.'));
  return isFinite(v) ? Math.round(v * 100) / 100 : NaN;
}
