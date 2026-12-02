// Login com utilizador e palavra-passe para a LifeInvest (Cloudflare Pages Functions).
// Corre no servidor do Cloudflare ANTES de qualquer ficheiro da app ser entregue:
// sem sessão iniciada, ninguém consegue abrir nem descarregar a app.
//
// Configuração (Cloudflare → Workers & Pages → lifeinvest → Settings → Variables and Secrets):
//   LOGIN_USERS   (tipo: Secret)   valor:   utilizador:palavra-passe;outro:outra-palavra-passe
// - os nomes de utilizador não distinguem maiúsculas/minúsculas;
// - a palavra-passe não pode conter ";";
// - mudar ou apagar um utilizador termina as sessões abertas (de todos).

const COOKIE = 'li_session';
const MAX_AGE = 60 * 60 * 24 * 30; // sessão de 30 dias
// Ficheiros que o Android e a instalação precisam de ler sem sessão (não contêm dados).
const PUBLIC = [/^\/\.well-known\//, /^\/manifest\.webmanifest$/, /^\/icons\//, /^\/robots\.txt$/];
const enc = new TextEncoder();

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  if (PUBLIC.some(re => re.test(url.pathname))) return next();

  const users = parseUsers(env.LOGIN_USERS);
  if (!users.size) return page('Ainda não há utilizadores configurados (LOGIN_USERS no Cloudflare).', 503);
  const key = await signingKey(env.LOGIN_USERS);

  if (url.pathname === '/logout') return redirect('/login', clearCookie());

  if (url.pathname === '/login') {
    if (request.method === 'POST') return login(request, users, key);
    const back = safeNext(url.searchParams.get('next'));
    if (await sessionUser(request, users, key)) return redirect(back);
    return page('', 200, back);
  }

  if (await sessionUser(request, users, key)) return next();

  const wantsPage = request.method === 'GET' && (request.headers.get('accept') || '').includes('text/html');
  if (wantsPage) return redirect('/login?next=' + encodeURIComponent(url.pathname + url.search));
  return new Response('Sessão terminada: inicie sessão.', { status: 401, headers: { 'cache-control': 'no-store' } });
}

async function login(request, users, key) {
  const form = await request.formData();
  const user = String(form.get('user') || '').trim().toLowerCase();
  const pass = String(form.get('pass') || '');
  const back = safeNext(form.get('next'));
  const expected = users.get(user);
  // Compara sempre (mesmo para utilizadores inexistentes) para não revelar quais existem.
  const match = await sameSecret(key, pass, expected === undefined ? '\u0000' : expected);
  if (!match || expected === undefined) {
    await new Promise(r => setTimeout(r, 800)); // trava tentativas em série
    return page('Utilizador ou palavra-passe errados.', 401, back, user);
  }
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const payload = b64url(enc.encode(`${user}|${exp}`));
  const sig = b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(payload))));
  return redirect(back, `${COOKIE}=${payload}.${sig}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`);
}

async function sessionUser(request, users, key) {
  const m = (request.headers.get('cookie') || '').match(/(?:^|;\s*)li_session=([^;]+)/);
  if (!m) return null;
  const [payload, sig] = m[1].split('.');
  if (!payload || !sig) return null;
  let ok = false;
  try { ok = await crypto.subtle.verify('HMAC', key, fromB64url(sig), enc.encode(payload)); } catch { return null; }
  if (!ok) return null;
  const [user, exp] = new TextDecoder().decode(fromB64url(payload)).split('|');
  if (!users.has(user) || !(Number(exp) > Date.now() / 1000)) return null;
  return user;
}

function parseUsers(raw) {
  const users = new Map();
  for (const part of String(raw || '').split(/[;\n]/)) {
    const i = part.indexOf(':');
    if (i < 1) continue;
    const u = part.slice(0, i).trim().toLowerCase();
    const p = part.slice(i + 1).trim();
    if (u && p && !u.includes('|')) users.set(u, p);
  }
  return users;
}

// A chave das sessões deriva dos próprios utilizadores: mudar uma palavra-passe invalida todas as sessões.
async function signingKey(raw) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode('lifeinvest-session|' + raw));
  return crypto.subtle.importKey('raw', digest, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

async function sameSecret(key, a, b) {
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.sign('HMAC', key, enc.encode(s))));
  const xa = new Uint8Array(x), ya = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < xa.length; i++) diff |= xa[i] ^ ya[i];
  return diff === 0;
}

function safeNext(v) {
  const s = String(v || '/');
  return s.startsWith('/') && !s.startsWith('//') && !s.startsWith('/login') && !s.startsWith('/logout') ? s : '/';
}

function b64url(bytes) {
  let s = '';
  bytes.forEach(b => { s += String.fromCharCode(b); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64url(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}

const clearCookie = () => `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

function redirect(location, cookie) {
  const headers = { Location: location, 'cache-control': 'no-store' };
  if (cookie) headers['set-cookie'] = cookie;
  return new Response(null, { status: 303, headers });
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function page(msg, status, next = '/', user = '') {
  const html = `<!doctype html>
<html lang="pt"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow"><meta name="theme-color" content="#020912">
<title>LifeInvest — Entrar</title>
<link rel="icon" href="/icons/icon.svg" type="image/svg+xml">
<link rel="manifest" href="/manifest.webmanifest">
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 16px; background: #020912; color: #eef3f7;
         font-family: Inter, system-ui, -apple-system, 'Segoe UI', sans-serif; }
  .box { width: 100%; max-width: 360px; background: #07121e; border: 1px solid #283a4a; border-top: 3px solid #1e90ff; border-radius: 8px; padding: 28px 24px; }
  .brand { display: flex; align-items: center; gap: 12px; margin-bottom: 20px; }
  .brand img { width: 52px; height: 52px; }
  .brand b { font-size: 1.5rem; letter-spacing: .01em; }
  .gold { color: #e8b63a; }
  label { display: block; font-size: .8rem; font-weight: 600; color: #8a9eb0; margin: 14px 0 6px; }
  input { width: 100%; padding: 12px; border-radius: 6px; border: 1px solid #283a4a; background: #020912; color: #eef3f7; font: inherit; font-size: 1rem; }
  input:focus { outline: none; border-color: #26c6da; box-shadow: 0 0 0 2px rgba(38, 198, 218, .25); }
  button { width: 100%; margin-top: 22px; padding: 12px; border: 1px solid #1e90ff; border-radius: 6px; background: #1e90ff; color: #fff;
           font: inherit; font-weight: 700; font-size: 1rem; cursor: pointer; }
  button:hover { background: #3fa0ff; }
  .err { margin-top: 14px; padding: 10px 12px; border-radius: 6px; background: #5a1414; border: 1px solid #ff4d4d; font-size: .9rem; }
  small { display: block; margin-top: 18px; color: #8a9eb0; font-size: .78rem; text-align: center; }
</style></head>
<body>
<form class="box" method="post" action="/login">
  <div class="brand"><img src="/icons/icon.svg" alt=""><b>Life<span class="gold">Invest</span></b></div>
  <label for="u">Utilizador</label>
  <input id="u" name="user" autocomplete="username" autocapitalize="none" spellcheck="false" required value="${esc(user)}">
  <label for="p">Palavra-passe</label>
  <input id="p" name="pass" type="password" autocomplete="current-password" required>
  <input type="hidden" name="next" value="${esc(next)}">
  <button type="submit">Entrar</button>
  ${msg ? `<div class="err">${esc(msg)}</div>` : ''}
  <small>🔒 Acesso reservado</small>
</form>
</body></html>`;
  return new Response(html, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'x-frame-options': 'DENY' },
  });
}
