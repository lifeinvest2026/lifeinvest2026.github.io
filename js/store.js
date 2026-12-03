// Estado da app guardado localmente (localStorage) e sincronizado com Google Sheets.
// Vários dispositivos podem usar a mesma conta: a sincronização JUNTA os dados (ver mergeData),
// cada registo tem a hora da última alteração e os registos apagados ficam marcados ("deleted").
const KEY = 'lifeinvest.data.v1';

const blank = () => ({
  incomes: [],    // {id, month:'YYYY-MM', date, desc, amount, updatedAt}
  expenses: [],   // {id, date, category, desc, merchant, amount, source, items:[{desc,price}], link, updatedAt}
  savings: {},    // {'YYYY-MM': valor}
  savingsTs: {},  // {'YYYY-MM': hora da última alteração}
  deleted: {},    // {id: hora em que foi apagado}
  settings: {
    currency: 'EUR', locale: 'pt-PT', googleClientId: '',
    customAssets: [], manualRates: {}, learned: {}, theme: 'dark', syncMinutes: 2,
  },
  meta: { updatedAt: 0, dirty: false, lastDailyCheck: '', lastSync: 0, sheetId: '', folderId: '', receiptsFolderId: '', googleEmail: '', trashFiles: [] },
});

// ---------- formato normalizado (igual no telemóvel e no Google Sheet) ----------
const num = v => { const n = Number(String(v ?? '').replace(',', '.')); return isFinite(n) ? Math.round(n * 100) / 100 : 0; };
export const normIncome = r => ({
  id: String(r.id), month: String(r.month || '').slice(0, 7), date: String(r.date || ''), desc: String(r.desc || ''),
  amount: num(r.amount), updatedAt: Number(r.updatedAt) || 0,
});
export const normExpense = r => ({
  id: String(r.id), date: String(r.date || ''), category: String(r.category || 'outros'), desc: String(r.desc || ''),
  merchant: String(r.merchant || ''), amount: num(r.amount), source: String(r.source || ''),
  items: (Array.isArray(r.items) ? r.items : []).map(i => ({ desc: String(i?.desc || ''), price: num(i?.price) })),
  link: String(r.link || ''), updatedAt: Number(r.updatedAt) || 0,
});

function load() {
  const b = blank();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw);
      const s = { ...b, ...d, settings: { ...b.settings, ...d.settings }, meta: { ...b.meta, ...d.meta } };
      s.incomes = (s.incomes || []).map(normIncome);
      s.expenses = (s.expenses || []).map(normExpense);
      s.savingsTs = s.savingsTs || {};
      s.deleted = s.deleted || {};
      delete s.settings.alphaKey; // a Alpha Vantage deixou de ser usada (cotações do Google Finance)
      // Dados gravados antes da sincronização por junção: ainda não foram juntados com o Google.
      if (!('dirty' in (d.meta || {})) && (s.incomes.length || s.expenses.length || Object.keys(s.savings).length)) s.meta.dirty = true;
      return s;
    }
  } catch (e) { console.warn('Falha ao ler dados locais', e); }
  return b;
}

let state = load();
const subs = new Set();
const localSubs = new Set();

// Modo Demo: dados fictícios só em memória. Nada é gravado no telemóvel nem enviado ao Google;
// sair do Modo Demo (ou fechar a app) volta aos dados reais, que ficaram intactos.
let demo = false;
export const isDemo = () => demo;
export function enterDemo(data) {
  if (demo) return;
  demo = true;
  const b = blank();
  state = {
    ...b, settings: { ...state.settings, currency: 'EUR', locale: 'pt-PT' },
    incomes: data.incomes.map(normIncome), expenses: data.expenses.map(normExpense),
    savings: { ...data.savings },
  };
  notify('remote');
}
export function exitDemo() {
  if (!demo) return;
  demo = false;
  state = load();
  notify('remote');
}

function save() {
  if (demo) return;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('Falha ao guardar', e); }
}
function notify(reason) { subs.forEach(f => { try { f(state, reason); } catch (e) { console.error(e); } }); }

export const getState = () => state;
/** f(state, reason) — reason: 'local' | 'remote' | 'settings' */
export const subscribe = f => { subs.add(f); return () => subs.delete(f); };
/** Chamado só quando o utilizador altera dados neste dispositivo (para enviar ao Google). */
export const onLocalChange = f => { localSubs.add(f); return () => localSubs.delete(f); };

/** Alteração feita neste dispositivo: fica marcada como "por enviar". */
export function update(fn) {
  fn(state);
  state.meta.updatedAt = Date.now();
  state.meta.dirty = true;
  save(); notify('local');
  localSubs.forEach(f => { try { f(state); } catch (e) { console.error(e); } });
}
/** Altera definições/meta sem marcar os dados como modificados. */
export function updateSettings(fn) { fn(state.settings, state.meta); save(); notify('settings'); }
export function updateMeta(fn) { fn(state.meta); save(); }

