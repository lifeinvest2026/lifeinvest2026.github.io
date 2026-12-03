// Dados de mercado e simulação: rendimento médio bimestral dos últimos 12 meses, projetado 1 ano (6 bimestres).
// Ações: Google Finance (fórmula GOOGLEFINANCE no Google Sheet do utilizador). Criptomoedas: Binance (API pública).
// Tesouro Selic: Banco Central do Brasil.
import { fetchQuotes } from './google.js';
const BINANCE = 'https://api.binance.com/api/v3';
const BCB_SELIC = 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.4390/dados/ultimos/14?formato=json';

export const DEFAULT_ASSETS = [
  { id: 'AAPL', name: 'Apple', symbol: 'AAPL', icon: '🍎', type: 'stock', color: '#64748B' },
  { id: 'TSLA', name: 'Tesla', symbol: 'TSLA', icon: '🚘', type: 'stock', color: '#E11D48' },
  { id: 'GOOGL', name: 'Google (Alphabet)', symbol: 'GOOGL', icon: '🔎', type: 'stock', color: '#2563EB' },
  { id: 'ANTHROPIC', name: 'Anthropic', icon: '🤖', type: 'private', color: '#D97757' },
  { id: 'SELIC', name: 'Tesouro Selic (Tesouro Nacional)', icon: '🏛️', type: 'selic', color: '#059669' },
];

/** "CURRENCY:BTCEUR" → {base:'BTC', quote:'EUR'} */
const cryptoPair = sym => { const m = /^CURRENCY:([A-Z0-9]+?)(EUR|USD)$/.exec(sym || ''); return m ? { base: m[1], quote: m[2] } : null; };
export const isCryptoAsset = a => a.type === 'stock' && a.kind === 'cripto' && !!cryptoPair(a.symbol);

/** Validade das cotações guardadas: cripto 5 min, ações 15 min, Selic (mensal) 6 h. */
export const ttlOf = a => a.type === 'selic' ? 6 * 3600e3 : isCryptoAsset(a) ? 5 * 60e3 : 15 * 60e3;

const cacheKey = id => `lifeinvest.mkt3.${id}`;
function cachedRaw(id) {
  try { return JSON.parse(localStorage.getItem(cacheKey(id)) || 'null')?.data || null; } catch { return null; }
}
function store(id, data) {
  data.at = Date.now();
  try { localStorage.setItem(cacheKey(id), JSON.stringify({ data })); } catch { /* cheio */ }
}
/** Última cotação guardada (mesmo que antiga), para mostrar enquanto se atualiza. */
export const getCached = id => cachedRaw(id);
const fresh = a => { const c = cachedRaw(a.id); return c && Date.now() - (c.at || 0) < ttlOf(a) ? c : null; };

export const clearCache = () => Object.keys(localStorage).filter(k => k.startsWith('lifeinvest.mkt')).forEach(k => localStorage.removeItem(k));

/**
 * Cotações de todos os ativos públicos: {id: {data} | {error}}.
 * data = {last, lastDate, changePct, currency, name, exchange, history:[{d,v}], bimonthly:[...6], avgBi, source}
 */
export async function fetchAll(assets) {
  const out = {};
  const stocks = [], cryptos = [];
  for (const a of assets) {
    if (a.type === 'private') continue;
    const c = fresh(a);
    if (c) { out[a.id] = { data: c }; continue; }
    if (isCryptoAsset(a)) cryptos.push(a);
    else if (a.type === 'stock') stocks.push(a);
    else if (a.type === 'selic') {
      try { const d = await fetchSelic(); store(a.id, d); out[a.id] = { data: d }; } catch (e) { out[a.id] = { error: e.message }; }
    }
  }
  // Criptomoedas: Binance (não precisa da conta Google); se a Binance não tiver o par, tenta o Google Finance.
  await Promise.all(cryptos.map(async a => {
    try { const d = fromQuote(await binanceQuote(cryptoPair(a.symbol)), 'Binance'); store(a.id, d); out[a.id] = { data: d }; }
    catch (e) { console.warn('Binance', a.symbol, e); stocks.push(a); }
  }));
  if (stocks.length) {
    let q;
    try { q = await fetchQuotes(stocks.map(a => a.symbol)); }
    catch (e) { stocks.forEach(a => { out[a.id] = { error: e.message }; }); return out; }
    for (const a of stocks) {
      const r = q[a.symbol];
      if (!r || r.error) { out[a.id] = { error: r?.error || 'Sem dados' }; continue; }
      const d = fromQuote(r, 'Google Finance');
      store(a.id, d);
      out[a.id] = { data: d };
    }
  }
  return out;
}

