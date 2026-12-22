---
name: always-verify-playwright-before-done
description: WAJIB verifikasi visual dengan Playwright (chromium headless) sebelum menyatakan pekerjaan selesai
metadata:
  type: feedback
---

User meminta: **selalu** lakukan verifikasi/check dengan Playwright chromium (headless) sebelum menyatakan "selesai" — jangan hanya mengandalkan `npm test` atau pemeriksaan API.

**Why:** Test unit + respons API membuktikan data benar, tapi tidak membuktikan UI benar-benar tampil (layout, chart yang gagal render, elemen tertutup, error runtime React). Playwright langsung membuka halaman (:3092), memotret halaman, memeriksa error console/pageerror, dan menguji interaksi (klik navigasi, pause, ganti durasi).

**How to apply:** Di project `C:\app-board` sudah tersedia script verifikasi — jalankan keduanya seblem lapor selesai:
- `node check-board-pages.mjs` — halaman 1 (existing) + halaman 2 (Material Monitor): cek judul, 22 chart surface recharts, statistik bin, dan **0 error console**
- `node check-slide-controls.mjs` — kontrol auto-slide sidebar: ganti durasi, pause, progress bar, persist setelah reload, resume (8 pemeriksaan)

Ambil screenshot (`C:\Users\Dell\AppData\Local\Temp\opencode\board-page1.png`, `board-page2.png`, atau clip elemen) dan **lihat gambarnya** sebelum bilang selesai. Kalau ada perubahan UI baru, tambahkan ekspektasi baru ke script cek ini dulu, baru laporkan selesai.
