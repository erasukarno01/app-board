// Cek bentuk respons API app-fg: material-projection, bins, bins/forecast.
const BASE = process.env.FG_BASE_URL || 'http://localhost:3007';
const login = await fetch(`${BASE}/api/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: 'admin', password: 'admin123' }),
});
const { token } = await login.json();
const H = { Authorization: `Bearer ${token}` };
const get = async (p) => (await fetch(`${BASE}${p}`, { headers: H })).json();

const proj = await get('/api/material-projection');
console.log('=== material-projection keys:', Object.keys(proj).join(', '));
console.log('summary:', JSON.stringify(proj.summary));
console.log('salesPlan:', JSON.stringify(proj.salesPlan));
console.log('asOf:', proj.asOf);
console.log('materials[0]:', JSON.stringify(proj.materials?.[0], null, 1)?.slice(0, 1200));
console.log('materials count:', proj.materials?.length);

const bins = await get('/api/bins');
const list = Array.isArray(bins) ? bins : bins?.data || bins?.bins || [];
console.log('=== /api/bins type:', Array.isArray(bins) ? 'array' : 'object keys=' + Object.keys(bins).join(','), 'rows:', list.length);
console.log('bin[0]:', JSON.stringify(list[0]));
console.log('status counts:', JSON.stringify(list.reduce((m, b) => ((m[b.status || '?'] = (m[b.status || '?'] || 0) + 1), m), {})));
