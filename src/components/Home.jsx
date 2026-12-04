import { useState } from 'react';
import Schedule from './Schedule.jsx';
import Brand from './Brand.jsx';
import { makeCode, parseCode } from '../utils.js';

export default function Home({ onStart, initialError }) {
  const [text, setText] = useState('');
  const [sched, setSched] = useState(false);
  const [err, setErr] = useState(initialError || '');
  const join = (e) => {
    e.preventDefault();
    const code = parseCode(text);
    if (!code) return setErr('Enter a valid meeting code like abc-defg-hij, or paste the invite link');
    onStart(code, false);
  };
  return (
    <div className="page fade-in">
      <header className="topbar"><Brand /></header>
      <main className="home">
        <div className="hero slide-up">
          <h1>Video meetings for classes and teams</h1>
          <p>Start a meeting, share the link, and everyone joins from the browser. No sign-up. Includes hand raise, polls, screen sharing and live captions.</p>
          <div className="actions">
            <button className="btn primary big" onClick={() => onStart(makeCode(), true)}>New meeting</button>
            <button className="btn" onClick={() => setSched(true)}>Schedule</button>
            <form onSubmit={join} className="codeform">
              <input placeholder="Enter a code or link" value={text}
                onChange={(e) => { setText(e.target.value); setErr(''); }} />
              <button type="submit" className="btn ghost" disabled={!text.trim()}>Join</button>
            </form>
          </div>
          {err && <div className="error">{err}</div>}
        </div>
        <ul className="featlist slide-up delay">
          <li><b>Hand raise</b><span>See who wants to speak, in order.</span></li>
          <li><b>Polls</b><span>Ask a question, get live results.</span></li>
          <li><b>Host controls</b><span>Mute, ask to unmute, remove, hand over host.</span></li>
          <li><b>Screen share and captions</b><span>Present and read live captions.</span></li>
        </ul>
      </main>
      {sched && <Schedule onClose={() => setSched(false)} onStart={onStart} />}
    </div>
  );
}
