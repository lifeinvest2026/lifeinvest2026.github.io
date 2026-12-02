import { CONFIG } from '../../config.js';
import { getState, updateSettings, replaceData, resetAll } from '../store.js';
import { pageHead, esc, toast } from '../ui.js';
import { isConfigured, isConnected, connect, disconnect, sync, sheetUrl, clientId } from '../google.js';
import { runDailyCheck } from '../updates.js';

export function render(el, ctx) {
  const s = getState().settings, meta = getState().meta;
  const origin = location.origin;

  el.innerHTML = `
  ${pageHead('definicoes', 'Conta Google, moeda, chaves de dados e cópias de segurança.')}

  <section class="card">
    <div class="card-head"><h2>☁️ Conta Google (Sheets + Drive)</h2>
      <span class="badge">${isConnected() ? '✅ Ligado' : isConfigured() ? '⭕ Desligado' : '⚙️ Por configurar'}</span></div>
    ${meta.googleEmail ? `<p>Conta: <b>${esc(meta.googleEmail)}</b></p>` : ''}
    <p class="hint">O login é feito na página oficial da Google — a app nunca pede nem guarda a password. Dados → folha <b>${esc(CONFIG.SHEET_NAME)}</b>; recibos e ficheiro de versão → pasta <b>${esc(CONFIG.DRIVE_FOLDER)}</b> no Drive.</p>
    <label class="field" style="margin-top:12px"><span>Google OAuth Client ID</span>
      <input type="text" id="cid" value="${esc(s.googleClientId || CONFIG.GOOGLE_CLIENT_ID)}" placeholder="xxxxxxxx.apps.googleusercontent.com"></label>
    <p class="hint">Origem autorizada a registar na Google Cloud Console: <code>${esc(origin)}</code></p>
    <div class="row" style="margin-top:12px">
      ${isConnected()
        ? `<button class="btn primary" id="syncNow">🔄 Sincronizar agora</button><button class="btn" id="disc">Desligar</button>`
        : `<button class="btn primary" id="conn" ${clientId() ? '' : 'disabled'}>🔐 Ligar Google</button>`}
      <button class="btn" id="daily">🗓️ Verificação diária agora</button>
      ${sheetUrl() ? `<a class="btn" href="${esc(sheetUrl())}" target="_blank" rel="noopener">📗 Abrir Google Sheet</a>` : ''}
    </div>
    <p class="hint" style="margin-top:8px">Última sincronização: ${meta.lastSync ? new Date(meta.lastSync).toLocaleString('pt-PT') : 'nunca'} · Última verificação diária: ${esc(meta.lastDailyCheck || 'nunca')}</p>
  </section>
  ${/^(localhost|127\.0\.0\.1)$|\.github\.io$/.test(location.hostname) ? '' : `
  <section class="card">
    <div class="card-head"><h2>🔒 Sessão</h2><a class="btn" href="/logout">🚪 Terminar sessão</a></div>
    <p class="hint">A sessão dura 30 dias em cada dispositivo. Os utilizadores e palavras-passe são geridos no Cloudflare (variável LOGIN_USERS).</p>
  </section>`}

  <div class="grid g2">
    <section class="card">
      <h2 style="margin-bottom:12px">💱 Moeda e aparência</h2>
      <div class="grid g2">
        <label class="field"><span>Moeda</span><select id="cur">${[['EUR', '€ Euro'], ['BRL', 'R$ Real'], ['USD', '$ Dólar']].map(([v, l]) => `<option value="${v}" ${s.currency === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="field"><span>Tema</span><select id="theme">${[['dark', 'Escuro (WaveBench)'], ['light', 'Claro']].map(([v, l]) => `<option value="${v}" ${(s.theme === 'light' ? 'light' : 'dark') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
    </section>
    <section class="card">
      <h2 style="margin-bottom:12px">📈 Dados de mercado</h2>
      <label class="field"><span>Chave Alpha Vantage (gratuita)</span><input type="password" id="ak" value="${esc(s.alphaKey)}" placeholder="cole aqui a sua chave"></label>
      <p class="hint" style="margin-top:6px">Obtenha em <a href="https://www.alphavantage.co/support/#api-key" target="_blank" rel="noopener">alphavantage.co</a> (25 consultas/dia — a app guarda as cotações do dia).</p>
    </section>
  </div>

  <section class="card">
    <h2 style="margin-bottom:12px">💾 Cópias de segurança</h2>
    <div class="row">
      <button class="btn" id="exp">⬇️ Exportar (JSON)</button>
      <label class="btn">⬆️ Importar<input type="file" id="imp" accept="application/json,.json" hidden></label>
      <button class="btn" id="demo">🧪 Carregar dados de exemplo</button>
      <span class="spacer"></span>
      <button class="btn danger" id="wipe">🗑️ Apagar todos os dados</button>
    </div>
    <p class="hint" style="margin-top:10px">Aprendizagem de categorias: ${Object.keys(s.learned || {}).length} comerciante(s) memorizado(s). Versão da app: ${CONFIG.APP_VERSION}.</p>
  </section>`;

  const $ = id => el.querySelector('#' + id);
  $('cid').onchange = e => updateSettings(st => { st.googleClientId = e.target.value.trim(); });
  $('cur').onchange = e => updateSettings(st => { st.currency = e.target.value; st.locale = e.target.value === 'BRL' ? 'pt-BR' : 'pt-PT'; });
  $('theme').onchange = e => {
    updateSettings(st => { st.theme = e.target.value; });
    document.documentElement.dataset.theme = e.target.value;
    ctx.refresh();
  };
  $('ak').onchange = e => updateSettings(st => { st.alphaKey = e.target.value.trim(); });
  $('conn')?.addEventListener('click', async () => {
    try { await connect(); const r = await sync(); toast(r === 'pulled' ? 'Dados carregados do Google ✔' : 'Google ligado e sincronizado ✔', 'ok'); ctx.refresh(); }
    catch (e) { toast(e.message, 'error'); }
  });
  $('syncNow')?.addEventListener('click', async () => {
    try { const r = await sync(); toast({ pulled: 'Dados recebidos do Sheets', pushed: 'Dados enviados para o Sheets', same: 'Já estava sincronizado' }[r] + ' ✔', 'ok'); ctx.refresh(); }
    catch (e) { toast(e.message, 'error'); }
  });
  $('disc')?.addEventListener('click', () => { disconnect(); ctx.refresh(); });
  $('daily').onclick = async () => { await runDailyCheck(true); toast('Verificação diária concluída', 'ok'); ctx.refresh(); };

  $('exp').onclick = () => {
    const st = getState();
    const blob = new Blob([JSON.stringify({ app: 'life-investment', version: CONFIG.APP_VERSION, exportedAt: new Date().toISOString(), incomes: st.incomes, expenses: st.expenses, savings: st.savings }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `life-investment-${new Date().toLocaleDateString('sv-SE')}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $('imp').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!Array.isArray(d.expenses) || !Array.isArray(d.incomes)) throw new Error('ficheiro inválido');
      if (confirm(`Importar ${d.incomes.length} entradas e ${d.expenses.length} gastos? Os dados atuais serão substituídos.`)) {
        replaceData({ incomes: d.incomes, expenses: d.expenses, savings: d.savings || {}, updatedAt: Date.now() });
        toast('Dados importados ✔', 'ok');
      }
    } catch (err) { toast('Erro: ' + err.message, 'error'); }
  };
  $('demo').onclick = async () => {
    if (!confirm('Substituir os dados atuais por 8 meses de dados de exemplo?')) return;
    const { demoData } = await import('../demo.js');
    replaceData({ ...demoData(), updatedAt: Date.now() });
    toast('Dados de exemplo carregados', 'ok');
  };
  $('wipe').onclick = () => { if (confirm('Apagar TODOS os dados deste dispositivo? O Google Sheet não é apagado e volta a ser carregado na próxima sincronização.')) { resetAll(); toast('Dados locais apagados', 'ok'); } };
}
