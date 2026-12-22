import React from 'react';
import { useMetrics } from './hooks/useMetrics';
import { useDowntimeAlarm } from './hooks/useDowntimeAlarm';
import { useAutoScale, DESIGN_W, DESIGN_H } from './hooks/useAutoScale';
import { useSlideshow, SlideProgress } from './hooks/useSlideshow';
import { useThemeState, ThemeContext } from './hooks/useTheme';
import { DeliveryCard } from './components/DeliveryCard';
import { WorkstationCard } from './components/OeeCard';
import { StockCard } from './components/StockCard';
import { CoverageCard } from './components/CoverageCard';
import { CuringPuCard } from './components/CuringPuCard';
import { orderBoardSlots } from './board-order';
import { FgChartsPage } from './components/FgChartsPage';

function App() {
  const { metrics, isLoading, isError, error, lastUpdated, refetch } = useMetrics();
  // Mode penuhan layar dari server (.env BOARD_FIT_MODE): fit = proporsional,
  // fill = regang penuh tanpa gap (untuk layar non-16:9).
  const fitMode = metrics?.meta?.fit?.mode || 'fit';
  const { scaleX, scaleY, desktop } = useAutoScale(DESIGN_W, DESIGN_H, fitMode);
  const [isFullscreen, setIsFullscreen] = React.useState(false);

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
  const totalGridItems = boardSlots.length;
  const wsGridStyle = totalGridItems > 0
    ? { gridTemplateColumns: `repeat(${totalGridItems}, minmax(0, 1fr))` }
    : undefined;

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

  // Desktop: kanvas desain tetap 1920x1080 di-scale pas viewport (identik semua layar).
  // Mobile: layout normal 1x6 stack.
  const canvasStyle = desktop
    ? { width: DESIGN_W, height: DESIGN_H, transform: `scale(${scaleX}, ${scaleY})`, transformOrigin: 'center center', flexShrink: 0 }
    : { width: '100%', height: '100%' };

  return (
    <div className="fixed inset-0 bg-primary overflow-hidden flex items-center justify-center">
    <ThemeContext.Provider value={theme}>
    <div style={canvasStyle} className="flex flex-col overflow-hidden shrink-0">
      {/* Header */}
      <header className="flex items-center justify-between px-3 py-1.5 bg-secondary/50 border-b border-white/5 shrink-0">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="Logo" className="h-7 sm:h-8 w-auto" />
          <h1 className="text-base sm:text-lg font-bold text-white">Central Dashboard</h1>
          <div className="hidden sm:flex items-center gap-1.5 text-[10px]">
            <span className="w-1.5 h-1.5 rounded-full bg-accent-green animate-pulse" />
            <span className="text-accent-green font-medium">LIVE</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-[9px] text-gray-400">Updated</p>
            <p className="text-xs font-mono text-white">{formatTime(lastUpdated)}</p>
            {oeeSource && !oeeSource.online && (
              <p className="text-[9px] text-red-400" title={oeeSource.error || 'OEE offline'}>
                OEE {oeeSource.isMock ? 'mock' : 'offline'}
              </p>
            )}
          </div>
          <button onClick={toggleTheme} className="p-1.5 rounded bg-tertiary hover:bg-white/10" title={theme === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'}>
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
          <button onClick={toggleMute} className={`p-1.5 rounded hover:bg-white/10 relative ${alarming && !muted ? 'bg-red-500/20 animate-pulse' : 'bg-tertiary'}`} title={muted ? 'Downtime alarm: OFF (click to enable)' : `Downtime alarm: ON${alarming ? ` — downtime: ${alarmingWs.map((w) => w.workstationName || w.workstationId).join(', ')}` : ''} (click to mute)`}>
            <span className="text-sm">{muted ? '🔕' : '🔔'}</span>
            {alarming && !muted && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-red-500 animate-ping" />}
          </button>
          <button onClick={toggleFullscreen} className="p-1.5 rounded bg-tertiary hover:bg-white/10" title="Fullscreen (F)">
            <svg className="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
            </svg>
          </button>
        </div>
      </header>

      {/* Panel tab halaman + kontrol auto-slide */}
      <div className="flex items-center gap-2 px-3 py-1 bg-secondary/30 border-b border-white/5 shrink-0">
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-black/25 border border-white/5" role="tablist">
          {pages.map((p, i) => (
            <button
              key={p.id}
              role="tab"
              aria-selected={page === i}
              onClick={() => goPage(i)}
              title={p.sub}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                page === i
                  ? 'bg-accent-green/15 text-accent-green shadow-[0_0_16px_rgba(34,197,94,.15)]'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
              }`}
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={p.icon} />
              </svg>
              {p.label}
              <span className="text-[9px] font-mono text-gray-400">{String(i + 1).padStart(2, '0')}</span>
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          <span className={`text-[10px] font-medium ${slidePaused ? 'text-accent-yellow' : 'text-gray-400'}`}>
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

      <SlideProgress key={page} seconds={slideDur} active={autoSlide} />

      {/* Cards - desktop: pas viewport, tanpa scroll halaman, semua fleksibel */}
      <main className="flex-1 p-1.5 sm:p-2 overflow-y-auto md:overflow-hidden min-h-0">
        {page === 0 ? (
        <div className="min-h-full md:h-full flex flex-col gap-1.5 sm:gap-2">
          {/* Top: OEE - summary + N workstation, grid dinamis */}
          <div className="flex-none md:flex-1 md:min-h-0 flex flex-col md:grid gap-1.5 sm:gap-2" style={wsGridStyle}>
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

          {/* Bottom: Stock + Delivery + Coverage - 3 kolom kecuali mobile */}
          <div className="flex-1 md:flex-1 grid grid-cols-1 md:grid-cols-3 gap-1.5 sm:gap-2 min-h-0 md:min-h-0">
            <StockCard data={metrics?.sources?.stock} loading={isLoading} deliveryData={metrics?.sources?.delivery} meta={metrics?.meta} />
            <DeliveryCard data={metrics?.sources?.delivery} loading={isLoading} />
            <CoverageCard stockData={metrics?.sources?.stock} deliveryData={metrics?.sources?.delivery} loading={isLoading} meta={metrics?.meta} />
          </div>
        </div>
        ) : (
          <FgChartsPage data={metrics?.sources?.fg} loading={isLoading} updatedAt={metrics?.timestamp ? formatTime(metrics.timestamp) : ''} />
        )}
      </main>

      {/* Footer */}
      <footer className="flex items-center justify-between px-3 py-1 bg-secondary/30 border-t border-white/5 text-[9px] text-gray-400 shrink-0">
        <div className="flex items-center gap-2">
          <span>Refresh 10s</span>
          <span className="hidden sm:inline">•</span>
          <span className="hidden md:inline">World Class OEE≥85 A≥90 P≥95 Q≥99.9</span>
          <span className="hidden sm:inline">•</span>
          <span className="hidden sm:inline"><kbd className="px-1 py-0.5 bg-tertiary rounded text-[8px]">F</kbd> Fullscreen</span>
        </div>
        <span>v1.0</span>
      </footer>
    </div>
    </ThemeContext.Provider>
    </div>
  );
}

export default App;
