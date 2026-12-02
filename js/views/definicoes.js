import { CONFIG } from '../../config.js';
import { getState, updateSettings, importData, resetAll, isDemo, enterDemo } from '../store.js';
import { pageHead, esc, toast } from '../ui.js';
import { isConfigured, isConnected, connect, disconnect, sync, sheetUrl, clientId, rescheduleAutoSync } from '../google.js';
import { runDailyCheck, clearBanner } from '../updates.js';
import { leaveDemo } from '../app.js';

const SYNC_RESULT = { pulled: 'Dados novos recebidos do Google', pushed: 'Alterações enviadas para o Google', both: 'Dados enviados e recebidos', same: 'Já estava tudo sincronizado' };

export function render(el, ctx) {
  const s = getState().settings, meta = getState().meta;
  const origin = location.origin;
  const syncMin = Number(s.syncMinutes) || 2;

  if (isDemo()) {
    el.innerHTML = `${pageHead('definicoes', 'Modo Demo ativo.')}
    <section class="card">
      <div class="card-head"><h2>🎭 Modo Demo</h2><span class="badge">Ativo</span></div>
      <p>Está a ver <b>dados fictícios</b> de uma família portuguesa, para demonstrar a app.</p>
      <p class="hint">O que registar agora não é guardado nem enviado para o Google. Ao sair do Modo Demo, ou ao fechar a app, os seus dados reais voltam, intactos.</p>
      <div class="row" style="margin-top:12px"><button class="btn primary" id="demoOff">Sair do Modo Demo</button></div>
    </section>`;
    el.querySelector('#demoOff').onclick = () => leaveDemo();
    return;
  }

  el.innerHTML = `
  ${pageHead('definicoes', 'Conta Google, sincronização, moeda e cópias de segurança.')}

  <section class="card">
    <div class="card-head"><h2>☁️ Conta Google (Sheets + Drive)</h2>
      <span class="badge">${isConnected() ? '✅ Ligado' : isConfigured() ? '⭕ Desligado' : '⚙️ Por configurar'}</span></div>
    ${meta.googleEmail ? `<p>Conta: <b>${esc(meta.googleEmail)}</b></p>` : ''}
    <p class="hint">O login é feito na página oficial da Google — a app nunca pede nem guarda a password. Todos os dispositivos ligados à <b>mesma conta</b> partilham os mesmos dados: a app junta o que cada um regista.</p>
    <div class="row" style="margin-top:12px">
      ${isConnected()
        ? `<button class="btn primary" id="syncNow">🔄 Sincronizar agora</button>`
        : `<button class="btn primary" id="conn" ${clientId() ? '' : 'disabled'}>🔐 Ligar Google</button>`}
      <button class="btn" id="switchAcc" ${clientId() ? '' : 'disabled'}>👤 Mudar de conta</button>
      <button class="btn" id="demoOn" style="--c:var(--projecoes)">🎭 Modo Demo</button>
      ${isConnected() ? '<button class="btn" id="disc">Desligar</button>' : ''}
      ${sheetUrl() ? `<a class="btn" href="${esc(sheetUrl())}" target="_blank" rel="noopener">📗 Abrir Google Sheet</a>` : ''}
    </div>
    <div class="grid g2" style="margin-top:14px;align-items:end">
      <label class="field"><span>🔁 Sincronizar automaticamente a cada</span>
        <select id="syncMin">${[1, 2, 5, 10, 15].map(v => `<option value="${v}" ${v === syncMin ? 'selected' : ''}>${v} minuto${v > 1 ? 's' : ''}</option>`).join('')}</select></label>
      <p class="hint" style="margin:0">Também sincroniza ao abrir a app, ao voltar a ela e 3 segundos depois de cada alteração.${meta.dirty ? ' <b>⚠️ Há alterações por enviar.</b>' : ''}</p>
    </div>
    <p class="hint" style="margin-top:10px">Última sincronização: ${meta.lastSync ? new Date(meta.lastSync).toLocaleString('pt-PT') : 'nunca'} · Última verificação diária: ${esc(meta.lastDailyCheck || 'nunca')}</p>
    <details style="margin-top:10px"><summary class="hint">Avançado</summary>
      <label class="field" style="margin-top:10px"><span>Google OAuth Client ID</span>
        <input type="text" id="cid" value="${esc(s.googleClientId || CONFIG.GOOGLE_CLIENT_ID)}" placeholder="xxxxxxxx.apps.googleusercontent.com"></label>
      <p class="hint">Origem a autorizar na Google Cloud Console: <code>${esc(origin)}</code></p>
      <button class="btn sm" id="daily" style="margin-top:8px">🗓️ Verificação diária agora</button>
    </details>
  </section>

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
      <span class="spacer"></span>
      <button class="btn danger" id="wipe">🗑️ Limpar este dispositivo</button>
    </div>
    <p class="hint" style="margin-top:10px">Aprendizagem de categorias: ${Object.keys(s.learned || {}).length} comerciante(s) memorizado(s). Versão da app: <b>${CONFIG.APP_VERSION}</b>.</p>
  </section>`;

  const $ = id => el.querySelector('#' + id);
  $('demoOn').onclick = async () => {
    const { demoData } = await import('../demo.js');
    clearBanner();
    enterDemo(demoData());
    toast('🎭 Modo Demo: dados fictícios de uma família portuguesa', 'ok');
    ctx.go('inicio');
  };
  $('cid').onchange = e => updateSettings(st => { st.googleClientId = e.target.value.trim(); });
  $('cur').onchange = e => updateSettings(st => { st.currency = e.target.value; st.locale = e.target.value === 'BRL' ? 'pt-BR' : 'pt-PT'; });
  $('theme').onchange = e => {
    updateSettings(st => { st.theme = e.target.value; });
    document.documentElement.dataset.theme = e.target.value;
    ctx.refresh();
  };
  $('ak').onchange = e => updateSettings(st => { st.alphaKey = e.target.value.trim(); });
  $('syncMin').onchange = e => { updateSettings(st => { st.syncMinutes = Number(e.target.value); }); rescheduleAutoSync(); toast(`Sincronização automática a cada ${e.target.value} min`, 'ok'); };

  const connectAndSync = async chooseAccount => {
    try {
      await connect({ chooseAccount });
      const r = await sync();
      toast(`Google ligado: ${SYNC_RESULT[r]} ✔`, 'ok');
      ctx.refresh();
    } catch (e) { toast(e.message, 'error'); }
  };
  $('conn')?.addEventListener('click', () => connectAndSync(false));
  $('switchAcc').onclick = () => connectAndSync(true);
  $('syncNow')?.addEventListener('click', async () => {
    try { const r = await sync(); toast(SYNC_RESULT[r] + ' ✔', 'ok'); ctx.refresh(); }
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
      if (confirm(`Importar ${d.incomes.length} entradas e ${d.expenses.length} gastos? Serão juntados aos dados atuais (nada é apagado).`)) {
        importData(d);
        toast('Dados importados ✔', 'ok');
      }
    } catch (err) { toast('Erro: ' + err.message, 'error'); }
  };
  $('wipe').onclick = () => {
    if (confirm('Limpar os dados DESTE dispositivo? O Google Sheet não é alterado: os dados voltam a ser carregados na próxima sincronização.')) {
      resetAll(); toast('Dispositivo limpo', 'ok');
    }
  };
}
