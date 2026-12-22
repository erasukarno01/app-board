// Test agregator OEE (node:test bawaan — tanpa dependensi baru).
// Jalankan: npm test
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

const ws = (id, woNumber, scanCount) => ({
  workstationId: id,
  workstationName: id,
  location: "Dev",
  lastSeen: new Date().toISOString(),
  isOnline: true,
  status: "active",
  workOrder: woNumber
    ? {
        woNumber,
        productCode: "P1",
        productName: "P1",
        model: "M",
        operatorName: "Op",
        shiftName: "S",
        planQty: 10,
        scanCount,
        ngCount: 0,
        goodQty: scanCount,
        progress: scanCount * 10,
        oee: 90,
        availability: 95,
        performance: 95,
        quality: 100,
      }
    : null,
  todayStats: {
    totalScans: scanCount,
    totalNg: 0,
    oee: 90,
    availability: 95,
    performance: 95,
    quality: 100,
  },
  ngDistribution: [],
  ngLogs: [],
  hourlyData: [],
  allDowntimes: [],
  downtimeDistribution: [],
});

const srcOf = (list) => ({
  workstations: {
    ok: true,
    timestamp: new Date().toISOString(),
    workstations: list,
    completedWorkorders: [],
  },
});

describe("workstationActualQty — Actual = Good + NG", () => {
  it("dari workOrder (goodQty + ngCount)", () => {
    assert.equal(
      srv.workstationActualQty({ workOrder: { goodQty: 866, ngCount: 0 }, todayStats: {} }),
      866,
    );
  });

  it("fallback todayStats bila workOrder kosong", () => {
    assert.equal(
      srv.workstationActualQty({ workOrder: null, todayStats: { totalScans: 100, totalNg: 5 } }),
      100,
    );
  });

  it("kosong total → 0 (bukan NaN)", () => {
    assert.equal(srv.workstationActualQty({}), 0);
    assert.equal(srv.workstationActualQty(null), 0);
  });
});

describe("snapshot WO berganti (anti blank + anti -1)", () => {
  it("WO selesai penuh tetap tampil penuh (bukan plan-1)", () => {
    const full = srv.normalizeData("oee", srcOf([ws("W9", "WO-1", 10)]));
    assert.equal(full.workstations[0].workOrder.scanCount, 10);
    assert.equal(full.workstations[0].isSnapshot, false);
  });

  it("WO hilang total → snapshot lama Complete (bukan kosong)", () => {
    srv.normalizeData("oee", srcOf([ws("W9", "WO-1", 10)]));
    const gone = srv.normalizeData("oee", srcOf([ws("W9", null, 0)]));
    assert.equal(gone.workstations[0].isSnapshot, true);
    assert.equal(gone.workstations[0].status, "Complete");
    assert.equal(gone.workstations[0].workOrder.scanCount, 10);
  });

  it("WO baru mulai dari 0 → tetap snapshot lama sampai ada isinya", () => {
    srv.normalizeData("oee", srcOf([ws("W9", "WO-1", 10)]));
    const fresh = srv.normalizeData("oee", srcOf([ws("W9", "WO-2", 0)]));
    assert.equal(fresh.workstations[0].isSnapshot, true);
    assert.equal(fresh.workstations[0].workOrder.woNumber, "WO-1");
  });

  it("summary menjumlah todayStats yang tersaji", () => {
    const out = srv.normalizeData("oee", srcOf([ws("WA", "WO-1", 10), ws("WB", "WO-2", 5)]));
    assert.equal(out.summary.totalWorkstations, 2);
    assert.equal(out.summary.totalScans, 15);
  });
});

describe("snapshot WO hilang tapi counter persist (OEE nol hulu)", () => {
  it("WO null + oee live 0 + counter sama → snapshot Complete (bukan OEE 0)", () => {
    srv.normalizeData("oee", srcOf([ws("WNULL", "WO-1", 10)]));
    const live = ws("WNULL", null, 10);
    live.todayStats.oee = 0; // hulu me-nol-kan oee/performance saat WO null
    live.todayStats.performance = 0;
    const out = srv.normalizeData("oee", srcOf([live]));
    assert.equal(out.workstations[0].isSnapshot, true);
    assert.equal(out.workstations[0].status, "Complete");
    assert.equal(out.workstations[0].workOrder.woNumber, "WO-1");
    assert.equal(out.workstations[0].todayStats.oee, 90);
  });

  it("WO baru sudah produksi (counter beda) → sajikan live, bukan snapshot lama", () => {
    srv.normalizeData("oee", srcOf([ws("WNEW2", "WO-1", 10)]));
    const live = ws("WNEW2", "WO-2", 5);
    live.todayStats.oee = 0; // transient: OEE WO baru belum dihitung hulu
    live.todayStats.performance = 0;
    const out = srv.normalizeData("oee", srcOf([live]));
    assert.equal(out.workstations[0].isSnapshot, false);
    assert.equal(out.workstations[0].workOrder.woNumber, "WO-2");
  });
});

