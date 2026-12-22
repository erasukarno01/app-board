import React from 'react';
import { useMetrics } from './hooks/useMetrics';
import { useDowntimeAlarm } from './hooks/useDowntimeAlarm';
import { useSlideshow, SlideProgress } from './hooks/useSlideshow';
import { useThemeState, ThemeContext } from './hooks/useTheme';
import { DeliveryCard } from './components/DeliveryCard';
import { WorkstationCard } from './components/OeeCard';
import { StockCard } from './components/StockCard';
import { CoverageCard } from './components/CoverageCard';
import { CuringPuCard } from './components/CuringPuCard';
import { orderBoardSlots } from './board-order';
import { FgChartsPage } from './components/FgChartsPage';

// TV 2K/4K: render board pada kanvas desain 1920×1080 lalu skala proporsional,
// agar tampilannya identik dengan desktop (bukan campuran px tetap + rem).
// Hanya untuk layar lebar >=2200px; desktop biasa dan mobile tidak berubah.
function useTvScale() {
  const [tv, setTv] = React.useState({ active: false, scale: 1, canvasW: 1920, fill: false });
  React.useEffect(() => {
    const calc = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      // TV besar (>=2200) atau viewport kecil-landscape (<1024, mis. fullscreen TV 960x540):
      // render desain 1080-tinggi lalu skala seragam -> tidak ada margin/distorsi.
      const active = w >= 900 && w > h && (w >= 2200 || w < 1024);
      const scale = active ? h / 1080 : 1;
      setTv({
        active,
        scale,
        canvasW: active ? w / scale : 1920,
        // Sama dengan ambang media query layout fill di index.css.
        fill: w >= 900 && h >= 500,
      });
      document.documentElement.classList.toggle('tv-scaled', active);
    };
    calc();
    window.addEventListener('resize', calc);
    window.addEventListener('orientationchange', calc);
    return () => {
      window.removeEventListener('resize', calc);
      window.removeEventListener('orientationchange', calc);
      document.documentElement.classList.remove('tv-scaled');
    };
  }, []);
  return tv;
}

// Overlay diagnostik TV: buka dengan ?debug=1 lalu baca angka di layar.
function DebugOverlay({ tv }) {
  const [info, setInfo] = React.useState({});
  React.useEffect(() => {
    const read = () => {
      const top = document.querySelector('.board-top');
      const bottom = document.querySelector('.board-bottom');
      const root = document.querySelector('.board-root');
      const rr = root?.getBoundingClientRect();
      setInfo({
        vp: `${window.innerWidth} x ${window.innerHeight}`,
        dpr: window.devicePixelRatio,
        fillMq: window.matchMedia('(min-width: 1024px) and (min-height: 680px)').matches,
        tv: `${tv.active} scale ${tv.scale.toFixed(3)} canvasW ${Math.round(tv.canvasW)} fill ${tv.fill}`,
        root: rr ? `${Math.round(rr.width)} x ${Math.round(rr.height)}` : '-',
        topCols: top ? getComputedStyle(top).gridTemplateColumns : '-',
        bottomCols: bottom ? getComputedStyle(bottom).gridTemplateColumns : '-',
        fullscreen: Boolean(document.fullscreenElement),
      });
    };
    read();
    const id = setInterval(read, 1000);
    return () => clearInterval(id);
  }, [tv]);
  return (
    <pre className="fixed left-1 top-1 z-50 m-0 p-1 rounded bg-black/80 text-amber-300 font-mono" style={{ fontSize: 11, lineHeight: 1.25 }}>
      {Object.entries(info).map(([k, v]) => `${k}: ${v}`).join('\n')}
    </pre>
  );
}

