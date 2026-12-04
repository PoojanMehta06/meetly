import ThemeToggle, { applyTheme } from './components/ThemeToggle.jsx';
import { useState } from 'react';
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

  const toHome = () => {
    if (session) session.stream.getTracks().forEach((t) => t.stop());
    setSession(null);
    history.replaceState(null, '', '/');
    setStep({ stage: 'home' });
  };

  if (step.stage === 'room' && session)
    return <Room key={session.code} name={session.name} code={session.code} isHost={session.isHost} claim={session.claim} stream={session.stream} onExit={toHome} />;
  if (step.stage === 'lobby')
    return <><ThemeToggle floating /><InstallBanner /><Lobby key={step.code} code={step.code} isHost={step.isHost} claim={step.claim}
      onBack={toHome}
      onJoin={(name, stream) => { if (step.isHost && !localStorage.getItem('meetly-host-' + step.code)) { const b = crypto.getRandomValues(new Uint8Array(16)); localStorage.setItem('meetly-host-' + step.code, Array.from(b).map((x) => x.toString(16).padStart(2, '0')).join('')); }
        setSession({ name, stream, code: step.code, isHost: step.isHost, claim: step.claim }); setStep({ stage: 'room' }); }} /></>;
  return <><ThemeToggle floating /><InstallBanner /><Home onStart={(code, isHost) => setStep({ stage: 'lobby', code, isHost })} /></>;
}
