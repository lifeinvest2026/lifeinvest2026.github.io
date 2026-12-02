// Dados fictícios para o Modo Demo: 12 meses de uma família portuguesa típica (casal, um filho).
// Valores aleatórios a cada entrada no Modo Demo. Nada disto é guardado nem enviado.
import { thisMonth, addMonths, uid } from './store.js';

const rnd = (a, b) => Math.round((a + Math.random() * (b - a)) * 100) / 100;
const pick = a => a[Math.floor(Math.random() * a.length)];

// Artigos típicos de um supermercado português [nome, preço base]
const BASKET = {
  frutas: [['Maçã Gala Kg', 1.99], ['Banana Kg', 1.29], ['Laranja Kg', 1.49], ['Pera Rocha Kg', 1.79], ['Uvas Brancas Kg', 2.99], ['Kiwi Kg', 2.49], ['Morangos 500g', 2.79], ['Tangerina Kg', 1.89]],
  legumes: [['Batata Kg', 0.99], ['Cebola Kg', 0.89], ['Tomate Chucha Kg', 1.99], ['Alface Iceberg', 0.89], ['Cenoura Kg', 0.79], ['Brócolos Kg', 2.49], ['Couve Portuguesa', 1.29], ['Curgete Kg', 1.69], ['Pimento Vermelho Kg', 2.99], ['Alho Frances', 1.19]],
  laticinios: [['Iogurte Natural Pack 4', 1.49], ['Queijo Flamengo Fatias', 2.29], ['Manteiga Mimosa 250g', 2.39], ['Natas Culinária 200ml', 0.99], ['Queijo Fresco Pack 3', 2.19], ['Iogurte Grego Pack 4', 2.49]],
  carne: [['Peito Frango Kg', 5.99], ['Carne Picada Vaca 500g', 4.49], ['Bifes Peru 400g', 4.29], ['Febras Porco Kg', 5.49], ['Fiambre Fatias 200g', 1.99], ['Chouriço Corrente', 2.49], ['Hambúrguer Novilho Pack 4', 3.99], ['Entrecosto Kg', 4.99]],
  peixe: [['Pescada Filetes 400g', 4.29], ['Bacalhau Graúdo Kg', 12.99], ['Salmão Posta 300g', 5.49], ['Atum Lata Pack 3', 3.29], ['Dourada Kg', 7.49], ['Sardinha Kg', 4.99]],
  cereais: [['Massa Esparguete 500g', 0.89], ['Cereais Corn Flakes 500g', 2.49], ['Flocos Aveia 500g', 1.19], ['Bolachas Maria', 1.09], ['Tostas Integrais', 1.39], ['Broa De Milho', 1.79]],
  bebidas: [['Sumo Laranja Compal 1L', 1.49], ['Café Delta Moído 250g', 3.49], ['Cerveja Super Bock Pack 6', 4.99], ['Vinho Tinto Alentejo', 3.99], ['Coca-Cola 1,5L', 1.79], ['Chá Lipton Ice Tea 1,5L', 1.39]],
  mercearia: [['Açúcar Branco 1Kg', 1.09], ['Feijão Encarnado Lata', 0.89], ['Grão De Bico Lata', 0.85], ['Molho Tomate', 1.29], ['Atum Em Lata', 1.49], ['Chocolate Leite 100g', 1.19], ['Mel 500g', 4.29]],
  congelados: [['Ervilhas Congeladas 1Kg', 1.99], ['Douradinhos Pack 12', 2.79], ['Pizza Congelada', 2.99], ['Gelado Baunilha 1L', 3.49]],
  limpeza: [['Detergente Roupa 30 Doses', 7.99], ['Detergente Loiça Fairy', 2.49], ['Lixívia 2L', 1.29], ['Amaciador 60 Doses', 3.99], ['Sacos Lixo 30L', 1.49], ['Multiusos Cif', 2.79], ['Esponjas Pack 3', 1.19], ['Papel Cozinha Pack 4', 2.99]],
  higiene: [['Papel Higiénico Pack 12', 4.99], ['Champô 400ml', 3.49], ['Gel Banho Dove', 2.99], ['Pasta Dentes Colgate', 2.29], ['Desodorizante', 3.29]],
};

