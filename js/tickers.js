// Catálogo para sugerir opções ao escrever no "＋ Adicionar" de Investimentos.
// [símbolo (Google Finance; cripto: CURRENCY:<código>EUR), nome, tipo, outras palavras para a pesquisa]
import { norm } from './categories.js';

const A = 'acao', M = 'mercado', P = 'materia', C = 'cripto';

export const TICKERS = [
  // Ações EUA
  ['AAPL', 'Apple', A, 'iphone'], ['MSFT', 'Microsoft', A, 'windows'], ['NVDA', 'Nvidia', A, 'chips gpu'],
  ['AMZN', 'Amazon', A, ''], ['GOOGL', 'Alphabet (Google)', A, 'google youtube'], ['META', 'Meta (Facebook)', A, 'facebook instagram whatsapp'],
  ['TSLA', 'Tesla', A, 'elon musk carros eletricos'], ['BRK.B', 'Berkshire Hathaway', A, 'warren buffett'], ['AVGO', 'Broadcom', A, ''],
  ['TSM', 'TSMC (Taiwan Semiconductor)', A, 'taiwan chips'], ['JPM', 'JPMorgan Chase', A, 'banco'], ['V', 'Visa', A, 'cartoes'],
  ['MA', 'Mastercard', A, 'cartoes'], ['WMT', 'Walmart', A, ''], ['KO', 'Coca-Cola', A, 'coca cola'], ['PEP', 'PepsiCo', A, 'pepsi'],
  ['MCD', "McDonald's", A, 'mcdonalds'], ['DIS', 'Disney', A, ''], ['NFLX', 'Netflix', A, ''], ['ADBE', 'Adobe', A, ''],
  ['CRM', 'Salesforce', A, ''], ['ORCL', 'Oracle', A, ''], ['INTC', 'Intel', A, 'chips'], ['AMD', 'AMD', A, 'chips advanced micro devices'],
  ['QCOM', 'Qualcomm', A, ''], ['IBM', 'IBM', A, ''], ['CSCO', 'Cisco', A, ''], ['PYPL', 'PayPal', A, ''], ['UBER', 'Uber', A, ''],
  ['ABNB', 'Airbnb', A, ''], ['SHOP', 'Shopify', A, ''], ['SPOT', 'Spotify', A, ''], ['NKE', 'Nike', A, ''], ['SBUX', 'Starbucks', A, ''],
  ['BA', 'Boeing', A, 'avioes'], ['XOM', 'ExxonMobil', A, 'petroleo exxon'], ['CVX', 'Chevron', A, 'petroleo'], ['PFE', 'Pfizer', A, 'farmaceutica'],
  ['JNJ', 'Johnson & Johnson', A, 'farmaceutica'], ['LLY', 'Eli Lilly', A, 'farmaceutica'], ['NVO', 'Novo Nordisk', A, 'farmaceutica ozempic'],
  ['UNH', 'UnitedHealth', A, 'saude'], ['MRK', 'Merck', A, 'farmaceutica'], ['COST', 'Costco', A, ''], ['HD', 'Home Depot', A, ''],
  ['PG', 'Procter & Gamble', A, ''], ['GS', 'Goldman Sachs', A, 'banco'], ['BAC', 'Bank of America', A, 'banco'],
  ['PLTR', 'Palantir', A, ''], ['COIN', 'Coinbase', A, 'cripto'], ['MSTR', 'Strategy (MicroStrategy)', A, 'bitcoin'], ['ARM', 'Arm Holdings', A, 'chips'],
  ['ASML', 'ASML', A, 'chips holanda'], ['BABA', 'Alibaba', A, 'china'], ['SONY', 'Sony', A, 'playstation japao'], ['TM', 'Toyota', A, 'carros japao'],
  // Portugal (Euronext Lisboa)
  ['ELI:EDP', 'EDP', A, 'energias de portugal eletricidade'], ['ELI:EDPR', 'EDP Renováveis', A, 'energia'], ['ELI:GALP', 'Galp', A, 'petroleo combustivel'],
  ['ELI:JMT', 'Jerónimo Martins', A, 'pingo doce biedronka'], ['ELI:BCP', 'Millennium BCP', A, 'banco'], ['ELI:NOS', 'NOS', A, 'telecomunicacoes'],
  ['ELI:SON', 'Sonae', A, 'continente'], ['ELI:NVG', 'Navigator', A, 'papel'], ['ELI:CTT', 'CTT Correios', A, 'correios'],
  ['ELI:RENE', 'REN', A, 'redes energeticas'], ['ELI:SEM', 'Semapa', A, ''], ['ELI:ALTR', 'Altri', A, 'papel'], ['ELI:COR', 'Corticeira Amorim', A, 'cortica'],
  ['ELI:EGL', 'Mota-Engil', A, 'construcao'],
  // Europa
  ['EPA:MC', 'LVMH', A, 'louis vuitton luxo franca'], ['EPA:OR', "L'Oréal", A, 'loreal cosmetica'], ['EPA:AIR', 'Airbus', A, 'avioes'],
  ['EPA:TTE', 'TotalEnergies', A, 'petroleo total'], ['EPA:RMS', 'Hermès', A, 'hermes luxo'], ['EPA:SAN', 'Sanofi', A, 'farmaceutica'],
  ['ETR:SAP', 'SAP', A, 'software alemanha'], ['ETR:SIE', 'Siemens', A, 'alemanha'], ['ETR:ALV', 'Allianz', A, 'seguros'],
  ['ETR:VOW3', 'Volkswagen', A, 'carros vw'], ['ETR:BMW', 'BMW', A, 'carros'], ['ETR:MBG', 'Mercedes-Benz', A, 'carros mercedes'],
  ['ETR:ADS', 'Adidas', A, ''], ['BME:ITX', 'Inditex (Zara)', A, 'zara espanha'], ['BME:SAN', 'Banco Santander', A, 'banco espanha'],
  ['BME:IBE', 'Iberdrola', A, 'energia espanha'], ['BME:TEF', 'Telefónica', A, 'telefonica espanha'], ['BIT:RACE', 'Ferrari', A, 'carros italia'],
  ['BIT:ENI', 'Eni', A, 'petroleo italia'], ['SWX:NESN', 'Nestlé', A, 'nestle suica'], ['SWX:NOVN', 'Novartis', A, 'farmaceutica suica'],
  ['SWX:ROG', 'Roche', A, 'farmaceutica suica'], ['LON:SHEL', 'Shell', A, 'petroleo'], ['LON:AZN', 'AstraZeneca', A, 'farmaceutica'],
  ['LON:HSBA', 'HSBC', A, 'banco'], ['LON:BP', 'BP', A, 'petroleo'], ['LON:ULVR', 'Unilever', A, ''],
  // Brasil (B3)
  ['BVMF:PETR4', 'Petrobras', A, 'petroleo brasil'], ['BVMF:VALE3', 'Vale', A, 'minerio brasil'], ['BVMF:ITUB4', 'Itaú Unibanco', A, 'itau banco brasil'],
  ['BVMF:BBDC4', 'Bradesco', A, 'banco brasil'], ['BVMF:BBAS3', 'Banco do Brasil', A, 'banco'], ['BVMF:ABEV3', 'Ambev', A, 'cerveja brasil'],
  ['BVMF:WEGE3', 'WEG', A, 'brasil'], ['BVMF:MGLU3', 'Magazine Luiza', A, 'magalu brasil'],
  // Mercados (índices e ETFs)
  ['INDEXSP:.INX', 'S&P 500', M, 'eua sp500 indice'], ['INDEXNASDAQ:.IXIC', 'Nasdaq Composite', M, 'eua tecnologia indice'],
  ['INDEXDJX:.DJI', 'Dow Jones', M, 'eua indice'], ['INDEXSTOXX:SX5E', 'Euro Stoxx 50', M, 'europa indice'], ['INDEXDB:DAX', 'DAX', M, 'alemanha indice'],
  ['INDEXEURO:PX1', 'CAC 40', M, 'franca indice'], ['INDEXFTSE:UKX', 'FTSE 100', M, 'reino unido londres indice'],
  ['INDEXNIKKEI:NI225', 'Nikkei 225', M, 'japao indice'], ['INDEXBVMF:IBOV', 'Ibovespa', M, 'brasil indice'],
  ['SPY', 'S&P 500 (ETF SPY)', M, 'etf eua'], ['VOO', 'S&P 500 (ETF Vanguard VOO)', M, 'etf eua'], ['QQQ', 'Nasdaq 100 (ETF QQQ)', M, 'etf tecnologia'],
  ['VTI', 'Mercado total EUA (ETF VTI)', M, 'etf'], ['VT', 'Mundo (ETF VT)', M, 'etf global mundial'], ['FEZ', 'Euro Stoxx 50 (ETF FEZ)', M, 'etf europa'],
  ['EWZ', 'Brasil (ETF EWZ)', M, 'etf'], ['VWO', 'Mercados emergentes (ETF VWO)', M, 'etf emergentes'], ['EWP', 'Espanha (ETF EWP)', M, 'etf'],
  // Matérias-primas (ETFs)
  ['GLD', 'Ouro (ETF GLD)', P, 'gold ouro'], ['IAU', 'Ouro (ETF IAU)', P, 'gold ouro'], ['SLV', 'Prata (ETF SLV)', P, 'silver prata'],
  ['PPLT', 'Platina (ETF PPLT)', P, 'platinum'], ['USO', 'Petróleo WTI (ETF USO)', P, 'oil crude petroleo'], ['BNO', 'Petróleo Brent (ETF BNO)', P, 'oil brent petroleo'],
  ['UNG', 'Gás natural (ETF UNG)', P, 'gas natural'], ['CPER', 'Cobre (ETF CPER)', P, 'copper cobre'], ['URA', 'Urânio (ETF URA)', P, 'uranio nuclear'],
  ['DBA', 'Agricultura (ETF DBA)', P, 'agricola'], ['CORN', 'Milho (ETF CORN)', P, 'corn'], ['WEAT', 'Trigo (ETF WEAT)', P, 'wheat'],
  ['DBC', 'Cabaz de matérias-primas (ETF DBC)', P, 'commodities'],
  // Criptomoedas (preço da Binance, em euros)
  ['CURRENCY:BTCEUR', 'Bitcoin', C, 'btc'], ['CURRENCY:ETHEUR', 'Ethereum', C, 'eth ether'], ['CURRENCY:SOLEUR', 'Solana', C, 'sol'],
  ['CURRENCY:XRPEUR', 'XRP (Ripple)', C, 'ripple'], ['CURRENCY:BNBEUR', 'BNB', C, 'binance coin'], ['CURRENCY:ADAEUR', 'Cardano', C, 'ada'],
  ['CURRENCY:DOGEEUR', 'Dogecoin', C, 'doge'], ['CURRENCY:TRXEUR', 'TRON', C, 'trx'], ['CURRENCY:AVAXEUR', 'Avalanche', C, 'avax'],
  ['CURRENCY:DOTEUR', 'Polkadot', C, 'dot'], ['CURRENCY:LINKEUR', 'Chainlink', C, 'link'], ['CURRENCY:LTCEUR', 'Litecoin', C, 'ltc'],
  ['CURRENCY:BCHEUR', 'Bitcoin Cash', C, 'bch'], ['CURRENCY:XLMEUR', 'Stellar', C, 'xlm'], ['CURRENCY:SHIBEUR', 'Shiba Inu', C, 'shib'],
  ['CURRENCY:PEPEEUR', 'Pepe', C, 'pepe'], ['CURRENCY:TONEUR', 'Toncoin', C, 'ton telegram'], ['CURRENCY:SUIEUR', 'Sui', C, 'sui'],
  ['CURRENCY:NEAREUR', 'NEAR Protocol', C, 'near'], ['CURRENCY:UNIEUR', 'Uniswap', C, 'uni'], ['CURRENCY:ATOMEUR', 'Cosmos', C, 'atom'],
  ['CURRENCY:POLEUR', 'Polygon (POL)', C, 'matic pol'],
];

/** Até `max` sugestões para o texto escrito (nome, símbolo ou palavra relacionada; sem acentos nem maiúsculas). */
export function suggestTickers(text, max = 8) {
  const q = norm(text).trim();
  if (q.length < 1) return [];
  const scored = [];
  for (const [symbol, name, kind, extra] of TICKERS) {
    const n = norm(name), code = norm(symbol.replace(/^CURRENCY:/, '').replace(/EUR$/, '').replace(/^[A-Z]+:/, ''));
    let score = 0;
    if (code === q) score = 100;
    else if (n.startsWith(q)) score = 80;
    else if (code.startsWith(q)) score = 70;
    else if (n.split(/[\s(&-]+/).some(w => w.startsWith(q))) score = 60;
    else if (q.length >= 2 && n.includes(q)) score = 40;
    else if (q.length >= 3 && norm(extra).split(' ').some(w => w.startsWith(q))) score = 30;
    if (score) scored.push({ score, symbol, name, kind });
  }
  return scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, max);
}
