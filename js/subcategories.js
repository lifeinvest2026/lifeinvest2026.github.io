// Sub-secções dos artigos de supermercado (carnes, lacticínios, limpeza, …) e divisão de uma secção em partes.
// Cada artigo de um recibo é classificado pelo nome (palavras e abreviaturas típicas dos talões portugueses).
import { norm } from './categories.js';

// Grão de café (não existe emoji de grão de café): pequeno desenho que se mostra como um ícone.
const COFFEE_BEAN = '<svg class="emo-svg" viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="12" rx="7.2" ry="10" transform="rotate(35 12 12)" fill="#8a5a33"/><path d="M8.2 5.6c4.2 3 .6 6.6 3.8 9.4 1.7 1.5 2.7 2.4 3.7 3.4" fill="none" stroke="#3b2414" stroke-width="1.7" stroke-linecap="round"/></svg>';

export const SUBCATS = [
  { id: 'limpeza', name: 'Produtos de limpeza', icon: '🧽', color: '#4fc3f7',
    kw: ['detergente', 'deterg', 'lixivia', 'amaciador', 'esponja', 'esfregao', 'limpa', 'multiusos', 'sacos lixo', 'saco lixo', 'papel cozinha', 'rolo cozinha', 'fairy', 'sonasol', 'cif', 'domestos', 'skip', 'presto', 'ajax', 'tira nodoas', 'pastilhas maquina', 'sabao', 'luvas', 'vassoura', 'pano'] },
  { id: 'higiene', name: 'Higiene pessoal', icon: '🧴', color: '#c6a2ff',
    kw: ['champo', 'shampoo', 'gel banho', 'gel duche', 'sabonete', 'pasta dent', 'past dent', 'dentifrico', 'escova dent', 'desodor', 'papel higienico', 'papel hig', 'fraldas', 'toalhitas', 'pensos', 'tampoes', 'lencos', 'creme corpo', 'creme maos', 'lamina', 'colgate', 'nivea', 'dove', 'cotonetes'] },
  { id: 'carne', name: 'Carne e charcutaria', icon: '🥩', color: '#ff6b4d',
    kw: ['carne', 'frango', 'frg', 'peito', 'perna', 'coxa', 'bife', 'bifes', 'picada', 'porco', 'vaca', 'novilho', 'vitela', 'peru', 'borrego', 'costeleta', 'entrecosto', 'lombo', 'febras', 'hamburguer', 'salsicha', 'fiambre', 'chourico', 'presunto', 'bacon', 'mortadela', 'alheira', 'paio', 'entremeada'] },
  { id: 'peixe', name: 'Peixe e marisco', icon: '🐟', color: '#00e5ff',
    kw: ['peixe', 'pescada', 'bacalhau', 'salmao', 'atum', 'sardinha', 'dourada', 'robalo', 'carapau', 'polvo', 'lulas', 'choco', 'camarao', 'gambas', 'marisco', 'filetes', 'medalhoes', 'perca', 'cavala'] },
  { id: 'laticinios', name: 'Lacticínios e ovos', icon: '🥛', color: '#e0e0e0',
    kw: ['leite', 'lt mg', 'lt mag', 'iogurte', 'iog', 'queijo', 'qj', 'manteiga', 'natas', 'kefir', 'requeijao', 'mozzarella', 'flamengo', 'ovos', 'ovo', 'mimosa', 'agros', 'danone', 'actimel', 'nata'] },
  { id: 'frutas', name: 'Fruta', icon: '🍎', color: '#ff4d4d',
    kw: ['fruta', 'maca', 'macas', 'banana', 'laranja', 'pera', 'peras', 'uva', 'uvas', 'morango', 'kiwi', 'melao', 'melancia', 'ananas', 'abacaxi', 'limao', 'limoes', 'manga', 'tangerina', 'clementina', 'pessego', 'ameixa', 'cereja', 'mirtilo', 'framboesa', 'abacate', 'figo'] },
  { id: 'legumes', name: 'Legumes e verduras', icon: '🥬', color: '#82f050',
    kw: ['legume', 'verdura', 'alface', 'tomate', 'cenoura', 'cebola', 'alho', 'batata', 'brocolo', 'couve', 'espinafre', 'pepino', 'pimento', 'curgete', 'abobora', 'salada', 'nabo', 'feijao verde', 'beringela', 'cogumelo', 'rucula', 'agriao', 'grelos', 'nabica', 'sopa', 'coentros', 'salsa', 'alho frances', 'ervilha'] },
  { id: 'cereais', name: 'Pão, cereais e massas', icon: '🍞', color: '#ffd84d',
    kw: ['pao', 'pão', 'arroz', 'massa', 'esparguete', 'esparg', 'macarrao', 'cereais', 'cereal', 'aveia', 'farinha', 'bolacha', 'bolachas', 'tosta', 'tostas', 'corn flakes', 'muesli', 'granola', 'croissant', 'broa', 'baguete', 'regueifa', 'bolo', 'biscoito', 'cuscuz', 'lasanha', 'noodles'] },
  { id: 'azeite', name: 'Azeite e óleos', icon: '🫒', color: '#c5e063',
    kw: ['azeite', 'oleo', 'óleo', 'vinagre', 'margarina', 'galo', 'gallo', 'oliveira da serra'] },
  { id: 'agua', name: 'Água', icon: '💧', color: '#4d8bff',
    kw: ['agua', 'água', 'luso', 'vitalis', 'monchique', 'caldas', 'fastio', 'pedras', 'penacova', 'serra da estrela'] },
  { id: 'cafe', name: 'Café (grão, moído, cápsulas, líquido)', icon: COFFEE_BEAN, color: '#c08a5a',
    kw: ['cafe', 'café', 'cafe grao', 'cafe em grao', 'cafe moido', 'cafe soluvel', 'cafe liquido', 'cafe frio', 'cold brew', 'expresso', 'espresso',
      'descafeinado', 'capsulas', 'caps cafe', 'nespresso', 'dolce gusto', 'tassimo', 'delta', 'nescafe', 'sical', 'buondi', 'tofa', 'camelo',
      'lavazza', 'starbucks', 'segafredo', 'christina', 'chicoria', 'cevada', 'mistura soluvel'] },
  { id: 'bebidas', name: 'Bebidas', icon: '🥤', color: '#ff8c3a',
    kw: ['sumo', 'nectar', 'refrigerante', 'coca cola', 'coca-cola', 'cola', 'fanta', 'sprite', '7up', 'ice tea', 'lipton', 'compal', 'cerveja', 'super bock', 'sagres', 'vinho', 'espumante', 'cha', 'chá', 'sumol', 'licor', 'whisky', 'gin', 'red bull', 'bebida'] },
  { id: 'congelados', name: 'Congelados', icon: '🧊', color: '#8ab4ff',
    kw: ['congelad', 'gelado', 'gelados', 'douradinhos', 'pizza', 'lasanha cong', 'ervilhas cong'] },
  { id: 'mercearia', name: 'Mercearia (enlatados, açúcar, molhos)', icon: '🥫', color: '#ffc72c',
    kw: ['acucar', 'açúcar', 'sal', 'grao', 'grão', 'feijao', 'feijão', 'lata', 'enlatado', 'conserva', 'molho', 'ketchup', 'maionese', 'mostarda', 'tempero', 'oregaos', 'pimenta', 'caldo', 'knorr', 'compota', 'mel', 'chocolate', 'cacau', 'nutella', 'frutos secos', 'amendoim', 'batata frita', 'pringles', 'snack', 'pipocas'] },
  { id: 'animais', name: 'Animais', icon: '🐾', color: '#5dd39e',
    kw: ['racao', 'ração', 'whiskas', 'pedigree', 'friskies', 'areia gato', 'cao', 'gato'] },
  { id: 'outros', name: 'Outros artigos', icon: '🛍️', color: '#8a9eb0', kw: [] },
];
export const SUB = Object.fromEntries(SUBCATS.map(s => [s.id, s]));

