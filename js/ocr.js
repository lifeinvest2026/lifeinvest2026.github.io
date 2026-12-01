// Extração de texto de fotos (OCR com Tesseract.js), PDFs (pdf.js) e ficheiros de texto.
import { loadScript } from './ui.js';

const TESSERACT = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

export async function extractText(file, onProgress = () => {}) {
  const name = file.name || '';
  if (file.type === 'text/plain' || /\.txt$/i.test(name)) return file.text();
  if (file.type === 'application/pdf' || /\.pdf$/i.test(name)) return pdfText(file, onProgress);
  if ((file.type || '').startsWith('image/') || /\.(jpe?g|png|webp|bmp|gif)$/i.test(name)) {
    return ocr(await prepareImage(file), onProgress);
  }
  throw new Error('formato não suportado (use foto, PDF ou TXT)');
}

async function ocr(source, onProgress) {
  onProgress(3, 'A carregar o motor de reconhecimento…');
  await loadScript(TESSERACT);
  const { data } = await window.Tesseract.recognize(source, 'por+eng', {
    logger: m => {
      if (m.status === 'recognizing text') onProgress(10 + Math.round(m.progress * 90), 'A reconhecer o texto…');
      else onProgress(6, 'A preparar o reconhecimento (1.ª vez pode demorar)…');
    },
  });
  return data.text || '';
}

/** Reduz fotos muito grandes e converte para tons de cinza (OCR mais rápido e fiável). */
async function prepareImage(file) {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 2200 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    const g = c.getContext('2d');
    g.filter = 'grayscale(1) contrast(1.25)';
    g.drawImage(bmp, 0, 0, c.width, c.height);
    return c;
  } catch { return file; }
}

async function pdfText(file, onProgress) {
  onProgress(5, 'A abrir o PDF…');
  await loadScript(PDFJS);
  const pdfjs = window.pdfjsLib;
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  let text = '';
  const pages = Math.min(doc.numPages, 6);
  for (let p = 1; p <= pages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    text += tc.items.map(it => it.str + (it.hasEOL ? '\n' : ' ')).join('') + '\n';
    onProgress(5 + Math.round((p / pages) * 60), 'A ler o PDF…');
  }
  if (text.replace(/\s/g, '').length > 30) return text;
  // PDF digitalizado (imagem): renderiza a 1.ª página e faz OCR.
  const page = await doc.getPage(1);
  const vp = page.getViewport({ scale: 2 });
  const c = document.createElement('canvas');
  c.width = vp.width; c.height = vp.height;
  await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
  return ocr(c, onProgress);
}
