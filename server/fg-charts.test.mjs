// Test halaman Material Monitor app-fg + config auto-slide (node:test).
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let srv;

before(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "board-test-"));
  process.env.OEE_SNAPSHOT_PATH = path.join(dir, "oee-snapshot.json");
  srv = await import("./index.js");
});

// Fixture mengikuti bentuk respons API app-fg yang sebenarnya.
const results = {
  materialProjection: {
    asOf: "2026-10-15T07:55:01.855Z",
    salesPlan: { pendingSO: 25, totalUnits: 14200, byModel: [{ model: "D52-03", qty: 14200 }] },
    summary: { totalMaterials: 2, shortMaterials: 1, totalUnits: 14200, coveredUnits: 5607, minCoverage: 39.5 },
    materials: [
      {
        mat_code: "62045-BWP0-001",
        mat_name: "PCB ASSY (After Mounting)",
        base_unit: "PCS",
        need: 14200,
        stock: 5607,
        covered: 5607,
        shortfall: 8593,
        coverage: 39.5,
        status: "Partial",
        daily: [
          { date: "2026-10-16", need: 1300 },
          { date: "2026-10-17", need: 3800 },
          { date: "2026-10-21", need: 1600 },
        ],
      },
      {
        mat_code: "78001-D800-001",
        mat_name: "CASE CCU",
        base_unit: "PCS",
        need: 14200,
        stock: 47252,
        covered: 14200,
        shortfall: 0,
        coverage: 100,
        status: "Covered",
        daily: [{ date: "2026-10-16", need: 700 }],
      },
    ],
  },
  bins: [
    { bin_code: "A1", status: "AVAILABLE", last_out_at: null },
    { bin_code: "A2", status: "IN", last_out_at: null },
    { bin_code: "O1", status: "OUT", last_out_at: "2026-10-13 10:00:00" }, // 2 hari → IN_TRANSIT
    { bin_code: "O2", status: "OUT", last_out_at: "2026-09-20 10:00:00" }, // 25 hari → ON_CUSTOMER
    { bin_code: "O3", status: "OUT", last_out_at: "2026-08-01 10:00:00" }, // >30 hari → OVERDUE
    { bin_code: "O4", status: "OUT", last_out_at: null }, // tanpa tanggal → ON_CUSTOMER
  ],
  binForecast: {
    labels: ["2026-10-13", "2026-10-14", "2026-10-15", "2026-10-16", "2026-10-17"],
    today: "2026-10-15",
    binOut: [32, 31, 30, 28, 20],
    binRet: [10, 10, 9, 10, 8],
    binsNeeded: [0, 0, 64, 150, 0],
    soAvailable: true,
    pendingSO: 20,
    overdueSO: 0,
  },
};

