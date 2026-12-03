// Ligação à conta Google: dados no Google Sheets, recibos e atualizações no Google Drive.
// Usa o login oficial da Google (OAuth) — a app nunca vê nem guarda a password.
//
// Sincronização entre dispositivos (ex.: dois telemóveis na mesma conta):
// lê o Google Sheet → junta com os dados deste dispositivo (mergeData) → grava o resultado nos dois lados.
// Corre ao abrir a app, ao voltar a ela, alguns segundos depois de cada alteração e a cada N minutos.
import { CONFIG } from '../config.js';
import { getState, updateMeta, onLocalChange, snapshotData, applyData, mergeData, canon, normIncome, normExpense, isDemo } from './store.js';
import { loadScript } from './ui.js';

const GIS = 'https://accounts.google.com/gsi/client';
const SCOPES = [
  'https://www.googleapis.com/auth/drive.file',      // ficheiros criados pela app (folha de dados, recibos)
  'https://www.googleapis.com/auth/drive.readonly',  // ler o ficheiro de versão colocado no Drive
  'https://www.googleapis.com/auth/userinfo.email',
].join(' ');
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const TOKEN_KEY = 'lifeinvest.gtoken';
const TABS = ['Renda', 'Gastos', 'Poupanca', 'Apagados', 'Info', 'Cotacoes'];

let token = null;
try { token = JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null'); } catch { token = null; }

const listeners = new Set();
export const onStatus = f => listeners.add(f);
function emit(status) { listeners.forEach(f => { try { f(status); } catch (e) { console.error(e); } }); }

export const clientId = () => (getState().settings.googleClientId || CONFIG.GOOGLE_CLIENT_ID || '').trim();
export const isConfigured = () => !!clientId();
export const isConnected = () => !!(token && token.exp > Date.now() + 60_000);

/** Liga a conta Google. chooseAccount: mostra a lista de contas (para mudar de conta). */
export async function connect({ chooseAccount = false } = {}) {
  if (!isConfigured()) throw new Error('Falta o Google Client ID (Definições → Conta Google).');
  await loadScript(GIS);
  const email = getState().meta.googleEmail;
  await new Promise((resolve, reject) => {
    const tc = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId(),
      scope: SCOPES,
      callback: r => {
        if (r.error) return reject(new Error(r.error_description || r.error));
        token = { access: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000 };
        localStorage.setItem(TOKEN_KEY, JSON.stringify(token));
        resolve();
      },
      error_callback: e => reject(new Error(e.message || e.type || 'login cancelado')),
    });
    tc.requestAccessToken(chooseAccount
      ? { prompt: 'select_account' }
      : { prompt: email ? '' : 'consent', login_hint: email || undefined });
  });
  try {
    const info = await api('https://www.googleapis.com/oauth2/v3/userinfo');
    const newEmail = info.email || '';
    updateMeta(m => {
      // Outra conta: procurar a folha e as pastas nessa conta.
      if (m.googleEmail && newEmail && m.googleEmail !== newEmail) { m.sheetId = ''; m.folderId = ''; m.receiptsFolderId = ''; }
      m.googleEmail = newEmail;
    });
  } catch { /* opcional */ }
  tabsChecked = '';
  emit('connected');
}

