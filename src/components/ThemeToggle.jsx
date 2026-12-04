import { useEffect, useState } from 'react';

export const applyTheme = (t) => { document.documentElement.dataset.theme = t; };
export default function ThemeToggle({ floating = false }) {
  const [t, setT] = useState(() => localStorage.getItem('meetly-theme') || 'dark');
  useEffect(() => { applyTheme(t); localStorage.setItem('meetly-theme', t); }, [t]);
  return (
    <button className={'themebtn' + (floating ? ' floating' : '')} onClick={() => setT(t === 'dark' ? 'light' : 'dark')} title={t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} aria-label="Toggle theme">
      {t === 'dark'
        ? <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0-5h0v3h0V2zm0 17v3h0v-3zM2 12h3v0H2zm17 0h3v0h-3zM5 5l2 2L5 5zm12 12l2 2-2-2zM5 19l2-2-2 2zM17 7l2-2-2 2z"/></svg>
        : <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>}
    </button>
  );
}
