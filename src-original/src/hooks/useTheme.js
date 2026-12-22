import React from 'react';

// Tema board: 'dark' (default) / 'light' (smooth). Tersimpan di localStorage
// (`cd-theme`) agar TV ingat pilihan. Diterapkan via atribut
// `data-theme` di <html> — seluruh warna mengikuti CSS var (src/index.css)
// + token chart (src/theme.js) sehingga transisinya mulus.
//
// Pola pakai: App memanggil useThemeState() SEKALI lalu menyebar via
// <ThemeContext.Provider value={theme}>; komponen chart memanggil
// useTheme() (context) agar ikut re-render saat toggle dari header.
const THEME_KEY = 'cd-theme';

export const ThemeContext = React.createContext('dark');

function readTheme() {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : 'dark';
  } catch {
    return 'dark';
  }
}

export function useThemeState() {
  const [theme, setThemeState] = React.useState(readTheme);

  React.useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* mode privat: abaikan */
    }
  }, [theme]);

  const toggle = React.useCallback(() => {
    setThemeState((t) => (t === 'dark' ? 'light' : 'dark'));
  }, []);

  return { theme, toggle, setTheme: setThemeState };
}

export function useTheme() {
  return React.useContext(ThemeContext);
}