describe("normalizeFgMaterialMonitor — chart harian material", () => {
  // PENTING: panggil di dalam it(), bukan di body describe — body suite
  // dieksekusi saat koleksi, sebelum before() impor selesai.
  const out = () => srv.normalizeFgMaterialMonitor(results);

  it("ringkasan + daftar material", () => {
    assert.equal(out().materialSummary.pendingSO, 25);
    assert.equal(out().materialSummary.coveredUnits, 5607);
    assert.equal(out().materialSummary.minCoverage, 39.5);
    const m0 = out().materials[0];
    assert.equal(m0.matCode, "62045-BWP0-001");
    assert.equal(m0.need, 14200);
    assert.equal(m0.stock, 5607);
    assert.equal(m0.coverage, 39.5);
    assert.equal(m0.shortfall, 8593);
  });

  it("daily: kumulatif + status covered (stok 5607 → tanggal ke-2 lewat batas)", () => {
    const m0 = out().materials[0];
    assert.deepEqual(m0.daily.map((x) => x.cum), [1300, 5100, 6700]);
    assert.deepEqual(m0.daily.map((x) => x.covered), [true, true, false]);
    assert.deepEqual(m0.daily.map((x) => x.label), ["10-16", "10-17", "10-21"]);
    // Material dengan stok besar: semua tanggal covered.
    assert.deepEqual(out().materials[1].daily.map((x) => x.covered), [true]);
  });

  it("bucket bin identik aturan app-fg (OUT + umur last_out_at)", () => {
    assert.deepEqual(out().bins, { total: 6, available: 2, in_transit: 1, on_customer: 2, overdue_30: 1 });
  });

  it("bucket bin memakai binDeliveryBucket asli app-fg bila disediakan (physical_state)", () => {
    // Semantik bins-bom.js app-fg: fisik AT_CUSTOMER walau ledger AVAILABLE
    // tetap masuk tier umur — replika lama berbasis status salah hitung di sini.
    const binDeliveryBucket = (b) => {
      const phys = ['IN_WAREHOUSE', 'IN_TRANSIT', 'AT_CUSTOMER'].includes(b.physical_state)
        ? b.physical_state : (b.status === 'OUT' ? 'AT_CUSTOMER' : 'IN_WAREHOUSE');
      if (phys === 'IN_WAREHOUSE') return 'AVAILABLE';
      const at = b.last_out_at || b.created_at;
      const ms = at ? Date.now() - new Date(String(at).replace(' ', 'T')).getTime() : NaN;
      if (!Number.isFinite(ms) || ms < 0) return 'OVERDUE';
      const d = Math.floor(ms / 86400000);
      return d <= 7 ? 'IN_TRANSIT' : d <= 30 ? 'ON_CUSTOMER' : 'OVERDUE';
    };
    const withFn = {
      ...results,
      binDeliveryBucket,
      bins: [...results.bins, { bin_code: "R1", status: "AVAILABLE", physical_state: "AT_CUSTOMER", last_out_at: daysAgo(45) }],
    };
    const bins = srv.normalizeFgMaterialMonitor(withFn).bins;
    // R1 → OVERDUE (bukan available); O4 tanpa tanggal → OVERDUE (bukan on_customer)
    assert.deepEqual(bins, { total: 7, available: 2, in_transit: 1, on_customer: 1, overdue_30: 3 });
  });

  it("forecast bin: sumNeed, available, short, akumulasi dari today", () => {
    const b = out().binDaily;
    assert.equal(b.today, "10-15");
    assert.equal(b.sumNeed, 214);
    assert.equal(b.available, 2); // 2 bin AVAILABLE di fixture
    assert.equal(b.short, 212);
    assert.deepEqual(b.cumNeed.slice(0, 3), [null, null, 64]);
    assert.deepEqual(b.cumNeed.slice(3), [214, 214]);
    assert.equal(b.labels.length, 5);
  });

  it("input kosong → bentuk aman (array kosong, bukan undefined)", () => {
    const empty = srv.normalizeFgMaterialMonitor({});
    assert.deepEqual(empty.materials, []);
    assert.deepEqual(empty.bins, { total: 0, available: 0, in_transit: 0, on_customer: 0, overdue_30: 0 });
    assert.equal(empty.binDaily.sumNeed, 0);
    assert.equal(empty.binDaily.cumNeed, null);
  });

  it("normalizeData('fg', …) lolos dengan bentuk yang sama", () => {
    const via = srv.normalizeData("fg", results);
    assert.equal(via.materials.length, 2);
    assert.equal(via.bins.overdue_30, 1);
  });
});

describe("halaman chart saat app-fg offline", () => {
  it("data kosong + online=false → UI jujur (bukan angka fiktif)", () => {
    const mock = srv.normalizeData("fg", {});
    assert.deepEqual(mock.materials, []);
    assert.equal(mock.materialSummary.totalUnits, 0);
    assert.deepEqual(mock.binDaily.labels, []);
  });
});

describe("fitConfig — BOARD_FIT_MODE", () => {
  it("default fit (proporsional)", () => {
    delete process.env.BOARD_FIT_MODE;
    assert.deepEqual(srv.fitConfig(), { mode: "fit" });
  });

  it("fill = regang penuh", () => {
    process.env.BOARD_FIT_MODE = "fill";
    assert.deepEqual(srv.fitConfig(), { mode: "fill" });
  });

  it("nilai ngawur → fit", () => {
    process.env.BOARD_FIT_MODE = "stretch-please";
    assert.deepEqual(srv.fitConfig(), { mode: "fit" });
    delete process.env.BOARD_FIT_MODE;
  });
});

describe("slideshowConfig — BOARD_SLIDE_SECONDS", () => {
  it("default 30 detik", () => {
    delete process.env.BOARD_SLIDE_SECONDS;
    assert.deepEqual(srv.slideshowConfig(), { seconds: 30, pages: 2 });
  });

  it("override .env dipakai (mis. 15)", () => {
    process.env.BOARD_SLIDE_SECONDS = "15";
    assert.equal(srv.slideshowConfig().seconds, 15);
  });

  it("0 = auto-slide mati", () => {
    process.env.BOARD_SLIDE_SECONDS = "0";
    assert.equal(srv.slideshowConfig().seconds, 0);
  });

  it("nilai ngawur dibatasi 1 jam", () => {
    process.env.BOARD_SLIDE_SECONDS = "99999";
    assert.equal(srv.slideshowConfig().seconds, 3600);
    delete process.env.BOARD_SLIDE_SECONDS;
  });
});

after(() => {
  try {
    fs.rmSync(path.dirname(process.env.OEE_SNAPSHOT_PATH), { recursive: true, force: true });
  } catch {}
});
