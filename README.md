# Central Dashboard (app-board)

TV/board dashboard gabungan untuk **OEE + Delivery + Stock + Coverage + Material Monitor**.
Live di **https://board.chaolong-india.com** (bukan `cgaolong` — ejaan `ch`).

## Arsitektur

```
C:\app-do (Sales/Delivery) ──┐ PostgreSQL do_* di incl_db
C:\app-oee (OEE, :3333) ─────┼──▶ C:\app-incl (:3007, aggregator /api/board/metrics)
                             │        │
C:\app-fg (Stock, :3007) ────┤        ▼
C:\keeping (Curing PU, DB) ──┘   C:\app-board\server\index.js (:3092, poll 10s) → /api/metrics, /api/reports + serve dist/
```

Delivery **hanya** dari app-incl (data sales sudah dimigrasi ke PostgreSQL `do_*`); tidak ada fallback ke `C:\app-do\data\production.db`.

- Frontend: React + Vite (`src/`), kanvas TV 1920×1080 auto-scale, mode fullscreen (`F`).
- Backend: Express (`server/index.js`) di port **3092**; service Windows **`CentralDashboard-Board`** (NSSM).
- Board mem-prefer aggregator app-incl; bila app-incl mati, agregator lokal dipakai sebagai fallback.
- Sumber data yang dibaca langsung dari board: Stock (`C:\app-fg`) dan **CURING PU dari project Keeping (`C:\keeping\stock_fg.db`)**. Delivery hanya lewat app-incl.

## Jadwal shift & hari produksi

- **2 shift**: 1st Shift **06:00–14:00**, 2nd Shift **14:00–22:00** (`SHIFTS` di `.env`).
- Istirahat resmi: 1st tea 08:00–08:15, lunch 12:00–12:30; 2nd tea 16:00–16:15, lunch 20:00–20:30 → **net 435 menit/shift** (`SHIFT_BREAKS`).
- **Cutoff harian 05:59**: hari produksi berjalan 06:00 → 05:59 besoknya. Semua pengelompokan “hari ini” (merge sync, riwayat downtime, guard hourly) memakai batas ini.
- OEE per shift bisa dibandingkan di `/reports` (kartu **Shift comparison** + detail per hari per shift).

## Halaman & kartu

Board punya 2 halaman berputar otomatis (`BOARD_SLIDE_SECONDS`, default 10 detik):

| Halaman | Isi |
|---|---|
| 1 — **Board** | Kartu workstation dinamis (slot tetap ASSEMBLY LINE → CURING PU → FINAL INSPECTION) + Stock + Delivery + Coverage |
| 2 — **Material Monitor** | 4 chart material harian, Bin Flow & Forecast, strip ringkasan bin, tabel Material Projection |

| Kartu | Sumber | Keterangan |
|---|---|---|
| Workstation | `sources.oee` | Headline actual/target shift berjalan, OEE donut, OTR/PER/QR, hourly seluruh hari 06–21 dengan garis partisi shift, daftar WO hari ini, downtime, NG. Badge status WO (RUNNING / WO COMPLETED / PAUSED) dan badge data basi. |
| CURING PU | `sources.rack` | Langsung dari Keeping: layer × baris jig × kolom, tray/jig, WO, model, elapsed, donut % terhadap `standard_hours`, stats Empty/Process/Ready/Capacity/Nos |
| Stock | `sources.stock.data` | `stockOverview`, in/out hari ini & mingguan, cover status per model, chart flow 7 hari |
| Delivery | `sources.delivery.data` | Total/pending/completed SO, tabel delivery hari ini, chart schedule per model |
| Coverage | stock + delivery | Cover per model vs akumulasi demand, chart deplesi (stacked per model / per model), tabel nilai |
| Material Monitor | `sources.fg.data` | Dari app-fg: material monitor + bin forecast + projection |

### Kejujuran data (jangan dihapus)
- Hourly dari shopfloor divalidasi terhadap counter WO hari itu (`hourlyStale`); bila tidak masuk akal, hourly dibuang dan actual memakai counter WO (ditandai di chart).
- DT dari client dibatasi ke durasi window shift (`computeEffectiveUnplannedDtMin`).
- Record shift yang capture-nya berhenti sebelum shift selesai ditandai `partial` di Reports.
- Data mock selalu `isMock:true, online:false` (badge merah), bukan angka fiktif.

## Laporan harian (/reports)

- Capture otomatis tiap poll ke `data/reports.db` (SQLite), satu record per `production_date + shift_id + workstation`, final saat shift berakhir + grace 10 menit.
- Draft memakai OEE berbasis target sejauh shift berjalan; final dihitung ulang dengan target penuh.
- Export Excel (.xlsx) dan PowerPoint (.pptx) hanya untuk record final.
- OEE per-WO juga disimpan (`work_orders_json`) untuk tab Work Orders.

## Konfigurasi (.env)

| Var | Default | Keterangan |
|---|---|---|
| `DAILY_TARGET_DEFAULT` / `DAILY_TARGET_<MODEL>` | 1450 | Target harian pcs (fallback). Target shift = kapasitas penuh window: net menit × 60 / ideal cycle (435 × 60 / 16,5 = 1.581). Reload otomatis ≤10 detik. |
| `SHIFTS` | `06:00-14:00,14:00-22:00` | Daftar window shift (id 1,2,…). |
| `SHIFT_BREAKS` | 4 break resmi | Break global; tiap window hanya memakai break di dalamnya. |
| `SHIFT_NET_MINUTES` | (kosong) | Opsional memaksa net per window (sekarang diturunkan dari break = 435). |
| `SHIFT_START/END/BREAKS` | `08:00/17:00/…` | Mode satu shift legacy dipakai bila `SHIFTS` kosong. |
| `COVER_DAYS_OK/WARN` | `5/3` | Ambang status coverage. |
| `BOARD_SLIDE_SECONDS` | `10` | Interval auto-slide; `0` = matikan. |
| `STOCK_DB_PATH` | `C:\app-fg\stock_fg.db` | Direct SQLite + API fallback. |
| `RACK_DB_PATH` | `C:\keeping\stock_fg.db` | Direct SQLite rack PJ drying (Keeping). |
| `FG_BASE_URL` | `http://localhost:3007` | API material monitor (halaman 2). |
| `STOCK_USER/PASS` | - | Login sumber FG. |

Salin dari `.env.example`. Path lama `C:\Delivery_System` / `C:\Stock-FG` / `C:\app-stock` untuk rack **sudah tidak dipakai**.

## Menjalankan

```powershell
node server/index.js                       # agregator :3092
node node_modules/vite/bin/vite.js          # dev server
node node_modules/vite/bin/vite.js build    # build ke dist/
```

> Di mesin ini `npm` tidak ada di PATH (instalasi Node.js hanya berisi `node.exe`); jalankan binary via `node node_modules\...` atau `pnpm`.
> Service produksi: `Restart-Service CentralDashboard-Board` (frontend statis cukup hard-refresh TV).

## Dokumen terkait

- `CHANGELOG_FIXES.md` — riwayat perbaikan terverifikasi (Fix #1 … terbaru).
- `handoffs/` — pekerjaan tertunda lintas sesi (mis. kualitas data OEE dari lantai).
- `src-original/` — bahan recovery; jangan diubah.
