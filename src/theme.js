// Token warna tema board + helper kontras WCAG.
// Dipakai komponen chart (via chartColors) DAN test otomatis
// server/theme-contrast.test.mjs yang menegakkan aturan:
// "semua label text wajib readable (kontras AA) di kedua tema".
// Murni JS (tanpa JSX) supaya bisa diimpor node:test.

export const THEMES = {  dark: {
    bg: '#0a0a0f',
    card: '#14141d',
    text: '#ffffff',
    muted: '#9ca3af',
    faint: '#9aa0a8',
    tick: '#9ca3af',
    grid: 'rgba(148,163,184,.12)',
    tooltipBg: '#1a1a25',
    tooltipText: '#ffffff',
    tooltipBorder: 'rgba(255,255,255,.1)',
    label: '#e5e7eb',
    // Warna garis chart (app-fg hues, terbaca di atas kartu gelap).
    cyan: '#00f2fe',
    purple: '#a78bfa',
    pink: '#f472b6',
    // Warna teks aksen (lolos AA di atas kartu gelap).
    greenText: '#4ade80',
    yellowText: '#fbbf24',
    redText: '#f87171',
    blueText: '#60a5fa',
    cyanText: '#22d3ee',
  },
  light: {
    bg: '#eef2f7',
    card: '#e2e8f0',
    text: '#0f1728',
    muted: '#475569',
    faint: '#5b6472',
    tick: '#475569',
    grid: 'rgba(15,23,42,.10)',
    tooltipBg: '#ffffff',
    tooltipText: '#0f1728',
    tooltipBorder: 'rgba(15,23,42,.14)',
    label: '#1e293b',
    // Versi gelap dari hue yang sama (lolos AA di atas kartu biru-abu
    // DAN di atas tint status yang lebih gelap, mis. bg-green-500/15).
    cyan: '#155e75',
    purple: '#7c3aed',
    pink: '#be185d',
    greenText: '#166534',
    yellowText: '#78350f',
    redText: '#991b1b',
    blueText: '#1e40af',
    cyanText: '#155e75',
  },
};

// Palet standar model: hue berbeda dan kontras satu sama lain, dipakai
// konsisten di kartu Stock, Delivery, dan Coverage. Urutan mengikuti daftar
// model app-incl yang diurutkan, jadi satu model = satu warna di semua kartu.
export const MODEL_PALETTE = [
  '#00f2fe', '#a78bfa', '#f472b6', '#22c55e', '#f59e0b',
  '#3b82f6', '#2dd4bf', '#fb7185', '#a3e635', '#818cf8',
];

// Peta model -> warna standar. Model dari `baseModels` (master app-incl)
// didahulukan agar stabil, model lain ditambahkan setelahnya.
export function modelColorMapFor(baseModels = [], extraModels = []) {
  const base = [...new Set(baseModels.filter(Boolean))].sort();
  const extra = [...new Set(extraModels.filter(Boolean).filter((m) => !base.includes(m)))].sort();
  const ordered = [...base, ...extra];
  return new Map(ordered.map((m, i) => [m, MODEL_PALETTE[i % MODEL_PALETTE.length]]));
}

// Warna SERI chart (garis/batang/donut) — SENGAJA sama di kedua tema
// mengikuti palet dark mode. Teks label TIDAK boleh memakai ini di atas
// kartu terang; pakai varian *Text di bawah agar tetap lolos AA.
export const SERIES = {
  cyan: '#00f2fe',
  purple: '#a78bfa',
  pink: '#f472b6',
  green: '#22c55e',
  yellow: '#f59e0b',
  red: '#ef4444',
  blue: '#3b82f6',
};

// Varian aman-teks dari hue seri yang sama (dipakai label/tooltip/angka).
const SERIES_TEXT = {
  dark: { cyan: '#00f2fe', purple: '#a78bfa', pink: '#f472b6', green: '#4ade80', yellow: '#fbbf24', red: '#f87171', blue: '#60a5fa' },
  light: { cyan: '#155e75', purple: '#6d28d9', pink: '#be185d', green: '#166534', yellow: '#78350f', red: '#991b1b', blue: '#1e40af' },
};

export function chartColors(theme) {
  const t = THEMES[theme] || THEMES.dark;
  const st = SERIES_TEXT[theme] || SERIES_TEXT.dark;
  return {
    tick: t.tick,
    grid: t.grid,
    tooltipBg: t.tooltipBg,
    tooltipText: t.tooltipText,
    tooltipBorder: t.tooltipBorder,
    label: t.label,
    // Grafik: palet dark mode di kedua tema (permintaan owner).
    cyan: SERIES.cyan,
    purple: SERIES.purple,
    pink: SERIES.pink,
    green: SERIES.green,
    yellow: SERIES.yellow,
    red: SERIES.red,
    blue: SERIES.blue,
    // Teks label di atas hue yang sama.
    cyanText: st.cyan,
    purpleText: st.purple,
    pinkText: st.pink,
    greenText: st.green,
    yellowText: st.yellow,
    redText: st.red,
    blueText: st.blue,
  };
}

// Warna status progres curing (CuringPuCard). pctColor = TEKS (gelap di light
// agar lolos AA); pctFillColor = GRAFIK (donut/garis) yang mengikuti dark mode.
export function pctColor(pct, theme) {
  if (theme === 'light') {
    if (pct >= 100) return '#14532d';
    if (pct >= 75) return '#065f46';
    if (pct >= 50) return '#92400e';
    if (pct >= 25) return '#7c2d12';
    return '#991b1b';
  }
  // Varian 300-level agar teks terbaca dari jarak tonton TV di atas tint gelap
  // sel curing (donut/garis tetap memakai palet 500-level lewat pctFillColor).
  if (pct >= 100) return '#86efac';
  if (pct >= 75) return '#6ee7b7';
  if (pct >= 50) return '#fcd34d';
  if (pct >= 25) return '#fdba74';
  return '#fca5a5';
}

export function pctFillColor(pct) {
  if (pct >= 100) return '#22c55e';
  if (pct >= 75) return '#10b981';
  if (pct >= 50) return '#f59e0b';
  if (pct >= 25) return '#f97316';
  return '#ef4444';
}

function hexToRgb(hex) {
  let h = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(h)) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) throw new Error(`hex tidak valid: ${hex}`);
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Luminansi relatif WCAG 2.x (0..1).
export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Rasio kontras dua warna hex (1..21). Teks normal butuh >= 4.5 (AA).
export function contrast(fg, bg) {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

function rgbToHex(rgb) {
  return `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
}

// Warna model untuk TEKS: pertahankan hue, tetapi pastikan kontras >= 4.5
// terhadap latar kartu (dicerahkan di tema gelap, digelapkan di tema terang).
export function readableColor(hex, theme = 'dark', minContrast = 4.5) {
  let rgb = hexToRgb(hex);
  const bg = (THEMES[theme] || THEMES.dark).card;
  for (let i = 0; i < 12 && contrast(rgbToHex(rgb), bg) < minContrast; i++) {
    rgb = rgb.map((v) => (theme === 'light' ? v * 0.8 : v + (255 - v) * 0.25));
  }
  return rgbToHex(rgb);
}
