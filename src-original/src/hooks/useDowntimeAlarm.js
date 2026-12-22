import React from 'react';

// Downtime aktif = status 'downtime' dari OEE-monitoring ATAU ada entri
// allDowntimes yang endAt-nya null (masih berlangsung).
export function hasActiveDowntime(ws) {
  if (!ws) return false;
  if (ws.status === 'downtime') return true;
  return (ws.allDowntimes || []).some((dt) => (dt.endAt ?? dt.end_at) == null);
}

function beep(ctx, freq, at, dur = 0.18) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.25, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

// Interval bunyi sirine (ms) — ubah 1 angka ini bila ingin lebih cepat/lambat.
const ALARM_INTERVAL_MS = 1000;

// Alarm bunyi saat ada workstation downtime aktif.
// Catatan browser: audio baru boleh bunyi setelah 1x klik/tombol di halaman
// (autoplay policy) — hook membuka AudioContext saat interaksi pertama.
// Pilihan mute disimpan di localStorage agar awet di TV board.
export function useDowntimeAlarm(workstations) {
  const [muted, setMuted] = React.useState(() => {
    try {
      return localStorage.getItem('dt-alarm-muted') === '1';
    } catch {
      return false;
    }
  });
  const [unlocked, setUnlocked] = React.useState(false);
  const ctxRef = React.useRef(null);

  const alarmingWs = React.useMemo(
    () => (workstations || []).filter(hasActiveDowntime),
    [workstations]
  );
  const alarming = alarmingWs.length > 0;

  React.useEffect(() => {
    const unlock = () => {
      try {
        if (!ctxRef.current) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          ctxRef.current = new AC();
        }
        if (ctxRef.current.state === 'suspended') {
          ctxRef.current.resume();
        }
        setUnlocked(true);
      } catch {
        // Audio tidak didukung — alarm visual (banner) tetap jalan.
      }
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  React.useEffect(() => {
    if (!alarming || muted || !unlocked) return;
    let timer = null;
    const siren = () => {
      try {
        const ctx = ctxRef.current;
        if (ctx && ctx.state === 'running') {
          const t = ctx.currentTime;
          beep(ctx, 880, t);
          beep(ctx, 660, t + 0.22);
        }
      } catch {
        // Abaikan kegagalan audio sesaat.
      }
      timer = setTimeout(siren, ALARM_INTERVAL_MS);
    };
    siren();
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [alarming, muted, unlocked]);

  const toggleMute = React.useCallback(() => {
    setMuted((m) => {
      const next = !m;
      try {
        localStorage.setItem('dt-alarm-muted', next ? '1' : '0');
      } catch {
        // Abaikan bila storage tak tersedia.
      }
      return next;
    });
  }, []);

  return { alarming, alarmingWs, muted, unlocked, toggleMute };
}
