// Dados de mercado e simulação: rendimento médio bimestral dos últimos 12 meses, projetado 1 ano (6 bimestres).
const AV = 'https://www.alphavantage.co/query';
const BCB_SELIC = 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.4390/dados/ultimos/14?formato=json';

export const DEFAULT_ASSETS = [
  { id: 'AAPL', name: 'Apple', symbol: 'AAPL', icon: '🍎', type: 'stock', color: '#64748B' },
  { id: 'TSLA', name: 'Tesla', symbol: 'TSLA', icon: '🚘', type: 'stock', color: '#E11D48' },
  { id: 'GOOGL', name: 'Google (Alphabet)', symbol: 'GOOGL', icon: '🔎', type: 'stock', color: '#2563EB' },
  { id: 'ANTHROPIC', name: 'Anthropic', icon: '🤖', type: 'private', color: '#D97757' },
  { id: 'SELIC', name: 'Tesouro Selic (Tesouro Nacional)', icon: '🏛️', type: 'selic', color: '#059669' },
];

const cacheKey = id => `lifeinvest.mkt.${id}`;
function cached(id) {
  try {
    const c = JSON.parse(localStorage.getItem(cacheKey(id)) || 'null');
    if (c && c.day === new Date().toLocaleDateString('sv-SE')) return c.data;
  } catch { /* ignora */ }
  return null;
}
function store(id, data) {
  try { localStorage.setItem(cacheKey(id), JSON.stringify({ day: new Date().toLocaleDateString('sv-SE'), data })); } catch { /* cheio */ }
}
export const getCached = id => cached(id);

/** Devolve {last, lastDate, bimonthly:[...6], avgBi, currency, source}. */
export async function fetchAsset(asset, alphaKey) {
  const c = cached(asset.id);
  if (c) return c;
  let data;
  if (asset.type === 'selic') data = await fetchSelic();
  else if (asset.type === 'stock') data = await fetchStock(asset.symbol, alphaKey);
  else throw new Error('Sem cotação pública');
  store(asset.id, data);
  return data;
}

async function fetchStock(symbol, key) {
  if (!key) throw new Error('Falta a chave Alpha Vantage (Definições)');
  const r = await fetch(`${AV}?function=TIME_SERIES_MONTHLY&symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(key)}`);
  const j = await r.json();
  if (j.Note || j.Information) throw new Error('Limite diário da Alpha Vantage atingido — tente mais tarde');
  if (j['Error Message']) throw new Error('Símbolo não encontrado');
  const series = j['Monthly Time Series'];
  if (!series) throw new Error('Resposta inesperada');
  const rows = Object.entries(series).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 13);
  const closes = rows.map(([, v]) => parseFloat(v['4. close']));
  const bimonthly = [];
  for (let i = 0; i + 2 < closes.length && bimonthly.length < 6; i += 2) bimonthly.push(closes[i] / closes[i + 2] - 1);
  return {
    last: closes[0], lastDate: rows[0][0], currency: 'USD', source: 'Alpha Vantage',
    history: rows.map(([d], i) => ({ d, v: closes[i] })).reverse(),
    bimonthly, avgBi: avg(bimonthly),
  };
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
