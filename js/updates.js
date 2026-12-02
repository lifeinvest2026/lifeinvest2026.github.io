// Verificação diária: sincroniza dados com o Google Sheets e procura nova versão no Google Drive.
import { CONFIG } from '../config.js';
import { getState, updateMeta, today, isDemo } from './store.js';
import { isConnected, isConfigured, connect, sync, checkVersion } from './google.js';
import { esc, toast } from './ui.js';

export function startDailyCheck() {
  runDailyCheck(false);
  setInterval(() => runDailyCheck(false), 60 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) runDailyCheck(false); });
}

export async function runDailyCheck(force) {
  const t = today();
  if (isDemo()) return null; // Modo Demo: sem verificações online
  if (!force && getState().meta.lastDailyCheck === t) return null;

  // Atualização da própria app (service worker) quando está alojada online.
  try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch { /* offline */ }

  if (!isConfigured()) { updateMeta(m => { m.lastDailyCheck = t; }); return null; }
  if (!isConnected()) {
    showBanner('🔄 Verificação diária: ligue a conta Google para sincronizar dados e procurar atualizações.', 'Ligar Google', async () => {
      try { await connect(); await runDailyCheck(true); } catch (e) { toast(e.message, 'error'); }
    });
    return null;
  }
  const result = {};
  try {
    result.sync = await sync();
    if (result.sync === 'pulled') toast('Dados atualizados a partir do Google Sheets', 'ok');
  } catch (e) { result.syncError = e.message; toast('Sincronização falhou: ' + e.message, 'error'); }
  try {
    result.version = await checkVersion(CONFIG.APP_VERSION);
  } catch (e) { result.versionError = e.message; }
  updateMeta(m => { m.lastDailyCheck = t; });
  clearBanner();
  if (result.version?.newer) {
    const v = result.version;
    showBanner(`✨ Nova versão ${esc(v.version)} disponível${v.notes ? ': ' + esc(v.notes) : ''}`, v.url ? 'Abrir' : null, v.url ? () => window.open(v.url, '_blank', 'noopener') : null);
  }
  return result;
}

export function showBanner(html, actionLabel, action) {
  const b = document.getElementById('banner');
  b.innerHTML = `<div class="banner"><p>${html}</p>${actionLabel ? `<button class="btn primary sm" data-act>${esc(actionLabel)}</button>` : ''}<button class="btn ghost sm" data-close aria-label="Fechar">✕</button></div>`;
  b.querySelector('[data-act]')?.addEventListener('click', action);
  b.querySelector('[data-close]').addEventListener('click', clearBanner);
}
export function clearBanner() { document.getElementById('banner').innerHTML = ''; }