export function disconnect() {
  if (token && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(token.access, () => {});
  token = null;
  localStorage.removeItem(TOKEN_KEY);
  emit('disconnected');
}

async function api(url, opts = {}) {
  if (!isConnected()) throw new Error('Sessão Google expirada — toque em "Ligar Google".');
  const headers = { Authorization: 'Bearer ' + token.access, ...(opts.headers || {}) };
  if (typeof opts.body === 'string') headers['Content-Type'] = 'application/json';
  const r = await fetch(url, { ...opts, headers });
  if (r.status === 401) { token = null; localStorage.removeItem(TOKEN_KEY); emit('disconnected'); }
  if (!r.ok) throw new Error(`Google ${r.status}: ${(await r.text()).slice(0, 180)}`);
  const ct = r.headers.get('content-type') || '';
  return ct.includes('json') ? r.json() : r.text();
}

const q = s => encodeURIComponent(s);

async function findOrCreateFolder(name, parentId) {
  const parent = parentId ? ` and '${parentId}' in parents` : '';
  const found = await api(`${DRIVE}?q=${q(`name='${name}' and mimeType='application/vnd.google-apps.folder' and trashed=false${parent}`)}&fields=files(id)`);
  if (found.files?.length) return found.files[0].id;
  const created = await api(`${DRIVE}?fields=id`, {
    method: 'POST',
    body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', ...(parentId ? { parents: [parentId] } : {}) }),
  });
  return created.id;
}

async function ensureFolder() {
  const m = getState().meta;
  if (m.folderId) {
    try { const f = await api(`${DRIVE}/${m.folderId}?fields=id,trashed`); if (!f.trashed) return m.folderId; } catch { /* recria */ }
  }
  const id = await findOrCreateFolder(CONFIG.DRIVE_FOLDER);
  updateMeta(mm => { mm.folderId = id; });
  return id;
}

async function ensureSheet() {
  const m = getState().meta;
  if (m.sheetId) {
    try { const f = await api(`${DRIVE}/${m.sheetId}?fields=id,trashed`); if (!f.trashed) return m.sheetId; } catch { /* procura de novo */ }
  }
  const found = await api(`${DRIVE}?q=${q(`name='${CONFIG.SHEET_NAME}' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`)}&orderBy=createdTime&fields=files(id)`);
  let id = found.files?.[0]?.id;
  if (!id) {
    const folder = await ensureFolder();
    const sheet = await api(SHEETS, {
      method: 'POST',
      body: JSON.stringify({ properties: { title: CONFIG.SHEET_NAME, locale: 'pt_PT' }, sheets: TABS.map(title => ({ properties: { title } })) }),
    });
    id = sheet.spreadsheetId;
    await api(`${DRIVE}/${id}?addParents=${folder}&removeParents=root&fields=id`, { method: 'PATCH', body: '{}' }).catch(() => {});
  }
  updateMeta(mm => { mm.sheetId = id; });
  return id;
}

// Folhas criadas por versões anteriores não têm a aba "Apagados": acrescenta as que faltarem.
let tabsChecked = '';
async function ensureTabs(id) {
  if (tabsChecked === id) return;
  const meta = await api(`${SHEETS}/${id}?fields=sheets.properties.title`);
  const have = new Set((meta.sheets || []).map(s => s.properties.title));
  const missing = TABS.filter(t => !have.has(t));
  if (missing.length) {
    await api(`${SHEETS}/${id}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests: missing.map(title => ({ addSheet: { properties: { title } } })) }) });
  }
  tabsChecked = id;
}

export function sheetUrl() {
  const id = getState().meta.sheetId;
  return id ? `https://docs.google.com/spreadsheets/d/${id}/edit` : '';
}

// ---------- leitura / escrita do Google Sheet ----------
/** Linhas de uma aba como objetos {cabeçalho: valor} (funciona com folhas antigas, sem as colunas novas). */
function table(vr) {
  const rows = vr?.values || [];
  const head = (rows[0] || []).map(h => String(h).trim());
  return rows.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
const parseItems = v => { try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };

async function readRemote(id) {
  const r = await api(`${SHEETS}/${id}/values:batchGet?${['Renda', 'Gastos', 'Poupanca', 'Apagados'].map(t => 'ranges=' + t).join('&')}&valueRenderOption=UNFORMATTED_VALUE`);
  const [renda, gastos, poup, apag] = r.valueRanges.map(table);
  const savings = {}, savingsTs = {};
  poup.filter(x => x.mes).forEach(x => { savings[String(x.mes)] = Number(String(x.valor).replace(',', '.')) || 0; savingsTs[String(x.mes)] = Number(x.atualizado) || 0; });
  return {
    incomes: renda.filter(x => x.id).map(x => normIncome({ id: x.id, month: x.mes, date: x.data, desc: x.descricao, amount: x.valor, updatedAt: x.atualizado })),
    expenses: gastos.filter(x => x.id).map(x => normExpense({
      id: x.id, date: x.data, category: x.categoria, desc: x.descricao, merchant: x.comerciante, amount: x.valor,
      source: x.origem, items: parseItems(x.itens), link: x.anexo, updatedAt: x.atualizado,
    })),
    savings, savingsTs,
    deleted: Object.fromEntries(apag.filter(x => x.id).map(x => [String(x.id), Number(x.quando) || 1])),
  };
}

function itemsCell(items) {
  const a = [...(items || [])];
  let s = JSON.stringify(a);
  while (s.length > 40000 && a.length) { a.pop(); s = JSON.stringify(a); } // limite de uma célula do Sheets
  return s;
}

async function writeRemote(id, d) {
  const tabs = [
    ['Renda', [['id', 'mes', 'data', 'descricao', 'valor', 'atualizado'],
      ...d.incomes.map(i => [i.id, i.month, i.date, i.desc, i.amount, i.updatedAt])]],
    ['Gastos', [['id', 'data', 'categoria', 'descricao', 'comerciante', 'valor', 'origem', 'itens', 'anexo', 'atualizado'],
      ...d.expenses.map(e => [e.id, e.date, e.category, e.desc, e.merchant, e.amount, e.source, itemsCell(e.items), e.link, e.updatedAt])]],
    ['Poupanca', [['mes', 'valor', 'atualizado'], ...Object.keys(d.savings).sort().map(k => [k, d.savings[k], d.savingsTs[k] || 0])]],
    ['Apagados', [['id', 'quando'], ...Object.entries(d.deleted)]],
    ['Info', [['chave', 'valor'], ['appVersion', CONFIG.APP_VERSION], ['ultimaSincronizacao', new Date().toISOString()]]],
  ];
  // Escreve primeiro e só depois limpa as linhas que sobram: a folha nunca fica vazia a meio.
  await api(`${SHEETS}/${id}/values:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({ valueInputOption: 'RAW', data: tabs.map(([t, rows]) => ({ range: `${t}!A1`, values: rows })) }),
  });
  await api(`${SHEETS}/${id}/values:batchClear`, {
    method: 'POST',
    body: JSON.stringify({ ranges: tabs.map(([t, rows]) => `${t}!A${rows.length + 1}:Z`) }),
  });
}

let syncing = null;
/**
 * Sincroniza este dispositivo com o Google Sheet, juntando os dados dos dois lados.
 * Devolve 'pulled' (chegaram dados novos), 'pushed' (enviados), 'both' ou 'same'.
 */
export function sync() {
  if (isDemo()) return Promise.resolve('same'); // Modo Demo: nunca toca no Google
  if (syncing) return syncing;
  syncing = (async () => {
    emit('syncing');
    try {
      const id = await ensureSheet();
      await ensureTabs(id);
      const startedAt = getState().meta.updatedAt;
      const remote = await readRemote(id);
      const merged = mergeData(snapshotData(), remote);
      const pushed = canon(merged) !== canon(remote);
      if (pushed) await writeRemote(id, merged);
      // Junta outra vez com o estado atual: não perde o que for registado durante a sincronização.
      const now = snapshotData();
      const finalLocal = mergeData(now, merged);
      const pulled = canon(finalLocal) !== canon(now);
      if (pulled) applyData(finalLocal);
      const changedMeanwhile = getState().meta.updatedAt !== startedAt;
      updateMeta(m => { m.lastSync = Date.now(); if (!changedMeanwhile) m.dirty = false; });
      if (changedMeanwhile) scheduleSoon();
      await trashReceipts();
      emit('synced');
      return pulled && pushed ? 'both' : pulled ? 'pulled' : pushed ? 'pushed' : 'same';
    } catch (e) { emit('error'); throw e; }
    finally { syncing = null; }
  })();
  return syncing;
}

// ---------- sincronização automática ----------
let soonTimer = null, everyTimer = null;
function scheduleSoon(ms = 3000) {
  clearTimeout(soonTimer);
  soonTimer = setTimeout(() => autoSync('alteração'), ms);
}
function autoSync(reason) {
  if (isDemo()) return Promise.resolve(null);
  if (!isConnected()) { if (getState().meta.dirty) emit('pending'); return Promise.resolve(null); }
  return sync().then(r => { if (r === 'pulled' || r === 'both') emit('pulled'); return r; })
    .catch(e => { console.warn('sync', reason, e); return null; });
}
/** Reprograma o intervalo (Definições → "Sincronizar a cada"). */
export function rescheduleAutoSync() {
  clearInterval(everyTimer);
  const min = Math.max(1, Number(getState().settings.syncMinutes) || 2);
  everyTimer = setInterval(() => { if (!document.hidden) autoSync('intervalo'); }, min * 60_000);
}
export function startAutoSync() {
  onLocalChange(() => { if (isDemo()) return; if (isConnected()) scheduleSoon(); else emit('pending'); });
  rescheduleAutoSync();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - (getState().meta.lastSync || 0) > 15_000) autoSync('voltar à app');
  });
  window.addEventListener('online', () => autoSync('ligação de volta'));
  autoSync('abrir a app');
}

/** Procura no Drive o ficheiro de versão e indica se há uma versão mais recente. */
export async function checkVersion(current) {
  const found = await api(`${DRIVE}?q=${q(`name='${CONFIG.VERSION_FILE}' and trashed=false`)}&orderBy=modifiedTime desc&fields=files(id,modifiedTime)`);
  const f = found.files?.[0];
  if (!f) return null;
  const txt = await api(`${DRIVE}/${f.id}?alt=media`);
  const info = typeof txt === 'string' ? JSON.parse(txt) : txt;
  return { ...info, newer: compareVersions(info.version, current) > 0 };
}

export function compareVersions(a = '0', b = '0') {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

// ---------- cotações (Google Finance) ----------
// O Google Finance só está disponível através da fórmula GOOGLEFINANCE do Google Sheets: a app escreve
// as fórmulas na aba "Cotacoes" do seu Google Sheet e lê os resultados. Sem chaves nem serviços externos.
const colName = n => { let s = ''; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const serialToIso = v => new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);

/** {símbolo: {price, currency, changePct, name, exchange, history:[{d, v}]} | {error}} */
export async function fetchQuotes(symbols) {
  if (isDemo()) throw new Error('Modo Demo: as cotações não são consultadas');
  if (!isConnected()) throw new Error('Ligue a conta Google para ver as cotações (Google Finance)');
  if (!symbols.length) return {};
  const id = await ensureSheet();
  await ensureTabs(id);
  const write = sep => api(`${SHEETS}/${id}/values:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data: symbols.map((sym, i) => {
        const q = `"${String(sym).replace(/"/g, '')}"`, gf = (...a) => `=GOOGLEFINANCE(${[q, ...a].join(sep)})`;
        return { range: `Cotacoes!${colName(i * 3)}1`, majorDimension: 'COLUMNS', values: [[
          sym, gf('"price"'), gf('"currency"'), gf('"changepct"'), gf('"name"'), gf('"exchange"'),
          gf('"close"', `EDATE(TODAY()${sep}-13)`, 'TODAY()', '"WEEKLY"'),
        ]] };
      }),
    }),
  });
  const read = () => api(`${SHEETS}/${id}/values:batchGet?${symbols.map((_, i) => 'ranges=' + q(`Cotacoes!${colName(i * 3)}1:${colName(i * 3 + 1)}90`)).join('&')}&valueRenderOption=UNFORMATTED_VALUE`);
  await api(`${SHEETS}/${id}/values/${q('Cotacoes')}:clear`, { method: 'POST', body: '{}' });
  let sep = ',';
  await write(sep);
  let res;
  for (let tries = 0; tries < 8; tries++) {
    res = (await read()).valueRanges.map(v => v.values || []);
    const cells = res.map(r => String(r[1]?.[0] ?? ''));
    if (sep === ',' && cells.some(c => /#ERROR|#NAME|#ERRO/i.test(c))) { sep = ';'; await write(sep); continue; } // folha com separador ";"
    if (!cells.some(c => /loading|a carregar|^$/i.test(c))) break;
    await sleep(1500);
  }
  const out = {};
  symbols.forEach((sym, i) => {
    const r = res[i] || [];
    const cell = k => r[k]?.[0];
    const price = Number(cell(1));
    if (!isFinite(price) || typeof cell(1) !== 'number') { out[sym] = { error: 'Símbolo não encontrado no Google Finance' }; return; }
    const history = r.slice(7).filter(x => typeof x[0] === 'number' && typeof x[1] === 'number').map(x => ({ d: serialToIso(x[0]), v: x[1] }));
    out[sym] = {
      // Pares CURRENCY:BTCEUR não trazem a moeda: são as 3 últimas letras do par.
      price, currency: /^[A-Z]{3}$/.test(String(cell(2) || '')) ? String(cell(2)) : (/^CURRENCY:[A-Z0-9]+[A-Z]{3}$/.test(sym) ? sym.slice(-3) : ''), changePct: typeof cell(3) === 'number' ? cell(3) / 100 : null,
      name: typeof cell(4) === 'string' && !cell(4).startsWith('#') ? cell(4) : '', exchange: typeof cell(5) === 'string' && !cell(5).startsWith('#') ? cell(5) : '',
      history,
    };
  });
  return out;
}

/** Fotos/PDF de faturas apagadas: vão para o lixo do Drive (recuperáveis durante 30 dias). */
async function trashReceipts() {
  for (const id of [...(getState().meta.trashFiles || [])]) {
    let done = true;
    try { await api(`${DRIVE}/${id}?fields=id`, { method: 'PATCH', body: JSON.stringify({ trashed: true }) }); }
    catch (e) { done = /Google (403|404)/.test(e.message); if (!done) console.warn('lixo Drive', id, e); }
    if (done) updateMeta(m => { m.trashFiles = (m.trashFiles || []).filter(x => x !== id); });
    if (!done) break; // sem ligação: tenta outra vez na próxima sincronização
  }
}

/** Guarda a foto/PDF do recibo no Drive (pasta Life Investment/Recibos). Devolve o link. */
export async function uploadReceipt(file, date) {
  if (isDemo()) return '';
  const m = getState().meta;
  let folder = m.receiptsFolderId;
  if (!folder) {
    folder = await findOrCreateFolder(CONFIG.RECEIPTS_FOLDER, await ensureFolder());
    updateMeta(mm => { mm.receiptsFolderId = folder; });
  }
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify({ name: `${date}_${file.name || 'recibo'}`, parents: [folder] })], { type: 'application/json' }));
  form.append('file', file);
  const r = await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink', { method: 'POST', body: form });
  return r.webViewLink || '';
}
