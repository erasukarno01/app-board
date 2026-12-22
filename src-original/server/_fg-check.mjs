// Verifikasi cepat: fetch endpoint app-fg (login admin) → normalizeFgCharts.
const BASE = process.env.FG_BASE_URL || 'http://localhost:3007';
const login = await fetch(`${BASE}/api/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: 'admin', password: 'admin123' }),
});
const { token } = await login.json();
const H = { Authorization: `Bearer ${token}` };
const get = async (p) => (await fetch(`${BASE}${p}`, { headers: H })).json();
const [stat, trends, stockVsSo, monitor, binForecast] = await Promise.all([
  get('/api/dashboard/stats'),
  get('/api/dashboard/trends?days=14'),
  get('/api/dashboard/stock-vs-so'),
  get('/api/dashboard/stock-sales-monitor?days=30&model=ALL'),
  get('/api/bins/forecast'),
]);
const { normalizeFgCharts } = await import('./index.js');
const out = normalizeFgCharts({ stats: stat, trends, stockVsSo, monitor, binForecast });
console.log(JSON.stringify({
  stockModels: out.stockModels.length, stockTotalPcs: out.stockTotalPcs,
  trendLabelsTail: out.trendLabels.slice(-3), trendModels: out.trendModels.map((m) => m.model),
  stockVsSo: out.stockVsSo,
  monitor: { labels: out.monitor.labels.length, soAvailable: out.monitor.soAvailable, stockLast: out.monitor.stockLevel.slice(-1), demandLast: out.monitor.demand.slice(-1), salesLast: out.monitor.sales.slice(-1) },
  binDaily: { n: out.binDaily.labels.length, today: out.binDaily.today, pendingSO: out.binDaily.pendingSO, soAvailable: out.binDaily.soAvailable },
  binMonthly: out.binMonthly,
}, null, 1));