function fromQuote(r, source) {
  // Fecho de cada mês (o mês atual usa o preço de agora), do mais recente para o mais antigo.
  const byMonth = new Map();
  for (const h of r.history) byMonth.set(h.d.slice(0, 7), h.v);
  const today = new Date().toLocaleDateString('sv-SE');
  byMonth.set(today.slice(0, 7), r.price);
  const closes = [...byMonth.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 13).map(([, v]) => v);
  const bimonthly = [];
  for (let i = 0; i + 2 < closes.length && bimonthly.length < 6; i += 2) bimonthly.push(closes[i] / closes[i + 2] - 1);
  const history = [...r.history.filter(h => h.d < today), { d: today, v: r.price }];
  const vals = history.map(h => h.v);
  return {
    last: r.price, lastDate: today, changePct: r.changePct, currency: /^[A-Z]{3}$/.test(r.currency || '') ? r.currency : '', // índices não têm moeda
    name: r.name, exchange: r.exchange,
    history, high: Math.max(...vals), low: Math.min(...vals), yearChange: vals.length > 1 ? r.price / vals[0] - 1 : null,
    bimonthly, avgBi: avg(bimonthly), source,
  };
}

const bget = async path => {
  const r = await fetch(BINANCE + path);
  if (!r.ok) throw new Error(`Binance ${r.status}`);
  return r.json();
};
/** Cotação de uma criptomoeda na Binance: preço, variação 24 h e fechos semanais dos últimos 13 meses. */
async function binanceQuote({ base, quote }) {
  // Par direto (BTCEUR); se não existir em euros, usa o par em USDT e converte com EUR/USDT.
  const tries = quote === 'EUR' ? [[`${base}EUR`, false], [`${base}USDT`, true]] : [[`${base}USDT`, false], [`${base}USDC`, false]];
  for (const [pair, toEur] of tries) {
    let t;
    try { t = await bget(`/ticker/24hr?symbol=${pair}&type=MINI`); } catch { continue; } // par inexistente
    const [k, f] = await Promise.all([
      bget(`/klines?symbol=${pair}&interval=1w&limit=58`),
      toEur ? bget('/ticker/price?symbol=EURUSDT').then(e => 1 / Number(e.price)) : 1,
    ]);
    const price = Number(t.lastPrice) * f, open = Number(t.openPrice) * f;
    return {
      price, currency: quote, changePct: open > 0 ? price / open - 1 : null, name: '', exchange: 'Binance',
      history: k.slice(0, -1).map(x => ({ d: new Date(x[6]).toLocaleDateString('sv-SE'), v: Number(x[4]) * f })), // sem a semana em curso
    };
  }
  throw new Error('Criptomoeda não encontrada na Binance');
}

async function fetchSelic() {
  const r = await fetch(BCB_SELIC);
  if (!r.ok) throw new Error('Banco Central indisponível');
  const iso = d => d.split('/').reverse().join('-'); // dd/mm/aaaa -> aaaa-mm-dd
  const nowKey = new Date().toLocaleDateString('sv-SE').slice(0, 7);
  const rows = (await r.json()) // [{data:'01/11/2026', valor:'1.05'}] — % ao mês
    .map(x => ({ d: iso(x.data), v: parseFloat(String(x.valor).replace(',', '.')) }))
    .filter(x => x.d.slice(0, 7) < nowKey)            // ignora o mês corrente (incompleto)
    .sort((a, b) => b.d.localeCompare(a.d))            // mais recente primeiro
    .slice(0, 12);
  const monthly = rows.map(x => x.v / 100);
  const bimonthly = [];
  for (let i = 0; i + 1 < monthly.length && bimonthly.length < 6; i += 2) bimonthly.push((1 + monthly[i]) * (1 + monthly[i + 1]) - 1);
  return {
    last: null, lastDate: rows[0]?.d.slice(0, 7), currency: 'BRL', source: 'Banco Central do Brasil (Selic mensal)',
    history: [...rows].reverse(),
    bimonthly, avgBi: avg(bimonthly),
  };
}

const avg = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

/** Valor final após 1 ano (6 bimestres) com rendimento médio bimestral r. */
export const projectYear = (principal, avgBi) => principal * Math.pow(1 + avgBi, 6);