// ---------- operações sobre os dados (marcam a hora de cada alteração) ----------
export function addIncomes(list) {
  const t = Date.now();
  update(s => list.forEach(i => s.incomes.push(normIncome({ ...i, updatedAt: t }))));
}
export function addExpenses(list) {
  const t = Date.now();
  update(s => list.forEach(e => s.expenses.push(normExpense({ ...e, updatedAt: t }))));
}
export function removeIncome(id) {
  update(s => { s.incomes = s.incomes.filter(i => i.id !== id); s.deleted[id] = Date.now(); });
}
export function removeExpense(id) {
  const fileId = driveFileId(state.expenses.find(e => e.id === id)?.link);
  update(s => {
    s.expenses = s.expenses.filter(e => e.id !== id); s.deleted[id] = Date.now();
    // A foto/PDF do recibo no Drive vai para o lixo na próxima sincronização.
    if (fileId && !demo) s.meta.trashFiles = [...new Set([...(s.meta.trashFiles || []), fileId])];
  });
}
/** Id do ficheiro no Drive a partir do link guardado (…/file/d/ID/view ou ?id=ID). */
export function driveFileId(link) {
  const m = String(link || '').match(/\/d\/([\w-]{10,})|[?&]id=([\w-]{10,})/);
  return m ? (m[1] || m[2]) : '';
}
/** valor 0 = sem poupança nesse mês (fica registado para chegar aos outros dispositivos). */
export function setSaving(month, value) {
  update(s => { s.savings[month] = num(value); s.savingsTs[month] = Date.now(); });
}
/** Importar cópia de segurança: junta aos dados atuais (não apaga nada). */
export function importData(d) {
  const t = Date.now();
  const incoming = {
    incomes: (d.incomes || []).map(i => normIncome({ ...i, updatedAt: t })),
    expenses: (d.expenses || []).map(e => normExpense({ ...e, updatedAt: t })),
    savings: d.savings || {},
    savingsTs: Object.fromEntries(Object.keys(d.savings || {}).map(k => [k, t])),
    deleted: {},
  };
  update(s => Object.assign(s, mergeData(incoming, snapshotData())));
}
/** Apaga os dados DESTE dispositivo; voltam a ser carregados do Google na sincronização seguinte. */
export function resetAll() {
  const keep = state.settings, email = state.meta.googleEmail;
  state = blank(); state.settings = keep; state.meta.googleEmail = email;
  save(); notify('remote');
}

// ---------- sincronização por junção ----------
export const snapshotData = () => JSON.parse(JSON.stringify({
  incomes: state.incomes, expenses: state.expenses, savings: state.savings, savingsTs: state.savingsTs, deleted: state.deleted,
}));
/** Aplica dados vindos do Google (não conta como alteração local). */
export function applyData(d) {
  state.incomes = d.incomes; state.expenses = d.expenses; state.savings = d.savings;
  state.savingsTs = d.savingsTs; state.deleted = d.deleted;
  save(); notify('remote');
}

/**
 * Junta duas cópias dos dados (deste telemóvel e do Google Sheet):
 * - registos que só existem num lado são mantidos;
 * - o mesmo registo nos dois lados: fica a versão alterada mais recentemente (empate: a do Google);
 * - registos apagados em qualquer lado são removidos dos dois.
 */
export function mergeData(local, remote) {
  const deleted = { ...(remote.deleted || {}) };
  for (const [id, t] of Object.entries(local.deleted || {})) deleted[id] = Math.max(Number(t) || 0, Number(deleted[id]) || 0);
  const list = (l, r, norm) => {
    const map = new Map();
    for (const rec of r || []) map.set(String(rec.id), norm(rec));
    for (const rec of l || []) {
      const cur = map.get(String(rec.id));
      if (!cur || (Number(rec.updatedAt) || 0) > cur.updatedAt) map.set(String(rec.id), norm(rec));
    }
    return [...map.values()].filter(x => !deleted[x.id]);
  };
  const savings = {}, savingsTs = {};
  for (const src of [remote, local]) {
    for (const [m, v] of Object.entries(src.savings || {})) {
      const t = Number((src.savingsTs || {})[m]) || 0;
      if (!(m in savings) || t > savingsTs[m]) { savings[m] = num(v); savingsTs[m] = t; }
    }
  }
  return { incomes: list(local.incomes, remote.incomes, normIncome), expenses: list(local.expenses, remote.expenses, normExpense), savings, savingsTs, deleted };
}

/** Forma canónica para comparar duas cópias dos dados. */
export function canon(d) {
  const byId = (a, norm) => (a || []).map(norm).sort((x, y) => x.id.localeCompare(y.id));
  return JSON.stringify({
    i: byId(d.incomes, normIncome), e: byId(d.expenses, normExpense),
    s: Object.keys(d.savings || {}).sort().map(k => [k, num(d.savings[k]), Number((d.savingsTs || {})[k]) || 0]),
    x: Object.keys(d.deleted || {}).sort().map(k => [k, Number(d.deleted[k]) || 0]),
  });
}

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
  Object.entries(state.savings).forEach(([k, v]) => { if (Number(v) > 0) s.add(k); });
  return [...s].sort();
}
