import { useEffect, useState } from 'react';
import { isApp, isAndroidBrowser, isInAppBrowser, APK_URL, APK_LIVE } from '../native.js';

const isStandalone = () => isApp() || window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const ShareIc = () => <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>;
const PlusIc = () => <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/></svg>;

export default function InstallBanner({ join }) {
  const [ios] = useState(isIOS);
  const [hidden, setHidden] = useState(() => isStandalone() || !!localStorage.getItem('meetly-install-dismissed'));
  const [evt, setEvt] = useState(null);
  const [sheet, setSheet] = useState(false);
  useEffect(() => {
    const on = (e) => { e.preventDefault(); setEvt(e); };
    const done = () => { setEvt(null); setHidden(true); };
    window.addEventListener('beforeinstallprompt', on); window.addEventListener('appinstalled', done);
    const mq = window.matchMedia('(display-mode: standalone)'); const ch = () => mq.matches && setHidden(true);
    mq.addEventListener && mq.addEventListener('change', ch);
    return () => { window.removeEventListener('beforeinstallprompt', on); window.removeEventListener('appinstalled', done); };
  }, []);
  const apk = isAndroidBrowser() && APK_LIVE;
  const iab = isInAppBrowser();
  if (hidden || (!ios && !evt && !apk && !iab)) return null;
  const dismiss = () => { localStorage.setItem('meetly-install-dismissed', '1'); setHidden(true); setSheet(false); };
  const install = async () => { if (!evt) return; evt.prompt(); try { await evt.userChoice; } catch {} setEvt(null); };
  return (
    <>
      <div className="installbar slide-up" role="region" aria-label="Get the app">
        <img src="/icon-192.png" alt="" width="36" height="36" />
        <span>{iab ? (apk ? 'Get the app, or open in Chrome for the best call' : 'Tip: open this link in your browser for the best call') : 'Get the app'}</span>
        {ios ? <button className="btn primary small" onClick={() => setSheet(true)}>Add to Home Screen</button> : apk ? <button className="btn primary small" onClick={() => setSheet('apk')}>Get the Android app</button> : <button className="btn primary small" onClick={install}>Install</button>}
        <button className="btn ghost small" aria-label="Dismiss" onClick={dismiss}>{join ? 'Continue in browser' : 'Not now'}</button>
      </div>
      {sheet === 'apk' && (
        <div className="modal" role="dialog" aria-label="Install the Meetly Android app" onClick={() => setSheet(false)}>
          <div className="card slide-up iossheet" onClick={(e) => e.stopPropagation()}>
            <h2>Install the Meetly app</h2>
            <p className="muted">A real Android app: no browser bars, back button support, and screen sharing.</p>
            <ol className="iosteps">
              <li><span className="stepic"><b>1</b></span><span>Tap <b>Download APK</b> below.</span></li>
              <li><span className="stepic"><b>2</b></span><span>Open the downloaded file. If Android asks, allow <b>Install unknown apps</b> for your browser.</span></li>
              <li><span className="stepic"><b>3</b></span><span>Tap <b>Install</b>, then open Meetly.</span></li>
            </ol>
            <div className="row2"><a className="btn primary" href={APK_URL} onClick={() => setSheet(false)}>Download APK</a>{evt && <button className="btn" onClick={() => { setSheet(false); install(); }}>Add web shortcut instead</button>}<button className="btn ghost" onClick={() => setSheet(false)}>Close</button></div>
          </div>
        </div>
      )}
      {sheet === true && (
        <div className="modal" role="dialog" aria-label="Add Meetly to your Home Screen" onClick={() => setSheet(false)}>
          <div className="card slide-up iossheet" onClick={(e) => e.stopPropagation()}>
            <h2>Add Meetly to your Home Screen</h2>
            <ol className="iosteps">
              <li><span className="stepic"><ShareIc /></span><span>Tap the <b>Share</b> button in the browser toolbar (the square with an arrow).</span></li>
              <li><span className="stepic"><PlusIc /></span><span>Scroll down and tap <b>Add to Home Screen</b>.</span></li>
              <li><span className="stepic"><b>Add</b></span><span>Tap <b>Add</b> in the top corner. Meetly now opens like an app.</span></li>
            </ol>
            <div className="row2"><button className="btn primary" onClick={dismiss}>Done, hide this</button><button className="btn ghost" onClick={() => setSheet(false)}>Close</button></div>
          </div>
        </div>
      )}
    </>
  );
}
