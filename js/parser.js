// Reconhecimento de valores, datas, comerciante, itens e categoria a partir de texto
// (OCR de fotos/PDF ou notas escritas livremente).
import { detectCategory, norm } from './categories.js';
import { today } from './store.js';

const NUM_RE = /\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:[.,]\d{1,2})?/g;

export function toNumber(tok) {
  tok = String(tok).trim();
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(tok)) return parseFloat(tok.replace(/\./g, '').replace(',', '.'));
  if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(tok)) return parseFloat(tok.replace(/,/g, ''));
  return parseFloat(tok.replace(',', '.'));
}

function stripNoise(line) {
  return line
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ')
    .replace(/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(:\d{2})?\b/g, ' ')
    .replace(/(?:nif|nipc|contribuinte|cnpj|cpf|tel|telefone|fatura|factura|n\.?º|nº|doc)\s*[:.]?\s*[\w/.-]+/gi, ' ');
}

/** Valores numéricos numa linha: [{value, dec}] (dec = tem casas decimais). */
export function amountsIn(line) {
  const s = stripNoise(line);
  const out = [];
  for (const m of s.matchAll(NUM_RE)) {
    const tok = m[0];
    const after = s.slice(m.index + tok.length, m.index + tok.length + 2);
    if (/^\s?%/.test(after)) continue; // percentagens (IVA 23%)
    const digits = tok.replace(/\D/g, '');
    const dec = /[.,]\d{1,2}$/.test(tok) && !/^\d{1,3}([.,]\d{3})+$/.test(tok);
    if (!dec && digits.length >= 7) continue; // NIF, telefones, códigos
    const value = toNumber(tok);
    if (isFinite(value) && value > 0) out.push({ value, dec });
  }
  return out;
}

