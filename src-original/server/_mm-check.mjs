// Cek cepat normalisasi Material Monitor dengan data live app-fg.
const BASE = process.env.FG_BASE_URL || 'http://localhost:3007';
const login = await fetch(`${BASE}/api/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: 'admin', password: 'admin123' }),
});
const { token } = await login.json();
const H = { Authorization: `Bearer ${token}` };
const get = async (p) => (await fetch(`${BASE}${p}`, { headers: H })).json();
const [materialProjection, bins, binForecast] = await Promise.all([
  get('/api/material-projection'),
  get('/api/bins'),
  get('/api/bins/forecast'),
]);
const { normalizeFgMaterialMonitor } = await import('./index.js');
const out = normalizeFgMaterialMonitor({ materialProjection, bins, binForecast });
console.log(JSON.stringify({
  materialSummary: out.materialSummary,
  materials: out.materials.map((m) => ({ code: m.matCode, need: m.need, stock: m.stock, cov: m.coverage, days: m.daily.length, lastCum: m.daily.at(-1)?.cum, lastCovered: m.daily.at(-1)?.covered })),
  bins: out.bins,
  binDaily: { labels: out.binDaily.labels.length, today: out.binDaily.today, sumNeed: out.binDaily.sumNeed, available: out.binDaily.available, short: out.binDaily.short, cumNeedTail: out.binDaily.cumNeed?.slice(-3) },
}, null, 1));
