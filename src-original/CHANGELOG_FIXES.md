# Changelog Perbaikan — Central Dashboard (app-board)

<!-- ENTRI BARU DI BAWAH BARIS INI -->

### Fix #11 - Kartu Workstation menampilkan WO hari kemarin (WOM2611-004)
| Kolom | Isi |
|---|---|
| Tanggal | 2026-11-04 |
| File | `server/index.js` (`mergeTodaysWorkOrders` + helper tanggal), `server/oee-aggregator.test.mjs` |
| Masalah | Kartu ASSEMBLY LINE menampilkan `WOM2611-004 · 75/300 · 25%` di daftar WO, padahal WO itu mulai `2026-11-03 14:01:44` (kemarin) dan baru ditutup pagi ini `2026-11-04 08:46`. Daftar WO seharusnya hanya berisi WO yang mulai hari ini |
| Akar | `mergeTodaysWorkOrders` memfilter `completedWorkorders` memakai `completedAt` (10:15 WIB hari ini) alih-alih tanggal mulai WO, dan menambahkan seluruh `workstations[].workOrders` tanpa filter tanggal. WO kemarin yang ditutup pagi ini lolos karena `completedAt`-nya hari ini |
| Fix | Helper `workOrderStartedDate()` (`actualStartedAt`/`startedAt`/`plannedStartedAt`, fallback `actual_started_at`/`planned_started_at`) + `isWorkOrderFromToday()`. Filter diterapkan ke `workstations[].workOrders` DAN ke workOrder/completed.workOrders dari `completedWorkorders`; WO tanpa tanggal tetap dipertahankan agar data lama tidak hilang |
| Verifikasi | `npm test`: **130 pass / 2 fail pre-existing** (`fg-charts.test.mjs`, fixture tanggal), termasuk test baru "membuang WO hari sebelumnya". Live `/api/metrics` port 3092: SA hanya `WOM2611-005` (WO kemarin hilang); FG tetap `WOM2611-003` + `WOM2611-002` karena keduanya mulai hari ini. Playwright Chromium 1920x1080: 3 kartu **0 overlap**, teks `WOM2611-004` tidak muncul |
| Pelajaran | "Hari ini" untuk daftar WO harus ditentukan dari tanggal MULAI WO, bukan `completedAt`. WO lintas hari yang ditutup pagi ini tetap milik hari sebelumnya — `completedAt` hanya menandai kapan record ditutup |
| Log Keyword | WO kemarin, WOM2611-004, completedWorkorders, completedAt, actualStartedAt, plannedStartedAt, mergeTodaysWorkOrders, workOrders, kartu workstation, app-board |
| Deploy | ✅ LIVE 2026-11-04 ~14:12 WIB — `Restart-Service CentralDashboard-Board`, diverifikasi API + Playwright |

