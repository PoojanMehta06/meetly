import { useState } from 'react';
import Home from './components/Home.jsx';
import Lobby from './components/Lobby.jsx';
import Room from './components/Room.jsx';
import { parseCode } from './utils.js';

export default function App() {
  const urlCode = parseCode(new URLSearchParams(location.search).get('room') || '');
  const [step, setStep] = useState(urlCode ? { stage: 'lobby', code: urlCode, isHost: false } : { stage: 'home' });
  const [session, setSession] = useState(null);

  const toHome = () => {
    if (session) session.stream.getTracks().forEach((t) => t.stop());
    setSession(null);
    history.replaceState(null, '', '/');
    setStep({ stage: 'home' });
  };

  if (step.stage === 'room' && session)
    return <Room key={session.code} name={session.name} code={session.code} isHost={session.isHost} stream={session.stream} onExit={toHome} />;
  if (step.stage === 'lobby')
    return <Lobby key={step.code} code={step.code} isHost={step.isHost}
      onBack={toHome}
      onJoin={(name, stream) => { setSession({ name, stream, code: step.code, isHost: step.isHost }); setStep({ stage: 'room' }); }} />;
  return <Home onStart={(code, isHost) => setStep({ stage: 'lobby', code, isHost })} />;
}
