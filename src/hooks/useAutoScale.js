import React from 'react';

// DEPRECATED — tidak lagi dipakai App.jsx. Board sekarang memakai layout native
// responsif penuh viewport (lihat .board-root/.board-top/.board-bottom di index.css)
// sehingga tidak ada letterbox pada layar non-16:9. Disimpan untuk referensi &
// kompatibilitas bila ada consumer lain.
//
// Auto-scale kiosk: kanvas desain tetap (default 1920x1080) mengikuti viewport.
// - mode 'fit' (default): scale proporsional = Math.min → hasil identik di
//   TV 1080p/4K & laptop, tapi layar non-16:9 menyisakan gap.
// - mode 'fill': scale X & Y independen → selalu penuhi viewport, dengan
//   sedikit distorsi di layar non-16:9 (sesuai pilihan user).
// Mobile (<768px) tidak di-scale — tetap stack normal.
export const DESIGN_W = 1920;
export const DESIGN_H = 1080;

export function useAutoScale(designW = DESIGN_W, designH = DESIGN_H, mode = 'fit') {
  const [state, setState] = React.useState({ scale: 1, scaleX: 1, scaleY: 1, desktop: false });

  React.useEffect(() => {
    const calc = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const desktop = w >= 768;
      const sx = w / designW;
      const sy = h / designH;
      const s = Math.min(sx, sy);
      setState({
        scale: s,
        scaleX: mode === 'fill' ? sx : s,
        scaleY: mode === 'fill' ? sy : s,
        desktop,
      });
    };
    calc();
    window.addEventListener('resize', calc);
    window.addEventListener('orientationchange', calc);
    return () => {
      window.removeEventListener('resize', calc);
      window.removeEventListener('orientationchange', calc);
    };
  }, [designW, designH, mode]);

  return state;
}