const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Palavra-chave no início de uma palavra (aceita plurais e abreviaturas: "banan" → "bananas").
const RULES = SUBCATS.map(s => ({
  id: s.id,
  rules: s.kw.map(k => { const n = norm(k); return { len: n.length, re: new RegExp(`(^|[^a-z0-9])${escRe(n)}`) }; }),
}));

/** Sub-secção de um artigo de supermercado, pelo nome. */
export function classifyItem(desc) {
  const n = norm(desc);
  let best = 'outros', score = 0;
  for (const r of RULES) {
    let s = 0;
    for (const rule of r.rules) if (rule.re.test(n)) s = Math.max(s, rule.len);
    if (s > score) { score = s; best = r.id; }
  }
  return best;
}

/** Soma dos artigos vs total da fatura. */
export function checkItems(total, items) {
  if (!items?.length) return null;
  const sum = Math.round(items.reduce((s, i) => s + (Number(i.price) || 0), 0) * 100) / 100;
  const diff = Math.round(((Number(total) || 0) - sum) * 100) / 100;
  return { sum, diff, ok: Math.abs(diff) <= 0.05 };
}

/**
 * Divide os gastos de uma secção em partes para o gráfico de pizza.
 * - Supermercado & Mercearia: pelas sub-secções dos artigos (limpeza, carne, lacticínios, …);
 * - outras secções: por comerciante / descrição.
 * O que não está discriminado (gastos sem artigos, ou artigos que não chegam ao total) fica em "Não discriminado".
 */
export function breakdown(expenses, catId) {
  const parts = new Map();
  const add = (key, base, amount, item) => {
    if (!(amount > 0)) return;
    const p = parts.get(key) || { ...base, total: 0, items: [] };
    p.total += amount;
    if (item) p.items.push(item);
    parts.set(key, p);
  };
  let undetailed = 0;
  for (const e of expenses) {
    if (catId === 'mercearia' && e.items?.length) {
      let itemsSum = 0;
      for (const it of e.items) {
        const price = Number(it.price) || 0;
        itemsSum += price;
        if (price > 0) { const s = SUB[classifyItem(it.desc)]; add(s.id, s, price, { ...it, date: e.date, where: e.merchant || e.desc }); }
      }
      undetailed += Math.max(0, (Number(e.amount) || 0) - itemsSum);
    } else if (catId === 'mercearia') {
      undetailed += Number(e.amount) || 0;
    } else {
      const name = (e.merchant || e.desc || 'Sem descrição').trim();
      add(norm(name), { id: norm(name), name, icon: '•' }, Number(e.amount) || 0, { desc: e.desc || name, price: e.amount, date: e.date });
    }
  }
  if (undetailed > 0.05) add('_nd', { id: '_nd', name: 'Não discriminado', icon: '❔', color: '#3a4a5a' }, undetailed);
  const list = [...parts.values()].sort((a, b) => b.total - a.total);
  // Cores para secções sem sub-secções fixas (por comerciante)
  const PALETTE = ['#ffc72c', '#00a39a', '#82f050', '#ff8c3a', '#4fc3f7', '#c792ff', '#ff5c8a', '#4d8bff', '#3dffc5', '#ff4dd2', '#ffd84d', '#8ab4ff'];
  list.forEach((p, i) => { if (!p.color) p.color = PALETTE[i % PALETTE.length]; p.total = Math.round(p.total * 100) / 100; });
  return list;
}
