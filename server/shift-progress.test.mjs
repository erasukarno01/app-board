// Uji helper progres shift (dipakai ShiftBar summary + pace kartu Workstation).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { shiftProgress } from "../src/shift.js";

const DAY = { start: "08:00", end: "17:00", netMinutes: 450, breaks: [{ from: "10:00", to: "10:15" }, { from: "12:00", to: "13:00" }, { from: "15:00", to: "15:15" }] };
const NIGHT = { start: "20:00", end: "06:00", netMinutes: 570, breaks: [{ from: "00:00", to: "00:30" }] };
const at = (h, m) => new Date(2026, 9, 31, h, m);

describe("shiftProgress", () => {
  it("shift siang: sebelum break, belum ada break terlewati", () => {
    const p = shiftProgress(DAY, at(9, 30));
    assert.equal(p.elapsedNet, 90);
    assert.equal(p.netMinutes, 450);
    assert.equal(p.pct, 20);
  });

  it("shift siang: break berjalan mengurangi elapsed net", () => {
    const p = shiftProgress(DAY, at(10, 10));
    assert.equal(p.elapsedNet, 120);
    assert.equal(p.pct, 27);
  });

  it("sebelum shift = 0%, sesudah shift = 100%", () => {
    assert.equal(shiftProgress(DAY, at(7, 0)).pct, 0);
    const done = shiftProgress(DAY, at(18, 0));
    assert.equal(done.elapsedNet, 450);
    assert.equal(done.pct, 100);
  });

  it("shift malam: 23:00 belum melewati tengah malam", () => {
    const p = shiftProgress(NIGHT, at(23, 0));
    assert.equal(p.elapsedNet, 180);
    assert.equal(p.netMinutes, 570);
    assert.equal(p.pct, 32);
  });

  it("shift malam: 00:15 break 00:00-00:30 sudah mengurangi net", () => {
    const p = shiftProgress(NIGHT, at(0, 15));
    assert.equal(p.elapsedNet, 240);
    assert.equal(p.pct, 42);
  });

  it("break di luar shift tidak mengurangi netMinutes", () => {
    const shift = { ...DAY, netMinutes: 0, breaks: [{ from: "07:00", to: "07:30" }, { from: "12:00", to: "13:00" }] };
    const p = shiftProgress(shift, at(9, 0));
    assert.equal(p.netMinutes, 480);
    assert.equal(p.pct, 13);
  });

  it("netMinutes 0 dari server lama → fallback hitung span - break", () => {
    const p = shiftProgress({ ...NIGHT, netMinutes: 0 }, at(23, 0));
    assert.equal(p.netMinutes, 570);
  });

  it("shift kosong / format salah → null", () => {
    assert.equal(shiftProgress(null), null);
    assert.equal(shiftProgress({ start: "x", end: "17:00" }), null);
  });
});
