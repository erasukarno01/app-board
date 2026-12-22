import React from 'react';
import { useTheme } from '../hooks/useTheme';
import { pctColor, pctFillColor } from '../theme';

function CardSkeleton() {
  return <div className="w-full md:flex-1 bg-tertiary rounded-xl p-4 animate-pulse h-auto min-h-[120px]"><div className="h-full bg-gray-700 rounded" /></div>;
}

function CardState({ title, message, detail }) {
  return (
    <div className="w-full md:flex-1 flex flex-col justify-center bg-tertiary rounded-xl p-4 h-full min-h-0">
      <p className="text-sm font-bold text-white">{title}</p>
      <p className="text-xs text-gray-400 mt-1">{message}{detail ? ` · ${detail}` : ''}</p>
    </div>
  );
}

function rackRowLetters(n) {
  if (n === 2) return ['FR', 'RR'];
  const a = [];
  for (let i = 0; i < n; i++) a.push(String.fromCharCode(65 + i));
  return a;
}

export function CuringPuCard({ rackSource, loading }) {
  const theme = useTheme();
  if (loading) return <CardSkeleton />;

  const inner = rackSource?.data || null;
  const online = rackSource?.online;
  const isMock = rackSource?.isMock;

  if (!inner || !inner.slots || !inner.settings) {
    const msg = rackSource?.error || 'No rack data';
    return <CardState title="CURING PU" message={msg} detail={online === false ? 'offline' : ''} />;
  }

  const settings = inner.settings;
  const slots = inner.slots || {};
  const rackCount = inner.rackCount || settings.rackCount || 7;
  const cols = settings.slotCols || 5;
  const rows = settings.slotRows || 2;
  const letters = rackRowLetters(rows);
  const rrActive = inner.rrActive;
  const rrBypass = inner.rrBypass;
  const standardHours = settings.standardHours || 12;
  const cap = rackCount * rows * cols;

  let empty = 0, process = 0, ready = 0, totalNos = 0;
  for (let r = 1; r <= rackCount; r++) {
    for (const rL of letters) {
      for (let c = 1; c <= cols; c++) {
        const key = `R${r}-${rL}${c}`;
        const e = slots[key];
        if (!e) empty++;
        else {
          const elapsed = Date.now() - new Date(e.startTime).getTime();
          const isReady = elapsed >= standardHours * 3600000;
          if (isReady) ready++; else process++;
          totalNos += Number(e.productCount ?? settings.productPerTray ?? 0);
        }
      }
    }
  }

  const circ = 2 * Math.PI * 13;

  return (
    <div className="w-full md:flex-1 flex flex-col bg-tertiary rounded-xl md:h-full md:min-h-0 overflow-hidden p-2 h-full min-h-0">
      {/* Header — selector: #root > div > div > main > div > div.flex-none... > div.w-full... > div.flex.items-center.justify-between.shrink-0.w-full.mb-1 */}
      <div className="flex items-center justify-between shrink-0 w-full mb-1">
        <div className="flex items-center gap-2">
          <div className="w-1.5 h-5 bg-amber-400 rounded-full" />
          <h2 className="text-sm font-bold text-white leading-none">CURING PU</h2>
        </div>
        <div className="flex items-center gap-1 text-[9px] font-bold shrink-0 whitespace-nowrap px-0.5">
          <span className="text-amber-300">Empty:{empty}</span>
          <span className="text-gray-400">·</span>
          <span className="text-orange-400">Process:{process}</span>
          <span className="text-gray-400">·</span>
          <span className="text-green-400">Ready:{ready}</span>
          <span className="text-gray-400">·</span>
          <span className="text-white">Capacity:{cap}</span>
          <span className="text-gray-400">·</span>
          <span className="text-sky-300">{totalNos.toLocaleString()} Nos</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {isMock && <span className="text-[8px] px-1 py-0.5 rounded bg-yellow-500/20 text-yellow-300">mock</span>}
          <span className={`w-1.5 h-1.5 rounded-full ${online ? 'bg-green-500' : 'bg-red-500'}`} title={online ? 'online' : 'offline'} />
        </div>
      </div>

      {/* RR banner single line */}
      {!rrActive && rrBypass ? (
        <div className="mb-1 px-2 py-1 rounded bg-blue-500/15 border border-blue-500/30 flex items-center gap-1 text-[9px] text-blue-300 shrink-0 leading-none">
          <span>🔓</span> RR bypass — FR not full, RR usable
        </div>
      ) : !rrActive ? (
        <div className="mb-1 px-2 py-1 rounded bg-amber-500/10 border border-amber-500/30 flex items-center gap-1 text-[9px] text-amber-300 shrink-0 leading-none">
          <span>🔒</span> RR locked — {Object.keys(slots).filter(k => k.includes('-FR')).length}/{rackCount * cols} FR
        </div>
      ) : null}

      {/* Grid 60 slot — gutter kiri R1·FR/RR + 3 kolom per cell + donut */}
      <div className="flex-1 min-h-0 w-full flex flex-col gap-0.5 overflow-hidden">
        {Array.from({ length: rackCount }, (_, idx) => {
          const r = idx + 1;
          return (
            <div key={r} className="shrink-0 flex gap-1">
              {/* Gutter kiri: R + FR/RR */}
              <div className="w-7 shrink-0 flex flex-col gap-0.5">
                {letters.map(rL => (
                  <div key={rL} className="h-9 flex flex-col items-center justify-center rounded-md bg-white/5 border border-white/5">
                    <span className="text-[9px] font-black text-white leading-none">R{r}</span>
                    <span className="text-[7px] font-bold text-gray-400 leading-none">{rL}</span>
                  </div>
                ))}
              </div>
              {/* Kanan: 2 baris × 5 kolom */}
              <div className="flex-1 flex flex-col gap-0.5 min-w-0">
                {letters.map(rL => (
                  <div key={rL} className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
                    {Array.from({ length: cols }, (_, cIdx) => {
                      const c = cIdx + 1;
                      const key = `R${r}-${rL}${c}`;
                      const e = slots[key];
                      if (e) {
                        const elapsed = Date.now() - new Date(e.startTime).getTime();
                        const stdMs = standardHours * 3600000;
                        const pct = Math.min(100, Math.max(0, (elapsed / stdMs) * 100));
                        // Warna status sadar-tema (dark: hue cerah, light: versi
                        // gelap agar label kecil tetap lolos kontras).
                        const color = pctColor(pct, theme);
                        const fill = pctFillColor(pct);
                        const bg = pct >= 100 ? 'rgba(34,197,94,0.18)' : pct >= 75 ? 'rgba(16,185,129,0.14)' : pct >= 50 ? 'rgba(245,158,11,0.16)' : 'rgba(249,115,22,0.16)';
                        const bd = pct >= 100 ? 'rgba(34,197,94,0.45)' : pct >= 75 ? 'rgba(16,185,129,0.35)' : pct >= 50 ? 'rgba(245,158,11,0.45)' : 'rgba(249,115,22,0.45)';
                        const trayShort = String(e.trayId || '').replace(/[^0-9]/g, '').slice(-2).padStart(2, '0');
                        const woShort = String(e.wo_full || '').split('-').pop()?.replace(/[^0-9A-Za-z]/g, '').slice(-3).padStart(3, '0') || '';
                        const fmtShort = (ms) => {
                          const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
                          return `${h}h${String(m).padStart(2, '0')}`;
                        };
                        const elapsedLabel = pct >= 100 ? 'Ready' : fmtShort(elapsed);
                        const offset = circ * (1 - pct / 100);
                        return (
                          <div
                            key={key}
                            className="h-9 rounded-md flex items-center gap-1 px-1 border min-w-0"
                            style={{ background: bg, borderColor: bd }}
                            title={`${key} — ${e.trayId} — ${pct.toFixed(0)}% — ${e.wo_full || ''} — ${e.model || ''} — ${e.operator || ''} — ${fmtShort(elapsed)}/${standardHours}h`}
                          >
                            {/* Kiri: tray + WO */}
                            <div className="flex-1 min-w-0 flex flex-col justify-center">
                              <span className="text-[11px] font-black leading-none truncate" style={{ color }}>{trayShort || '—'}</span>
                              <span className="text-[8px] leading-none truncate text-gray-300">…{woShort || '—'}</span>
                            </div>
                            {/* Tengah: model + elapsed */}
                            <div className="flex-1 min-w-0 flex flex-col justify-center text-center gap-0.5">
                              <span className="text-[7px] leading-none truncate text-gray-400">{e.model || '—'}</span>
                              <span className={`leading-none truncate rounded px-1 py-0.5 border ${elapsedLabel === 'Ready' ? 'text-[8px]' : 'text-[10px]'} font-black`} style={{ color, background: fill + '1a', borderColor: fill + '33' }}>{elapsedLabel}</span>
                            </div>
                            {/* Kanan: donut % */}
                            <div className="w-7 h-7 shrink-0 relative flex items-center justify-center">
                              <svg viewBox="0 0 32 32" className="w-7 h-7 -rotate-90">
                                <circle cx="16" cy="16" r="13" fill="none" strokeWidth="3" className="text-gray-700" stroke="currentColor" />
                                <circle cx="16" cy="16" r="13" fill="none" strokeWidth="3" strokeLinecap="round" stroke={fill} strokeDasharray={circ} strokeDashoffset={offset} />
                              </svg>
                              <span className="absolute inset-0 flex items-center justify-center text-[7px] font-black leading-none" style={{ color }}>{pct.toFixed(0)}%</span>
                            </div>
                          </div>
                        );
                      }
                      if (rL === 'RR' && !rrActive) {
                        return (
                          <div key={key} className="h-9 rounded-md flex items-center justify-center border opacity-40" style={{ background: 'rgba(100,100,100,0.08)', borderColor: 'rgba(100,100,100,0.15)' }} title={`${key} — locked`} />
                        );
                      }
                      return (
                        <div key={key} className="h-9 rounded-md border border-dashed border-white/10 bg-white/5" title={`${key} — empty`} />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
