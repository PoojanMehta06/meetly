import { applyTheme } from './components/ThemeToggle.jsx';
import SettingsButton from './components/SettingsButton.jsx';
import { useEffect, useState } from 'react';
import Brand from './components/Brand.jsx';
import { videoConstraints } from './media.js';
import InstallBanner from './components/InstallBanner.jsx';
import Home from './components/Home.jsx';
import Lobby from './components/Lobby.jsx';
import Room from './components/Room.jsx';
import { parseCode } from './utils.js';

applyTheme(localStorage.getItem('meetly-theme') || 'dark');
export default function App() {
  const urlCode = parseCode(new URLSearchParams(location.search).get('room') || '');
  const [step, setStep] = useState(urlCode ? { stage: 'lobby', code: urlCode, isHost: false, claim: !!localStorage.getItem('meetly-host-' + urlCode) } : { stage: 'home' });
  const [session, setSession] = useState(null);
  const [resumeFail, setResumeFail] = useState(null);
  const [resuming, setResuming] = useState(() => { try { const l = JSON.parse(sessionStorage.getItem('meetly-live') || 'null'); return !!l && (!urlCode || urlCode === l.code); } catch { return false; } });

  // Reload mid-call (accidental pull-to-refresh, F5): rejoin the same room with the same name and mic/camera state.
  // Only sessionStorage in this tab is used, nothing leaves the device.
  useEffect(() => {
    if (!resuming) return;
    let live; try { live = JSON.parse(sessionStorage.getItem('meetly-live')); } catch {}
    if (!live) { setResuming(false); return; }
    let dead = false;
    // A reload mid-call asks the camera and microphone again. That request can hang (a permission prompt
    // nobody answers, a device another app is holding) and the old code awaited it with no timeout and no
    // error path, so the page stayed blank for ever. Everything here is bounded and every outcome ends
    // somewhere a person can act: the call, or a card with Rejoin and Go home.
    (async () => {
      const gum = async (c) => {
        try {
          const got = await Promise.race([
            navigator.mediaDevices.getUserMedia(c),
            new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 8000)),
          ]);
          return got || null;
        } catch { return null; }
      };
      const stream = new MediaStream();
      if (live.mic) { const a = await gum({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); a && a.getAudioTracks().forEach((t) => stream.addTrack(t)); }
      if (dead) return;
      if (live.cam) { const v = await gum({ video: videoConstraints() }); v && v.getVideoTracks().forEach((t) => stream.addTrack(t)); }
      if (dead) return;
      const claim = !!localStorage.getItem('meetly-host-' + live.code);
      // Nothing came back at all: rejoin from the lobby instead of sitting on an empty screen.
      if (!stream.getTracks().length && (live.mic || live.cam)) { setResumeFail({ code: live.code, name: live.name }); setResuming(false); return; }
      setSession({ name: live.name, stream, code: live.code, isHost: false, claim });
      setStep({ stage: 'room' }); setResuming(false);
    })().catch(() => { if (!dead) { setResumeFail({ code: live.code, name: live.name }); setResuming(false); } });
    return () => { dead = true; };
  }, []);

  // While in a call: remember it for reloads, and ask before the page unloads.
  useEffect(() => {
    if (!session) return;
    const on = (k) => session.stream.getTracks().some((t) => t.kind === k && t.readyState === 'live' && t.enabled);
    const save = () => { try { sessionStorage.setItem('meetly-live', JSON.stringify({ code: session.code, name: session.name, mic: on('audio'), cam: on('video') })); } catch {} };
    save();
    const iv = setInterval(save, 2000);
    const bu = (e) => { save(); e.preventDefault(); e.returnValue = ''; };
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    const key = (e) => { if (standalone && (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && (e.key === 'r' || e.key === 'R')))) e.preventDefault(); };
    window.addEventListener('beforeunload', bu); window.addEventListener('pagehide', save); window.addEventListener('keydown', key);
    return () => { clearInterval(iv); window.removeEventListener('beforeunload', bu); window.removeEventListener('pagehide', save); window.removeEventListener('keydown', key); };
  }, [session]);

  const toHome = () => {
    if (session) session.stream.getTracks().forEach((t) => t.stop());
    sessionStorage.removeItem('meetly-live');
    setSession(null);
    history.replaceState(null, '', '/');
    setStep({ stage: 'home' });
  };

  // Android app back button on the lobby goes home. (The room registers its own handler.)
  useEffect(() => { if (step.stage === 'lobby') { window.meetlyBack = () => { toHome(); return true; }; return () => { delete window.meetlyBack; }; } }, [step.stage]);
  if (resuming) return <div className="page center"><div className="card"><p className="muted">Rejoining your call...</p></div></div>;
  if (resumeFail) return (
    <div className="page center fade-in">
      <div className="card slide-up">
        <Brand /><h2>Your call is still open</h2>
        <p className="muted">The camera and microphone did not come back, so the call was not reopened. The room is still there.</p>
        <div className="stack">
          <button className="btn primary" onClick={() => { setResumeFail(null); setStep({ stage: 'lobby', code: resumeFail.code, isHost: false, claim: !!localStorage.getItem('meetly-host-' + resumeFail.code) }); }}>Rejoin</button>
          <button className="btn ghost" onClick={() => { setResumeFail(null); sessionStorage.removeItem('meetly-live'); history.replaceState(null, '', '/'); setStep({ stage: 'home' }); }}>Go home</button>
        </div>
      </div>
    </div>
  );
  if (step.stage === 'room' && session)
    return <Room key={session.code} name={session.name} code={session.code} isHost={session.isHost} claim={session.claim} stream={session.stream} onExit={toHome} />;
  if (step.stage === 'lobby')
    return <><SettingsButton floating /><InstallBanner join /><Lobby key={step.code} code={step.code} isHost={step.isHost} claim={step.claim}
      onBack={toHome}
      onJoin={(name, stream) => { if (step.isHost && !localStorage.getItem('meetly-host-' + step.code)) { const b = crypto.getRandomValues(new Uint8Array(16)); localStorage.setItem('meetly-host-' + step.code, Array.from(b).map((x) => x.toString(16).padStart(2, '0')).join('')); }
        setSession({ name, stream, code: step.code, isHost: step.isHost, claim: step.claim }); setStep({ stage: 'room' }); }} /></>;
  return <><SettingsButton floating /><InstallBanner /><Home onStart={(code, isHost) => setStep({ stage: 'lobby', code, isHost })} /></>;
}
