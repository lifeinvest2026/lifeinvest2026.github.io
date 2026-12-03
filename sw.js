// Service worker: funciona offline, recebe partilhas (fotos/PDF/texto) de outras apps no Android.
const CACHE = 'lifeinvest-v0.6.8';
const SHARE = 'lifeinvest-share';
const SHELL = [
  './', './index.html', './config.js', './manifest.webmanifest', './css/styles.css', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png',
  './js/app.js', './js/store.js', './js/ui.js', './js/categories.js', './js/subcategories.js', './js/parser.js', './js/charts.js',
  './js/ocr.js', './js/google.js', './js/updates.js', './js/invest.js', './js/tickers.js', './js/demo.js',
  './js/views/inicio.js', './js/views/renda.js', './js/views/poupanca.js', './js/views/gastos.js',
  './js/views/economia.js', './js/views/projecoes.js', './js/views/investimentos.js', './js/views/definicoes.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== SHARE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.pathname.endsWith('/share')) {
    e.respondWith(handleShare(e.request));
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Rede primeiro (para receber atualizações), cache se estiver offline.
  // cache: 'no-cache' confirma sempre com o servidor: depois de uma atualização nunca se misturam
  // ficheiros novos com cópias antigas da cache do browser (o que deixaria a app em branco).
  const req = e.request.mode === 'navigate' ? e.request : new Request(e.request, { cache: 'no-cache' });
  e.respondWith(
    fetch(req)
      .then(r => {
        // Só guarda respostas normais (não guarda erros nem redirecionamentos).
        if (r.ok && r.type === 'basic') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});

async function handleShare(request) {
  const fd = await request.formData();
  const c = await caches.open(SHARE);
  const base = self.registration.scope;
  let i = 0;
  for (const f of fd.getAll('files')) {
    if (!f || typeof f === 'string') continue;
    await c.put(`${base}shared/file-${Date.now()}-${i++}`, new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name || 'partilha') } }));
  }
  const text = ['title', 'text', 'url'].map(k => fd.get(k)).filter(Boolean).join('\n');
  if (text) await c.put(`${base}shared/text-${Date.now()}`, new Response(text, { headers: { 'content-type': 'text/x-note' } }));
  return Response.redirect(`${base}?share=1#gastos`, 303);
}
