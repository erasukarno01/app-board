import React from 'react';

// Auto-slide halaman board (TV): pindah page tiap `seconds` detik.
// Kontrol user (pause + durasi) disimpan di localStorage agar tetap ingat
// setelah refresh TV di-restart. Klik tab/keyboard melewati tepat SATU
// siklus (bukan jeda fix) supaya progress bar & interval tetap segaris.
const PAUSE_KEY = 'cd-slide-paused';
const SECONDS_KEY = 'cd-slide-seconds';

const readBool = (key) => {
  try { return localStorage.getItem(key) === '1'; } catch { return false; }
};
const readNum = (key) => {
  try {
    const v = parseFloat(localStorage.getItem(key));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch { return null; }
};
const write = (key, v) => {
  try { localStorage.setItem(key, v); } catch { /* mode privat: abaikan */ }
};

export function useSlideshow(count, defaultSeconds) {
  const [index, setIndex] = React.useState(0);
  const [paused, setPausedState] = React.useState(() => readBool(PAUSE_KEY));
  const [seconds, setSecondsState] = React.useState(() => readNum(SECONDS_KEY) ?? defaultSeconds);
  // pause sementara setelah navigasi manual (detik-epoch).
  const [pausedUntil, setPausedUntil] = React.useState(0);

  // Jepit bila jumlah halaman berubah.
  React.useEffect(() => {
    setIndex((i) => Math.min(Math.max(i, 0), Math.max(count - 1, 0)));
  }, [count]);

  // Bila user belum pernah memilih durasi, ikuti default dari server (.env).
  React.useEffect(() => {
    if (readNum(SECONDS_KEY) === null && Number.isFinite(defaultSeconds) && defaultSeconds > 0) {
      setSecondsState(defaultSeconds);
    }
  }, [defaultSeconds]);

  const autoSlide = !paused && seconds > 0 && count > 1;

  React.useEffect(() => {
    if (!autoSlide) return undefined;
    const id = setInterval(() => {
      if (Date.now() < pausedUntil) return;
      setIndex((i) => (i + 1) % count);
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [autoSlide, count, seconds, pausedUntil]);

  const setPaused = React.useCallback((v) => {
    setPausedState(!!v);
    write(PAUSE_KEY, v ? '1' : '0');
    setPausedUntil(0);
  }, []);

  // 1–3600 detik (mis. 5–60 dari selector). Reset jeda manual agar langsung jalan.
  const setSeconds = React.useCallback((s) => {
    const n = Math.min(Math.max(Number(s) || 0, 1), 3600);
    setSecondsState(n);
    write(SECONDS_KEY, String(n));
    setPausedUntil(0);
  }, []);

  const go = React.useCallback(
    (i) => {
      setIndex(((i % count) + count) % count);
      // Lewati tepat satu siklus: interval di-restart di render ini juga,
      // jadi flip berikutnya jatuh pas bar selesai (tidak lagi nunggu 30s).
      setPausedUntil(Date.now() + seconds * 1000);
    },
    [count, seconds]
  );

  return {
    index,
    go,
    next: React.useCallback(() => go(index + 1), [go, index]),
    prev: React.useCallback(() => go(index - 1), [go, index]),
    paused,
    setPaused,
    seconds,
    setSeconds,
    autoSlide,
  };
}

// Progress bar animasi: lebar 0% → 100% selama `seconds` detik.
// key internal pada bar memicu restart animasi saat pause dilanjutkan
// atau durasi diubah — tanpa timer/state tambahan.
export function SlideProgress({ seconds, active }) {
  if (!active || !(seconds > 0)) return null;
  return (
    <div className="h-0.5 w-full bg-white/5 shrink-0 overflow-hidden">
      <div
        key={`${seconds}-${active}`}
        className="h-full bg-accent-green/70"
        style={{ animation: `slide-fill ${seconds}s linear forwards` }}
      />
    </div>
  );
}