### Fix #10 - Kartu Workstation: label jam, target, dan downtime saling tumpang tindih
| Kolom | Isi |
|---|---|
| Tanggal | 2026-11-04 |
| File | `src/components/OeeCard.jsx` |
| Masalah | Di kartu ASSEMBLY LINE label jam `08..16`, baris angka target, `DT planned/unplanned`, dan `No active downtime` saling menimpa; kartu FINAL INSPECTION juga terlihat padat/terpotong. Audit DOM 1920x1080: 18 pasangan elemen overlap (label jam vs DT, baris angka vs No active downtime) |
| Akar | Kartu memakai flex column dengan tinggi tetap 471px (inner 439px), tetapi isinya (2 Work Orders 3-baris ~71px + chart) melebihi itu. Wrapper chart `flex-1 min-h-0` boleh menyusut di bawah tinggi isinya, sehingga label/baris chart meluap ke elemen sesudahnya; section lain tanpa `shrink-0` ikut terkompresi saat overflow. Tidak ada guard tinggi minimum chart |
| Fix | (1) Daftar Work Orders dipadatkan jadi satu baris per WO (dot + nomor + actual/plan + %) dengan tooltip produk, hemat ~46px. (2) `DT planned/unplanned` digabung ke footer downtime, bukan baris terpisah. (3) Chart diberi `min-h-[140px]` dan bar area `min-h-[56px]` agar tidak pernah dikompresi; `shrink-0` ditambahkan ke semua section teks kartu. (4) Riwayat downtime dibatasi 2 entri. Bila data ekstrem melebihi tinggi kartu, kartu scroll (tidak overlap) |
| Verifikasi | Validasi Playwright Chromium 4/4 case **PASS** (0 overlap, 0 horizontal overflow, 0 console/page error): dark 1920x1080 (`scrollH == clientH` 471), light 1920x1080, mobile 390x844, dan stress mock (4 WO + downtime aktif + 2 riwayat + 3 NG). Sebelum fix: 18 pasangan overlap di kartu ASSEMBLY LINE. Stress memang scroll 562px (fallback aman, bukan tumpang tindih). `npm test`: **129 pass / 2 fail pre-existing** (`fg-charts.test.mjs`, fixture tanggal). `vite build` sukses. Live port 3092 (dist baru `index-DF-3SUDJ.js`) ikut tervalidasi |
| Pelajaran | `flex-1 min-h-0` pada blok chart membuat isinya boleh meluap ke sibling — beri `min-h` nyata pada wrapper grafik dan `shrink-0` pada setiap section teks. Ringkas daftar berulang (WO) jadi baris, jangan kartu 3-baris di dashboard TV yang tingginya tetap |
| Log Keyword | card workstation overlap, label jam tumpang tindih, DT planned unplanned, No active downtime, hourly chart terkompresi, Work Orders ringkas, min-h chart, shrink-0, OeeCard, app-board |
| Deploy | ✅ LIVE 2026-11-04 ~09:45 WIB — `dist/` di-build ulang dan langsung disajikan service `CentralDashboard-Board` (port 3092, `index-DF-3SUDJ.js`), diverifikasi audit DOM 0 overlap |

### Fix #9 - Detail Hourly Matrix + KPI scorecard + tren antar-periode (/reports & export)
| Kolom | Isi |
|---|---|
| Tanggal | 2026-11-03 |
| File | `server/reports/kpi.js` (baru), `server/reports/{aggregate,excel,pptx,routes}.js`, `src/ReportsPage.jsx`, `src/index.css`, `server/report-kpi.test.mjs` (baru), `report-{aggregate,export,api}.test.mjs` |
| Fitur | (1) **Hourly**: heatmap tanggal × jam per WS (Output/NG, "—" = tidak ada record, bukan 0), grafik rata-rata per jam + envelope min/max + overlay rata-rata periode sebelumnya. (2) **KPI**: scorecard 16 metrik (achievement, plan adherence, OEE/A/P/Q, FPY, NG rate, unplanned DT rate, MTTR/MTBF, avg/peak hourly output, WO completion) + tren KPI harian + definisi rumus + target. (3) **Downtime & NG**: pareto per kategori + tabel event (start/end/durasi). (4) **Work Orders**: tabel WO + completion. Backend: `computeKpi` (scheduled minutes dari shift window record), `hourlyMatrix` (tanggal×jam dengan statBlock min/max/median per jam), `previousPeriod`, `buildTrend` + endpoint `GET /api/reports/trend?ranges=1..12`. Excel: sheet `KPI Scorecard`, `Hourly Average`, `Hourly Matrix`; `Hourly`→`Hourly Detail`. PPTX: slide *KPI Scorecard* + *Hourly output trend* (line chart combined) |
| Keputusan penting | Avg hourly output dibagi **hour-slot tercatat** (occurrences), bukan jumlah hari — jam tanpa record tidak membebani rata-rata. OEE/A/P/Q tetap rata-rata nilai sumber (tidak diberi bobot karena tidak ada jam ideal dukungan upstream). Peak tie = entri pertama. MTBF = (scheduled − DT)/unplanned events |
| Verifikasi | `npm test` **128 pass / 2 fail pre-existing** (`fg-charts.test.mjs`, fixture tanggal). 27 test laporan: KPI math (rasio, MTTR 25 min, MTBF 485, avg hourly 200, tie peak), previousPeriod W43/W44, trend 3 minggu ascending + monthly, XLSX 9-sheet readback (KPI B5=1.0, matrix ok), trend endpoint 200. `vite build` sukses. Live: `/api/reports/trend` ok (2 range), kpi/scheduled=null saat draf (benar — hanya final dihitung). Service direstart. UI discreenshoted dark+light: heatmap hourly, KPI scorecard (status On target/Near/Below), pareto stack planned/unplanned, Work Orders 100% completion |
| Pelajaran | Data upstream (`/api/all-workstations`) meng-nol-kan counter saat WO null — jangan perlakukan jam/tanggal tanpa entri sebagai nol; "—"/null membedakan *gap* dari *benar-benar 0*. `theme-contrast.test.mjs` mengawal kelas tailwind baru (`text-cyan-400` perlu remap light `#155e75`), guard ini menangkapnya sebelum build |

