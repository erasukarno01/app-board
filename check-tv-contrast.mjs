// Audit kontras teks TV (WCAG): warna teks efektif vs background container.
// Mode TV aktif pada 960x540 (kanvas desain diskala), desktop 1920 sebagai pembanding.
// Exit code 1 bila ada teks TV di bawah AA (4.5:1).
import { chromium } from 'playwright';

const URL = process.env.BOARD_URL || 'http://localhost:3092';
const EXEC = process.env.CHROME_PATH || 'C:\\Users\\Dell\\AppData\\Local\\ms-playwright\\chromium-1255\\chrome-win64\\chrome.exe';

function auditInPage() {
  const parse = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(',').map((x) => parseFloat(x));
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const over = (top, bottom) => ({
    r: top.r * top.a + bottom.r * (1 - top.a),
    g: top.g * top.a + bottom.g * (1 - top.a),
    b: top.b * top.a + bottom.b * (1 - top.a),
    a: 1,
  });
  const lum = ({ r, g, b }) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {
    const l1 = lum(a), l2 = lum(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  const effBg = (el) => {
    const chain = [];
    for (let n = el; n; n = n.parentElement) {
      const bg = parse(getComputedStyle(n).backgroundColor);
      if (bg && bg.a > 0) chain.push(bg);
    }
    let acc = { r: 0, g: 0, b: 0, a: 1 };
    for (let i = chain.length - 1; i >= 0; i--) acc = over(chain[i], acc);
    return acc;
  };
  const groups = new Map();
  for (const el of document.querySelectorAll('main *')) {
    const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!hasText) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.05) continue;
    const fg = parse(cs.color);
    if (!fg || fg.a < 0.1) continue;
    const bg = effBg(el);
    const cr = ratio(fg, bg);
    const key = `${cs.color}|${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)}|${Math.round(parseFloat(cs.fontSize))}|${cs.fontWeight}`;
    const g = groups.get(key) || { cr, count: 0, sample: '', fg: cs.color, bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`, fs: cs.fontSize, fw: cs.fontWeight };
    g.count++;
    if (!g.sample) g.sample = el.textContent.trim().slice(0, 24);
    groups.set(key, g);
  }
  const list = [...groups.values()].sort((a, b) => a.cr - b.cr);
  return {
    belowAA: list.filter((g) => g.cr < 4.5).length,
    belowAAA: list.filter((g) => g.cr < 7).length,
    worst: list.slice(0, 10).map((g) => `${g.cr.toFixed(2)}:1 ${g.fs}/${g.fw} fg ${g.fg} bg ${g.bg} x${g.count} "${g.sample}"`),
  };
}

const browser = await chromium.launch({ headless: true, executablePath: EXEC });
let failed = false;
for (const vp of [{ width: 960, height: 540, tag: 'TV 960x540' }, { width: 1920, height: 1080, tag: 'desktop 1920' }]) {
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(3000);
  const res = await page.evaluate(auditInPage);
  console.log(`\n== ${vp.tag} == below AA: ${res.belowAA} · below AAA(7:1): ${res.belowAAA}`);
  for (const line of res.worst) console.log('  ' + line);
  if (vp.width === 960 && res.belowAA > 0) failed = true;
  await page.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
