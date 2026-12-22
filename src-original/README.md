# Central Dashboard (app-board)

TV/board dashboard gabungan untuk **OEE + Delivery + Stock + Coverage**.
Live di **https://board.chaolong-india.com** (bukan `cgaolong` — ejaan `ch`).

## Arsitektur

```
C:\app-do (Delivery, :43119) ──┐ SQLite direct
C:\app-oee (OEE, :3333) ───────┼──▶ C:\app-board\server\index.js (:3092, poll 10s) ──▶ /api/metrics, /api/health + serve dist/
C:\app-fg (Stock, :3007) ──────┤ SQLite direct (fallback API + auto-login) + API chart (Bearer, halaman 2)
C:\app-stock (Rack PU, :3207) ─┘ SQLite direct rack_slots/rack_settings → CURING PU
```

- Frontend: React + Vite (`src/`), kanvas desain 1920×1080 auto-scale (`useAutoScale`), mode TV + fullscreen (`F`).
- Backend agregator: Express (`server/index.js`), poll 5 sumber tiap 10 detik (delivery/oee/stock/rack/fg), cache di memori + snapshot OEE (`server/oee-snapshot.json`).
- Satu port untuk UI + API saat go-live (`:3092`).

## Multi-halaman (auto-slide)

Board punya 2 halaman yang berputar otomatis (`useSlideshow`, panel tab di bawah header + progress bar tipis):

| Halaman | Isi |
|---|---|
| 1 — **Board** | Dashboard existing: Workstation × N + CURING PU (atas), Stock + Delivery + Coverage (bawah). **Tidak diubah.** |
| 2 — **Chart FG** | Material Monitor app-fg (`sources.fg`): 4 chart kebutuhan harian per material (batang Sales Qty hijau/oranye + garis *Current Stock* + *Akumulasi Sales*), kartu **Bin Flow & Forecast** (21 hari: 10 aktual OUT/IN + 10 dari Open SO, garis *Available now* + *Accumulated need*), strip ringkasan bin (TOTAL / AVAILABLE / IN TRANSIT <7D / ON CUSTOMER 8–30D / OVER 30 DAYS), dan tabel **Material Projection** (Need / Stock / Covered / Shortfall / Coverage / Status) |

- Interval `BOARD_SLIDE_SECONDS` (default **10s**, `0` = matikan auto-slide). Klik tab/`←` `→` = pindah halaman + auto-slide menjeda 30 detik.
- **Kontrol di header**: tombol `⏸`/`▶` (jeda/lanjut auto-slide) + select durasi `5/10/15/20/30/60` detik. Keduanya tersimpan di `localStorage` TV (`cd-slide-paused`, `cd-slide-seconds`) sehingga tetap ingat setelah TV di-refresh; hapus keduanya (atau `localStorage.clear()`) untuk kembali ke default server.
- Sumber chart pakai API app-fg (`FG_BASE_URL`, default `http://localhost:3007`) dengan login `STOCK_USER/STOCK_PASS` — angka apa adanya; app-fg offline → chart kosong + `Offline` jujur (bukan angka fiktif).
- Saat dijeda, progress bar disembunyikan; saat dilanjutkan animasi mengulang dari 0% (kartu tidak melompat lebih awal).

## Kartu UI (`src/App.jsx`)

| Kartu | Sumber | Keterangan |
|---|---|---|
| Workstation (dinamis N) + CURING PU | `sources.oee` + `sources.rack` | WS: Actual = Good + NG (`workstationActualQty`), target `1500` (`DAILY_TARGET_*`), hourly vs target + table di bawah, alarm downtime (`useDowntimeAlarm`). CURING PU: 60 slot `6×2×5 FR/RR` live dari `C:\app-stock\stock_fg.db`, 3-kolom per slot (tray 2-digit, WO 3-digit, model, elapsed, donut %), stats Empty/Process/Ready/Capacity + Nos, gutter `R1·FR` |
| Stock | `sources.stock.data` | `stockOverview`, `recentIn/Out`, `weekInPcs/OutPcs`, Status kolom = cover status (hijau≥5/kuning≥3/merah) + badge `Low` kecil, cover `x/y days` |
| Delivery | `sources.delivery.data` | `totalOrders`, `scheduleChart` (-3d → all future, 27 tgl), `byCustomer`, `scheduleDetail` (hari ini), `modelDaily` (-3d→all), chart vertical 8px + tabel nilai di atas/di bawah |
| Coverage | stock + delivery | `calcCoverage(stockPcs, upcomingDemand)` all future dates, `statusOf` tunable `COVER_DAYS_OK/WARN`, chart deplesi: bar Need di bawah, cum di atas, stock di atas garis, tick `dd Mmm` -90° |
| **Material Monitor** (halaman 2) | `sources.fg.data` | `FgChartsPage.jsx` — dari `normalizeFgMaterialMonitor()`: `materials[]` (need/stock/covered/shortfall/coverage + `daily[]` berisi kumulatif & status covered per tanggal), `materialSummary` (pending SO, min coverage), `bins` (bucket total/available/in_transit/on_customer/overdue_30), `binDaily` (21 hari + `available`, `short`, `cumNeed`) |

`StatusBadge`: hijau `Online`, merah `Offline`. Data mock ditandai `isMock:true, online:false` agar UI jujur (merah).

## Konfigurasi (.env)

| Var | Default | Keterangan |
|---|---|---|
| `DAILY_TARGET_DEFAULT` / `DAILY_TARGET_<MODEL>` | 1635 | Target harian pcs, MODEL persis seperti di OEE (`D52-03`). **Live otomatis max 10 detik setelah edit `.env`** (di-reload tiap siklus poll); paksa via `POST /api/reload-env` |
| `SHIFT_START/END/BREAKS` | `08:00/17:00/...` | Masuk `meta.shift`, dipakai perhitungan OEE |
| `COVER_DAYS_OK/WARN` | `5/3` | Masuk `meta.coverage`, dipakai `Stock`/`Coverage` status `Cover x days` |
| `BOARD_SLIDE_SECONDS` | `10` | Interval auto-slide antar halaman board (detik). `0` = matikan (navigasi manual tab/`←` `→`) |
| `DELIVERY_DB_PATH` | `C:\app-do\data\production.db` | WAJIB — API Delivery butuh JWT (401), jadi dibaca langsung via SQLite |
| `STOCK_DB_PATH` | `C:\app-fg\stock_fg.db` | Direct SQLite; fallback API `:3007` + auto-login |
| `RACK_DB_PATH` | `C:\app-stock\stock_fg.db` | Direct SQLite rack PU untuk `CURING PU` |
| `FG_BASE_URL` | `http://localhost:3007` | Base URL API chart app-fg (halaman 2 board) |
| `STOCK_USER/PASS` | `admin/admin123` | Digunakan juga oleh source `fg` (halaman chart app-fg) |

Salin dari `.env.example`. Path lama `C:\Delivery_System` / `C:\Stock-FG` **sudah tidak ada** — jangan dipakai.

## Menjalankan

```powershell
npm install
npm run server   # agregator :3092
npm run dev      # vite :3017, proxy /api -> :3092
npm run build    # hasil ke dist/

(Showing lines 1-50 of 75. Use offset=51 to continue.)