### Fix #8 - Laporan harian otomatis (capture shift, /reports, export XLSX/PPTX)
| Kolom | Isi |
|---|---|
| Tanggal | 2026-11-03 |
| File | `server/reports/{dates,capture,db,aggregate,excel,pptx,routes}.js`, `server/index.js`, `server/report-*.test.mjs` (5 file), `src/ReportsPage.jsx`, `src/main.jsx`, `package.json`, `.env.example`, `.gitignore` |
| Fitur | Database laporan harian Workstation ASSEMBLY LINE (`SA`) & FINAL INSPECTION (`FG`) memakai `better-sqlite3` di `data/reports.db` (`REPORT_DB_PATH`): draft tiap poll 10 detik dari data OEE, final otomatis saat shift berakhir + grace 10 menit (`REPORT_FINALIZE_GRACE_MIN`), record final immutable. Shift overnight didukung (production_date = tanggal mulai shift). Halaman admin `/reports` (bukan tab TV): weekly Senin–Minggu (ISO) / monthly, ringkasan + grafik + detail (hourly, downtime, NG, WO), export Excel (.xlsx, ExcelJS + data bar) & PowerPoint (.pptx, pptxgenjs chart native) |
| Keputusan penting | Draft dengan nol angka = belum ada data valid, difinalisasi jadi `no_data` — hari tanpa data jadi GAP, bukan angka fiktif. Download hanya pernah final (draft/no_data dikecualikan) |
| Verifikasi | `npm test` **122 pass** (21 test laporan baru: shift window day/overnight, merge monotonik, finalize/immutable/no_data, aggregate weekly/monthly, XLSX 6-sheet readback, PPTX ≥6 slide valid ZIP, API route + download). `vite build` sukses. Live via service `CentralDashboard-Board`: `/api/reports/coverage` ok, XLSX 200/12.9 KB, /reports dark & light screenshoted |
| Pelajaran | Data OEE yang tersaji ke TV bisa `isSnapshot:true` + tampil fresh & menawi data asli kemarin (aggregator menyajikan snapshot saat WO null agar TV tidak blank). Capture HARUS men-skip `isSnapshot`/`lastSeen` stale — guard ini yang mencegah angka kemarin (FG 1500, SA 1300) masuk sebagai hari ini. Setelah restart 09:41 WIB, draft nol terbentuk benar dan FG live tetap 0 karena memang belum ada WO berjalan |

