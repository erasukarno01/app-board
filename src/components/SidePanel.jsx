import React from 'react';

// Sidebar futuristik: navigasi halaman + kontrol auto-slide.
// Hanya tampil di desktop/kanvas 1920 (md+); di mobile kontrol tetap ada di header.
const ICONS = {
  board: 'M4 5a1 1 0 011-1h5v5H4V5zm10-1h5a1 1 0 011 1v3h-6V4zM4 10h6v10H5a1 1 0 01-1-1v-9zm8 0h7v9a1 1 0 01-1 1h-6V10z',
  monitor: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4',
  pause: 'M10 9v6m4-6v6',
  play: 'M14.752 11.168l-3.197-2.13A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.13a1 1 0 000-1.664z',
  clock: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
};

function Icon({ path, className = 'w-4 h-4' }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={path} />
    </svg>
  );
}

function NavItem({ index, label, sub, icon, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`group relative w-full flex items-center gap-2.5 pl-3 pr-2 py-2 rounded-lg text-left transition-colors ${
        active ? 'bg-accent-green/10 text-white' : 'text-gray-400 hover:bg-white/5 hover:text-gray-200'
      }`}
    >
      {active && <span className="absolute left-0 top-1/2 -translate-y-1/2 h-6 w-0.5 rounded-full bg-accent-green shadow-[0_0_12px_rgba(34,197,94,.9)]" />}
      <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
        active
          ? 'bg-accent-green/15 border-accent-green/40 text-accent-green shadow-[0_0_15px_rgba(34,197,94,.25)]'
          : 'bg-white/5 border-white/10 text-gray-400 group-hover:text-gray-200'
      }`}>
        <Icon path={icon} className="w-3.5 h-3.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-semibold leading-tight truncate">{label}</span>
        {sub && <span className="block text-[9px] text-gray-500 leading-tight truncate">{sub}</span>}
      </span>
      <span className={`text-[9px] font-mono ${active ? 'text-accent-green' : 'text-gray-600'}`}>{String(index + 1).padStart(2, '0')}</span>
    </button>
  );
}

export function SidePanel({ pages, page, goPage, paused, setPaused, seconds, setSeconds, slideOptions }) {
  return (
    <aside className="hidden md:flex w-[206px] shrink-0 h-full flex-col relative bg-gradient-to-b from-secondary/70 via-secondary/30 to-primary border-r border-white/10 backdrop-blur-md overflow-hidden">
      {/* Aksen futuristik: garis grid halus + glow pojok */}
      <div className="absolute inset-0 pointer-events-none opacity-[0.35]"
        style={{ backgroundImage: 'linear-gradient(rgba(148,163,184,.06) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,.06) 1px, transparent 1px)', backgroundSize: '22px 22px' }} />
      <div className="absolute -top-16 -left-10 w-40 h-40 rounded-full bg-accent-green/10 blur-3xl pointer-events-none" />

      {/* Logo + judul */}
      <div className="relative flex items-center gap-2.5 px-3 py-2.5 border-b border-white/10 shrink-0">
        <div className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center shadow-[0_0_18px_rgba(34,197,94,.15)]">
          <img src="/logo.png" alt="Logo" className="w-5 h-5 object-contain" />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-bold leading-tight truncate">Central Dashboard</p>
          <p className="text-[9px] text-gray-500 leading-tight">shopfloor TV board</p>
        </div>
      </div>

      {/* Navigasi halaman */}
      <nav className="relative flex flex-col gap-1 p-2 shrink-0">
        <p className="px-1 pb-1 text-[8px] font-semibold tracking-[.15em] text-gray-500">HALAMAN</p>
        {pages.map((p, i) => (
          <NavItem key={p.id} index={i} label={p.label} sub={p.sub} icon={p.icon} active={page === i} onClick={() => goPage(i)} />
        ))}
      </nav>

      <div className="mx-3 h-px bg-white/10 shrink-0" />

      {/* Kontrol auto-slide */}
      <div className="relative p-2 flex flex-col gap-2 shrink-0">
        <p className="px-1 text-[8px] font-semibold tracking-[.15em] text-gray-500">AUTO SLIDE</p>
        <button
          onClick={() => setPaused(!paused)}
          className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg border transition-colors ${
            paused
              ? 'bg-accent-yellow/10 border-accent-yellow/40 text-accent-yellow'
              : 'bg-white/5 border-white/10 text-gray-300 hover:bg-white/10'
          }`}
          title={paused ? 'Lanjutkan auto-slide' : 'Jeda auto-slide'}
        >
          <Icon path={paused ? ICONS.play : ICONS.pause} className="w-3.5 h-3.5" />
          <span className="text-[11px] font-semibold">{paused ? 'Dijeda' : 'Berjalan'}</span>
          <span className="ml-auto text-[9px] font-mono text-gray-500">{seconds}s</span>
        </button>
        <label className="flex items-center gap-2 px-1">
          <Icon path={ICONS.clock} className="w-3.5 h-3.5 text-gray-500" />
          <span className="text-[10px] text-gray-400">Durasi</span>
          <select
            value={seconds}
            onChange={(e) => setSeconds(Number(e.target.value))}
            className="ml-auto bg-tertiary border border-white/10 rounded text-[10px] px-1 py-0.5 text-gray-200 focus:outline-none focus:border-accent-green/40"
            title="Durasi tiap halaman (detik)"
          >
            {slideOptions.map((s) => (
              <option key={s} value={s}>{s}s</option>
            ))}
          </select>
        </label>
        {paused && <p className="px-1 text-[9px] text-accent-yellow">slide berhenti di halaman ini</p>}
      </div>

      <div className="flex-1" />

      {/* Hint + versi */}
      <div className="relative p-3 border-t border-white/10 shrink-0 space-y-1">
        <p className="text-[9px] text-gray-500"><kbd className="px-1 py-0.5 bg-tertiary rounded text-[8px]">F</kbd> fullscreen</p>
        <p className="text-[9px] text-gray-500"><kbd className="px-1 py-0.5 bg-tertiary rounded text-[8px]">←</kbd> <kbd className="px-1 py-0.5 bg-tertiary rounded text-[8px]">→</kbd> pindah halaman</p>
        <p className="text-[9px] text-gray-600 pt-1">v1.0</p>
      </div>
    </aside>
  );
}
