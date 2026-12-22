// Urutan tetap card di halaman Board:
//   WS 1 ASSEMBLY LINE  →  CURING PU  →  WS 2 FINAL INSPECTION
// Slot tidak bergeser walau API mengubah urutan atau satu workstation hilang;
// slot yang kosong tetap disediakan agar posisi card lain tidak melompat.
// Workstation lain di luar daftar tetap ditampilkan SETELAH tiga slot tetap.

const FIXED_SLOTS = [
  {
    key: 'assembly',
    name: 'ASSEMBLY LINE',
    match: (id, name) => id === 'SA' || name.includes('ASSEMBLY'),
  },
  {
    key: 'curing',
    name: 'CURING PU',
    curing: true,
  },
  {
    key: 'final',
    name: 'FINAL INSPECTION',
    match: (id, name) => id === 'FG' || name.includes('FINAL'),
  },
];

// Workstation yang tidak boleh tampil di board (desktop/shopfloor non-produksi).
export const isBlockedWorkstation = (id, name) => id === 'DESKTOP7G4HA' || name.includes('INCL-SHOPFLOOR');

function normalize(ws) {
  const id = String(ws?.workstationId ?? '').trim().toUpperCase();
  const name = String(ws?.workstationName ?? ws?.name ?? '').trim().toUpperCase();
  return { id, name };
}

export function orderBoardSlots(workstations = []) {
  const raw = Array.isArray(workstations) ? workstations : [];
  const pool = raw.filter((ws) => {
    const { id, name } = normalize(ws);
    return !isBlockedWorkstation(id, name);
  });
  const slots = [];

  for (const slot of FIXED_SLOTS) {
    if (slot.curing) {
      slots.push({ key: slot.key, type: 'curing', name: slot.name, ws: null });
      continue;
    }
    const index = pool.findIndex((ws) => {
      const { id, name } = normalize(ws);
      return slot.match(id, name);
    });
    const ws = index >= 0 ? pool.splice(index, 1)[0] : null;
    slots.push({ key: slot.key, type: 'workstation', name: slot.name, ws });
  }

  pool.forEach((ws, i) => {
    const { id } = normalize(ws);
    slots.push({
      key: `extra-${id || i}`,
      type: 'workstation',
      name: ws?.workstationName || ws?.name || `WS ${i + 1}`,
      ws,
    });
  });

  return slots;
}

export { FIXED_SLOTS };
