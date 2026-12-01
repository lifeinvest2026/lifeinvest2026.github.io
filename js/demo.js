// Dados de exemplo (8 meses) para experimentar a app.
import { thisMonth, addMonths, uid } from './store.js';

export function demoData() {
  const incomes = [], expenses = [], savings = {};
  const end = thisMonth();
  const rnd = (a, b) => Math.round((a + Math.random() * (b - a)) * 100) / 100;
  for (let k = 7; k >= 0; k--) {
    const m = addMonths(end, -k);
    const infl = 1 + (7 - k) * 0.006;
    incomes.push({ id: uid(), month: m, date: m + '-01', desc: 'Salário da empresa', amount: 2350 });
    if (k % 2 === 0) incomes.push({ id: uid(), month: m, date: m + '-15', desc: 'Prestação de serviço', amount: rnd(300, 650) });
    savings[m] = 400;
    const add = (day, category, desc, amount, items = []) => expenses.push({ id: uid(), date: `${m}-${String(day).padStart(2, '0')}`, category, desc, merchant: desc, amount: Math.round(amount * 100) / 100, items, source: 'manual' });
    add(1, 'habitacao', 'Renda da casa', 750);
    add(3, 'seguro_saude', 'Multicare', 42.9);
    add(4, 'telecom', 'MEO Fibra', 39.99);
    add(6, 'luz', 'EDP Comercial', rnd(48, 85));
    add(7, 'agua', 'EPAL', rnd(18, 28));
    add(8, 'gas', 'Galp Gás Natural', rnd(20, 45));
    add(10, 'seguro_auto', 'Fidelidade Auto', 31.5);
    add(12, 'seg_social', 'Segurança Social', 186);
    add(14, 'contabilidade', 'Gabinete de Contabilidade', 75);
    for (const d of [5, 12, 19, 26]) {
      const leite = Math.round(0.79 * infl * 100) / 100, arroz = Math.round(1.19 * infl * 100) / 100, pao = Math.round(1.5 * infl * 100) / 100;
      const extra = rnd(25, 70);
      add(d, 'mercearia', d % 2 ? 'Pingo Doce' : 'Continente', leite * 6 + arroz * 2 + pao + extra, [
        { desc: 'Leite Meio Gordo 1L', price: leite }, { desc: 'Arroz Agulha 1Kg', price: arroz }, { desc: 'Pão De Forma', price: pao }, { desc: 'Fruta E Legumes', price: Math.round(extra * 100) / 100 },
      ]);
    }
    add(9, 'transporte', 'Galp Combustível', rnd(55, 80));
    add(22, 'transporte', 'Via Verde', rnd(8, 20));
    add(13, 'restauracao', 'Restaurante', rnd(30, 75));
    add(27, 'restauracao', 'Café', rnd(10, 25));
    add(15, 'lazer', 'Netflix', 13.99);
    if (k % 3 === 0) add(18, 'saude', 'Farmácia', rnd(8, 35));
    if (k % 4 === 1) add(20, 'vestuario', 'Zara', rnd(40, 110));
  }
  return { incomes, expenses, savings };
}