### Fix #7 - Warna chart light ikut digelapkan (grafik & teks memakai token sama)
| Kolom | Isi |
|---|---|
| Tanggal | 2026-11-02 |
| File | `src/theme.js`, `src/index.css`, `src/components/OeeCard.jsx`, `OEEGauge.jsx`, `CoverageCard.jsx`, `FgChartsPage.jsx`, `CuringPuCard.jsx`, `server/theme-contrast.test.mjs` |
| Masalah | Setelah kartu light jadi biru-abu, donut/bar/garis chart ikut berubah gelap (mis. bar PER jadi `rgb(153,27,27)`); owner minta warna chart tetap seperti dark mode |
| Akar | Satu nilai warna dipakai untuk dua peran sekaligus — isi grafik DAN teks. Menggelapkan warna agar teks lolos AA di kartu terang otomatis menggelapkan grafiknya |
| Fix | Peran dipisah. Grafik memakai `SERIES` = palet dark mode di kedua tema (`#00f2fe`, `#a78bfa`, `#f472b6`, `#22c55e`, `#f59e0b`, `#ef4444`, `#3b82f6`); `chartColors()` mengembalikan seri itu plus varian `*Text` untuk label. `wcColor` khusus grafik + `wcTextColor` untuk angka; `pctFillColor` untuk ring/badge curing + `pctColor` untuk teks; aksen CSS light dikembalikan cerah untuk bar/dot. Label chart (`lastLabel`, `ReferenceLine`, tabel Material Monitor) memakai `*Text` agar tetap AA |
| Verifikasi | `theme-contrast` **59/59 pass** (tes baru: seri grafik identik dark/light, varian teks AA). Audit DOM Playwright: dark **0**, light **0** teks di bawah AA. Screenshot light Board: donut 71.9% merah `#ef4444`, bar hijau `#22c55e`/merah `#ef4444` sama dengan dark, sementara teks persen tetap gelap `#166534`/`#991b1b`. `vite build` sukses |
| Pelajaran | Satu warna tidak bisa melayani teks dan grafik sekaligus saat tema berubah. Selalu sediakan varian teks terpisah dari palet seri |
| Log Keyword | warna chart light, donut, bar merah maroon, chart follow dark, SERIES, wcTextColor, pctFillColor, chartColors, app-board |
| Deploy | ✅ LIVE 2026-11-02 ~14:00 WIB — `dist/` di-build ulang; service `CentralDashboard-Board` (port 3092), diverifikasi screenshot |

### Fix #6 - Light theme campur kartu putih + biru-abu (dua sistem background)
| Kolom | Isi |
|---|---|
| Tanggal | 2026-11-02 |
| File | `src/index.css`, `src/theme.js` |
| Masalah | Di tema terang sebagian kartu putih (`.card`) dan sebagian biru-abu (`bg-tertiary`), ditambah header putih → tampak tidak satu palet |
| Akar | Dua sistem background tidak diselaraskan: `.card` light masih gradien putih `rgba(255,255,255,.98)`, sedangkan `--bg-secondary` = `#ffffff` dan `--bg-tertiary` = `#e2e8f0` (biru-abu) |
| Fix | Light theme diseragamkan ke biru-abu: `.card` jadi solid `#e2e8f0`, `--bg-secondary`/`--c-secondary` jadi `#e2e8f0`, token `THEMES.light.card` ikut `#e2e8f0` |
| Verifikasi | `node --test server/theme-contrast.test.mjs`: **57/57 pass**. Audit DOM Playwright 2 tema × 2 halaman: dark **0**, light **0** node teks di bawah AA. `vite build` sukses; screenshot 1920x1080 Board & Material Monitor light: semua kartu `#e2e8f0`, header senada, tidak ada blok putih tersisa |
| Pelajaran | Satu tema harus punya satu sumber warna permukaan. `.card` dan `bg-tertiary` yang berbeda membuat "putih vs biru-abu" terbaca sebagai bug tema, bukan variasi desain |
| Log Keyword | light theme, card putih, smooth blue, biru-abu, bg-tertiary, --bg-secondary, palet kartu, chart cyan pink, app-board |
| Deploy | ✅ LIVE 2026-11-02 ~11:45 WIB — `dist/` di-build ulang; service `CentralDashboard-Board` (port 3092) menyajikan light theme seragam, diverifikasi screenshot |

