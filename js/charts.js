import { loadScript } from './ui.js';

const CHART_JS = 'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js';
const live = new Set();

export async function makeChart(canvas, config) {
  await loadScript(CHART_JS);
  if (!canvas.isConnected) return null;
  const css = getComputedStyle(document.documentElement);
  const Chart = window.Chart;
  Chart.defaults.color = css.getPropertyValue('--muted').trim();
  Chart.defaults.borderColor = css.getPropertyValue('--line').trim();
  Chart.defaults.font.family = "'Inter', system-ui, sans-serif";
  Chart.defaults.maintainAspectRatio = false;
  const c = new Chart(canvas, config);
  live.add(c);
  return c;
}

export function destroyCharts() { live.forEach(c => c.destroy()); live.clear(); }
