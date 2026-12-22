# Board OEE — kualitas data dari shopfloor (Line CCU)

Status: DITUNDA · Service: board + oee + shopfloor · Diperbarui: 2026-12-22 09:00

## Sedang dikerjakan
Tidak ada pekerjaan aktif. Semua yang bisa dikerjakan dari mesin board sudah
selesai & live (Fix #46–#57 di `CHANGELOG_FIXES.md`).

## Status terakhir (terbukti / deploy)
- Sync shopfloor → app-oee pulih: receiver `POST /api/sync` ada di
  `C:\app-oee\server.cjs`, service `OEE-Monitoring` Running, SA/FG sync tiap
  ±30 detik (verifikasi 22 Des 08:39: SA 463 pcs, FG 540 pcs).
- Merge sync dibatasi per **hari produksi** (cutoff 05:59) di `server.cjs`.
- Guard hourly basi + clamp DT + OEE draft elapsed di `server/oee-formula.js`
  dan `server/reports/capture.js` (25/25 test lulus).
- Riwayat downtime kartu difilter hari produksi berjalan (Fix #56).
- Record final yang berhenti sebelum shift selesai ditandai `partial` di
  Reports (Shift 2 21 Des: capture stop 17:43, shift sampai 22:00).

## Keputusan penting
- Jam shift & break resmi: 06–14 / 14–22, break 45 menit/shift, cutoff 05:59
  (dikonfirmasi owner; `.env` app-board).
- Kartu CURING PU bersumber dari Keeping (`C:\keeping\stock_fg.db`), bukan
  app-stock. Rack Keeping saat ini kosong sampai ada scan IN.
- Target shift = **kapasitas penuh window** (kebijakan perusahaan: Shift 1
  06-14, Shift 2 14-22), bukan diprorata masa hidup WO. Waktu idle = loss.
- Jangan menilai OEE board dari `hourly` mentah; counter WO adalah acuan
  per-WO, dan header WO hulu bisa agregat (lihat Fix #52).

## Langkah berikutnya (butuh akses lantai / PC Line CCU)
1. Cek kenapa sync berhenti 21 Des 17:43: produksi memang berhenti atau PC
   scanner mati? Jika mati, record Shift 2 hanya mencakup 4 jam.
2. Aplikasi shopfloor (sync-client / scanner) tidak ada di mesin board:
   bila ingin hourly & counter DT benar di sumbernya, perbaiki di PC Line CCU.
   Board sudah melindungi diri (guard), jadi bukan mendesak.
3. Pertimbangkan menghitung OEE per-WO di tab Work Orders dari data shift
   yang sudah tersimpan, bukan hanya live.

## Jangan lakukan (jebakan)
- Jangan men-merge data sync lintas hari (label jam tidak bertanggal).
- Jangan memasukkan NG dari `ngDistribution` ke Q tanpa memastikan itu NG
  hari ini (22 Des: `Other ×5` terbukti sisa kemarin, client tidak mengirim
  ulang setelah dikosongkan).
- Jangan menganggap `online=true` dari sumber berarti datanya segar; cek
  `lastSeen` terhadap window shift.
- Backup sebelum menyentuh DB produksi: `C:\app-oee\data\app-backup-*.db`,
  `C:\app-board\data\reports-backup-*.db`.