### Fix #5 - Teks tidak terbaca di tema terang (label chart, badge status, angka aksen)
| Kolom | Isi |
|---|---|
| Tanggal | 2026-11-02 |
| File | `src/theme.js`, `src/index.css`, `src/components/{OeeCard,OEEGauge,CoverageCard,CuringPuCard,DeliveryCard,StockCard,FgChartsPage,ModelTrendChart}.jsx`, `server/theme-contrast.test.mjs` |
| Masalah | Di tema terang banyak teks nyaris hilang: tick/tooltip/label CoverageCard tetap warna tema gelap (#e5e7eb/#1a1a25), angka hijau `#22c55e`/`#f59e0b` dari `wcColor` di atas kartu terang, `text-amber-400`/`text-sky-300` tanpa remap, dan `text-gray-500` di kartu gelap 3.57–4.09:1 |
| Akar | Hanya `text-gray-*`/aksen tertentu yang diremap di `index.css`; warna chart & badge ditulis hardcode untuk tema gelap; `theme-contrast.test.mjs` hanya memindai `App.jsx` + `OeeCard.jsx` sehingga komponen lain lolos tanpa pengawasan |
| Fix | Token light digelapkan (`greenText #166534`, `redText #991b1b`, `yellowText #78350f`, `blueText #1e40af`, `cyanText #155e75`) + token `tooltipBorder`; semua remap kelas light diperbarui/ditambah (amber/sky/orange/gray-500, `pctColor` light pakai 800–900); `wcColor()`/`OEEGauge` sadar-tema; CoverageCard & tooltip chart memakai `chartColors()`; teks inline FgChartsPage memakai token `cc`; `text-gray-500` diganti `text-gray-400`; separator `text-white/20` diganti `text-gray-400`. Test diperluas: scan SEMUA `src/**/*.{js,jsx}` untuk gray-500+ (dark) dan wajibkan setiap kelas `text-*` punya remap light dengan kontras ≥4.5 terhadap kartu #e2e8f0 & halaman |
| Verifikasi | Audit DOM Playwright 1920x1080 (2 tema × 2 halaman, komposit background berlapis): dark 71 → **0**, light 496 → **0** node teks di bawah AA. `node --test server/theme-contrast.test.mjs`: **57/57 pass**. `npm test`: 97/99 pass (2 gagal `fg-charts.test.mjs`, fixture tanggal tetap — sudah gagal sebelum perubahan). `vite build` sukses; screenshot dark+light halaman Board & Material Monitor |
| Pelajaran | Warna aman di tema gelap belum tentu aman di terang; tint status (`bg-green-500/15`) membuat teks hijau 700 masih gagal, jadi butuh 800–900. Test kontras harus memindai semua komponen dan mewajibkan remap, bukan hanya token |
| Log Keyword | kontras teks, WCAG AA, tema terang, light theme, chart tick, tooltip, wcColor, pctColor, CoverageCard, CuringPuCard, FgChartsPage, text-gray-500, text-amber-400, app-board |
| Deploy | ✅ LIVE 2026-11-02 ~09:30 WIB — `dist/` di-build ulang; service `CentralDashboard-Board` (port 3092) menyajikan tema terang yang terbaca, diverifikasi screenshot + audit DOM |

### Fix #4 - Posisi card workstation bergeser mengikuti urutan API
| Kolom | Isi |
|---|---|
| Tanggal | 2026-11-02 |
| File | `src/board-order.js` (baru), `src/App.jsx`, `server/board-order.test.mjs` (baru) |
| Masalah | Card workstation berpindah tempat saat urutan data API berubah atau satu workstation hilang; Curing PU hanya muncul bila ada ≥2 workstation dan disisipkan setelah card pertama |
| Akar | Render memakai `workstations.flatMap((ws, i) => ...)` sehingga posisi = urutan array `/api/all-workstations`; tidak ada pemetaan slot tetap |
| Fix | `orderBoardSlots()` memetakan data ke slot tetap **ASSEMBLY LINE (SA) → CURING PU → FINAL INSPECTION (FG)**; pencocokan lewat `workstationId` (SA/FG) dengan fallback nama. Slot kosong tetap dirender (card "No workstation data") agar card lain tidak melompat. Workstation di luar daftar tetap tampil setelah tiga slot tetap. Grid selalu berkolom sesuai jumlah slot |
| Verifikasi | `node --test server/board-order.test.mjs`: 5/5 pass (urutan terbalik, slot kosong, tanpa data, extra, cocok via id). `npm test`: 54 tes, 52 pass — 2 gagal `fg-charts.test.mjs` (fixture tanggal tetap, sudah gagal sebelum perubahan ini). `vite build` sukses. Screenshot 1920x1080 dari `localhost:3092`: urutan ASSEMBLY LINE → CURING PU → FINAL INSPECTION, grid 3×629px |
| Pelajaran | Posisi card untuk display TV tidak boleh diturunkan dari urutan array API — kunci lewat identitas workstation, dan pertahankan slot kosong agar tata letak tidak bergeser |
| Log Keyword | posisi card, urutan workstation, slot tetap, ASSEMBLY LINE, CURING PU, FINAL INSPECTION, board-order, SA, FG, app-board |
| Deploy | ✅ LIVE 2026-11-02 ~09:00 WIB — `dist/` di-build ulang; service `CentralDashboard-Board` (port 3092) menyajikan urutan baru, terverifikasi lewat screenshot |

### Fix #3 - Kartu Workstation: dua penyebut target, pace tak terlihat, label gagal kontras
| Kolom | Isi |
|---|---|
| Tanggal | 2026-10-31 |
| File | `src/components/OeeCard.jsx`, `src/shift.js` (baru), `src/App.jsx`, `server/index.js` (`shiftConfig`), `server/shift-progress.test.mjs` (baru), `server/theme-contrast.test.mjs`, `server/oee-aggregator.test.mjs` |
| Masalah | Kartu WS menampilkan `1.350/1.500 90%` (plan WO) dan `Target 1.635 ... 83%` sekaligus; bar selalu hijau walau di bawah pace; `No active downtime` nyaris tak terbaca di tema gelap; track donut tak tampil; angka hourly 7px; shift malam kehilangan target per jam |
| Akar | Headline memakai `wo.planQty`, baris target memakai `dailyTarget` (dua penyebut); warna bar konstan; test kontras hanya menguji token `theme.js`, bukan kelas utilitas yang dipakai komponen; `<circle>` track tanpa `stroke="currentColor"`; `shiftConfig` menghitung `end - start` negatif untuk 20:00-06:00 sehingga `netMinutes=0` |
| Fix | Satu penyebut: headline = Actual / target harian, plan WO jadi teks terpisah. Bar dan label ahead/behind ikut `shiftProgress()` (hijau/kuning/merah), disembunyikan untuk snapshot. `text-gray-500/600` jadi `text-gray-400` di OeeCard + App; track donut `currentColor`; label donut memakai `%`; legenda Actual/Target; angka tabel 9px; NG bar proporsional (min 2px); `shiftConfig` menghitung span melintasi tengah malam (+1440) dan break lintas hari |
| Verifikasi | `npm test`: 47/49 pass - 8/8 `shiftProgress`, 2/2 scan kelas kontras, test shift malam server pass. 2 gagal = `fg-charts.test.mjs` (fixture tanggal tetap vs `new Date()`; sudah gagal sebelum perubahan ini). `vite build` sukses. Screenshot 1920x1080 dark+light: `1,350/1,635 82.6%`, `WO plan 1,350/1,500 (90%)`, `No active downtime` terbaca, track donut tampil, 0 page error, kartu tidak ter-clip (scrollH 471 = clientH 471) |
| Pelajaran | Dua sumber target di satu kartu selalu terbaca sebagai saling bertentangan. Test kontras berbasis token tidak menangkap kelas Tailwind yang benar-benar dipakai - perlu scan sumber (ratchet per file) |
| Log Keyword | workstation card, pace, dailyTarget, planQty, shiftProgress, overnight, kontras AA, gray-600, donut track, OeeCard, app-board |
| Deploy | BELUM DEPLOY ke board produksi. `dist/` lokal sudah di-build; refresh/restart service `CentralDashboard-Board` untuk menyajikan bundle baru |

### Fix #2 — Card "Unknown Workstation" / WS-UNKNOWN di board (sync-client tanpa workstation.json)
| Kolom | Isi |
|---|---|
| Tanggal | 2026-10-15 |
| File | `server/index.js` (`isPlaceholderWorkstation` + filter case `oee`), `server/oee-aggregator.test.mjs` |
| Masalah | Card phantom "Unknown Workstation · WS-UNKNOWN · Unknown", Actual 0, Scans 0, semua metrik 0% (OTR 90/PER 95/QR 99.9 di tile, chart hourly semua nol) |
| Akar | `C:\app-oee\sync-client.js:46-61`: `getConfig()` fallback ke default `WS-UNKNOWN`/"Unknown Workstation"/"Unknown" ketika `C:\app-oee\data\workstation.json` tidak ada. Row dummy itu masuk `cloud_sync` (`app.db`) di-serve `localhost:3333/api/all-workstations` → app-board render jadi card ke-3. Membahayakan: Total WS 3/3, average OEE terpecah oleh 2 entry 0 |
| Fix | Tambah `isPlaceholderWorkstation(ws)` (id `WS-UNKNOWN` atau name `unknown workstation`/`unknown`); filter `liveList` di case `oee` SEBELUM snapshot & summary dihitung |
| Verifikasi | `npm test`: 14/14 pass (11 lama + 3 baru). Setelah restart service `CentralDashboard-Board`, `/api/metrics` → workstations hanya FG + SA; summary `totalWorkstations:2, onlineCount:2, totalScans:242, averageOee:80.7` |
| Pelajaran | Data dummy hulu (fallback config) lolos sebagai entri nyata; filter identitas harus sebelum agregasi, bukan di client — dan jangan cuma asal `filter(isOnline)` karena row ini `status:"active", isOnline:true` |
| Log Keyword | WS-UNKNOWN, Unknown Workstation, app-oee, workstation.json, sync-client, app-board, card phantom |
| Deploy | ✅ LIVE 2026-10-15 ~08:50 WIB — `Restart-Service CentralDashboard-Board`, card WS-UNKNOWN hilang dari `/api/metrics`. Akar di mesin (`workstation.json` hilang) BELUM diperbaiki — bila perlu sinkronisasi data mesin itu, buat workstation.json id/nama/lokasi yang benar |

### Fix #1 — Card workstation OEE nol saat WO selesai (counter harian persist)
| Kolom | Isi |
|---|---|
| Tanggal | 2026-10-14 |
| File | `server/index.js` (normalizeData `oee`), `server/oee-aggregator.test.mjs` |
| Masalah | Card workstation (FG/FINAL ASSY) kadang menampilkan OEE 0 + PER 0 merah, padahal Actual 1586, bar chart 8 jam, OTR/QR 100 masih ada |
| Akar | Hulu (`C:\app-oee\api-routes.cjs:452,497,269`) me-nol-kan `oee/performance` saat `workOrder=null` (tanpa WO tak ada performance), tapi `totalScans`/`hourlyData` tidak reset. Guard snapshot `liveActual === 0` (`server/index.js` lama) tak terpenuhi karena actual dari counter = 1586, jadi snapshot bagus (OEE 100) tak disajikan |
| Fix | Lebarkan trigger snapshot: `woChanged && snapHasOee && (liveActual === 0 \|\| (!liveHasOee && sameCounters))`. Counter beda (= WO baru sudah produksi) tetap sajikan live |
| Verifikasi | `npm test`: 11/11 pass (9 lama + 2 baru). Simulasi payload live FG (WO null, oee 0, scans 1586) thd snapshot asli → tersaji `{isSnapshot:true, status:Complete, wo:WOM2610-011, oee:100}` |
| Pelajaran | `x \|\| 0` di hulu menyamarkan "data tak ada" jadi 0; guard snapshot berasumsi counter ikut reset — salah untuk agregat harian |
| Log Keyword | OEE nol, snapshot, WO null, WOM2610-011, app-board |
| Deploy | ✅ LIVE 2026-10-14 ~11:43 UTC — service `CentralDashboard-Board` di-restart, FG tersaji `{isSnapshot:true, status:Complete, wo:WOM2610-011, oee:100}` |
