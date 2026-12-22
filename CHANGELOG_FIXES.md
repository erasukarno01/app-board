1: # Changelog Perbaikan — Central Dashboard (app-board)
2: 
3: <!-- ENTRI BARU DI BAWAH BARIS INI -->
### Fix #71 - Seluruh teks UI berbahasa Inggris
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-22 |
| File | `src/App.jsx`, `src/ReportsPage.jsx`, `src/components/FgChartsPage.jsx`, `src/components/CoverageCard.jsx`, `src/components/SidePanel.jsx`, `src/components/OeeCard.jsx`, `src/hooks/useRowSlideshow.jsx`, `server/index.js` |
| Masalah | Beberapa teks UI masih Indonesia: `DIJEDA`, “Ganti ke tema…”, “Durasi tiap halaman”, “Gagal memuat laporan”, “hourly basi…”, tooltip WO, “Need dari…”, pesan offline server, dll. |
| Akar | Teks campuran ID/EN dari iterasi sebelumnya. |
| Fix | Semua string yang tampil diterjemahkan ke Inggris (kontrol slide/tema, badge & tooltip OeeCard, pesan Reports, header FgCharts, tooltip Coverage/SidePanel/slideshow, pesan offline server). Komentar kode tidak diubah. |
| Verifikasi | Pemindaian DOM otomatis (board, Material Monitor, Reports, tab Work Orders) untuk kata Indonesia: **0 temuan**, 0 error konsol; build sukses, service direstart. |
| Pelajaran | Standar bahasa UI harus konsisten di semua lapisan, termasuk tooltip dan pesan error dari server. |
| Log Keyword | English UI, bahasa Inggris, DIJEDA, Gagal memuat laporan, tooltip, pesan offline, Fix #71 |
| Deploy | ✅ LIVE 2026-12-22 — `vite build` + `Restart-Service CentralDashboard-Board`. |
### Fix #70 - Pembeda IN/OUT & Actual/Plan tidak lagi bergantung warna: seri "light" jadi pola garis (hatch)
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-22 |
| File | `src/components/ModelStackChart.jsx`, `src/components/StockCard.jsx`, `src/components/DeliveryCard.jsx` |
| Masalah | IN/OUT dan Actual/Plan dibedakan dengan solid vs light (opasitas 0,3) sehingga sulit bagi pengguna buta warna.
| Akar | Encoding visual hanya warna/opasitas.
| Fix | Pola SVG `<pattern>` per model (garis diagonal pada latar warna 20%) dipakai untuk seri OUT/Plan; IN/Actual tetap solid. Legenda dan tooltip menampilkan sampel berpola dan label `· garis`; judul chart disesuaikan.
| Verifikasi | DOM 1920: Stock `IN · solid` / `OUT · garis`, Delivery `Actual · solid` / `Plan · garis`; bar light memakai `fill="url(#…-hatch-N)"` (2 dan 18 batang), bar solid tetap warna; 0 error konsol. |
| Pelajaran | Jangan mengandalkan warna/opasitas saja: gunakan pola, bentuk, atau label teks sebagai pembeda sekunder (WCAG 1.4.1 use of color).
| Log Keyword | buta warna, color blind, solid light, hatch, pattern, use of color, WCAG 141, Fix #70 |
| Deploy | ✅ LIVE 2026-12-22 — `vite build` (hard-refresh TV). |
### Fix #69 - Palet warna standar per model (kontras antar model) untuk Stock, Delivery, Coverage
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-22 |
| File | `src/theme.js`, `src/components/ModelStackChart.jsx`, `src/components/StockCard.jsx`, `src/components/CoverageCard.jsx` |
| Masalah | Warna model berasal dari `products.color` di DB sehingga bisa mirip satu sama lain; sulit membedakan model di kartu Stock/Delivery/Coverage.
| Akar | Setiap kartu memakai warna DB apa adanya; tidak ada palet baku yang menjamin hue berbeda dan konsisten antar kartu.
| Fix | `MODEL_PALETTE` (10 hue kontras) + `modelColorMapFor(baseModels, extraModels)`: model master app-incl diurutkan lalu diberi warna palet secara stabil; dipakai di dot tabel Stock, `modelColorMap` chart (Delivery & Stock flow), dan `perModel` Coverage. Warna tetap untuk grafis (dot/batang), label teks tetap memakai `readableColor`.
| Verifikasi | DOM 1920: BKJ-00 `rgb(0,242,254)`, D52-03 `rgb(244,114,182)`, D52-04 `rgb(34,197,94)` — identik di Stock dan Coverage; batang Delivery memakai warna yang sama. 0 error konsol. 6 model app-incl mendapat 6 hue berbeda (3 model stok 0 tetap terpetakan).
| Pelajaran | Identitas visual model sebaiknya berasal dari palet baku terpusat yang diurutkan stabil, bukan dari nilai warna bebas per baris DB, agar konsisten lintas halaman.
| Log Keyword | warna model, palet standar, kontras antar model, MODEL_PALETTE, modelColorMapFor, Stock Delivery Coverage, Fix #69 |
| Deploy | ✅ LIVE 2026-12-22 — `vite build` (hard-refresh TV). |
### Fix #68 - Baris Total di tabel nilai chart Stock & Delivery
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-22 |
| File | `src/components/ModelValueTable.jsx`, `src/components/ModelStackChart.jsx`, `src/components/StockCard.jsx`, `src/components/DeliveryCard.jsx` |
| Masalah | Tabel nilai per tanggal di bawah chart Stock (7-day Flow) dan Delivery (Schedule per model) tidak punya baris total. |
| Akar | `ModelValueTable` hanya merender satu baris per model. |
| Fix | Prop `totalLabel`: baris tambahan menjumlahkan tiap kolom (solid dan light), diteruskan lewat `ModelStackChart`. Diaktifkan `Total` di StockCard dan DeliveryCard; Coverage tidak diubah (sudah punya baris Total eksplisit). |
| Verifikasi | DOM 1920: Stock `Total 850/3.100` = jumlah kolom model; Delivery `Total 5.950/5.950`, `0/2.700`, … = jumlah kolom; 0 error konsol. |
| Pelajaran | Tabel nilai di bawah chart sebaiknya punya baris total agar pembaca tidak menjumlah manual. |
| Log Keyword | baris total, ModelValueTable, totalLabel, Stock, Delivery, Fix #68 |
| Deploy | ✅ LIVE 2026-12-22 — `vite build` (hard-refresh TV). |
### Fix #67 - Stock juga hanya dari app-incl (fallback C:\app-stock dihapus); Coverage ikut otomatis
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-22 |
| File | `server/index.js`, `src/components/StockCard.jsx`, `.env`, `.env.example`, `README.md` |
| Masalah | Kartu Stock masih punya fallback lokal ke SQLite `STOCK_DB_PATH` (`C:\app-stock\stock_fg.db`) saat app-incl tidak terjangkau, berpotensi beda dari data resmi. |
| Akar | `readStock()` + `STOCK_DB_PATH` dipakai di `buildLocalMetrics`. |
| Fix | `readStock()` dan `STOCK_DB_PATH` dihapus; fallback menandai Stock offline (`data:null`, error jelas); kartu Stock menampilkan state "Stock data unavailable · app-incl offline". Coverage tidak punya sumber sendiri (turunan Stock + Delivery) sehingga otomatis memakai data app-incl dan state offline yang sudah ada (Fix #54). |
| Verifikasi | Tidak ada rujukan `STOCK_DB_PATH`/`readStock`/`app-stock` di kode dan env. Live setelah restart: stock online 9.279 pcs / 6 model, delivery 96%, rack Keeping online. `node --check` OK, build sukses, service Running. |
| Pelajaran | Sama seperti Delivery: satu kartu satu sumber kebenaran; fallback diam-diam ke salinan DB lokal menyesatkan. Kartu turunan (Coverage) mewarisi kebijakan sumber induknya. |
| Log Keyword | Stock app-incl, hapus fallback app-stock, STOCK_DB_PATH, Coverage turunan, offline state, Fix #67 |
| Deploy | ✅ LIVE 2026-12-22 — `vite build` + `Restart-Service CentralDashboard-Board`. |
### Fix #66 - Delivery hanya bersumber dari app-incl (fallback C:\app-do dihapus)
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-22 |
| File | `server/index.js`, `src/components/DeliveryCard.jsx`, `.env`, `.env.example`, `README.md` |
| Masalah | Bila app-incl tidak terjangkau, board membaca sales order langsung dari SQLite `C:\app-do\data\production.db` — salinan lama yang bisa berbeda dari data live (485 vs 484 order). |
| Akar | `readDelivery()` + `DELIVERY_DB_PATH` dipakai di `buildLocalMetrics`. |
| Fix | `readDelivery()` dan `DELIVERY_DB_PATH` dihapus; jalur fallback menandai Delivery offline (`data:null`, error jelas); kartu Delivery menampilkan state "Delivery data unavailable · app-incl offline" (bukan skeleton selamanya). |
| Verifikasi | Tidak ada rujukan `app-do`/`DELIVERY_DB_PATH`/`readDelivery` di kode maupun env (hanya catatan historis di README). Live: Delivery tetap dari app-incl, 485 order · 464 selesai · 96%. `node --check` OK, build sukses, service Running. |
| Pelajaran | Satu kartu = satu sumber kebenaran; fallback diam-diam ke salinan DB lama berisiko menampilkan angka yang berbeda dari sistem resmi. |
| Log Keyword | Delivery app-incl, hapus fallback app-do, DELIVERY_DB_PATH, offline state, Fix #66 |
| Deploy | ✅ LIVE 2026-12-22 — `vite build` + `Restart-Service CentralDashboard-Board`. |
### Fix #65 - Kontras teks TV: audit WCAG dan perbaikan warna teks vs container
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-22 |
| File | `src/theme.js`, `src/index.css`, `src/components/ModelValueTable.jsx`, `check-tv-contrast.mjs` (baru) |
| Masalah | Beberapa teks sulit terbaca dari jarak tonton TV: placeholder abu-abu 3,12:1, badge/angka curing merah 3,26–3,64:1, oranye 4,20:1, hijau 4,62:1, label chart berwarna 5,25–5,37:1. |
| Akar | Teks memakai hue grafis 500-level di atas tint status gelap; placeholder `text-gray-500`; `readableColor` hanya menjamin 4,5:1; campuran `vh` clamp di sel curing. |
| Fix | (1) `pctColor` (teks curing) memakai varian 300-level; `pctFillColor` (donut/garis) tetap 500-level. (2) Layer TV tema gelap: `gray-500→#9ca3af`, `gray-400→#cbd5e1`, aksen `*-400→*-300`. (3) Label `ModelValueTable` di dark dijaga ≥7:1. (4) `text-gray-500` di komponen diganti `text-gray-400` (konvensi Fix #5) sehingga placeholder juga lolos AA di desktop. (5) Skrip audit `check-tv-contrast.mjs` (Playwright, hitung rasio WCAG efektif bg bertumpuk, exit 1 bila ada <4,5:1 di TV). (6) Efek TV: `will-change: transform` pada kanvas + `contain: layout paint` per kartu agar repaint poll 10 detik tidak menyentuh seluruh layar. |
| Verifikasi | `check-tv-contrast.mjs` exit 0. TV 960×540: **0 kelompok teks di bawah AA**; di bawah AAA tinggal 3 (terendah 5,00:1 NG merah kecil, 5,94 placeholder). Desktop 1920: **0 di bawah AA** (sebelumnya 2, terendah 3,12). 0 error konsol. Catatan resolusi TV: fullscreen `960×540 × dpr 2 = 1920×1080` piksel perangkat; angka windowed `4800×2170` adalah artefak zoom browser TV, bukan resolusi panel. UI DOM/SVG tetap tajam di resolusi berapa pun. |
| Pelajaran | Hue 500-level aman untuk grafik, tidak untuk teks di atas tint; target TV sebaiknya AAA (7:1) untuk info penting, dan audit kontras otomatis lebih dapat dipercaya daripada perkiraan mata. |
| Log Keyword | kontras TV, audit WCAG, text vs container, pctColor 300, gray-400 cbd5e1, text-gray-500 dihapus, will-change transform, contain layout paint, check-tv-contrast, Fix #65 |
| Deploy | ✅ LIVE 2026-12-22 — `vite build` (hard-refresh TV). |
### Fix #64 - CURING PU lebih terbaca: badge tidak terpotong, ukuran teks sel dinaikkan
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-22 |
| File | `src/components/CuringPuCard.jsx`, `src/index.css` |
| Masalah | Di sel curing (115×34px): badge elapsed **"Ready" terpotong** (clipped), model 7px praktis tak terbaca, WO tampil `…036` (ellipsis), dan ukuran teks kecil.
| Akar | Kolom tengah memuat model + badge elapsed dalam lebar sempit; nomor jig/WO memakai 2–3 digit dengan prefiks `…`; clamp `vh` di blok fill menimpa ukuran desain (cap 11px tray, 28px donut). |
| Fix | (1) Label siap = `OK` (detail di tooltip), badge tanpa truncate + `whitespace-nowrap`. (2) Model/operator dihapus dari sel (tetap di tooltip), kolom kiri jadi jig+WO. (3) WO tampil `036` tanpa `…`. (4) Ukuran desain: jig 13px, WO 9px, elapsed 9px, donut 30px, % 8px, padding sel 5px. (5) Clamp curing tray/wo/model/elapsed/donut/pct di blok fill dihapus agar ukuran desain dipakai (kanvas TV diskala seragam). |
| Verifikasi | DOM 1920: spans `01` 13px, `036` 9px, `OK` 9px, `100%` 8px, **0 clipped**, 0 sel overflow, 0 error konsol. TV 960 (skala 0,5): ukuran desain sama, 0 overflow. Data tetap cocok dengan DB Keeping (40 jig, 21 proses, 19 siap, 1.680 Nos). |
| Pelajaran | Di sel sempit, teks status harus pendek dan tidak boleh `truncate`; informasi sekunder dipindah ke tooltip daripada diperkecil sampai tak terbaca. Ukuran `vh` tidak bermakna di kanvas yang diskala seragam. |
| Log Keyword | CURING PU readable, Ready terpotong, badge OK, model tooltip, ukuran sel curing, Fix #64 |
| Deploy | ✅ LIVE 2026-12-22 — `vite build` (hard-refresh TV). |
### Fix #63 - Optimasi tampilan TV: tajam, ringan, label lebih terbaca
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-22 |
| File | `src/index.css` |
| Masalah | Tampilan TV bisa lebih jelas dan "powerful": efek blur/animasi membebani GPU TV dan mengaburkan teks kecil; label 8–10px sulit dibaca dari jarak tonton. |
| Akar | `.card` memakai `backdrop-filter: blur(10px)` (mahal di GPU TV), animasi denyut/transisi global tetap berjalan, dan ukuran teks arbitrer px sangat kecil. |
| Fix | Lapisan khusus `html.tv-scaled` (hanya TV, desktop/mobile tidak berubah): (1) `backdrop-filter: none` untuk card; (2) hentikan `animate-pulse`/`animate-ping`; (3) durasi transisi 0; (4) label `text-[8px]/[9px]/[10px]` naik 1px (9/10/11px) sehingga ikut skala TV. |
| Verifikasi | Playwright: TV 960×540, 4800×2170, 3840×2160 → `tv-scaled=true`, backdrop blur nonaktif, label 11px (dari 10px), **0 kartu overflow**, 0 error konsol. Desktop 1920 → tidak berubah (blur aktif, label 10px, `tv-scaled=false`). Screenshot 960 & 4K diperiksa. |
| Pelajaran | Optimasi TV yang aman: matikan efek mahal (blur/animasi) dan naikkan teks kecil sedikit, tanpa menyentuh layout maupun desktop. |
| Log Keyword | optimasi TV, backdrop blur, animasi denyut, label 11px, Fix #63 |
| Deploy | ✅ LIVE 2026-12-22 — `vite build` (hard-refresh TV). |
### Fix #62 - TV 2K/4K: kanvas desain 1920×1080 diskala proporsional (identik dengan desktop)
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-22 |
| File | `src/App.jsx`, `src/index.css` |
| Masalah | Di browser Smart TV 2K/4K tampilan tidak seperti desktop (desktop & mobile OK): teks relatif jauh lebih kecil dan proporsi berbeda. |
| Akar | Layout fill native mencampur ukuran px tetap (`text-[10px]` 31+ elemen, donut cap 74px) dengan rem yang membesar (cap 21px): di 3840px kartu 2× lebar tapi label tetap 10px. |
| Fix | Hook `useTvScale`: untuk layar landscape TV (lebar >=2200, atau 900–1023 seperti fullscreen TV 960×540), board dirender pada kanvas tinggi 1080 dengan lebar `w / (h/1080)` lalu `transform: scale(h/1080)` origin kiri-atas → mengisi tepat seluruh layar tanpa margin dan tanpa distorsi; `html.tv-scaled` dipaksa `font-size:16px`. Grid workstation dipasang inline (`repeat(n, minmax(0,1fr))`) karena browser TV tidak mendukung `repeat(var(--ws-cols), …)`. Ambang layout fill diturunkan 1024×680 → 900×500 agar TV 960×540 memakai layout desktop (bukan 2 kolom atas + 1 bawah). Desktop 1280–2199 dan mobile tidak berubah. |
| Verifikasi | Angka dari TV: windowed 4800×2170 (dpr 2), fullscreen 960×540, `matchMedia` fill false tapi CSS fill aktif; `board-top` 2 kolom karena `repeat(var())` tak didukung. Playwright setelah fix: mobile 390×844 (1 kolom, tak diskala, tidak berubah); laptop 1366 & desktop 1920 (tidak diskala, 3 kolom, tidak berubah); TV 960×540, 4800×2170, 3840×2160 → kanvas aktif, root mengisi PERSIS viewport (tanpa margin), 3 kolom di kedua baris, 0 kartu overflow, 0 error konsol. |
| Pelajaran | Untuk display TV, skalakan SELURUH kanvas desain dengan satu faktor; mencampur px tetap + rem + cap membuat proporsi berbeda di tiap perangkat. |
| Log Keyword | TV 2K 4K, smart TV, skala proporsional, useTvScale, tv-scaled, Fix #62 |
| Deploy | ✅ LIVE 2026-12-22 — `vite build` (hard-refresh TV). |
### Fix #61 - "expected by now" & "🎯 Target · ahead/behind" digabung ke baris Good/NG/plan, rata kanan
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-22 |
| File | `src/components/OeeCard.jsx` |
| Masalah | Baris `🎯 Target ... · expected by now ... · ahead/behind ...` terlalu panjang; expected lalu target diminta digabung ke baris Good/NG/plan dan rata kanan. |
| Fix | Baris Good/NG/plan menjadi flex: kiri `Good · NG · plan` (truncate), kanan `expected <qty>` + `🎯 Target <qty> · ahead/behind <qty>` (`ml-auto text-right whitespace-nowrap`). Baris Target terpisah dihapus seluruhnya. |
| Verifikasi | DOM live: `Good 778 · NG 0 · plan 1,500 || expected 870 || 🎯 Target 1,581 · behind 92`; tidak ada baris Target terpisah; 0 error konsol. |
| Pelajaran | Informasi pembanding (expected) lebih dekat maknanya dengan actual/good, bukan dengan target. |
| Log Keyword | expected by now, rata kanan, merge baris, Fix #61 |
| Deploy | ✅ LIVE 2026-12-22 — `vite build` (hard-refresh TV). |
### Fix #60 - Tab Work Orders menampilkan WO dari shift draft dengan badge Draft
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-22 |
| File | `server/reports/aggregate.js`, `src/ReportsPage.jsx` |
| Masalah | Tab Work Orders hanya menampilkan WO dari shift yang sudah final; WO shift berjalan (draft) tidak terlihat sampai finalize. |
| Akar | `workOrderRows` dibangun hanya dari `buildDetailRows(finalRows)`. |
| Fix | Field baru `draftWorkOrderRows` (dari row berstatus draft, tidak mengubah KPI/export final) dikirim di report; UI menggabungkan baris final + draft, baris draft diberi latar kuning transparan, badge `Draft`, sufiks shift `S1/S2` di kolom Date, dan KPI `WO rows captured` menghitung `final · draft`. |
| Verifikasi | `/api/reports` 22 Des: 6 final + 2 draft (`WOM2612-036` SA 754/1.500, `WOM2612-034` FG 910/1.500). Playwright tab Work Orders: 8 baris, 2 di antaranya ber-badge Draft, KPI `8 · 6 final · 2 draft`, 0 error konsol. Test report-aggregate & report-api 13/13 lulus. |
| Pelajaran | Data berjalan (draft) sebaiknya tampil dengan penanda status yang jelas, bukan disembunyikan, selama tidak mengubah angka final/export. |
| Log Keyword | Work Orders tab, draft WO, badge Draft, draftWorkOrderRows, Fix #60 |
| Deploy | ✅ LIVE 2026-12-22 — `vite build` + `Restart-Service CentralDashboard-Board`. |
### Fix #59 - Qty planning WO selalu tampil (lanjutan Fix #49)
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-22 |
| File | `src/components/OeeCard.jsx` |
| Masalah | Setelah Fix #49 (sembunyikan WO plan bila dekat target), qty plan WO tidak terlihat sama sekali saat hanya ada 1 WO dan plan ≈ target. |
| Akar | Baris `WO plan actual/plan (pct)` dan daftar WO (khusus >1 WO) sama-sama tidak dirender. |
| Fix | Baris Good/NG selalu menampilkan `· plan <qty>` (tanpa persen kedua); `progressPercent`/`showWoPlan` yang tak terpakai dihapus. |
| Verifikasi | DOM live: `Good 737 · NG 0 · plan 1,500` (SA) dan `Good 900 · NG 0 · plan 1,500` (FG); 0 error konsol. |
| Pelajaran | Menyembunyikan informasi duplikat jangan sampai menghilangkan informasi dasar (plan qty) — sembunyikan persentase keduanya, bukan qty-nya. |
| Log Keyword | WO plan tidak terlihat, plan qty, Fix #49 lanjutan, Fix #59 |
| Deploy | ✅ LIVE 2026-12-22 — `vite build` (hard-refresh TV). |
### Fix #58 - Target shift = kapasitas penuh window (kebijakan Shift 1 06-14 / Shift 2 14-22)
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-22 |
| File | `server/oee-formula.js`, `server/reports/capture.js`, `server/oee-formula.test.mjs`, `server/report-capture.test.mjs` |
| Masalah | Target harian di headline berbeda dari jumlah target per jam: SA 1.557 / FG 1.561 vs 1.581 (218×6 + 164 + 109). |
| Akar | Target diprorata **masa hidup WO**: `segmentedTarget` hanya menghitung irisan WO × ideal cycle, sehingga menit sebelum WO mulai (SA 06:07:35, FG 06:06:23) tidak dianggap target. Kebijakan perusahaan: waktu kerja shift adalah 06:00–14:00 dan 14:00–22:00 (kapasitas penuh). |
| Fix | `fullWindowTarget` = jumlah `hourTargets` window berjalan (1.581, pembulatan per jam); `expected by now` = target penuh × elapsedNet/windowNet; capture reports memakai `ws.dailyTarget` (target penuh dari board). `segmentedTarget` tetap tersedia sebagai utilitas analisis per-WO. |
| Verifikasi | **47/47 test lulus** (oee-formula, report-capture, report-db, report-aggregate, report-api, report-kpi). Live: SA & FG `dailyTarget=1581` = jumlah hourTargets 06–13; draft 22 Des `target_qty=1581`. |
| Pelajaran | Target OEE mengikuti kebijakan waktu kerja terjadwal (scheduled time), bukan masa hidup WO; waktu idle tanpa WO tetap loss. |
| Log Keyword | target 1581, kapasitas penuh, scheduled time, segmentedTarget, kebijakan shift, Fix #58 |
| Deploy | ✅ LIVE 2026-12-22 — `Restart-Service CentralDashboard-Board`. |
### Fix #57 - Standar cutoff harian 05:59 diterapkan pada pengelompokan hari
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-22 |
| File | `C:\app-oee\server.cjs`, `src/components/OeeCard.jsx`, `server/oee-formula.js` |
| Masalah | Pengelompokan "hari ini/kemarin" memakai tengah malam (00:00), padahal standar cutoff harian pabrik adalah **05:59** (hari produksi 06:00 → 05:59 besoknya). Data pukul 00:00–05:59 bisa masuk hari yang salah. |
| Akar | Reset merge sync, filter riwayat downtime kartu, dan kunci hari guard hourly memakai tanggal kalender biasa. |
| Fix | Helper hari produksi: bila jam lokal < 06:00, tanggal dimundurkan 1 hari. Dipakai di `productionDayKey` (merge sync), `isToday` (riwayat downtime), dan `dayKey` (guard hourly). |
| Verifikasi | `node --check` OK; 25/25 test lulus; build sukses; `OEE-Monitoring` Running. Contoh: 23 Dec 02:30 → hari produksi 22 Dec; 23 Dec 06:05 → 23 Dec. |
| Pelajaran | Batas hari untuk data produksi adalah kebijakan bisnis (cutoff), bukan tengah malam kalender; semua agregasi harian harus memakai helper yang sama. |
| Log Keyword | cutoff 05:59, hari produksi, productionDayKey, Fix #57 |
| Deploy | ✅ LIVE 2026-12-22 — `vite build` + `Restart-Service OEE-Monitoring`. |
### Fix #56 - Riwayat downtime tanpa tanggal & footer DT tidak rekonsiliasi dengan event
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-22 |
| File | `src/components/OeeCard.jsx` |
| Masalah | Kartu ASSEMBLY LINE menampilkan `unplanned Machine Breakdown 15:09–15:24 · 15.0m` tanpa tanggal (event 21 Des, kemarin) berdampingan dengan `No active downtime` dan `DT 0m planned · 0m unplanned` — terlihat kontradiktif. |
| Akar | `DowntimeSection` merender jam saja untuk semua riwayat; footer hanya membaca `todayStats` counter WO, tidak menjumlah event hari ini. |
| Fix | Riwayat kartu "hari ini" hanya menampilkan event hari ini (event kemarin tetap tersimpan di Reports); event aktif selalu tampil. Footer diubah `DT today ...` dan direkonsiliasi `max(counter WO, jumlah event hari ini)` per jenis. |
| Verifikasi | Live: baris `Machine Breakdown 21 Dec ...` hilang dari kartu; tersisa `No active downtime` + `DT today 0m planned · 0m unplanned`; 0 error konsol. Data event kemarin cocok dengan record reports Shift 2 21 Des (unplanned DT 15 menit). |
| Pelajaran | Riwayat dan ringkasan pada satu kartu harus memakai basis waktu yang sama dan diberi tanggal eksplisit bila lintas hari. |
| Log Keyword | downtime tanpa tanggal, DT today, Machine Breakdown 15 min, rekonsiliasi DT, Fix #56 |
| Deploy | ✅ LIVE 2026-12-22 — `vite build` (hard-refresh TV). |
### Fix #55 - Evaluasi OEE 22 Des: guard hourly basi, clamp DT mustahil, temuan data Shift 2
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-22 |
| File | `server/oee-formula.js`, `server/reports/capture.js`, `src/components/OeeCard.jsx`, `server/oee-formula.test.mjs` |
| Masalah | Evaluasi OEE produksi ASSEMBLY LINE & FINAL INSPECTION: pukul 08:13 board menampilkan OEE 100% untuk SA (1.500 pcs) dan FG (1.530 pcs), padahal counter WO hari itu baru 380/450 pcs. Hourly yang dikirim shopfloor masih deret jam 06–21 hari sebelumnya (identik dengan tampilan 21 Des). Dampak lanjutan: draft reports 22 Des ikut menyimpan angka kemarin (akan difinalkan 14:10 sebagai laporan palsu). Counter DT unplanned SA dari client juga korup: 46.745 menit (≈32 hari). |
| Akar | `mergeSyncPayload` (Fix #48) menggabungkan hourly per **label jam** (06:00 dst) tanpa tanggal; slot jam yang sama antar hari menyimpan nilai kemarin (max). Aplikasi shopfloor sendiri ternyata mengirim hourly hari ini yang cocok dengan counter WO (dibuktikan dengan mengosongkan hourly lalu menunggu satu siklus sync: SA 159+220+84 = 463 = counter). Board lalu memakai `max(hourly, counter)` sehingga deret kemarin menang. DT dari client dipakai apa adanya bila tidak ada event downtime bertimestamp. Di capture, cabang multi-shift menimpa actual dengan jumlah hourly (jadi 0 saat hourly dibuang). |
| Fix | (1) Guard hourly basi di `sanitizeWorkstationOee`: bila jumlah hourly window > counter WO yang mulai hari itu + max(60, 50%), hourly dianggap basi → `hourlyData` dikosongkan, `hourlyStale: true`, actual diambil dari counter WO. Header WO hanya dipakai bila tidak ada di daftar (menghindari header agregat). (2) `computeEffectiveUnplannedDtMin` membatasi DT statistik ke min(panjang window, menit berjalan) saat range shift diketahui. (3) Capture hanya menimpa actual dari hourly bila hourly berisi; selain itu pakai counter WO. (4) Kartu menampilkan penanda `hourly basi (hari sebelumnya) diabaikan` di header chart. (5) OEE draft mid-shift memakai target/net sejauh shift berjalan (sama seperti board); `finalizeDue` menghitung ulang dengan target penuh agar OEE final konsisten antar hari. (6) Record final yang capture-nya berhenti >15 menit sebelum shift selesai ditandai `partial` di Reports (Daily records + tabel per hari per shift) — Shift 2 21 Des berhenti 17:43 padahal shift 22:00. (7) `mergeSyncPayload` hanya menggabungkan bila `last_seen` tersimpan masih di hari lokal yang sama; pergantian hari memulai payload baru sehingga hourly/NG/WO tidak mencampur antar hari. Backup sebelum uji: `data\app-backup-experiment-20261222.db`. |
| Verifikasi | Test `oee-formula` + `report-capture`: **25/25 pass** (test baru: hourly 589 vs counter 380 → stale, actual 380; hourly wajar → tidak dibuang; DT 46.745 → 130 menit). Live sesudah restart: SA 398 pcs OEE 86,1%, FG 450 pcs OEE 97,4%, `hourlyStale=true`, target 1.581; counter berlanjut naik ke SA 412 / FG 480. Draft 22 Des dibangun ulang (backup `data/reports-backup-20261222.db`): SA actual 412, FG 480, 0 NG. Test gabungan 6 file: **47/47 pass**. `/api/reports` 21 Des: S2 SA/FG `partial=true`, S1 `partial=false`; draft 22 Des OEE SA 87,4 / FG 100 (sebelumnya 26,5/30,7 karena target penuh). Uji hourly: dikosongkan lalu satu siklus sync → SA `06:00=159,07:00=220,08:00=84` (463 = counter), FG 540; board sesudah fix: SA 463 pcs OEE 92,2, FG 540 OEE 100, `hourlyStale` tidak aktif, chart 06–08 terisi. Uji NG FG (`Other ×5`): setelah dikosongkan client TIDAK mengirim ulang → itu sisa hari sebelumnya, bukan NG hari ini (WO ngCount 0, Q 100, record 21 Des `ng_json=[]`); `cloud_sync` bersih dan draft 22 Des dirapikan (backup `data\reports-backup-20261222b.db`). |
| Pelajaran | Jangan percaya array kumulatif dari client tanpa membandingkannya dengan counter yang jelas per hari; angka yang lebih besar bukan berarti lebih benar. Setiap nilai DT dari client harus divalidasi terhadap durasi window. |
| Log Keyword | evaluasi OEE, hourly basi, carry-over, hourlyStale, DT 46745, clamp downtime, Shift 2 gap, Fix #55 · handoff: board-oee-source-data-quality |
| Deploy | ✅ LIVE 2026-12-22 — `vite build` + `Restart-Service CentralDashboard-Board`. Tersisa di luar kode (tidak bisa diperbaiki dari mesin ini): Shift 2 (21 Des) hanya 4 jam karena sync shopfloor berhenti 17:43 IST — perlu cek lantai apakah produksi berhenti atau PC scanner mati; dan aplikasi shopfloor sendiri masih mengirim hourly hari sebelumnya + counter DT korup (downstream sudah dijaga, sumbernya perlu diperbaiki di PC Line CCU). |
### Fix #54 - Review kartu Coverage: 6 temuan diperbaiki
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-21 |
| File | `src/components/CoverageCard.jsx` |
| Masalah | Review kartu Coverage menemukan: (1) sumber offline tampil skeleton berdenyut selamanya tanpa badge; (2) model stok 0 tapi ber-demand disembunyikan dari tabel; (3) "Covered thru" tanggal lampau terbaca seolah masih cover; (4) tile Min Cover merah 0d saat tak ada demand padahal tabel "Safe"; (5) demand model yang belum ada di master stok hilang dari total; (6) fungsi `daysFromToday` tidak terpakai. |
| Akar | Early return hanya membedakan loading vs data; filter tabel `stock > 0`; kolom tanggal dirender tanpa konteks lampau; `demandModels.length ? min : 0`; `perModel` hanya dari `stockOverview`. |
| Fix | (1) Saat data hilang tampil header + `StatusBadge offline` + "Coverage data unavailable · <sumber> offline". (2) Tabel/slide memuat model `stock > 0` ATAU `totalDemand > 0`. (3) Tanggal covered thru lampau diberi warna merah + `⚠` + tooltip. (4) Tanpa demand, Min Cover = `okDays` (hijau). (5) Model demand tanpa master ikut dihitung (stok 0, warna abu). (6) Dead code dihapus. (7) Chart Total (model): label baris tabel `Cum` → `Total`, lalu garis Stock (ReferenceLine) dan garis akumulasi (Line cum) DIHAPUS sesuai permintaan — tinggal batang per model; tooltip tanpa baris Cumulative, legenda Stock dibuang, YAxis kanan yang tak terpakai dihapus. |
| Verifikasi | Hitung manual independen dari data live cocok dengan tabel (BKJ-00 04 Jan 2/8; D52-03 05 Jan 2/6; D52-04 18 Dec 0/3). Setelah build: D52-04 tampil `18 Dec ⚠` merah; header 6 models; tile 9.279 Stock / 22.920 Demand / 0 d Min Cover (benar merah karena D52-04 0 hari) / 13.641 Short; 0 error konsol. `vite build` sukses. Kasus offline & tanpa-demand diverifikasi lewat logika kode (tidak bisa disimulasikan tanpa mematikan sumber). |
| Pelajaran | Kartu ringkasan harus jujur saat data hilang (offline ≠ loading), dan tabel kritis jangan menyembunyikan model yang justru paling berisiko (stok 0). Tanggal masa lalu butuh penanda visual, bukan hanya warna status di kolom lain. |
| Log Keyword | Coverage review, covered thru lampau, Min Cover, offline state, model stok 0, Fix #54 |
| Deploy | ✅ LIVE 2026-12-21 — `vite build` (hard-refresh TV). |
### Fix #53 - CURING PU menampilkan data dari project Keeping (bukan app-stock lagi)
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-21 |
| File | `server/index.js`, `src/components/CuringPuCard.jsx`, `.env`, `server/rack-source.test.mjs` (baru) |
| Masalah | Kartu CURING PU mengambil rack dari app-stock (`C:\app-stock\stock_fg.db`), bukan dari project Keeping (`C:\keeping`) yang sekarang menjadi aplikasi PU drying rack resmi. |
| Akar | `RACK_DB_PATH` menunjuk app-stock; `readRack()` hanya mengembalikan array `rack_slots` mentah (tanpa `settings`), dan sumber rack live diambil dari app-incl. |
| Fix | (1) `readRack()` membaca `C:\keeping\stock_fg.db` (read-only): `rack_settings` → `{rackCount: layer_count, slotRows, slotCols, standardHours, productPerTray: product_per_jig, maxTrays}`; `rack_slots` → objek per key `R{layer}-{row}{col}` berisi `startTime, trayId: jig_id, productCount, wo_full, model, operator`; `rrActive: true`. (2) `buildMetrics()` selalu menimpakan `sources.rack` dengan hasil Keeping (mengalahkan app-incl). (3) `.env` `RACK_DB_PATH=C:\keeping\stock_fg.db`. (4) Kartu memakai huruf baris jig Keeping (A, B, ...) bukan FR/RR lama. |
| Verifikasi | Test baru `rack-source` **2/2 pass** (pemetaan settings/slots + DB tidak ada → settings null). Live `/api/metrics`: `rack online=true, isMock=false`, settings `7 layer × 2 × 5, 12 jam, 42/jig, max 70`; DOM kartu: gutter `R1A R1B R2A…`, 70 slot kosong, header `Empty:70 · Capacity:70`, 0 error konsol. Rack Keeping memang sedang kosong (0 jig), jadi semua slot tampil kosong sampai scan IN dilakukan di aplikasi Keeping. |
| Pelajaran | Satu kartu harus punya satu sumber kebenaran; bila aplikasi pemilik data berubah (Keeping menggantikan rack app-stock), ganti di titik baca board dan buang jalur lama dari kartu, bukan menambal tampilan. |
| Log Keyword | CURING PU, Keeping, C:\keeping, rack_settings, rack_slots, jig_id, RACK_DB_PATH, app-stock, Fix #53 |
| Deploy | ✅ LIVE 2026-12-21 — `vite build` + `Restart-Service CentralDashboard-Board`. |
### Fix #52 - WO tampil 1.746/3.000 padahal per-WO 246/1.500: header agregat hulu menimpa detail
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-21 |
| File | `C:\app-incl\src\lib\board-oee.js` (di luar repo app-board; backup `board-oee.js.bak-20261221`) |
| Masalah | Kartu workstation menampilkan `WOM2612-035 1.746/3.000 58,2%` dan `WO plan 246/3.000`, padahal upstream per-WO `WOM2612-035` adalah plan 1.500 scan 246. |
| Akar | Header `workOrder` dari shopfloor berisi angka **agregat lintas WO** (plan 3.000 = 1.500+1.500; scan 1.746 = 1.500+246) sementara `workOrders[]` berisi per-WO. `mergeTodaysWorkOrders` menaruh header lebih dulu dan `add()` membuang entri ber-nomor sama dari history, jadi agregat menang. Ini masalah Fix #33 yang belum ada di app-incl. |
| Fix | (1) History per-WO didahulukan sebelum header saat merge. (2) `preferWorkOrderDetail()` menyamakan field header (plan/scan/good/NG/status/model/waktu) dengan entri per-WO bernomor sama. |
| Verifikasi | Setelah `Restart-Service incl-server`: SA header WO-035 `1500/264`, FG WO-033 `1500/238`; daftar WO `267/1.500 17,8%` & `1.500/1.500 100%`; teks `3,000` hilang dari kartu; baris WO plan otomatis tersembunyi (plan ≈ target). 0 error konsol. `node --check` OK. |
| Pelajaran | Header ringkasan dari hulu bukan sumber per-WO. Konsumen wajib memprioritaskan record detail bernomor sama, dan jangan pakai urutan array yang membuang detail. |
| Log Keyword | 1746/3000, header agregat, workOrders detail, preferWorkOrderDetail, app-incl board-oee, Fix #52 |
| Deploy | ✅ LIVE 2026-12-21 — `Restart-Service incl-server` (board membaca otomatis). |
### Fix #51 - Kartu workstation lebih compact: header+subtitle satu baris, chart lebih tinggi
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-21 |
| File | `src/components/OeeCard.jsx` |
| Masalah | Tiga baris di atas chart (header nama+badge, subtitle id/lokasi/seen, baris WO headline) memakan tinggi kartu sehingga chart hourly hanya 149px (SA) / 169px (FG) di 1920×1080. |
| Akar | Header dan subtitle dirender dua baris (20px + 15px), angka WO memakai `text-3xl` + margin `mb-1` berlapis di beberapa baris. |
| Fix | (1) Header + subtitle digabung satu baris (`flex` + truncate; nama `shrink-0`, subtitle `flex-1 min-w-0`). (2) Baris WO: angka `text-3xl`→`text-2xl` (mobile `text-2xl`→`text-xl`), `mb-1`→`mb-0.5`; progress bar dan baris Good/NG/target ikut margin 0,5; WO number `text-[11px]`→`text-[10px]`. |
| Verifikasi | Terukur Playwright 1920×1080: chart SA **149→182px**, FG **169→202px** (+33px). 1366×768: chart 72/92px, tanpa overflow kartu (`scrollH==clientH`) maupun overflow header; 0 error konsol. |
| Pelajaran | Untuk TV, menggabungkan dua baris meta menjadi satu baris (dengan truncate) lebih efektif daripada memperkecil font: hemat 15px penuh tanpa mengurangi keterbacaan angka utama. |
| Log Keyword | compact card, header satu baris, chart lebih tinggi, OeeCard, Fix #51 |
| Deploy | ✅ LIVE 2026-12-21 — `dist/` di-build ulang (hard-refresh TV). |
### Fix #50 - Chart hourly seluruh hari 06–21 + garis partisi shift; actual kartu tegas per window
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-21 |
| File | `src/components/OeeCard.jsx`, `server/oee-formula.js`, `server/oee-formula.test.mjs` |
| Masalah | Saat Shift 2 mulai, chart hourly hanya menggambar jam window aktif (14–21 kosong) sehingga output Shift 1 (06–13) hilang dari layar; headline kartu masih membawa actual Shift 1 (1.500) dibanding target Shift 2 (1.581 → 94,9%) padahal donut 0%. |
| Akar | (1) `HourlyChart` memakai `shiftHours(meta.shift)` = satu window. (2) `sanitizeWorkstationOee` hanya menimpa actual bila ada bucket jam di window; bila belum ada record, counter header kumulatif (1.500) tetap dipakai. (3) `WorkstationCard` menghitung ulang actual dari SELURUH `hourlyData` (fungsi `workstationActualQty`), mengabaikan total per-window dari server. |
| Fix | (1) `dayHours()` menggabungkan jam semua `shift.windows` (06–21) dan chart menampilkan output seluruh hari; kolom pertama tiap window baru diberi garis partisi tebal putus-putus (13│14) plus legenda `Shift split`. (2) Bila `hourlyData` ada, actual multi-shift = jumlah bucket window itu saja (window kosong → 0). (3) Kartu memakai `todayStats.totalScans/totalNg/goodQty` tersanitasi saat multi-shift. (4) Target per jam kini dihitung server untuk SEMUA window (`hourTargets`) sebagai **kapasitas ideal per jam penuh**: menit net jam itu × 60 / ideal cycle (tidak dipotong batas WO), sehingga 218 di jam penuh, 164 di jam tea break, 109 di jam lunch; fallback sebar target window bila cycle tidak ada. Baris target dan dash target terisi di seluruh jam 06–21. |
| Verifikasi | `node --test server/oee-formula.test.mjs`: 11/11 pass (test baru: window baru tanpa record → actual 0, OEE 0). `vite build` sukses; service direstart. Playwright 1920×1080: label jam 06–21 di kedua kartu, bars 06–13 tetap tampil, garis partisi di 14:00, baris target terisi semua jam (jam istirahat 164/109), dash target muncul di seluruh jam, 0 error konsol. Headline SA `87/1.510 5,8%` vs donut OEE 66,4% adalah dua metrik berbeda (achievement vs OEE), bukan inkonsistensi. |
| Pelajaran | Saat shift berganti, numerator wajib dipartisi dengan window yang sama seperti denominator; hitung ulang di klien dari data mentah kumulatif justru membatalkan partisi server. Chart tren sebaiknya menampilkan seluruh hari dengan penanda batas shift, bukan hanya window aktif. |
| Log Keyword | chart 06-21, partisi shift, shift split, donut 0 headline 1500, per window actual, dayHours, Fix #50 |
| Deploy | ✅ LIVE 2026-12-21 — `dist/` di-build ulang + restart `CentralDashboard-Board`. |
### Fix #49 - Kartu workstation tampak "2 data": badge status WO + sembunyikan WO plan duplikat
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-21 |
| File | `src/components/OeeCard.jsx` |
| Masalah | Kartu FINAL INSPECTION (dan ASSEMBLY LINE) terlihat seperti punya dua data: headline `1.500 / 1.420 → 105,6%` (target shift) berdampingan dengan `WO plan 1.500/1.500 (100%)`, dan WO yang sudah selesai 13:14 tetap tampil seolah berjalan tanpa penanda apa pun. |
| Akar | Dua penyebut berbeda ditampilkan bersamaan untuk actual yang sama: target shift (ideal cycle × menit WO berjalan × rasio net/span) vs plan kontrak WO. Baris WO plan hanya disembunyikan bila angkanya persis sama dengan target, sehingga selisih kecil (1.420 vs 1.500) tetap tampil. Status WO tidak pernah dirender; header hanya menampilkan `ws.status` yang biasanya kosong. |
| Fix | (1) Badge status WO di header kartu: `RUNNING` (hijau), `WO COMPLETED` (abu, tooltip jam selesai + "menunggu WO berikutnya"), `PAUSED` (kuning) — diprioritaskan setelah badge stale/snapshot. (2) Baris `WO plan` hanya tampil bila selisih plan vs target > max(1, 10% target). Angka OEE tidak diubah. |
| Verifikasi | `vite build` sukses. Playwright 1920×1080: kedua kartu menampilkan `WO COMPLETED`, baris `WO plan` hilang, 0 error konsol. Data: satu WO per WS (`WOM2612-032` FG, `WOM2612-034` SA), keduanya completed. |
| Pelajaran | Satu kartu jangan menampilkan dua penyebut target tanpa label yang membedakan peran; status WO (running/completed) adalah informasi wajib, bukan detail opsional. |
| Log Keyword | 2 data, WO COMPLETED, badge status WO, WO plan duplikat, target shift vs plan, OeeCard, Fix #49 |
| Deploy | ✅ LIVE 2026-12-21 — `dist/` di-build ulang (frontend statis, cukup hard-refresh TV). |
### Fix #48 - OEE per shift untuk compare antar shift + multi-WO dalam satu shift
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-21 |
| File | `server/reports/dates.js`, `server/oee-formula.js`, `server/reports/capture.js`, `server/index.js`, `.env`, `.env.example`, `src/ReportsPage.jsx`, `server/oee-formula.test.mjs`, `server/report-capture.test.mjs`, `C:\app-oee\server.cjs` |
| Masalah | Hari dengan 2 shift (dan >1 WO per shift) tidak bisa dibandingkan: konfigurasi hanya punya satu window 08:00–17:00 (`shift_id` selalu 1), kartu live memakai satu target model WO terakhir untuk seluruh hari, hourly live bisa hilang saat WO berganti, dan UI Reports tidak menampilkan OEE per shift walau backend sudah menyimpan per shift. |
| Akar | Konfigurasi 2-shift era 30 Nov–17 Des (bukti: record final `shift_id` 1/2, start 00:30Z/08:30Z = 06:00/14:00 IST, net 435, target 1580) hilang saat rekonstruksi; `shiftWindow` hanya menangani satu window; `sanitizeWorkstationOee` tidak mempartisi hourly/DT/target per window; `mergeSyncPayload` belum ada sehingga reset counter client saat WO berganti menimpa data lama. |
| Fix | (1) `dates.js`: `shiftWindow` mendukung daftar `windows` (id/label/start/end/breaks/netMinutes), memilih window aktif terbaru (grace shift lama tidak mengalahkan shift baru), plus `resolveCurrentWindow`, `netMinutesOfWindow`. (2) `oee-formula.js`: `partitionHourlyByWindow`, `segmentedTarget` (target per segmen WO dari `idealCycleTimeSec`), `netRatioOfWindow`, `downtimeOverlapMin`; `sanitizeWorkstationOee` mode multi-shift memakai actual/target/DT window berjalan (legacy tidak berubah); `reconcileQuantities` menerima override hourly. (3) `capture.js`: `buildDraftRow` multi-shift hanya menyimpan bucket jam dalam window, DT dari irisan event, target segmen; `ensureNoDataDraft` memakai `shift_id` window. (4) `index.js`: `SHIFTS`/`SHIFT_NET_MINUTES`/`SHIFT_BREAKS`, `shiftConfig()` mengembalikan window berjalan + daftar `windows`; multi-shift lokal diprioritaskan atas meta app-incl. (5) `.env`: `SHIFTS=06:00-14:00,14:00-22:00` dan `SHIFT_BREAKS` resmi dari jadwal owner (1st: tea 08:00-08:15, lunch 12:00-12:30 · 2nd: tea 16:00-16:15, lunch 20:00-20:30) → net 435/shift dihitung dari break; `SHIFT_NET_MINUTES` dibiarkan opsional/komentar. (6) `ReportsPage.jsx`: kartu **Shift comparison** (per WS: Days, Actual/Target, Achv, OEE, A/P/Q, Unplanned DT, delta OEE shift terakhir vs sebelumnya) + detail per hari per shift. (7) `C:\app-oee\server.cjs`: `mergeSyncPayload` (hourly max per jam, workOrders union, downtime union, NG max) saat `POST /api/sync`. |
| Verifikasi | Test: `oee-formula` 10/10 (2 baru: partisi window + target segmen, DT overlap), `report-capture` 12/12 (2 baru: shiftWindow multi 10:00→1, 15:00→2, 02:00 mati, 14:05→2; capture shift 2 hanya jam 14–15 actual 270). File test lain yang sehat tetap lulus; gagal pre-existing tidak berubah (`board-order` label slot, `fg-charts` fixture `daysAgo`, `report-export` jszip, `theme-contrast`/`oee-aggregator` syntax rusak). `vite build` sukses. Live: `/api/metrics` meta shift `06:00-14:00 net 435 shiftId 1 windows 2`, SA target 1.567 / FG 1.420 (segmen WO); draft hari ini `1st Shift`, net 435, target 1.567/1.420, hourly 06:00–13:00 saja. UI Reports 17 Des: Shift comparison SA 1st 84,2% vs 2nd 94,9% (Δ+10,7), FG 86,1% vs 94,9% (Δ+8,8), 0 error konsol. Backup: `data/reports-backup-20261221.db`. |
| Pelajaran | Perbandingan shift hanya adil bila numerator (output/NG), DT, net, dan target dipartisi dengan window yang sama; target per shift harus mengikuti segmen WO (ideal cycle masing-masing), bukan target model WO terakhir. Konfigurasi yang hilang bisa dipulihkan dari jejak record historis di DB, tapi jam istirahat detail tetap perlu konfirmasi pemilik jadwal (net dipakai dari bukti 435). |
| Log Keyword | per shift, compare shift, multi-WO, shiftWindow, windows, segmentedTarget, partitionHourly, downtimeOverlap, mergeSyncPayload, Shift comparison, Fix #48 |
| Deploy | ✅ LIVE 2026-12-21 — `vite build`, restart `CentralDashboard-Board` & `OEE-Monitoring`; draft hari ini dibangun ulang (backup reports.db). Konfirmasi jam shift resmi tetap dibutuhkan (saat ini dari bukti historis 06–14/14–22). |
### Fix #47 - DT dari workOrder tidak diteruskan ke board: planned/unplannedDtMin kini masuk todayStats di server OEE
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-21 |
| File | `C:\app-oee\server.cjs` (di luar repo app-board) |
| Masalah | Audit formula OEE: rumus inti board benar (A×P×Q, test 8/8), tapi Availability hanya membaca DT dari `todayStats` + event `allDowntimes`. Payload WO live membawa `plannedDtMin/unplannedDtMin` (SA: 15/0), namun server rekonstruksi tidak meneruskannya ke `todayStats`, sehingga unplanned DT yang hanya tercatat di WO akan terlewat dari perhitungan A. |
| Akar | `toWorkstation()` di `server.cjs` membangun `todayStats` hanya dari `scanCount/ngCount/goodQty/oee/availability/performance/quality` WO — field DT tidak ikut. |
| Fix | Tambahkan ke `todayStats`: `plannedDtMin: Number(wo?.plannedDtMin ?? data.todayStats?.plannedDtMin ?? 0)` dan `unplannedDtMin: Number(wo?.unplannedDtMin ?? data.todayStats?.unplannedDtMin ?? 0)`. Aman dari dobel hitung karena board memakai `Math.max(statsDt, sumEvents)` di `computeEffectiveUnplannedDtMin`. Definisi PER (pace vs target progresif, bukan textbook) dan basis shift 08:00 **tidak diubah** — keputusan terpisah. |
| Verifikasi | Live: SA/FG `todayStats.plannedDtMin=15, unplannedDtMin=0` (sesuai WO), A/P/Q/OEE tetap 100 (DT unplanned hari ini memang 0). Tes terkendali: (1) formula board dengan ws uji `unplannedDtMin=45` → A=78,2 (= (206−45)/206), P=66,8, OEE=52,2 — persis hitungan tangan; (2) `POST /api/sync` workstation uji dengan WO `plannedDtMin=15, unplannedDtMin=45` → terbaca utuh di `GET /api/all-workstations`, lalu baris uji dihapus dari DB (terverifikasi hilang). `node --check server.cjs` OK; service `OEE-Monitoring` direstart & Running; sync live SA/FG tidak terganggu. |
| Pelajaran | Setiap field yang dipakai rumus hilir harus diaudit jalurnya end-to-end (payload shopfloor → DB → server perantara → aggregator), bukan hanya rumus di satu repo. Server perantara yang membangun ulang objek (`toWorkstation`) adalah tempat field paling mudah hilang diam-diam. |
| Log Keyword | plannedDtMin, unplannedDtMin, todayStats, Availability, DT forwarding, Fix #47 |
| Deploy | ✅ LIVE 2026-12-21 — `Restart-Service OEE-Monitoring` |
### Fix #46 - Card workstation menampilkan data 17 Des sebagai hari ini: akar di hulu (service OEE asli terhapus) + stopgap stale & receiver sync dipulihkan
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-21 |
| File | `src/components/OeeCard.jsx` (stopgap), `C:\app-oee\server.cjs` (receiver `POST /api/sync`, di luar repo app-board) |
| Masalah | Card ASSEMBLY LINE & FINAL INSPECTION tidak menampilkan real data: angka yang tampil adalah payload 17 Des (WO WOM2612-030 SA mulai 17 Des 06:20, WOM2612-027 FG mulai 17 Des 06:04, hourly 06:00–11:00 tanggal 17) seolah data hari ini; sumber di API board `online=true, isMock=false` dengan `isOnline=false, lastSeen=2026-12-17T05:41Z`. |
| Akar | Service OEE asli `C:\oee-monitoring-system` **terhapus** pada insiden sebelum 18 Des (folder tidak ada; DB `C:\app-oee\data\app.db` utuh). Penggantinya `server.cjs` (18 Des) hanya **read-only**: membuka DB `readonly`, listen `127.0.0.1:3333`, tanpa route penerima sync — jadi tidak ada jalan masuk data shopfloor sejak sync terakhir 17 Des 11:11 (mesin IST) (`cloud_sync.last_seen` SA/FG selisih 19 detik dari satu PC Line CCU; `app.db-wal` terakhir ditulis 17 Des 11:11:40). Di sisi board, `sanitizeWorkstationOee` meneruskan payload apa adanya dan tidak menandai stale (`isSnapshot` hanya dari hulu), kartu hanya menampilkan jam "seen 11:11" tanpa tanggal sehingga terbaca sebagai hari ini. Halaman Reports justru jujur karena `capture.js:340` (`isFresh`) menolak `lastSeen` di luar window shift hari ini → draft `no_data`. |
| Fix | (1) **Stopgap board** (`OeeCard.jsx`): subtitle kini selalu "seen <tgl> <jam>"; bila `lastSeen` sebelum awal shift berjalan (cermin `isSameShiftDay` server) dan tidak online, kartu diberi badge merah `DATA <TGL> <JAM> · OFFLINE` dengan tooltip penjelas — angka terakhir tetap tampil tapi jelas bertanggal. (2) **Receiver sync dipulihkan** di `C:\app-oee\server.cjs` dari `api-routes.cjs` dev `C:\Users\Dell\monitoring-center-dev\qr-oee-validator-dev` (asli 27 Agu 2026): tambah `POST /api/sync` (upsert `cloud_sync` per `workstationId`, `last_seen` dari `timestamp` klien, **seluruh payload disimpan utuh** termasuk `workOrders/allDowntimes/ngLogs` yang tidak dikenal handler dev), handler OPTIONS/CORS, DB dibuka writable, bind diganti `0.0.0.0` (seperti server produksi asli; firewall sudah mengizinkan `node.exe` TCP Any di profil Public). Backup sebelum edit: `data\app-backup-20261221.db` + `server.cjs.bak-20261221`. |
| Verifikasi | Sync-client Line CCU ternyata masih hidup: begitu service `OEE-Monitoring` direstart dengan receiver baru (listen `0.0.0.0:3333`), SA sync pada `2026-12-21T05:54:53Z` dan FG pada `05:55:28Z`, berlanjut tiap ±30 detik per workstation. `/api/metrics`: SA WO `WOM2612-034` scans 1.096, FG WO `WOM2612-032` scans 1.185, summary `onlineCount=2/2`, hourly hari ini 06:00–11:00. Screenshot Playwright: badge OFFLINE hilang (0), subtitle "seen 21 Dec 11:25", dot hijau, 0 error. `vite build` sukses (stopgap). |
| Pelajaran | "Service pengganti read-only" harus dinyatakan di permukaan data, bukan hanya di komentar kode: konsumen hilir wajib menandai data basi berdasarkan `lastSeen` vs awal shift, bukan percaya `online` sumber. Memulihkan service sebaiknya dari artefak dev yang masih ada di mesin yang sama (api-routes dev memuat kontrak `POST /api/sync` persis) dan menyimpan payload klien **utuh**, bukan replika daftar field handler lama. |
| Log Keyword | data tidak real, stale, lastSeen 17 Des, cloud_sync, POST /api/sync, oee-monitoring terhapus, receiver sync, DATA OFFLINE, Line CCU, Fix #46 |
| Deploy | ✅ LIVE 2026-12-21 — `dist/` di-build ulang (hard-refresh TV untuk stopgap) + `Restart-Service OEE-Monitoring` (receiver baru). Residu: tabel `completed_workorders` masih beku 16 Des karena endpoint/elemen penulisnya di prod asli belum diketahui — tidak memengaruhi kartu live (`workOrders[]` ada di payload sync), hanya daftar WO selesai lama di detail reports. Task terjadwal `OEE-Monitoring` (Disabled, menunjuk `C:\app-oee\node.exe` yang tidak ada) tidak dipakai; yang jalan adalah service NSSM. |
### Fix #45 - Audit UI: compact aman semua halaman (header satu baris, tile satu baris, tabel FG tidak terpotong)
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-21 |
| File | `src/App.jsx`, `src/index.css`, `src/components/MetricTile.jsx`, `src/components/StockCard.jsx`, `src/components/DeliveryCard.jsx`, `src/components/CoverageCard.jsx`, `src/components/OeeCard.jsx`, `src/components/FgChartsPage.jsx`, `src/ReportsPage.jsx` |
| Masalah | Audit visual Playwright 1920×1080/1366×768/1024×768: chrome atas board dua baris (header + tab bar) memakan ~10% tinggi layar; kartu bawah membuang ruang di MetricTile dua baris (nilai/label) plus padding/gap kurang konsisten; tabel Material Projection terpotong di tengah baris (kartu dikunci 148px, baris ~19px × 6+ tidak muat); tile Reports terlalu tinggi dan kartu Combined membuang ruang kosong (py-6/py-10). Tidak ada overflow/overlap kartu board dan 0 error konsol — layout fill sudah benar, yang dibuang adalah spacing/chrome redundan, bukan font (sudah ada 38 titik teks <9px di 1920). |
| Akar | Header dan tab bar dirender sebagai dua blok terpisah dengan border masing-masing; `MetricTile` selalu dua baris; gap/padding fill-mode 8px di semua level ditambah padding kartu `p-2.5`; `MaterialProjectionTable` me-render semua 56 material ke kartu 148px ber-`overflow-hidden` sehingga baris di luar 6 pertama hilang diam-diam/terpotong; tile KPI Reports tiga baris (label/nilai/hint) dengan `p-3` dan `mb-4` di mana-mana. |
| Fix | (1) Tab bar + kontrol auto-slide digabung ke `<header>` yang sama (`flex-wrap`, tab `order-3 sm:order-2 basis-full sm:basis-auto`) — satu baris di ≥640px, tetap dua baris rapi di mobile. (2) `MetricTile` satu baris: nilai + suffix + label truncating sebaris, padding `px-1.5 py-1`. (3) Fill-mode: padding/gap board & FG 8px→6px; padding kartu bawah & workstation `p-2 sm:p-2.5`→`p-2`; margin chart `mt-1`→`mt-0.5`. (4) Tabel FG: baris `py-0.5`→`py-px`, kartu `py-1`, tampilkan 6 material teratas (need terbesar, sesuai urutan API) + keterangan `showing 6 of 56 materials` di subjudul; tinggi kartu FG-table diatur wrapper (`height:100%` di CSS, bukan 240/148px bentrok). (5) Reports: `Kpi` dua baris kompak (label di atas; nilai + hint sebaris, nilai `whitespace-nowrap shrink-0` agar tidak terpotong ellipsis, hint `title=`), semua `card p-3`→`p-2`, `mb-4`→`mb-2`, container `py-4 pb-16`→`py-3 pb-8`, tinggi chart 280/260/250→220/210/200, empty-state `py-10/py-6`→`py-4/py-3`, tombol tab nav `px-3 py-1.5`. |
| Verifikasi | `vite build` sukses (hanya warning chunk charts lama). Screenshot Playwright sesudah: 1920 & 1366 & 1024 — header satu baris tanpa sesak, MetricTile satu baris, 0 error konsol, tidak ada kartu board overflow (scrollH==clientH). Ukuran DOM tabel FG terukur: 6 baris ×17px, baris terakhir habis di 1040px < bawah kartu 1051px (sebelumnya baris ke-6 terpotong, baris 7–8 di luar kartu). Reports: label & nilai KPI tampil penuh (hint "Availability/..." saja yang terpotong dengan tooltip). Test server yang syntax-nya sehat lulus penuh: oee-formula, report-aggregate, report-api, report-capture, report-db, report-kpi, shift-progress. Gagal pre-existing (tidak disentuh paket ini): `theme-contrast.test.mjs` & `oee-aggregator.test.mjs` syntax rusak sisa rekonstruksi [RECOVERY], `board-order` 1 test label slot, `fg-charts` fixture `daysAgo` hilang, `report-export` modul `jszip` tidak ada. |
| Pelajaran | Compact untuk TV bukan memperkecil font — pangkas chrome/spacing dan gabung baris redundan (header+tab, tile dua baris) agar ruangnya kembali ke chart/tabel. Konten berurutan yang tidak muat di kartu fixed-height harus dibatasi eksplisit + diberi keterangan "showing N of M", jangan dibiarkan terpotong diam-diam oleh `overflow-hidden`. Nilai KPI adalah teks terpenting di tile: beri `shrink-0 whitespace-nowrap`, biarkan label/hint yang truncating (dengan `title=`). |
| Log Keyword | compact UI, audit UI, header satu baris, tab bar gabung, MetricTile satu baris, tabel FG terpotong, showing 6 of 56, Reports tile, Fix #45 |
| Deploy | ✅ LIVE 2026-12-21 — `dist/` di-build ulang (frontend statis, service `CentralDashboard-Board` tidak perlu restart; cukup hard-refresh TV/browser) |
### Fix #44 - Bucket BIN board beda dari app-fg: pakai binDeliveryBucket asli, bukan replika status ledger
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-11 |
| File | `server/fg-direct.js`, `server/index.js`, `server/fg-charts.test.mjs` |
| Masalah | Strip ringkasan bin di board (338/261/90/61) tidak sama dengan app-fg (127/243/78/302); total sama-sama 750. |
| Akar | `normalizeFgMaterialMonitor()` memakai replika lama berbasis `status` ledger (`!=OUT` = available, umur dari `last_out_at` saja, tanpa tanggal → on_customer). Fungsi asli app-fg `binDeliveryBucket()` (`bins-bom.js`) berbasis `physical_state` + fallback `created_at`, tanpa tanggal → OVERDUE. Di DB ada 267 bin ledger AVAILABLE berfisik AT_CUSTOMER dan 56 bin OUT berfisik IN_WAREHOUSE. |
| Fix | `fg-direct.js` memuat `bins-bom.js` app-fg ke H dan meneruskan `H.binDeliveryBucket`; `normalizeFgMaterialMonitor()` memakainya bila tersedia (jalur direct), replika lama hanya sebagai fallback jalur HTTP `FG_DIRECT=false`. |
| Verifikasi | Test baru bucket `physical_state` (R1 AVAILABLE+AT_CUSTOMER 45 hari → overdue) pass; `npm test` 173 pass / 0 fail. Setelah `Restart-Service CentralDashboard-Board`: `/api/metrics` fg `online=true, isMock=false`, bins **127/243/78/302 total 750** — identik hitungan independen fungsi asli app-fg atas DB yang sama. ✅ LIVE 2026-12-11 |
| Pelajaran | Jangan tulis ulang logika bisnis hulu sebagai replika — muat fungsi aslinya (seperti `computeMaterialProjection`). Komentar "identik aturan app-fg" di kode replika tidak menjamin apa pun. Halaman `/fg/bin-in` app-fg menampilkan transaksi `bin_returns` (1.252 baris), bukan snapshot bucket — yang sebanding di board adalah deret RET grafik forecast. |
| Log Keyword | bin beda app-fg, binDeliveryBucket, physical_state, bucket bin, bins-bom, overdue 302, Fix #44 |
| Deploy | ✅ LIVE 2026-12-11 — `Restart-Service CentralDashboard-Board` |
### Fix #43 - Judul card FINAL INSPECTION berganti-ganti jadi FINAL ASSY: patok label slot
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-11 |
| File | `src/board-order.js`, `src/components/OeeCard.jsx`, `server/board-order.test.mjs` |
| Masalah | Judul card workstation FG berganti antara FINAL INSPECTION dan FINAL ASSY mengikuti payload hulu terakhir. |
| Akar | Hulu `app-oee` tidak konsisten: live `FG` bernama `FINAL ASSY`, entri `completedWorkorders` lama bernama `FINAL INSPECTION`. `OeeCard` memprioritaskan `ws.workstationName` di atas label slot, jadi judul ikut nama hulu apa adanya. |
| Fix | (1) `orderBoardSlots()` menimpa `workstationName`/`name` workstation slot tetap dengan label slot (`FINAL INSPECTION`/`ASSEMBLY LINE`) pada salinan objek — data asli tidak diubah, slot extra tidak tersentuh. (2) `WorkstationCard` memprioritaskan prop `label` di atas nama hulu. |
| Verifikasi | `node --test server/board-order.test.mjs`: 6/6 pass (test baru: `FINAL ASSY` dari hulu tetap tampil `FINAL INSPECTION`). `npm test`: 172 pass / 0 fail. `vite build` sukses. Verifikasi visual di TV: PENDING hard-refresh. |
| Pelajaran | Nama workstation dari hulu bukan identifier — untuk display TV yang stabil, patok judul ke slot/id (`FG`→FINAL INSPECTION), jangan teruskan `workstationName` mentah sebagai judul. |
| Log Keyword | FINAL ASSY, FINAL INSPECTION, judul card berganti, workstationName, board-order, label slot, FG, Fix #43 |
| Deploy | Build dist diperbarui 2026-12-11; frontend statis — cukup hard-refresh browser/TV, tanpa restart service. Status visual: PENDING verifikasi di layar TV. |
### Fix #42 - WO lintas tengah malam: keanggotaan shift berdasarkan irisan interval, bukan jam mulai
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-09 15:12 IST |
| File | `server/reports/capture.js`, `server/reports/aggregate.js`, `server/report-capture.test.mjs`, `server/report-aggregate.test.mjs` |
| Masalah | WO yang mulai pada Shift 2 hari sebelumnya (mis. 21:11) lalu berlanjut ke Shift 1 hari berikutnya (06:00–13:17) tidak ikut tersimpan/tampil di baris Shift 1, karena filter keanggotaan memakai jam mulai di dalam window shift. |
| Akar | `buildDraftRow()` hanya mempertahankan WO dengan `startedAt` di `[shiftStart, captureUntil]`; `buildDetailRows()` mensyaratkan `startedHere`, `endedHere`, atau overlap dengan `endedAt` finite — WO aktif (`endedAt=null`) selalu gugur. |
| Fix | Keanggotaan WO sekarang berbasis irisan interval `[startedAt, endedAt]` terhadap window shift: mulai sebelum shift dan belum berakhir sesudah awal shift tetap termasuk; WO tanpa tanggal hanya dipertahankan bila WO header. Kuantitas shift tetap dipartisi dari `hourlyData` per jam shift, sehingga WO yang sama dapat muncul sebagai segmen di dua baris shift_production-date berbeda tanpa menggandakan output shift. |
| Verifikasi | `npm test`: **171 pass / 0 fail** (2 test baru: capture WO overnight aktif + `workOrderRows` Shift 1 memuat WO overnight dan WO hari itu). Service `CentralDashboard-Board` direstart 15:12 IST dan Running. ✅ LIVE 2026-12-09 15:12 IST |
| Pelajaran | Tiga konsep jangan dicampur: tanggal produksi ditentukan window shift (06:00–22:00), scan dipartisi per jam shift, WO adalah interval yang dapat melintasi batas. Membership WO = irisan interval, bukan tanggal mulai. |
| Log Keyword | WO lintas tengah malam, overnight, interval overlap, shiftWindow, production_date, capture, buildDetailRows, Fix #42 |
| Deploy | ✅ LIVE 2026-12-09 15:12 IST — `Restart-Service CentralDashboard-Board` |
### Fix #41 - Capture A/P/Q/OEE per shift + gabungan 2 shift + detail multi-WO jelas
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-09 15:08 IST |
| File | `server/reports/capture.js`, `server/reports/aggregate.js`, `server/reports/kpi.js`, `server/reports/excel.js`, `server/reports/pptx.js`, `src/ReportsPage.jsx`, `src/HistoryPage.jsx`, test reports |
| Masalah | Persyaratan: OTR/A, PER/P, QR/Q dan OEE harus tercapture untuk setiap shift dan gabungan kedua shift per workstation; bila >1 WO dalam satu shift/workstation, informasinya harus jelas. Sebelumnya capture menyalin A/P/Q/OEE hulu yang kumulatif/per-WO, gabungan memakai rata-rata sederhana, dan baris WO tidak punya Shift/A/P/Q/OEE. |
| Akar | `buildDraftRow()` memakai `todayStats` apa adanya; `summarizeRows()`/`computeKpi()` merata-ratakan nilai shift; `work_orders_json` tidak menyimpan A/P/Q/OEE per WO; detail rows (hourly/downtime/NG) tidak punya `shiftId` sehingga KPI per-shift kosong; capture tidak memetakan `actualStartedAt/completedAt`. |
| Fix | (1) Capture menghitung A=(net−unplanned)/net, P=actual/target shift, Q=good/actual, OEE=A×P×Q per baris shift. (2) `summarizeCombinedRows()` + `computeKpi({fromTotals:true})`: gabungan dari total actual/target/good/net minutes & DT, dipakai untuk `byWs`, combined, YTM/MTD dan KPI per-workstation/per-shift; `summarizeRows` lama tetap untuk kompatibilitas langsung. (3) Multi-WO: `normalizeWorkOrders` menyimpan A/P/Q/OEE + `oeeSource` (upstream/derived), memetakan `actualStartedAt/completedAt`; `buildDetailRows` menambahkan `shiftId` ke hourly/downtime/NG, menampilkan WO yang overlap shift, dan hanya menimpa qty WO header bila itu satu-satunya WO di shift. (4) Tampil: Excel Summary baris per-shift + Both shifts dan sheet Work Orders (Shift + OEE/OTR/PER/QR), PPTX baris Both shifts, ReportsPage tabel KPI per-shift + kolom Shift/OEE/OTR/PER/QR di Work Orders, HistoryPage kolom OEE/OTR/PER/QR per WO. |
| Verifikasi | `npm test`: **169 pass / 0 fail**. `vite build` sukses; service direstart 15:06 IST. API daily 2026-12-09 (Shift 1 final): FG 1.345/1.580 A100/P85,1/Q100/OEE85,1; SA 1.326/1.580 A100/P83,9/Q100/OEE83,9; `byWsShift` dan `byWs` konsisten. Draft Shift 2 live: FG actual 156 P9,9 OEE9,9, SA 148 P9,4 — A/P/Q/OEE tercapture per shift. Playwright `/reports`: tab KPI memuat SHIFT 1/SHIFT 2/BOTH SHIFTS, tab Work Orders memuat WOM2612-014 + kolom OEE, 0 page error. ✅ LIVE 2026-12-09 15:08 IST |
| Pelajaran | Metrik shift harus dihitung dari kuantitas shift itu sendiri; gabungan harus dari total, bukan rata-rata persen. Data multi-WO harus disimpan dan ditampilkan per WO (beserta sumber OEE-nya), bukan dilebur ke satu WO header. |
| Log Keyword | A/P/Q/OEE per shift, both shifts, summarizeCombinedRows, fromTotals, multi-WO, work_orders_json, oeeSource, actualStartedAt, Fix #41 |
| Deploy | ✅ LIVE 2026-12-09 15:08 IST — `npm run build` + `Restart-Service CentralDashboard-Board` |
### Fix #40 - SA vs FG masih tidak masuk akal: satu rumus OEE shift untuk semua workstation
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-09 13:50 IST |
| File | `server/index.js`, `server/oee-stats-sanitizer.test.mjs` |
| Masalah | Setelah Fix #39, FG OEE 87,8% tetapi SA masih 94,4%, padahal output FG 1.345 > SA 1.314. Perbandingan di board tetap menyesatkan. |
| Akar | Fix #39 hanya menghitung ulang OEE bila counter WO lebih kecil dari output jam shift. SA tidak memenuhi syarat itu (counter WO = output shift) sehingga OEE-nya tetap diambil dari hulu per-WO: jam mulai 06:08 + **75 menit planned DT** + cycle 16,5 dtk → 94,4%. FG memakai basis shift 06:00 + **45 menit break** → 87,8%. Dua denominator waktu berbeda. |
| Fix | `sanitizeOeeStats()` kini memakai satu basis untuk semua workstation: bila ada `hourlyData` shift dan target progres > 0 (serta bukan snapshot), PER dihitung dari output jam shift ÷ target progres shift. A/Q hulu tetap dipakai; guard DT/A/Q invalid tetap berlaku. Test lama disesuaikan dan test baru SA ditambahkan. |
| Verifikasi | `npm test`: **164 pass / 0 fail**. `vite build` sukses; service direstart. `/api/metrics` 13:49 IST: FG OEE **87,8** (output 1.345, achievement 85,1%), SA OEE **86,3** (output 1.322, achievement 83,7%) — keduanya `oeeDerived=true`, urutan sesuai output. Draft laporan 2026-12-09: FG 87,8 / SA 86,3. Playwright 1920×1080: teks `87,8` & `86,3` tampil, 0 page error. ✅ LIVE 2026-12-09 13:50 IST |
| Pelajaran | Jangan membandingkan metrik dari basis waktu yang berbeda. OEE hulu per-WO sah sebagai metrik mesin, tetapi board menampilkan Actual/target per-shift — keduanya wajib memakai denominator yang sama. |
| Log Keyword | SA vs FG, OEE 94.4, cycle time 16.5, planned DT 75, shiftScoped, sanitizeOeeStats, app-board |
| Deploy | ✅ LIVE 2026-12-09 13:50 IST — `npm run build` + `Restart-Service CentralDashboard-Board` |
### Fix #39 - OEE Final Inspection rendah saat WO baru: hitung dari output shift, bukan counter WO
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-09 13:43 IST |
| File | `server/index.js`, `server/oee-stats-sanitizer.test.mjs`, `server/oee-aggregator.test.mjs` |
| Masalah | Kartu FINAL INSPECTION (FG) menampilkan Actual 1.335/1.580 (84,5%) tetapi OEE 46,6% — jauh di bawah ASSEMBLY LINE (94,3%). Operator menanyakan kenapa output tinggi tapi OEE rendah. |
| Akar | Hulu app-oee menghitung OEE **per work order**: counter `todayStats` di-reset saat WO berganti. WOM2612-014 mulai 13:19 dengan 30 scan → performance/OEE hulu 38–62%. Sementara `hourlyData` shift (1.335 pcs dari WO sebelumnya WOM2612-012) sudah dipulihkan dari draft oleh `recoverHourlyFromDraft()`, tapi pemulihan itu dijalankan **setelah** `sanitizeOeeStats()`, sehingga sanitizer hanya melihat 30 pcs dan tidak mendeteksi ketidaksesuaian. Board menampilkan Actual dari jam shift, OEE dari counter WO — dua jendela waktu berbeda. |
| Fix | (1) `sanitizeOeeStats()` mendeteksi `woScoped`: output jam shift melebihi counter WO aktif lebih dari 5% target progres → PER/OEE dihitung ulang dari actual shift ÷ expected progres shift (A/Q hulu tetap dipakai). Guard: tidak berlaku untuk `isSnapshot`, hourly kosong, atau expected 0. (2) `recoverHourlyFromDraft()` dipindahkan SEBELUM sanitizer supaya OEE memakai jam shift lengkap; `reportWorkstations` ikut memakai data tersanitasi. (3) Isolasi `REPORT_DB_PATH` di `oee-aggregator.test.mjs` agar draft hari ini tidak membocorkan data ke fixture test. |
| Verifikasi | `npm test`: **163 pass / 0 fail** (3 test baru: WO baru → OEE turunan 89,9%; snapshot & counter sama tetap pakai hulu). `vite build` sukses. Restart service. `/api/metrics`: FG `OEE=88,0`, `A=100`, `P=88,0`, `Q=100`, `oeeDerived=true`, hourly 1.335, scans 30; SA tidak berubah (`OEE=94,3`, `oeeDerived=false`). Playwright 1920×1080: label FINAL INSPECTION tampil, teks `88%` muncul 2×, 0 page error. ✅ LIVE 2026-12-09 13:43 IST |
| Pelajaran | `Actual` dan `OEE` wajib berasal dari jendela waktu yang sama. OEE hulu bersifat per-WO; saat WO berganti, jangan tampilkan berdampingan dengan Actual per-shift tanpa sanitasi. Urutan pipeline menentukan hasil: pulihkan data dulu, baru hitung ulang metrik. |
| Log Keyword | OEE rendah, Final Inspection, FG, WO baru, counter reset, todayStats, hourlyData, recoverHourlyFromDraft, sanitizeOeeStats, 1335/1580, app-board |
| Deploy | ✅ LIVE 2026-12-09 13:43 IST — `npm run build` + `Restart-Service CentralDashboard-Board` |
### Fix #38 - Regresi Fix #37: WO buka-tutup tetap tampil sebagai DONE, diberi penjelasan output 0
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-05 (IST) |
| File | `server/index.js`, `src/components/OeeCard.jsx`, `server/oee-aggregator.test.mjs` |
| Masalah | Fix #37 menyembunyikan WOM2612-008 dari kartu. User meminta WO itu tetap tampil sebagai `DONE` dan menanyakan kenapa nilainya `0/1.500`. Menyembunyikan catatan WO itu menghilangkan jejak yang ingin tetap dilihat operator. |
| Akar | Fix #37 salah menilai "tanpa output" sebagai "bukan WO", sehingga membuang barisnya. Padahal `planQty=1.500` berasal dari WO itu sendiri, sedangkan `actual=0` karena tidak ada scan (07:25:52–07:26:23). Output jam 06/07 (134/100) berasal dari WOM2612-006 yang ditutup 07:21 dan sudah tampil di chart berkat Fix #36 — bukan dari WOM2612-008. |
| Fix | Batalkan penyaringan Fix #37. `mergeTodaysWorkOrders()` tetap memasukkan WO buka-tutup ke daftar dengan status `completed`, hanya menandainya `ghost:true`. Kartu tetap merender badge `DONE` dan angka `0/1.500`, dengan tooltip/keterangan mode full view: "WO dibuka-tutup tanpa scan; output 0 dari WO ini — produksi jam 06/07 berasal dari WO sebelumnya". |
| Verifikasi | `/api/metrics` FG: `WOM2612-007 (active, 997/1.600)` + `WOM2612-008 (completed, 0/1.500, ghost:true)`. Playwright 1920×1080: baris `DONE WOM2612-008 D52-04 0/1.500 0% 07:25–07:26 · 1m` kembali tampil, chart 06=134/07=100 tetap benar, 0 page error. `npm test`: **160 pass / 0 fail** (test ghost diperbarui: tetap tampil + `ghost:true`); `vite build` sukses. ✅ LIVE 2026-12-05 ~14:15 IST |
| Pelajaran | Jangan menghilangkan catatan WO demi kerapian tampilan — tampilkan apa adanya dan jelaskan anomalinya. `0/plan` adalah fakta WO itu sendiri, bukan berarti output workstation hilang; cek WO lain/chart sebelum menyimpulkan. |
| Log Keyword | regresi Fix #37, WOM2612-008, 0/1500, WO tetap DONE, ghost:true, tooltip tanpa output, app-board |
| Deploy | ✅ LIVE 2026-12-05 ~14:15 IST — `npm run build` + `Restart-Service CentralDashboard-Board` |
### Fix #37 - Kartu Workstation: sembunyikan WO "buka-tutup" tanpa output (WOM2612-008)
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-05 (IST) |
| File | `server/index.js`, `server/oee-aggregator.test.mjs` |
| Masalah | Kartu FINAL INSPECTION tetap menampilkan `DONE WOM2612-008 D52-04 0/1.500 0% 07:25–07:26 · 1m`, padahal WO itu dibuka 07:25:52 dan ditutup 07:26:23 tanpa satu pun scan. Baris ini menyesatkan: terlihat seperti WO produksi yang gagal, bukan WO batal. |
| Akar | Hulu menyimpan WOM2612-008 sebagai `completed` normal di `workOrders[]` dan `completedWorkorders`, jadi board meneruskannya apa adanya. Dari 29 event selesai di DB hulu, hanya WO ini yang `goodQty=0, ngCount=0` dengan durasi 1 menit — pola WO hantu, bukan produksi sah. |
| Fix | `isGhostWorkOrder()` + kumpulan `ghostWoNumbers` di `mergeTodaysWorkOrders()`: WO berstatus completed, output 0, durasi ≤5 menit dibuang dari daftar kartu/laporan. Kumpulan ghost diambil dari `workOrders[]` **dan** detail `completedWorkorders.workOrders[]`, supaya bentuk record-level hulu yang tanpa `status`/`actualTimeMin` juga ikut tersaring. WO tanpa output yang berjalan lama (>5 menit) sengaja dipertahankan. Event asli tetap ada di `completedWorkorders` untuk audit. |
| Verifikasi | `/api/metrics` FG `workOrders` sebelum: `WOM2612-007, WOM2612-008`; sesudah restart: hanya `WOM2612-007` (plan 1.600, actual 997/1.600). Playwright 1920×1080: teks `WOM2612-008` tidak lagi muncul di kartu, jam 06=134/07=100 tetap tampil, 0 page error. `npm test`: **160 pass / 0 fail** (test baru ghost + guard WO nol-berjalan-lama); `vite build` sukses. ✅ LIVE 2026-12-05 ~14:00 IST |
| Pelajaran | Status `completed` dari hulu tidak selalu berarti WO berproduksi. WO buka-tutup hitungan menit dengan nol scan adalah noise; sembunyikan dari tampilan operasional, tapi jangan hapus jejak auditnya di `completedWorkorders`. |
| Log Keyword | WOM2612-008, WO hantu, ghost work order, 0 output 1 menit, isGhostWorkOrder, ghostWoNumbers, mergeTodaysWorkOrders, app-board |
| Deploy | ✅ LIVE 2026-12-05 ~14:00 IST — `npm run build` + `Restart-Service CentralDashboard-Board` |
### Fix #36 - Regresi Fix #35: jam 06/07 FG ternyata ada output (134/100), dipulihkan dari draft
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-05 (IST) |
| File | `server/index.js`, `server/oee-aggregator.test.mjs` |
| Masalah | Setelah Fix #35, kartu FINAL INSPECTION menampilkan `—` pada jam 06:00/07:00. User menantang: seharusnya ada output. Penelusuran ke DB hulu membuktikan benar — jam 06=134, 07=100 milik **WOM2612-006** (D52-04, mulai 4 Des 14:29, ditutup 5 Des 07:21), bukan WOM2612-008 yang memang 0. |
| Akar | `hourlyData` di `/api/all-workstations` hanya berisi WO yang sedang aktif; ketika WO berganti, jam 06/07 dari WO overnight hilang dari respons. `api-routes.cjs` hulu juga **tidak mengekspos** `hourlyData` di `completedWorkorders`, jadi event selesai tidak membawa jam itu ke board. Fix #35 menganggap jam tanpa entri sebagai gap dan menampilkan `—` — padahal board sendiri sudah menyimpan 134/100 di `daily_reports.hourly_json` (dari polling saat WO lama masih aktif). |
| Fix | `recoverHourlyFromDraft()` di `server/index.js`: baca baris `daily_reports` hari ini per workstation, ambil `hourly_json` **hanya untuk jam di window shift baris itu** (jam 14–21 milik hari sebelumnya otomatis terbuang), lalu gabungkan ke `hourlyData` live dengan mengambil nilai draft yang lebih besar (tidak dijumlahkan, menghindari dobel hitung). Dipanggil sebelum filter board & capture laporan. Fix #35 tetap dipakai untuk jam yang memang tidak ada record di live **dan** draft. |
| Verifikasi | DB hulu `C:\app-oee\data\app.db` → `completed_workorders` WOM2612-006 hourly `06:00=134, 07:00=100`; draft `data/reports.db` 5 Des FG menyimpan jam 06/07 plus 14–21. Setelah restart: `/api/metrics` FG `hourlyData = 06:134, 07:100, 08:191, 09:243, 10:210, 11:160(NG3), 12:83, 13:46`; Playwright kartu menampilkan angka 134/100 dan headline actual **1.170**, 0 page error, tanpa overlap. `npm test`: **159 pass / 0 fail** (1 test baru pemulihan draft); `vite build` sukses. ✅ LIVE 2026-12-05 ~13:45 IST |
| Pelajaran | "Tidak ada entri di API live" tidak serta-merta berarti "tidak ada produksi" — periksa juga data yang sudah tersimpan lokal dan DB hulu sebelum memberi label gap. Fix yang memperkenalkan status "no record" wajib diuji terhadap skenario WO overnight/pergantian WO. |
| Log Keyword | regresi Fix #35, jam 06 07, WOM2612-006, hourlyData hilang, recoverHourlyFromDraft, daily_reports.hourly_json, WO overnight, app-board |
| Deploy | ✅ LIVE 2026-12-05 ~13:45 IST — `npm run build` + `Restart-Service CentralDashboard-Board` |
### Fix #35 - Kartu Workstation: jam tanpa record hulu tampil "—", bukan 0
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-05 (IST) |
| File | `src/components/OeeCard.jsx` |
| Masalah | Chart hourly FINAL INSPECTION menampilkan 0 pcs pada jam 06:00–07:00 (dan jam setelah record terakhir), seolah-olah produksi benar-benar nol. Padahal hulu tidak mengirim entri hourly untuk jam itu — WO baru mulai 07:25/07:59. Pelajaran Fix #9 sudah mengamanatkan "—" untuk gap, tetapi belum diterapkan di kartu. |
| Akar | `HourlyChart` mengganti jam yang tidak ada di `hourlyData` dengan `{ output: 0, ng: 0 }`, sehingga *gap* dan *output nol nyata* dirender identik. |
| Fix | Baris hourly menyimpan flag `missing` bila jam tidak ada di `hourlyData`. Baris Actual menampilkan `—` (abu, tanpa bar hijau, ada garis dasar tipis) dan tooltip "tidak ada record"; jam dengan record tetap menampilkan angka termasuk 0. Header chart diberi legenda `· — = no record`. Garis target tetap ditampilkan karena target berlaku walau belum ada produksi. |
| Verifikasi | Data live FG: `hourlyData` hanya 08:00=191, 09:00=243, 10:00=210, 11:00=160 (NG 3), 12:00=83. Playwright 1920×1080: `06/07 → —`, `08→191 … 12→83`, `13+ → —`, 0 page error, tanpa overlap; `npm test` **158 pass / 0 fail**; `vite build` sukses. ✅ LIVE 2026-12-05 ~13:00 IST |
| Pelajaran | "Tidak ada entri" tidak sama dengan "nol produksi". Setiap tampilan yang membaca data per jam harus membedakan keduanya, bukan hanya heatmap laporan. |
| Log Keyword | hourly chart, no record, gap vs nol, hourlyData, 06:00 07:00, WOM2612-007, FINAL INSPECTION, OeeCard |
| Deploy | ✅ LIVE 2026-12-05 ~13:00 IST — `npm run build` (dist baru; tidak perlu restart service) |
### Fix #34 — Tutup pekerjaan tertunda: blokir WS dicabut, audit direct-read, rujukan eksternal
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-05 (IST) |
| File | `.env`, `CHANGELOG_FIXES.md`, `handoffs/board-fg-direct-monitoring.md` (ditutup) |
| Masalah | Handoff direct-read masih `DITUNDA` berisi 4 item: blokir sementara WS `DESKTOP7G4HA`/`INCL-Shopfloor` belum dicabut, cek ulang pasca-migrasi app-fg belum dicatat, 2 test `fg-charts` masih disangka basi, dan rujukan eksternal `#130` memicu peringatan integritas changelog. |
| Fix | (1) `BLOCKED_WORKSTATIONS=` dikosongkan — hulu sudah tidak mengirim WS phantom; `ALLOWED_WORKSTATIONS` tetap membatasi board ke SA/FG. (2) Audit ulang `fg-direct.js` pasca-migrasi app-fg: modul `material-master/flow/projection`, `do-db.js`, dan `stock_fg.db` masih ada serta direktori `handoffs/sqlite-migration.md` sudah hilang (migrasi selesai). (3) Rujukan ke fix app-fg ditulis sebagai "perbaikan nomor 130" agar bukan nomor changelog lokal. (4) dua fixture basi ternyata sudah diperbaiki (`daysAgo()` relatif terhadap hari ini). Handoff ditutup setelah terverifikasi. |
| Verifikasi | `/api/health`: `blockedWorkstations=[]`, allowlist `sa,assembly line,fg,final inspection`; `/api/metrics`: board tetap **2 WS** (SA, FG), `fg online=true`. Upstream `/api/all-workstations` hanya 2 entri, 0 phantom. Audit direct-read: 56 material, 750 bin (395 available / 195 in_transit / 80 on_customer / 80 overdue_30), forecast 21 hari dengan `today=2026-12-05`, `isMock=false`, `error=null`. `npm test`: **158 pass / 0 fail** (tidak ada lagi 2 test basi); `vite build` sukses. Perubahan `.env` efektif ≤1 siklus poll tanpa restart. ✅ LIVE 2026-12-05 ~12:00 IST |
| Pelajaran | Blokir sementara perlu kondisi unblock yang terukur (di sini: hulu sudah bersih) dan ditutup setelah verifikasi, bukan dibiarkan permanen. Rujukan ke nomor fix di project lain sebaiknya ditulis sebagai teks, kalau tidak pemeriksa integritas mengiranya nomor lokal yang hilang. Fixture umur/bin harus relatif terhadap hari ini sejak awal. |
| Log Keyword | BLOCKED_WORKSTATIONS, unblock WS, DESKTOP7G4HA, fg-direct, audit migrasi app-fg, fixture daysAgo, rujukan eksternal, tutup handoff, app-board |
| Deploy | ✅ LIVE 2026-12-05 ~12:00 IST — `.env` efektif otomatis; tidak perlu restart |
### Fix #33 - Kartu Workstation: 2 WO hari ini jelas, target per-WO tidak agregat
| Kolom | Isi |
|---|---|
| Tanggal | 2026-12-05 (IST) |
| File | `server/index.js`, `server/oee-aggregator.test.mjs`, `src/components/OeeCard.jsx` |
| Masalah | Di card FINAL INSPECTION ada 2 WO hari ini, tetapi kartu hanya menampilkan headline WO aktif plus chip kecil `WO (2)` tanpa status, produk, atau jam. WOM2612-008 (07:25–07:26, 0 pcs, 1 menit) tampak seperti tidak terlacak; plan WO aktif juga tertulis 3.100 padahal 1.600. |
| Akar | `workOrder` header dari `/api/all-workstations` memuat plan **agregat** (3.100 = 1.500 + 1.600) sementara `workOrders[]` berisi record per-WO yang valid. `mergeTodaysWorkOrders()` memakai header apa adanya, dan kartu merender daftar WO sebagai satu baris chip tanpa status/waktu, sehingga WO selesai 1 menit dengan 0 pcs tak ada penjelasannya. |
| Fix | Server: `preferWorkOrderDetail()` mengganti field identitas/target/status/waktu header dengan record per-WO yang cocok (counter actual tetap dari header live, progress dihitung ulang). Klien: `WorkOrdersSection` merender **satu baris per WO** — badge RUN/DONE/PAUSE, nomor, model, actual/plan, persen, jam mulai–selesai (+ durasi), dan ringkasan `N running · M selesai`; mode full view menambah Good/NG dan nama produk. |
| Verifikasi | `npm test`: **158 pass / 0 fail** (1 test baru plan per-WO); `vite build` sukses. Setelah `Restart-Service CentralDashboard-Board`, `/api/metrics` FG: header `planQty=1600` (dulu 3100), `status=active`, WO #2 `completed` 0/1500 ended 07:26. Playwright 1920×1080: 0 page error, tampil `Work Orders hari ini (2) · 1 running · 1 selesai`, `RUN WOM2612-007 BKJ-00 471/1.600 29,4% since 07:59`, `DONE WOM2612-008 D52-04 0/1.500 0% 07:25–07:26 · 1m`; screenshot board & full view tanpa overlap. ✅ LIVE 2026-12-05 ~10:10 IST |
| Pelajaran | Header WO hulu bisa berisi angka agregat lintas WO — jangan dipakai sebagai target per-WO. Untuk TV, daftar WO butuh satu baris per WO dengan status dan waktu; chip padat menyembunyikan WO yang selesai cepat dengan output 0. |
| Log Keyword | Work Orders hari ini, WO agregat 3100 vs 1600, WOM2612-007, WOM2612-008, preferWorkOrderDetail, WorkOrdersSection, RUN/DONE, kartu workstation, app-board |
| Deploy | ✅ LIVE 2026-12-05 ~10:10 IST — `npm run build` + `Restart-Service CentralDashboard-Board` |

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
4: 
5: ### Fix #1 — Card workstation OEE nol saat WO selesai (counter harian persist)
6: | Kolom | Isi |
7: |---|---|
8: | Tanggal | 2026-10-14 |
9: | File | `server/index.js` (normalizeData `oee`), `server/oee-aggregator.test.mjs` |
10: | Masalah | Card workstation (FG/FINAL ASSY) kadang menampilkan OEE 0 + PER 0 merah, padahal Actual 1586, bar chart 8 jam, OTR/QR 100 masih ada |
11: | Akar | Hulu (`C:\app-oee\api-routes.cjs:452,497,269`) me-nol-kan `oee/performance` saat `workOrder=null` (tanpa WO tak ada performance), tapi `totalScans`/`hourlyData` tidak reset. Guard snapshot `liveActual === 0` (`server/index.js` lama) tak terpenuhi karena actual dari counter = 1586, jadi snapshot bagus (OEE 100) tak disajikan |
12: | Fix | Lebarkan trigger snapshot: `woChanged && snapHasOee && (liveActual === 0 \|\| (!liveHasOee && sameCounters))`. Counter beda (= WO baru sudah produksi) tetap sajikan live |
13: | Verifikasi | `npm test`: 11/11 pass (9 lama + 2 baru). Simulasi payload live FG (WO null, oee 0, scans 1586) thd snapshot asli → tersaji `{isSnapshot:true, status:Complete, wo:WOM2610-011, oee:100}` |
14: | Pelajaran | `x \|\| 0` di hulu menyamarkan "data tak ada" jadi 0; guard snapshot berasumsi counter ikut reset — salah untuk agregat harian |
15: | Log Keyword | OEE nol, snapshot, WO null, WOM2610-011, app-board |
16: | Deploy | ✅ LIVE 2026-10-14 ~11:43 UTC — service `CentralDashboard-Board` di-restart, FG tersaji `{isSnapshot:true, status:Complete, wo:WOM2610-011, oee:100}` |
