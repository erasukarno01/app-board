// Aturan kontras tema (node:test): SEMUA teks label wajib readable —
// rasio kontras WCAG AA >= 4.5:1 untuk teks normal, di KEDUA tema,
// di atas kartu maupun background halaman. Nilai yang diuji di sini
// adalah token yang SAMA dipakai komponen (src/theme.js) dan remap
// CSS (src/index.css) — bila ada yang gagal, sesuaikan kedua sisi.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { THEMES, contrast, luminance, pctColor, pctFillColor, chartColors, SERIES } from "../src/theme.js";

const MIN_TEXT = 4.5; // WCAG AA teks normal
const SRC_DIR = fileURLToPath(new URL("../src", import.meta.url));

function listSourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) return listSourceFiles(p);
    return /\.(jsx|js)$/.test(entry.name) ? [p] : [];
  });
}

// Semua komponen (bukan hanya App + OeeCard) ikut diawasi.
const SOURCE_FILES = listSourceFiles(SRC_DIR);

function readSource(file) {
  return fs.readFileSync(file, "utf8");
}

function mixHex(fgHex, bgHex, alpha) {
  const toRgb = (h) => {
    const n = parseInt(String(h).replace("#", ""), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const fg = toRgb(fgHex);
  const bg = toRgb(bgHex);
  const out = fg.map((v, i) => Math.round(v * alpha + bg[i] * (1 - alpha)));
  return `#${out.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

for (const name of ["dark", "light"]) {
  const t = THEMES[name];
  describe(`kontras tema ${name}`, () => {
    it("luminance helper waras (putih=1, hitam=0)", () => {
      assert.ok(Math.abs(luminance("#ffffff") - 1) < 0.01);
      assert.ok(Math.abs(luminance("#000000") - 0) < 0.01);
      assert.ok(Math.abs(contrast("#ffffff", "#000000") - 21) < 0.01);
    });

    it("teks utama + muted + faint di atas kartu & halaman", () => {
      for (const bg of [t.card, t.bg]) {
        assert.ok(contrast(t.text, bg) >= MIN_TEXT, `text ${t.text} vs ${bg} = ${contrast(t.text, bg).toFixed(2)}`);
        assert.ok(contrast(t.muted, bg) >= MIN_TEXT, `muted ${t.muted} vs ${bg} = ${contrast(t.muted, bg).toFixed(2)}`);
        assert.ok(contrast(t.faint, bg) >= MIN_TEXT, `faint ${t.faint} vs ${bg} = ${contrast(t.faint, bg).toFixed(2)}`);
      }
    });

    it("label chart: tick, value label, tooltip", () => {
      assert.ok(contrast(t.tick, t.card) >= MIN_TEXT, `tick ${t.tick} = ${contrast(t.tick, t.card).toFixed(2)}`);
      assert.ok(contrast(t.label, t.card) >= MIN_TEXT, `label ${t.label} = ${contrast(t.label, t.card).toFixed(2)}`);
      assert.ok(contrast(t.tooltipText, t.tooltipBg) >= MIN_TEXT, `tooltip = ${contrast(t.tooltipText, t.tooltipBg).toFixed(2)}`);
    });

    it("warna seri grafik chart identik dengan palet dark di kedua tema", () => {
      for (const key of ["cyan", "purple", "pink", "green", "yellow", "red", "blue"]) {
        assert.equal(chartColors("light")[key], SERIES[key], `light ${key} harus ${SERIES[key]}`);
        assert.equal(chartColors("dark")[key], SERIES[key], `dark ${key} harus ${SERIES[key]}`);
      }
    });

    it("label teks seri chart (varian *Text) lolos AA di atas kartu", () => {
      const cc = chartColors(name);
      for (const key of ["cyanText", "purpleText", "pinkText", "greenText", "yellowText", "redText", "blueText"]) {
        assert.ok(contrast(cc[key], t.card) >= MIN_TEXT, `${key} ${cc[key]} = ${contrast(cc[key], t.card).toFixed(2)}`);
      }
    });

    it("teks aksen (badges, angka, status) di atas kartu", () => {
      for (const [k, v] of [
        ["green", t.greenText], ["yellow", t.yellowText], ["red", t.redText],
        ["blue", t.blueText], ["cyan", t.cyanText],
      ]) {
        assert.ok(contrast(v, t.card) >= MIN_TEXT, `${k} ${v} = ${contrast(v, t.card).toFixed(2)}`);
      }
    });
  });
}

// Ratchet: kelas teks Tailwind gray-500/600/700 gagal AA di kartu gelap
// (gray-500 = 3.79:1, gray-600 = 2.42:1 di atas #1a1a25). Token di atas tak
// menangkap kelas yang benar-benar dipakai komponen, jadi scan SEMUA sumber.
describe("kontras kelas teks komponen (tema gelap)", () => {
  for (const file of SOURCE_FILES) {
    it(`${path.relative(SRC_DIR, file)} tak memakai text-gray-500/600/700 untuk teks`, () => {
      readSource(file).split("\n").forEach((line, i) => {
        if (line.includes('stroke="currentColor"')) return; // track donut, bukan teks
        const hit = /\btext-gray-(?:[5-9]00)\b/.exec(line);
        assert.equal(hit, null, `baris ${i + 1}: ${hit?.[0]} terlalu redup (AA >= 4.5)`);
      });
    });
  }
});

// Tema terang: setiap kelas teks yang dipakai komponen WAJIB punya remap
// di index.css, dan hasil remap harus lolos AA di atas kartu (#e2e8f0)
// maupun background halaman (#eef2f7). Ini menangkap kelas baru yang lupa
// diremap sebelum sampai ke layar.
const LIGHT_TEXT_REMAP = (() => {
  const css = fs.readFileSync(path.join(SRC_DIR, "index.css"), "utf8");
  const map = new Map();
  const re = /\[data-theme="light"\]\s+\.text-([a-z0-9\\/_-]+)\s*\{\s*color:\s*(#[0-9a-fA-F]{6});/gi;
  for (const m of css.matchAll(re)) map.set(`text-${m[1].replace(/\\\//g, "/")}`, m[2]);
  return map;
})();

// Kartu komponen memakai bg-tertiary (#e2e8f0) di tema terang — lebih gelap
// dari kartu putih, jadi itu kasus terburuk untuk teks gelap.
const LIGHT_BACKGROUNDS = { card: "#e2e8f0", page: THEMES.light.bg };
const TEXT_CLASS_USE = /(?<![\w:/.-])text-(white|black|gray-\d{2,3}|[a-z]+-\d{2,3}|accent-[a-z]+)(?![\w/-])/g;

describe("remap kelas teks tema terang", () => {
  for (const file of SOURCE_FILES) {
    it(`${path.relative(SRC_DIR, file)}: semua kelas text-* punya remap AA`, () => {
      readSource(file).split("\n").forEach((line, i) => {
        if (line.includes('stroke="currentColor"')) return; // track SVG, bukan teks
        for (const m of line.matchAll(TEXT_CLASS_USE)) {
          const cls = `text-${m[1]}`;
          const hex = LIGHT_TEXT_REMAP.get(cls);
          assert.ok(hex, `${path.relative(SRC_DIR, file)}:${i + 1}: ${cls} belum punya remap light`);
          for (const [bgName, bg] of Object.entries(LIGHT_BACKGROUNDS)) {
            const r = contrast(hex, bg);
            assert.ok(r >= MIN_TEXT, `${cls} ${hex} vs ${bgName} ${bg} = ${r.toFixed(2)} (AA >= ${MIN_TEXT})`);
          }
        }
      });
    });
  }
});

// Badge status curing ("Ready"/"Elapsed") memakai warna pctColor sebagai teks
// di atas tint sel + tint badge (warna + alpha 0x1a). Uji kedua lapisan.
describe("pctColor tema terang di atas tint status Curing", () => {
  const card = "#e2e8f0";
  const cells = [
    { pct: 100, tint: ["#22c55e", 0.18] },
    { pct: 80, tint: ["#10b981", 0.14] },
    { pct: 60, tint: ["#f59e0b", 0.16] },
    { pct: 30, tint: ["#f97316", 0.16] },
    { pct: 0, tint: ["#f97316", 0.16] },
  ];
  for (const { pct, tint } of cells) {
    it(`pct ${pct}% lolos AA (nilai & badge)`, () => {
      const color = pctColor(pct, "light");
      const cellBg = mixHex(tint[0], card, tint[1]);
      assert.ok(contrast(color, cellBg) >= MIN_TEXT, `teks ${color} vs sel ${cellBg} = ${contrast(color, cellBg).toFixed(2)}`);
      const badgeBg = mixHex(pctFillColor(pct), cellBg, 0x1a / 255);
      assert.ok(contrast(color, badgeBg) >= MIN_TEXT, `badge ${color} vs ${badgeBg} = ${contrast(color, badgeBg).toFixed(2)}`);
    });
  }
});
