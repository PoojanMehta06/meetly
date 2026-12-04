import { useState } from 'react';
import Brand from './Brand.jsx';
import { makeCode, parseCode } from '../utils.js';

export default function Home({ onStart, initialError }) {
  const [text, setText] = useState('');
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
          <span className="pill">Free, no sign-up, runs in your browser</span>
          <h1>Your class, your crew, <span className="grad">one link.</span></h1>
          <p>Meetly is the quick way to hop on a call with friends or run a class. Raise hands, run polls, split into breakout rooms.</p>
          <div className="actions">
            <button className="btn primary big" onClick={() => onStart(makeCode(), true)}>Start a room</button>
            <form onSubmit={join} className="codeform">
              <input placeholder="Got a code or link?" value={text}
                onChange={(e) => { setText(e.target.value); setErr(''); }} />
              <button type="submit" className="btn ghost" disabled={!text.trim()}>Hop in</button>
            </form>
          </div>
          {err && <div className="error">{err}</div>}
        </div>
        <div className="hero-art slide-up delay">
          <div className="art-card">
            <div className="art-tiles"><i style={{ background: 'linear-gradient(135deg,#8b6bff,#ff6a55)' }} /><i style={{ background: 'linear-gradient(135deg,#38e0b0,#8b6bff)' }} /><i style={{ background: 'linear-gradient(135deg,#ffc247,#ff6a55)' }} /><i className="hand">&#9995;</i></div>
            <ul className="perks"><li>Raise hand and see who is next</li><li>Polls with live results</li><li>Breakout rooms</li><li>Screen share, captions, files</li></ul>
          </div>
        </div>
      </main>
    </div>
  );
}
