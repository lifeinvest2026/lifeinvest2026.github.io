// Ligação à conta Google: dados no Google Sheets, recibos e atualizações no Google Drive.
// Usa o login oficial da Google (OAuth) — a app nunca vê nem guarda a password.
import { CONFIG } from '../config.js';
import { getState, updateMeta, replaceData, subscribe } from './store.js';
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

let token = null;
try { token = JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null'); } catch { token = null; }

const listeners = new Set();
export const onStatus = f => listeners.add(f);
function emit(status) { listeners.forEach(f => f(status)); }

export const clientId = () => (getState().settings.googleClientId || CONFIG.GOOGLE_CLIENT_ID || '').trim();
export const isConfigured = () => !!clientId();
export const isConnected = () => !!(token && token.exp > Date.now() + 60_000);

export async function connect() {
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
    tc.requestAccessToken({ prompt: email ? '' : 'consent', login_hint: email || undefined });
  });
  try {
    const info = await api('https://www.googleapis.com/oauth2/v3/userinfo');
    updateMeta(m => { m.googleEmail = info.email || ''; });
  } catch { /* opcional */ }
  emit('connected');
}

export function disconnect() {
  if (token && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(token.access, () => {});
  token = null;
  localStorage.removeItem(TOKEN_KEY);
  emit('disconnected');
}

async function api(url, opts = {}) {
  if (!isConnected()) throw new Error('Sessão Google expirada — clique em "Ligar Google".');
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
    try { const f = await api(`${DRIVE}/${m.sheetId}?fields=id,trashed`); if (!f.trashed) return m.sheetId; } catch { /* recria */ }
  }
  const folder = await ensureFolder();
  const found = await api(`${DRIVE}?q=${q(`name='${CONFIG.SHEET_NAME}' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`)}&fields=files(id)`);
  let id = found.files?.[0]?.id;
  if (!id) {
    const sheet = await api(SHEETS, {
      method: 'POST',
      body: JSON.stringify({
        properties: { title: CONFIG.SHEET_NAME, locale: 'pt_PT' },
        sheets: ['Renda', 'Gastos', 'Poupanca', 'Info'].map(title => ({ properties: { title } })),
      }),
    });
    id = sheet.spreadsheetId;
    await api(`${DRIVE}/${id}?addParents=${folder}&removeParents=root&fields=id`, { method: 'PATCH', body: '{}' }).catch(() => {});
  }
  updateMeta(mm => { mm.sheetId = id; });
  return id;
}

export function sheetUrl() {
  const id = getState().meta.sheetId;
  return id ? `https://docs.google.com/spreadsheets/d/${id}/edit` : '';
}

async function push(id) {
  const s = getState();
  const data = [
    { range: 'Renda!A1', values: [['id', 'mes', 'data', 'descricao', 'valor'], ...s.incomes.map(i => [i.id, i.month, i.date || '', i.desc || '', i.amount])] },
    { range: 'Gastos!A1', values: [['id', 'data', 'categoria', 'descricao', 'comerciante', 'valor', 'origem', 'itens', 'anexo'],
      ...s.expenses.map(e => [e.id, e.date, e.category, e.desc || '', e.merchant || '', e.amount, e.source || '', JSON.stringify(e.items || []).slice(0, 40000), e.link || ''])] },
    { range: 'Poupanca!A1', values: [['mes', 'valor'], ...Object.entries(s.savings).sort()] },
    { range: 'Info!A1', values: [['chave', 'valor'], ['updatedAt', String(s.meta.updatedAt)], ['appVersion', CONFIG.APP_VERSION], ['ultimaSincronizacao', new Date().toISOString()]] },
  ];
  await api(`${SHEETS}/${id}/values:batchClear`, { method: 'POST', body: JSON.stringify({ ranges: ['Renda', 'Gastos', 'Poupanca', 'Info'] }) });
  await api(`${SHEETS}/${id}/values:batchUpdate`, { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data }) });
}

async function pull(id) {
  const r = await api(`${SHEETS}/${id}/values:batchGet?ranges=Renda&ranges=Gastos&ranges=Poupanca&ranges=Info&valueRenderOption=UNFORMATTED_VALUE`);
  const [renda, gastos, poup, info] = r.valueRanges.map(v => (v.values || []).slice(1));
  const num = v => Number(String(v).replace(',', '.')) || 0;
  const json = v => { try { return JSON.parse(v || '[]'); } catch { return []; } };
  replaceData({
    incomes: renda.filter(x => x[0]).map(x => ({ id: String(x[0]), month: String(x[1]), date: String(x[2] || ''), desc: String(x[3] || ''), amount: num(x[4]) })),
    expenses: gastos.filter(x => x[0]).map(x => ({ id: String(x[0]), date: String(x[1]), category: String(x[2] || 'outros'), desc: String(x[3] || ''), merchant: String(x[4] || ''), amount: num(x[5]), source: String(x[6] || ''), items: json(x[7]), link: String(x[8] || '') })),
    savings: Object.fromEntries(poup.filter(x => x[0]).map(x => [String(x[0]), num(x[1])])),
    updatedAt: Number((info.find(x => x[0] === 'updatedAt') || [])[1]) || Date.now(),
  });
}

let syncing = null;
/** Sincroniza: o lado com alterações mais recentes ganha. Devolve 'pulled' | 'pushed' | 'same'. */
export function sync() {
  if (syncing) return syncing;
  syncing = (async () => {
    emit('syncing');
    try {
      const id = await ensureSheet();
      const info = await api(`${SHEETS}/${id}/values/Info?valueRenderOption=UNFORMATTED_VALUE`);
      const remote = Number(((info.values || []).find(x => x[0] === 'updatedAt') || [])[1]) || 0;
      const local = getState().meta.updatedAt || 0;
      let result = 'same';
      if (remote > local) { await pull(id); result = 'pulled'; }
      else if (local > remote) { await push(id); result = 'pushed'; }
      updateMeta(m => { m.lastSync = Date.now(); });
      emit('synced');
      return result;
    } catch (e) { emit('error'); throw e; }
    finally { syncing = null; }
  })();
  return syncing;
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

/** Guarda a foto/PDF do recibo no Drive (pasta Life Investment/Recibos). Devolve o link. */
export async function uploadReceipt(file, date) {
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

// Envia alterações automaticamente (5 s depois da última alteração) quando ligado.
let timer = null, lastSeen = getState().meta.updatedAt;
subscribe(s => {
  if (s.meta.updatedAt === lastSeen) return;
  lastSeen = s.meta.updatedAt;
  if (!isConnected()) return;
  clearTimeout(timer);
  timer = setTimeout(() => sync().catch(e => console.warn('sync', e)), 5000);
});