function App() {
  const { metrics, isLoading, isError, error, lastUpdated, refetch } = useMetrics();
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const tv = useTvScale();
  const showDebug = React.useMemo(() => new URLSearchParams(window.location.search).has('debug'), []);

  React.useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      }
    };

    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
      document.body.classList.toggle('tv-mode', !!document.fullscreenElement);
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (err) {
      console.error('Fullscreen error:', err);
    }
  };

  const formatTime = (date) => {
    if (!date) return '--:--';
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d)) return '--:--';
    return d.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' });
  };

  // Workstation dinamis: dukung N workstation, bukan hardcode [0]/[1].
  const oeeSource = metrics?.sources?.oee || null;
  const workstations = oeeSource?.data?.workstations || [];
  const { alarming, alarmingWs, muted, toggleMute } = useDowntimeAlarm(workstations);

  // Judul tab ikut alarm agar downtime terlihat walau tab tidak fokus.
  React.useEffect(() => {
    document.title = alarming ? '⛔ DOWNTIME - Central Dashboard' : 'Central Dashboard';
    return () => { document.title = 'Central Dashboard'; };
  }, [alarming]);
  // Posisi card dikunci: ASSEMBLY LINE → CURING PU → FINAL INSPECTION.
  const boardSlots = React.useMemo(() => orderBoardSlots(workstations), [workstations]);
  const totalGridItems = Math.max(1, boardSlots.length);
  // Browser TV tidak mendukung repeat(var(--ws-cols), ...): saat layout fill,
  // pasang kolom langsung via inline style.
  const wsGridStyle = tv.fill
    ? { gridTemplateColumns: `repeat(${totalGridItems}, minmax(0, 1fr))` }
    : { '--ws-cols': totalGridItems };

  // Multi-halaman: 0 = dashboard existing (isi tak diubah), 1 = chart app-fg.
  // Interval auto-slide dari server (.env BOARD_SLIDE_SECONDS), default 10s.
  // Pause + durasi bisa diatur di header dan tersimpan di localStorage.
  const slideSeconds = metrics?.meta?.slide?.seconds ?? 30;
  const { index: page, go: goPage, next: pageNext, prev: pagePrev, paused: slidePaused, setPaused: setSlidePaused, seconds: slideDur, setSeconds: setSlideDur, autoSlide } = useSlideshow(2, slideSeconds);
  // Tema dark/light (tersimpan di localStorage, disebar via context).
  const { theme, toggle: toggleTheme } = useThemeState();
  const slideOptions = [5, 10, 15, 20, 30, 60];
  const pages = [
    { id: 'board', label: 'Board', sub: 'OEE + Stock', icon: 'M4 5a1 1 0 011-1h5v5H4V5zm10-1h5a1 1 0 011 1v3h-6V4zM4 10h6v10H5a1 1 0 01-1-1v-9zm8 0h7v9a1 1 0 01-1 1h-6V10z' },
    { id: 'fg-monitor', label: 'Material Monitor', sub: 'app-fg', icon: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4' },
  ];

  // Navigasi halaman: ←/→. Navigasi manual melewati satu siklus
  // auto-slide supaya user sempat membaca tanpa merusak sinkron bar.
  React.useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight') pageNext();
      if (e.key === 'ArrowLeft') pagePrev();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [pageNext, pagePrev]);

  return (
    <ThemeContext.Provider value={theme}>
    <div
      className="board-root bg-primary"
      style={tv.active ? {
        position: 'fixed',
        inset: 'auto',
        left: 0,
        top: 0,
        width: `${tv.canvasW}px`,
        height: '1080px',
        transform: `scale(${tv.scale})`,
        transformOrigin: 'top left',
      } : undefined}
    >
      {showDebug && <DebugOverlay tv={tv} />}
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-2 sm:px-3 py-1 bg-secondary/50 border-b border-white/5 shrink-0 min-w-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <img src="/logo.png" alt="Logo" className="h-6 sm:h-7 w-auto shrink-0" />
          <h1 className="text-sm sm:text-base md:text-lg font-bold text-white truncate">Central Dashboard</h1>
          <div className="hidden sm:flex items-center gap-1.5 text-[10px] shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-accent-green animate-pulse" />
            <span className="text-accent-green font-medium">LIVE</span>
          </div>
        </div>

        <div className="order-2 sm:order-3 flex items-center gap-1.5 sm:gap-2 md:gap-3 shrink-0">
          <div className="text-right leading-tight">
            <p className="hidden sm:block text-[9px] text-gray-400">Updated</p>
            <p className="text-[10px] sm:text-xs tabular-nums text-white">{formatTime(lastUpdated)}</p>
            {oeeSource && !oeeSource.online && (
              <p className="text-[9px] text-red-400" title={oeeSource.error || 'OEE offline'}>
                OEE {oeeSource.isMock ? 'mock' : 'offline'}
              </p>
            )}
          </div>
          <button onClick={toggleTheme} className="p-1 sm:p-1.5 rounded bg-tertiary hover:bg-white/10" title={theme === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'}>
            {theme === 'dark' ? (
              <svg className="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" />
              </svg>
            ) : (
              <svg className="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0012 21.75a9.753 9.753 0 009.752-6.748z" />
              </svg>
            )}
          </button>
          <button onClick={toggleMute} className={`p-1 sm:p-1.5 rounded hover:bg-white/10 relative ${alarming && !muted ? 'bg-red-500/20 animate-pulse' : 'bg-tertiary'}`} title={muted ? 'Downtime alarm: OFF (click to enable)' : `Downtime alarm: ON${alarming ? ` — downtime: ${alarmingWs.map((w) => w.workstationName || w.workstationId).join(', ')}` : ''} (click to mute)`}>
            <span className="text-sm">{muted ? '🔕' : '🔔'}</span>
            {alarming && !muted && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-red-500 animate-ping" />}
          </button>
          <button onClick={toggleFullscreen} className="p-1 sm:p-1.5 rounded bg-tertiary hover:bg-white/10" title="Fullscreen (F)">
            <svg className="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
            </svg>
          </button>
        </div>

        <div className="order-3 sm:order-2 flex basis-full sm:basis-auto items-center gap-2 min-w-0">
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-black/25 border border-white/5 min-w-0" role="tablist">
          {pages.map((p, i) => (
            <button
              key={p.id}
              role="tab"
              aria-selected={page === i}
              onClick={() => goPage(i)}
              title={p.sub}
              className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-medium whitespace-nowrap transition-colors ${
                page === i
                  ? 'bg-accent-green/15 text-accent-green shadow-[0_0_16px_rgba(34,197,94,.15)]'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
              }`}
            >
              <svg className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={p.icon} />
              </svg>
              {p.label}
              <span className="text-[9px] tabular-nums text-gray-400">{String(i + 1).padStart(2, '0')}</span>
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
          <span className={`text-[10px] font-medium whitespace-nowrap ${slidePaused ? 'text-accent-yellow' : 'text-gray-400'}`}>
            {slidePaused ? 'DIJEDA' : 'AUTO SLIDE'}
          </span>
          <button
            onClick={() => setSlidePaused(!slidePaused)}
            className={`p-1 rounded text-[11px] leading-none border ${slidePaused ? 'bg-accent-yellow/20 text-accent-yellow border-accent-yellow/40' : 'bg-white/5 text-gray-400 border-white/10 hover:bg-white/10'}`}
            title={slidePaused ? 'Lanjutkan auto-slide' : 'Jeda auto-slide'}
          >
            {slidePaused ? '▶' : '⏸'}
          </button>
          <select
            value={slideDur}
            onChange={(e) => setSlideDur(Number(e.target.value))}
            className="bg-tertiary rounded text-[10px] px-1 py-0.5 border border-white/10 text-gray-300 focus:outline-none focus:border-accent-green/40"
            title="Durasi tiap halaman (detik)"
          >
            {slideOptions.map((s) => (
              <option key={s} value={s}>{s}s</option>
            ))}
          </select>
        </div>
        </div>
      </header>

      <SlideProgress key={page} seconds={slideDur} active={autoSlide} />

      {/* Cards - native full-viewport: desktop/tablet-landscape mengisi penuh tanpa scroll;
          mobile/tablet-portrait stack dan scroll di dalam main. */}
      <main className="board-main">
        {page === 0 ? (
        <div className="board-page">
          {/* Top: OEE + N workstation + curing, grid dinamis */}
          <div className="board-top" style={wsGridStyle}>
            {boardSlots.map((slot) => (
              slot.type === 'curing' ? (
                <CuringPuCard key={slot.key} rackSource={metrics?.sources?.rack} loading={isLoading} />
              ) : (
                <WorkstationCard
                  key={slot.key}
                  data={slot.ws}
                  loading={isLoading}
                  isError={!slot.ws && isError}
                  error={error}
                  onRetry={refetch}
                  label={slot.name}
                  meta={metrics?.meta}
                />
              )
            ))}
          </div>

          {/* Bottom: Stock + Delivery + Coverage */}
          <div className="board-bottom">
            <StockCard data={metrics?.sources?.stock} loading={isLoading} deliveryData={metrics?.sources?.delivery} meta={metrics?.meta} />
            <DeliveryCard data={metrics?.sources?.delivery} loading={isLoading} stockData={metrics?.sources?.stock} />
            <CoverageCard stockData={metrics?.sources?.stock} deliveryData={metrics?.sources?.delivery} loading={isLoading} meta={metrics?.meta} />
          </div>
        </div>
        ) : (
          <FgChartsPage data={metrics?.sources?.fg} loading={isLoading} updatedAt={metrics?.timestamp ? formatTime(metrics.timestamp) : ''} />
        )}
      </main>

      {/* Footer */}
      <footer className="flex items-center justify-between gap-2 px-2 sm:px-3 py-1 bg-secondary/30 border-t border-white/5 text-[9px] text-gray-400 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="whitespace-nowrap">Refresh 10s</span>
          <span className="hidden sm:inline">•</span>
          <span className="hidden md:inline truncate">World Class OEE≥85 A≥90 P≥95 Q≥99.9</span>
          <span className="hidden sm:inline">•</span>
          <span className="hidden sm:inline whitespace-nowrap"><kbd className="px-1 py-0.5 bg-tertiary rounded text-[8px]">F</kbd> Fullscreen</span>
        </div>
        <span>v1.0</span>
      </footer>
    </div>
    </ThemeContext.Provider>
  );
}

export default App;
