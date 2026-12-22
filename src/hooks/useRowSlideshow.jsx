import React from 'react';
import { useMediaQuery } from './useMediaQuery';

// Slide show baris tabel di dalam kartu: membagi semua baris menjadi beberapa
// halaman dan bergilir otomatis. Baris kosong/nilai 0 sengaja diletakkan di
// halaman setelah baris bermakna, sehingga tampilan awal tetap bersih.
// - total: jumlah seluruh baris yang akan digilir
// - pageSize: jumlah baris per slide
// - intervalMs: durasi tiap slide (default 5 detik)
export function useRowSlideshow(total = 0, pageSize = 3, intervalMs = 5000) {
  const pages = Math.max(1, Math.ceil((Number(total) || 0) / Math.max(1, pageSize)));
  const [page, setPage] = React.useState(0);
  const [paused, setPaused] = React.useState(false);

  React.useEffect(() => {
    setPage(0);
  }, [total, pageSize]);

  React.useEffect(() => {
    if (pages <= 1 || paused) return undefined;
    const id = setInterval(() => setPage((p) => (p + 1) % pages), intervalMs);
    return () => clearInterval(id);
  }, [pages, paused, intervalMs]);

  const active = Math.min(page, pages - 1);
  return {
    page: active,
    pages,
    start: active * pageSize,
    setPage,
    paused,
    setPaused,
    pauseProps: {
      onMouseEnter: () => setPaused(true),
      onMouseLeave: () => setPaused(false),
    },
  };
}

// Ukuran baris per slide standar untuk 3 kartu board (Stock, Delivery, Coverage):
// 4 baris di layar besar, 3 baris di layar pendek agar chart + matriks nilai muat.
export function useBoardRowSlideshow(total = 0, intervalMs = 5000) {
  const compact = useMediaQuery('(min-width: 1024px) and (max-height: 820px)');
  const rowsPerSlide = compact ? 3 : 4;
  const slide = useRowSlideshow(total, rowsPerSlide, intervalMs);
  return { ...slide, rowsPerSlide };
}

// Indikator slide kecil + klik untuk pindah halaman.
export function SlideDots({ slide }) {
  if (slide.pages <= 1) return null;
  return (
    <span className="flex items-center gap-1 shrink-0" title="Rows rotate automatically · paused while hovering the table">
      {Array.from({ length: slide.pages }, (_, i) => (
        <button
          key={i}
          type="button"
          onClick={() => slide.setPage(i)}
          title={`Slide ${i + 1}/${slide.pages}`}
          className={`w-1.5 h-1.5 rounded-full transition-colors ${
            i === slide.page ? 'bg-accent-green' : 'bg-gray-500/50 hover:bg-gray-400'
          }`}
        />
      ))}
      <span className="text-[9px] text-gray-400">{slide.page + 1}/{slide.pages}</span>
    </span>
  );
}
