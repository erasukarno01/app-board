// Progres shift berbasis net minutes. Aman untuk shift siang maupun
// overnight (mis. 20:00-06:00): jam dinding dibungkus 1440 menit dan break
// dipetakan sebagai offset relatif terhadap awal shift.
// Murni JS (tanpa JSX) supaya bisa diuji node:test.
/**
 * @returns {{start:number,end:number,span:number,elapsedNet:number,netMinutes:number,pct:number}|null}
 */
export function shiftProgress(shift, now = new Date()) {
  if (!shift) return null;
  const toMin = (s) => { const [h, m] = (s || '0:0').split(':').map(Number); return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null; };
  const start = toMin(shift.start);
  const end = toMin(shift.end);
  if (start == null || end == null) return null;
  const overnight = end <= start;
  const span = overnight ? (1440 - start + end) : (end - start);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  let elapsed = nowMin - start;
  if (overnight && elapsed < 0) elapsed += 1440;
  elapsed = Math.max(0, Math.min(span, elapsed));
  // Offset break relatif terhadap start; break di luar shift otomatis tersaring.
  const toOffset = (v) => (overnight ? ((v - start + 1440) % 1440) : (v - start));
  const breaks = (shift.breaks || [])
    .map((b) => {
      const from = toMin(b?.from);
      const to = toMin(b?.to);
      if (from == null || to == null) return null;
      const relFrom = toOffset(from);
      let relTo = toOffset(to);
      if (relTo <= relFrom) relTo += 1440;
      return { from: relFrom, to: relTo };
    })
    .filter(Boolean)
    .filter((b) => b.to > 0 && b.from < span);
  const totalBreak = breaks.reduce((s, b) => s + Math.max(0, Math.min(span, b.to) - Math.max(0, b.from)), 0);
  const breakSoFar = breaks.reduce((s, b) => s + Math.max(0, Math.min(elapsed, b.to) - Math.max(0, b.from)), 0);
  const netMinutes = shift.netMinutes > 0 ? shift.netMinutes : Math.max(0, span - totalBreak);
  const elapsedNet = Math.max(0, elapsed - breakSoFar);
  const pct = netMinutes > 0 ? Math.min(100, Math.round((elapsedNet / netMinutes) * 100)) : 0;
  return { start, end, span, elapsedNet, netMinutes, pct };
}
