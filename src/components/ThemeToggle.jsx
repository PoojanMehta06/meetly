import { useEffect, useState } from 'react';

export const applyTheme = (t) => { document.documentElement.dataset.theme = t; };
export default function ThemeToggle({ floating = false }) {
  const [t, setT] = useState(() => localStorage.getItem('meetly-theme') || 'dark');
  useEffect(() => { applyTheme(t); localStorage.setItem('meetly-theme', t); }, [t]);
  const light = t === 'light';
  return (
    <button className={'themesw' + (floating ? ' floating' : '')} role="switch" aria-checked={light} data-t={t} onClick={() => setT(light ? 'dark' : 'light')} title={light ? 'Switch to dark theme' : 'Switch to light theme'} aria-label="Light theme">
      <span className="trk" aria-hidden="true"><i className="st s1" /><i className="st s2" /><i className="st s3" /><i className="cl c1" /><i className="cl c2" /></span>
      <span className="thumb" aria-hidden="true">
        <svg className="moon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#E8EEF0" /><circle cx="9" cy="9.5" r="2" fill="#C5D0D4" /><circle cx="15" cy="14.5" r="2.6" fill="#C5D0D4" /><circle cx="14.5" cy="7.5" r="1.1" fill="#C5D0D4" /></svg>
        <svg className="sun" viewBox="0 0 24 24"><g stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round"><path d="M12 1.8v2.4M12 19.8v2.4M1.8 12h2.4M19.8 12h2.4M4.8 4.8l1.7 1.7M17.5 17.5l1.7 1.7M4.8 19.2l1.7-1.7M17.5 6.5l1.7-1.7" /></g><circle cx="12" cy="12" r="5.6" fill="#FBBF24" /></svg>
      </span>
    </button>
  );
}
