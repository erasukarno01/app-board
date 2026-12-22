// Stage hanya hunk milik kita di server/index.js, berdasarkan penanda perubahan.
const { execSync } = require('child_process');
const fs = require('fs');
const cwd = 'C:\\app-board';
const MARKERS = ['fg-pg.js', 'openFgPg', 'await db.prepare', 'await readDeliveryFromDb', 'await readStockFromDb', 'GROUP BY pi.item_number, pm.model_code'];
execSync('git reset -q -- server/index.js', { cwd });
const diff = execSync('git diff -- server/index.js', { cwd, encoding: 'utf8' });
const lines = diff.split(/\r?\n/);
const head = []; const hunks = []; let cur = null;
for (const l of lines) {
  if (l.startsWith('@@')) { if (cur) hunks.push(cur); cur = [l]; }
  else if (cur) cur.push(l);
  else if (/^(diff --git|index |--- |\+\+\+ )/.test(l)) head.push(l);
}
if (cur) hunks.push(cur);
const keep = hunks.filter((h) => h.some((l) => (l.startsWith('+') || l.startsWith('-')) && MARKERS.some((m) => l.includes(m))));
fs.writeFileSync(cwd + '\\_mine.patch', [...head, ...keep.flat()].join('\n') + '\n');
execSync('git apply --cached _mine.patch', { cwd });
fs.unlinkSync(cwd + '\\_mine.patch');
console.log('staged hunk:', keep.length, '| dibiarkan (owner):', hunks.length - keep.length);