describe("snapshot WO hilang tapi counter persist (OEE nol hulu)", () => {
  it("WO null + oee live 0 + counter sama → snapshot Complete (bukan OEE 0)", () => {
    srv.normalizeData("oee", srcOf([ws("WNULL", "WO-1", 10)]));
    const live = ws("WNULL", null, 10);
    live.todayStats.oee = 0; // hulu me-nol-kan oee/performance saat WO null
    live.todayStats.performance = 0;
    const out = srv.normalizeData("oee", srcOf([live]));
    assert.equal(out.workstations[0].isSnapshot, true);
    assert.equal(out.workstations[0].status, "Complete");
    assert.equal(out.workstations[0].workOrder.woNumber, "WO-1");
    assert.equal(out.workstations[0].todayStats.oee, 90);
  });

  it("WO baru sudah produksi (counter beda) → sajikan live, bukan snapshot lama", () => {
    srv.normalizeData("oee", srcOf([ws("WNEW2", "WO-1", 10)]));
    const live = ws("WNEW2", "WO-2", 5);
    live.todayStats.oee = 0; // transient: OEE WO baru belum dihitung hulu
    live.todayStats.performance = 0;
    const out = srv.normalizeData("oee", srcOf([live]));
    assert.equal(out.workstations[0].isSnapshot, false);
    assert.equal(out.workstations[0].workOrder.woNumber, "WO-2");
  });
});

describe("placeholder WS-UNKNOWN ditolak", () => {
  const unknown = () => ({
    ...ws("WS-UNKNOWN", null, 0),
    workstationName: "Unknown Workstation",
    location: "Unknown",
    todayStats: {
      totalScans: 0,
      totalNg: 0,
      plannedDtMin: 0,
      unplannedDtMin: 0,
      oee: 0,
      availability: 0,
      performance: 0,
      quality: 0,
    },
  });

  it("isPlaceholderWorkstation mengenali placeholder", () => {
    assert.equal(srv.isPlaceholderWorkstation(unknown()), true);
    assert.equal(srv.isPlaceholderWorkstation({ workstationId: "FG" }), false);
    assert.equal(srv.isPlaceholderWorkstation(null), false);
  });

  it("WS-UNKNOWN tak masuk workstations + summary", () => {
    const out = srv.normalizeData("oee", srcOf([ws("FG", "WO-1", 10), unknown()]));
    assert.equal(out.workstations.length, 1);
    assert.equal(out.workstations[0].workstationId, "FG");
    assert.equal(out.summary.totalWorkstations, 1);
    assert.equal(out.summary.totalScans, 10);
  });

  it("WS-UNKNOWN tak ikut OTR (tidak memecah rata-rata OEE)", () => {
    const out = srv.normalizeData("oee", srcOf([ws("FG", "WO-1", 10), unknown()]));
    assert.equal(out.summary.averageOee, 90);
  });
});

describe("dailyTargetFor + shiftConfig", () => {
  it("default + per-model override (key persis, termasuk dash)", () => {
    process.env.DAILY_TARGET_DEFAULT = "1500";
    process.env["DAILY_TARGET_D52-03"] = "1635";
    assert.equal(srv.dailyTargetFor("D52-03"), 1635);
    assert.equal(srv.dailyTargetFor("LAIN"), 1500);
    assert.equal(srv.dailyTargetFor(undefined), 1500);
    delete process.env["DAILY_TARGET_D52-03"];
  });

  it("shiftConfig parse HH:MM + netMinutes", () => {
    process.env.SHIFT_START = "08:00";
    process.env.SHIFT_END = "17:00";
    process.env.SHIFT_BREAKS = "10:00-10:15,12:00-13:00,15:00-15:15";
    const s = srv.shiftConfig();
    assert.equal(s.start, "08:00");
    assert.equal(s.end, "17:00");
    assert.equal(s.netMinutes, 540 - 90);
  });

  it("shiftConfig shift malam (20:00-06:00) netMinutes melintasi tengah malam", () => {
    process.env.SHIFT_START = "20:00";
    process.env.SHIFT_END = "06:00";
    process.env.SHIFT_BREAKS = "00:00-00:30";
    const s = srv.shiftConfig();
    assert.equal(s.start, "20:00");
    assert.equal(s.end, "06:00");
    assert.equal(s.netMinutes, 600 - 30);
  });
});

after(() => {
  try {
    fs.rmSync(path.dirname(process.env.OEE_SNAPSHOT_PATH), { recursive: true, force: true });
  } catch {}
});