export function detectDate(text) {
  const labelled = String(text).split(/\r?\n/).find(l => /\b(data|date|emiss[aã]o|emitid)/i.test(l) && /\d/.test(l));
  if (labelled && labelled !== text) { const d = detectDate(labelled); if (d) return d; }
  const t = String(text);
  let m = t.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (m) return valid(+m[1], +m[2], +m[3]);
  for (const mm of t.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/g)) {
    let y = +mm[3]; if (y < 100) y += 2000;
    const d = valid(y, +mm[2], +mm[1]);
    if (d) return d;
  }
  const n = norm(t);
  if (/\bontem\b/.test(n)) { const d = new Date(); d.setDate(d.getDate() - 1); return d.toLocaleDateString('sv-SE'); }
  if (/\banteontem\b/.test(n)) { const d = new Date(); d.setDate(d.getDate() - 2); return d.toLocaleDateString('sv-SE'); }
  return null;
  function valid(y, mo, d) {
    if (y < 2000 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
}

const SKIP = /sub\s*-?\s*total|\biva\b|imposto|desconto|troco|poupanc|\bnif\b|contribuinte|base\s*trib|\btaxa\b|incidencia|cartao|multibanco|visa|mastercard|pontos|saldo/;

export function detectTotal(text) {
  const lines = String(text).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let best = null, bestScore = -1;
  lines.forEach((l, i) => {
    const n = norm(l);
    if (!/total|a\s*pagar|montante|amount|valor\s*(a\s*pagar|total|da\s*fatura)/.test(n)) return;
    if (SKIP.test(n) && !/total\s*a\s*pagar|valor\s*a\s*pagar/.test(n)) return;
    let am = amountsIn(l).filter(a => a.dec);
    if (!am.length && lines[i + 1]) am = amountsIn(lines[i + 1]).filter(a => a.dec);
    if (!am.length) return;
    const v = am[am.length - 1].value;
    let score = /a\s*pagar|amount\s*due/.test(n) ? 3 : /total/.test(n) ? 2 : 1;
    if (score > bestScore || (score === bestScore && v > best)) { best = v; bestScore = score; }
  });
  if (best != null) return round2(best);
  const all = lines.flatMap(l => amountsIn(l)).filter(a => a.dec && a.value < 1e6).map(a => a.value);
  return all.length ? round2(Math.max(...all)) : null;
}

export function detectMerchant(text) {
  const lines = String(text).split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 8);
  for (const l of lines) {
    const letters = (l.match(/[a-zA-ZÀ-ÿ]/g) || []).length;
    if (letters < 3 || letters < l.length * 0.5) continue;
    if (/fatura|factura|recibo|nif|contribuinte|data|original|duplicado|www\.|http/i.test(l)) continue;
    return titleCase(l.replace(/[^\wÀ-ÿ&' .-]/g, '').trim()).slice(0, 48);
  }
  return '';
}

// Linha de quantidade/peso por baixo do nome do artigo: "2 x 1,50   3,00"  ·  "0,456 kg x 2,99 €/kg   1,36"
const QTY_LINE = /^\s*\d+(?:[.,]\d+)?\s*(?:x|un|uni|kg|g|l|lt)\.?\s*(?:x\s*)?\d+[.,]\d{2}(?:\s*€?\s*\/?\s*(?:kg|un|l|lt))?\s+(-?\d{1,4}[.,]\d{2})\s*[A-Za-z€%*]{0,3}\s*$/i;
// Descontos / poupanças com valor negativo (entram na verificação da soma).
const DISCOUNT = /(desconto|desc\.?|poupanca|promo|oferta|cupao|vale)\b/;
const NOT_ITEM = /total|a pagar|pagamento|entregue|valor|troco|multibanco|cartao|visa|mastercard|\biva\b|imposto|nif|contribuinte|base\s*trib|incidencia|saldo|pontos/;

export function extractItems(text) {
  const items = [];
  const lines = String(text).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  for (let i = 0; i < lines.length && items.length < 120; i++) {
    const l = lines[i];
    const n = norm(l);
    // Desconto: "DESCONTO DIRETO -0,50"
    const d = l.match(/^(.*?[a-zA-ZÀ-ÿ]{3,}.*?)\s+-\s?(\d{1,4}[.,]\d{2})\s*[A-Za-z€%*]{0,3}$/);
    if (d && DISCOUNT.test(norm(d[1])) && !/total/.test(n)) { items.push({ desc: titleCase(d[1].trim()).slice(0, 60), price: -round2(toNumber(d[2])) }); continue; }
    // Nome do artigo sem preço, com a quantidade e o preço na linha seguinte
    const next = lines[i + 1] || '';
    const q = next.match(QTY_LINE);
    if (q && /[a-zA-ZÀ-ÿ]{3,}/.test(l) && !/\d[.,]\d{2}\s*[A-Za-z€%*]{0,3}$/.test(l) && !NOT_ITEM.test(n) && !SKIP.test(n)) {
      const desc = cleanDesc(l);
      if (desc.length >= 3) items.push({ desc: titleCase(desc).slice(0, 60), price: round2(toNumber(q[1])) });
      i++;
      continue;
    }
    // Artigo e preço na mesma linha
    const m = l.match(/^(.*?[a-zA-ZÀ-ÿ]{3,}.*?)\s+(-?\d{1,4}[.,]\d{2})\s*[A-Za-z€%*]{0,3}$/);
    if (!m) continue;
    const nd = norm(m[1]);
    if (SKIP.test(nd) || NOT_ITEM.test(nd)) continue;
    const desc = cleanDesc(m[1]);
    const price = toNumber(m[2]);
    if (desc.length >= 3 && isFinite(price)) items.push({ desc: titleCase(desc).slice(0, 60), price: round2(price) });
  }
  return items;
}
function cleanDesc(s) {
  return s
    .replace(/^\s*[\d*#]+\s+/, '')
    .replace(/\s+\d+([.,]\d+)?\s*(x|un|kg|l)\s*\d*[.,]?\d*\s*$/i, '')
    .replace(/\s{2,}/g, ' ').trim();
}

/** Analisa o texto de um recibo/fatura. */
export function parseDocument(text) {
  const merchant = detectMerchant(text);
  return {
    total: detectTotal(text),
    date: detectDate(text),
    merchant,
    category: detectCategory(merchant + '\n' + text),
    items: extractItems(text),
  };
}

/** Nota livre: cada linha (ou ";") com um valor vira um gasto. */
export function parseNote(text) {
  const out = [];
  for (const part of String(text).split(/\r?\n|;/)) {
    const line = part.trim();
    if (!line) continue;
    const am = amountsIn(line);
    if (!am.length) continue;
    const pick = am.find(a => a.dec) || am[0];
    const desc = line
      .replace(/\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g, ' ')
      .replace(/\b(ontem|anteontem|hoje)\b/gi, ' ')
      .replace(/(€|\beur(os)?\b|\breais\b|r\$|\$)/gi, ' ')
      .replace(NUM_RE, ' ')
      .replace(/^\s*(gastei|paguei|comprei|pago|despesa( de| com)?)\s+/i, '')
      .replace(/^\s*(no|na|nos|nas|em|com|de)\s+/i, '')
      .replace(/\s+(no|na|em|com|de)\s*$/i, '')
      .replace(/\s{2,}/g, ' ').trim();
    out.push({ amount: round2(pick.value), date: detectDate(line) || today(), category: detectCategory(line), desc: capitalize(desc) || 'Gasto' });
  }
  return out;
}

const round2 = v => Math.round(v * 100) / 100;
const capitalize = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
function titleCase(s) {
  return s.toLowerCase().replace(/(^|\s)([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase());
}
