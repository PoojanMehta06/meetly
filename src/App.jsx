import { applyTheme } from './components/ThemeToggle.jsx';
import SettingsButton from './components/SettingsButton.jsx';
import { useEffect, useState } from 'react';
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
  const [resuming, setResuming] = useState(() => { try { const l = JSON.parse(sessionStorage.getItem('meetly-live') || 'null'); return !!l && (!urlCode || urlCode === l.code); } catch { return false; } });

  // Reload mid-call (accidental pull-to-refresh, F5): rejoin the same room with the same name and mic/camera state.
  // Only sessionStorage in this tab is used, nothing leaves the device.
  useEffect(() => {
    if (!resuming) return;
    let live; try { live = JSON.parse(sessionStorage.getItem('meetly-live')); } catch {}
    if (!live) { setResuming(false); return; }
    (async () => {
      const gum = async (c) => { try { return await navigator.mediaDevices.getUserMedia(c); } catch { return null; } };
      const stream = new MediaStream();
      if (live.mic) { const a = await gum({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); a && a.getAudioTracks().forEach((t) => stream.addTrack(t)); }
      if (live.cam) { const v = await gum({ video: videoConstraints() }); v && v.getVideoTracks().forEach((t) => stream.addTrack(t)); }
      const claim = !!localStorage.getItem('meetly-host-' + live.code);
      setSession({ name: live.name, stream, code: live.code, isHost: false, claim });
      setStep({ stage: 'room' }); setResuming(false);
    })();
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
  if (resuming) return <div className="page" />;
  if (step.stage === 'room' && session)
    return <Room key={session.code} name={session.name} code={session.code} isHost={session.isHost} claim={session.claim} stream={session.stream} onExit={toHome} />;
  if (step.stage === 'lobby')
    return <><SettingsButton floating /><InstallBanner join /><Lobby key={step.code} code={step.code} isHost={step.isHost} claim={step.claim}
      onBack={toHome}
      onJoin={(name, stream) => { if (step.isHost && !localStorage.getItem('meetly-host-' + step.code)) { const b = crypto.getRandomValues(new Uint8Array(16)); localStorage.setItem('meetly-host-' + step.code, Array.from(b).map((x) => x.toString(16).padStart(2, '0')).join('')); }
        setSession({ name, stream, code: step.code, isHost: step.isHost, claim: step.claim }); setStep({ stage: 'room' }); }} /></>;
  return <><SettingsButton floating /><InstallBanner /><Home onStart={(code, isHost) => setStep({ stage: 'lobby', code, isHost })} /></>;
}
