import { getState } from './store.js';

// Categorias de gastos com ícone, cor (paleta WaveBench) e palavras-chave para reconhecimento automático.
export const CATEGORIES = [
  { id: 'mercearia', name: 'Supermercado & Mercearia', icon: '🛒', color: '#82f050', flex: true,
    kw: ['continente', 'pingo doce', 'lidl', 'aldi', 'intermarche', 'minipreco', 'auchan', 'mercadona', 'supermercado', 'mercearia', 'hipermercado', 'carrefour', 'pao de acucar', 'assai', 'atacadao', 'frutaria', 'talho', 'peixaria', 'padaria', 'mini mercado', 'spar', 'meu super', 'el corte ingles supermercado', 'compras da semana', 'leite', 'arroz', 'feijao', 'fruta', 'legumes'] },
  { id: 'restauracao', name: 'Restaurantes & Café', icon: '🍽️', color: '#ff8c3a', flex: true,
    kw: ['restaurante', 'cafe', 'pastelaria', 'snack bar', 'mcdonald', 'mcdonalds', 'burger king', 'pizza', 'pizzaria', 'uber eats', 'glovo', 'ifood', 'bolt food', 'almoco', 'jantar', 'tasca', 'cervejaria', 'starbucks', 'kfc', 'telepizza'] },
  { id: 'habitacao', name: 'Habitação (aluguer/renda)', icon: '🏠', color: '#4d8bff',
    kw: ['aluguer', 'aluguel', 'renda de casa', 'renda da casa', 'senhorio', 'condominio', 'prestacao da casa', 'prestacao casa', 'credito habitacao', 'hipoteca', 'imi'] },
  { id: 'agua', name: 'Água', icon: '💧', color: '#00e5ff',
    kw: ['agua', 'epal', 'aguas de', 'smas', 'saneamento', 'sabesp', 'conta da agua', 'm3'] },
  { id: 'luz', name: 'Eletricidade', icon: '⚡', color: '#ffd84d',
    kw: ['edp', 'eletricidade', 'electricidade', 'energia', 'conta da luz', 'iberdrola', 'endesa', 'goldenergy', 'kwh', 'enel', 'cemig', 'eletrica'] },
  { id: 'gas', name: 'Gás', icon: '🔥', color: '#ff6b4d',
    kw: ['gas natural', 'conta do gas', 'galp gas', 'botija', 'butano', 'propano', 'comgas', 'gas canalizado'] },
  { id: 'telecom', name: 'Internet & Telemóvel', icon: '📶', color: '#8ab4ff',
    kw: ['meo', 'nos comunicacoes', 'vodafone', 'nowo', 'digi', 'internet', 'fibra', 'telemovel', 'telefone', 'celular', 'claro'] },
  { id: 'seguro_saude', name: 'Seguro de Saúde', icon: '🩺', color: '#3dffc5',
    kw: ['seguro de saude', 'seguro saude', 'multicare', 'medis', 'advancecare', 'allianz saude', 'plano de saude', 'unimed', 'amil', 'bradesco saude', 'sulamerica'] },
  { id: 'saude', name: 'Hospital, Médico & Farmácia', icon: '🏥', color: '#00a39a',
    kw: ['hospital', 'clinica', 'consulta', 'medico', 'farmacia', 'analises', 'dentista', 'cuf', 'luz saude', 'lusiadas', 'exame', 'urgencia', 'fisioterapia', 'oculista', 'drogaria'] },
  { id: 'seguro_auto', name: 'Seguro Automóvel', icon: '🚗', color: '#4fc3f7',
    kw: ['seguro automovel', 'seguro auto', 'seguro do carro', 'fidelidade', 'tranquilidade', 'ageas', 'ok teleseguros', 'logo seguros', 'liberty seguros', 'apolice auto', 'porto seguro'] },
  { id: 'transporte', name: 'Combustível & Transporte', icon: '⛽', color: '#ffc72c', flex: true,
    kw: ['galp', 'repsol', 'cepsa', 'prio', 'combustivel', 'gasolina', 'gasoleo', 'diesel', 'uber', 'bolt', 'metro', 'carris', 'comboio', 'estacionamento', 'passe', 'oficina', 'pneus', 'shell', 'ipiranga'] },
  { id: 'portagens', name: 'Portagens', icon: '🛣️', color: '#b47cff', flex: true,
    kw: ['portagem', 'portagens', 'via verde', 'viaverde', 'brisa', 'ascendi', 'lusoponte', 'scut', 'auto-estrada', 'autoestrada', 'auto estrada', 'ponte 25 de abril', 'ponte vasco da gama', 'via card', 'easytoll', 'toll', 'infraestruturas de portugal', 'globalvia', 'aenor', 'norscut'] },
  { id: 'seg_social', name: 'Segurança Social', icon: '🏛️', color: '#c792ff',
    kw: ['seguranca social', 'contribuicoes', 'inss', 'tsu', 'gps contribuicao'] },
  { id: 'contabilidade', name: 'Contabilidade', icon: '📒', color: '#e0e0e0',
    kw: ['contabilidade', 'contabilista', 'contador', 'honorarios', 'gabinete de contabilidade', 'avenca'] },
  { id: 'impostos', name: 'Impostos & Taxas', icon: '🧾', color: '#ff4d4d',
    kw: ['irs', 'imposto', 'financas', 'autoridade tributaria', 'iuc', 'darf', 'irpf', 'ipva', 'iptu', 'coima', 'multa'] },
  { id: 'educacao', name: 'Educação', icon: '🎓', color: '#5dd39e',
    kw: ['escola', 'propina', 'universidade', 'curso', 'livraria', 'colegio', 'creche', 'material escolar', 'explicacoes', 'mensalidade escolar'] },
  { id: 'lazer', name: 'Lazer & Subscrições', icon: '🎬', color: '#ff4dd2', flex: true,
    kw: ['netflix', 'spotify', 'disney', 'hbo', 'max', 'prime video', 'youtube premium', 'cinema', 'ginasio', 'academia', 'viagem', 'hotel', 'booking', 'airbnb', 'steam', 'playstation', 'concerto', 'bilhete'] },
  { id: 'vestuario', name: 'Vestuário & Casa', icon: '👕', color: '#ff5c8a', flex: true,
    kw: ['zara', 'primark', 'h&m', 'decathlon', 'ikea', 'leroy merlin', 'worten', 'fnac', 'roupa', 'sapatos', 'amazon', 'shein', 'mango', 'pull and bear', 'moveis', 'eletrodomestico'] },
  { id: 'outros', name: 'Outros', icon: '📦', color: '#8a9eb0', kw: [] },
];

export const CAT = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));
export const catById = id => CAT[id] || CAT.outros;

export const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const COMPILED = CATEGORIES.map(c => ({
  id: c.id,
  rules: c.kw.map(k => { const n = norm(k); return { len: n.length, re: new RegExp(`(^|[^a-z0-9])${escRe(n)}($|[^a-z0-9])`) }; }),
}));

/** Devolve o id da categoria mais provável para um texto (recibo, nota, descrição). */
export function detectCategory(text) {
  const n = norm(text);
  const learned = getState().settings.learned || {};
  for (const [key, cat] of Object.entries(learned)) {
    if (key && key.length >= 3 && n.includes(key) && CAT[cat]) return cat;
  }
  let best = 'outros', bestScore = 0;
  for (const c of COMPILED) {
    let s = 0;
    for (const r of c.rules) if (r.re.test(n)) s += r.len;
    if (s > bestScore) { bestScore = s; best = c.id; }
  }
  return best;
}

export function categoryOptions(selected) {
  return CATEGORIES.map(c => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${c.icon} ${c.name}</option>`).join('');
}
