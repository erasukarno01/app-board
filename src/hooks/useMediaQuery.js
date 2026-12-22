import React from 'react';

// Hook media query (untuk menyesuaikan kepadatan konten di layar pendek).
export function useMediaQuery(query) {
  const [matches, setMatches] = React.useState(() => {
    try { return window.matchMedia(query).matches; } catch { return false; }
  });

  React.useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = (e) => setMatches(e.matches);
    setMatches(mq.matches);
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else mq.addListener(onChange);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', onChange);
      else mq.removeListener(onChange);
    };
  }, [query]);

  return matches;
}