export function demoData() {
  const incomes = [], expenses = [], savings = {};
  const end = thisMonth();
  const sal1 = rnd(1350, 1650), sal2 = rnd(1050, 1300);         // salários líquidos
  const casa = pick([650, 700, 750, 800, 850]);                   // renda / prestação
  for (let k = 11; k >= 0; k--) {
    const m = addMonths(end, -k);
    const mes = Number(m.slice(5));
    const inverno = [1, 2, 3, 11, 12].includes(mes);
    const infl = 1 + (11 - k) * 0.0025;                           // ~3% de inflação ao ano
    const day = d => `${m}-${String(d).padStart(2, '0')}`;
    const inc = (d, desc, amount) => incomes.push({ id: uid(), month: m, date: day(d), desc, amount: Math.round(amount * 100) / 100 });
    const exp = (d, category, desc, amount, items = []) => expenses.push({
      id: uid(), date: day(d), category, desc, merchant: desc, amount: Math.round(amount * 100) / 100, items, source: 'manual',
    });

    inc(25, 'Salário da empresa', sal1);
    inc(25, 'Salário (cônjuge)', sal2);
    if (mes === 6) inc(25, 'Subsídio de férias', sal1 + sal2);
    if (mes === 11) inc(25, 'Subsídio de Natal', sal1 + sal2);
    if (Math.random() < 0.3) inc(15, 'Prestação de serviço', rnd(150, 450));
    savings[m] = pick([200, 250, 300, 350, 400]);

    exp(1, 'habitacao', 'Renda da casa', casa);
    exp(3, 'telecom', pick(['MEO', 'NOS', 'Vodafone']) + ' Fibra + TV', rnd(42, 55));
    exp(5, 'luz', 'EDP Comercial', inverno ? rnd(85, 130) : rnd(48, 75));
    exp(6, 'agua', 'EPAL', rnd(19, 32));
    exp(7, 'gas', 'Galp Gás Natural', inverno ? rnd(45, 75) : rnd(18, 30));
    exp(8, 'seguro_saude', 'Médis', 62.4);
    exp(10, 'seguro_auto', 'Fidelidade Auto', 34.9);
    exp(12, 'educacao', 'Creche / ATL', rnd(110, 160));
    exp(15, 'lazer', 'Netflix', 13.99);
    exp(16, 'lazer', 'Ginásio', 34.9);

    // Supermercado: 4 compras por mês, com artigos variados (o total é a soma dos artigos)
    for (const d of [4, 11, 18, 26]) {
      const loja = pick(['Continente', 'Pingo Doce', 'Lidl', 'Auchan', 'Mercadona']);
      const items = [];
      const add = ([desc, price], qty = 1) => items.push({ desc: qty > 1 ? `${desc} x${qty}` : desc, price: Math.round(price * infl * qty * 100) / 100 });
      // Sempre: os básicos (também servem para o estudo de preços)
      add(['Leite Meio Gordo 1L', 0.79], 6);
      add(['Pão De Forma', 1.59]);
      add(pick(BASKET.frutas)); add(pick(BASKET.frutas));
      add(pick(BASKET.legumes)); add(pick(BASKET.legumes)); add(pick(BASKET.legumes));
      add(pick(BASKET.laticinios)); add(pick(BASKET.laticinios));
      add(pick(BASKET.carne)); if (Math.random() < 0.6) add(pick(BASKET.carne));
      if (Math.random() < 0.7) add(pick(BASKET.peixe));
      add(pick(BASKET.cereais)); if (Math.random() < 0.5) add(pick(BASKET.cereais));
      add(['Água Luso 1,5L', 0.45], 6);
      if (Math.random() < 0.7) add(pick(BASKET.bebidas));
      if (Math.random() < 0.6) add(pick(BASKET.mercearia));
      if (Math.random() < 0.4) add(pick(BASKET.congelados));
      if (d === 4 || d === 18) { add(pick(BASKET.limpeza)); add(pick(BASKET.limpeza)); add(pick(BASKET.higiene)); }
      if (d === 4) { add(['Arroz Agulha 1Kg', 1.29], 2); add(['Azeite Virgem Extra 750ml', 7.99]); add(['Ovos Classe M (12)', 2.49]); }
      exp(d, 'mercearia', loja, items.reduce((s, i) => s + i.price, 0), items);
    }
    exp(9, 'transporte', pick(['Galp', 'Repsol', 'BP', 'Prio']) + ' Combustível', rnd(60, 85));
    exp(23, 'transporte', pick(['Galp', 'Repsol', 'BP']) + ' Combustível', rnd(55, 80));
    exp(20, 'portagens', 'Via Verde', rnd(12, 35));
    if (Math.random() < 0.4) exp(27, 'portagens', 'Brisa A1', rnd(8, 24));
    exp(13, 'restauracao', 'Restaurante', rnd(35, 85));
    exp(21, 'restauracao', 'Pastelaria', rnd(8, 22));
    if (Math.random() < 0.5) exp(27, 'restauracao', 'Uber Eats', rnd(18, 32));
    if (Math.random() < 0.6) exp(17, 'saude', 'Farmácia', rnd(8, 38));
    if (Math.random() < 0.2) exp(19, 'saude', 'Consulta CUF', rnd(45, 90));
    if (Math.random() < 0.35) exp(22, 'vestuario', pick(['Zara', 'Primark', 'Decathlon', 'IKEA', 'Worten']), rnd(30, 120));
    if (mes === 4) exp(14, 'impostos', 'IUC', rnd(110, 180));
    if (mes === 5) exp(14, 'impostos', 'IMI (1.ª prestação)', rnd(150, 260));
    if (mes === 8) exp(10, 'lazer', 'Férias no Algarve', rnd(700, 1200));
    if (mes === 9) exp(8, 'educacao', 'Material escolar', rnd(80, 160));
    if (mes === 12) exp(18, 'vestuario', 'Presentes de Natal', rnd(180, 350));
  }
  return { incomes, expenses, savings };
}
