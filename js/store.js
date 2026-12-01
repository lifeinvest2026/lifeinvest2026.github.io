// Estado da app guardado localmente (localStorage) e sincronizado com Google Sheets.
const KEY = 'lifeinvest.data.v1';

const blank = () => ({
  incomes: [],   // {id, month:'YYYY-MM', date, desc, amount}
  expenses: [],  // {id, date, amount, category, desc, merchant, items:[{desc,price}], source, fileName, link}
  savings: {},   // {'YYYY-MM': valor}
  settings: {
    currency: 'EUR', locale: 'pt-PT', alphaKey: '', googleClientId: '',
    customAssets: [], manualRates: {}, learned: {}, theme: 'dark',
  },
  meta: { updatedAt: 0, lastDailyCheck: '', lastSync: 0, sheetId: '', folderId: '', receiptsFolderId: '', googleEmail: '' },
});

function load() {
  const b = blank();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw);
      return { ...b, ...d, settings: { ...b.settings, ...d.settings }, meta: { ...b.meta, ...d.meta } };
    }
  } catch (e) { console.warn('Falha ao ler dados locais', e); }
  return b;
}

let state = load();
const subs = new Set();

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('Falha ao guardar', e); }
}
function notify() { subs.forEach(f => { try { f(state); } catch (e) { console.error(e); } }); }

export const getState = () => state;
export const subscribe = f => { subs.add(f); return () => subs.delete(f); };

/** Altera dados (marca updatedAt para sincronização). */
export function update(fn) { fn(state); state.meta.updatedAt = Date.now(); save(); notify(); }
/** Altera definições/meta sem marcar os dados como modificados. */
export function updateSettings(fn) { fn(state.settings, state.meta); save(); notify(); }
export function updateMeta(fn) { fn(state.meta); save(); }
/** Substitui os dados (vindos do Google Sheets ou de backup). */
export function replaceData(d) {
  state.incomes = d.incomes || [];
  state.expenses = d.expenses || [];
  state.savings = d.savings || {};
  state.meta.updatedAt = d.updatedAt || Date.now();
  save(); notify();
}
export function resetAll() { const keep = state.settings; state = blank(); state.settings = keep; save(); notify(); }

// ---------- datas ----------
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const today = () => new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD local
export const thisMonth = () => today().slice(0, 7);
export function addMonths(key, n) {
  let [y, m] = key.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  y = Math.floor(t / 12); m = (t % 12) + 1;
  return `${y}-${String(m).padStart(2, '0')}`;
}
const MES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MES_LONGO = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export function monthLabel(key, short = false) {
  const [y, m] = key.split('-').map(Number);
  return short ? `${MES[m - 1]} ${String(y).slice(2)}` : `${MES_LONGO[m - 1]} ${y}`;
}
export function monthRange(from, to) {
  const out = []; let k = from;
  while (k <= to && out.length < 600) { out.push(k); k = addMonths(k, 1); }
  return out;
}

// ---------- seletores ----------
export const sum = (arr, f = x => x.amount) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0);
export const incomesIn = m => state.incomes.filter(i => i.month === m);
export const expensesIn = m => state.expenses.filter(e => (e.date || '').slice(0, 7) === m);
export const totalIncome = m => sum(incomesIn(m));
export const totalExpense = m => sum(expensesIn(m));
export const savingOf = m => Number(state.savings[m]) || 0;
export const totalSavings = (upTo = '9999-12') => Object.entries(state.savings).filter(([k]) => k <= upTo).reduce((s, [, v]) => s + (Number(v) || 0), 0);

export function categoryTotals(months) {
  const set = new Set(months), out = {};
  for (const e of state.expenses) {
    if (set.has((e.date || '').slice(0, 7))) out[e.category] = (out[e.category] || 0) + (Number(e.amount) || 0);
  }
  return out;
}
export function dataMonths() {
  const s = new Set();
  state.incomes.forEach(i => s.add(i.month));
  state.expenses.forEach(e => e.date && s.add(e.date.slice(0, 7)));
  Object.keys(state.savings).forEach(k => s.add(k));
  return [...s].sort();
}
