import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orderBoardSlots } from '../src/board-order.js';

const ws = (id, name) => ({ workstationId: id, workstationName: name });

test('urutan tetap: ASSEMBLY LINE, CURING PU, FINAL INSPECTION walau API terbalik', () => {
  const slots = orderBoardSlots([ws('FG', 'FINAL INSPECTION'), ws('SA', 'ASSEMBLY LINE')]);
  assert.deepEqual(slots.map((s) => s.key), ['assembly', 'curing', 'final']);
  assert.equal(slots[0].ws.workstationId, 'SA');
  assert.equal(slots[1].type, 'curing');
  assert.equal(slots[2].ws.workstationId, 'FG');
});

test('slot kosong tetap di posisinya saat satu workstation hilang', () => {
  const slots = orderBoardSlots([ws('FG', 'FINAL INSPECTION')]);
  assert.equal(slots.length, 3);
  assert.equal(slots[0].key, 'assembly');
  assert.equal(slots[0].ws, null);
  assert.equal(slots[1].type, 'curing');
  assert.equal(slots[2].ws.workstationId, 'FG');
});

test('tanpa data tetap tiga slot tetap', () => {
  const slots = orderBoardSlots([]);
  assert.deepEqual(slots.map((s) => s.key), ['assembly', 'curing', 'final']);
  assert.equal(slots.filter((s) => s.type === 'workstation').every((s) => s.ws === null), true);
});

test('workstation lain tetap tampil, ditempatkan setelah slot tetap', () => {
  const slots = orderBoardSlots([
    ws('XX', 'PACKING'),
    ws('SA', 'ASSEMBLY LINE'),
    ws('FG', 'FINAL INSPECTION'),
  ]);
  assert.deepEqual(slots.map((s) => s.key), ['assembly', 'curing', 'final', 'extra-XX']);
  assert.equal(slots[3].ws.workstationName, 'PACKING');
});

test('cocok lewat id walau nama berubah', () => {
  const slots = orderBoardSlots([ws('SA', 'LINE CCU 1'), ws('FG', 'LINE CCU 2')]);
  assert.equal(slots[0].ws.workstationId, 'SA');
  assert.equal(slots[2].ws.workstationId, 'FG');
});
