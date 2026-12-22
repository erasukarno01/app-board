// Format angka ringkas untuk label chart: 12500 -> 12.5K, 5950 -> 5.95K,
// 1000 -> 1K, 400 -> 400. Nilai < 1000 tetap apa adanya.
export function fmtK(v) {
  const n = Number(v) || 0;
  if (Math.abs(n) < 1000) return n.toLocaleString();
  const k = n / 1000;
  const s = Math.abs(k) >= 10 ? k.toFixed(1) : k.toFixed(2);
  return `${s.replace(/\.?0+$/, '')}K`;
}
