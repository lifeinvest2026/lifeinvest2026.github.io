// Dados fictícios para o Modo Demo: 12 meses de uma família portuguesa típica (casal, um filho).
// Valores aleatórios a cada entrada no Modo Demo. Nada disto é guardado nem enviado.
import { thisMonth, addMonths, uid } from './store.js';

const rnd = (a, b) => Math.round((a + Math.random() * (b - a)) * 100) / 100;
const pick = a => a[Math.floor(Math.random() * a.length)];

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

    // Supermercado: 4 compras por mês, com artigos para o estudo de preços
    for (const d of [4, 11, 18, 26]) {
      const loja = pick(['Continente', 'Pingo Doce', 'Lidl', 'Auchan', 'Mercadona']);
      const leite = Math.round(0.79 * infl * 100) / 100, arroz = Math.round(1.29 * infl * 100) / 100;
      const pao = Math.round(1.59 * infl * 100) / 100, ovos = Math.round(2.49 * infl * 100) / 100;
      const azeite = Math.round(7.99 * infl * 100) / 100, fruta = rnd(6, 14), resto = rnd(45, 110);
      const items = [
        { desc: 'Leite Meio Gordo 1L', price: Math.round(leite * 6 * 100) / 100 },
        { desc: 'Arroz Agulha 1Kg', price: arroz },
        { desc: 'Pão De Forma', price: pao },
        { desc: 'Ovos Classe M (12)', price: ovos },
        { desc: 'Fruta E Legumes', price: fruta },
        { desc: 'Outros Artigos', price: resto },
      ];
      if (d === 4) items.push({ desc: 'Azeite Virgem Extra 750ml', price: azeite });
      exp(d, 'mercearia', loja, items.reduce((s, i) => s + i.price, 0), items);
    }
    exp(9, 'transporte', pick(['Galp', 'Repsol', 'BP', 'Prio']) + ' Combustível', rnd(60, 85));
    exp(23, 'transporte', pick(['Galp', 'Repsol', 'BP']) + ' Combustível', rnd(55, 80));
    exp(20, 'transporte', 'Via Verde', rnd(12, 35));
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
