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
          <h1>Video calls and meetings for everyone</h1>
          <p>Connect, chat and meet from anywhere with Meetly.</p>
          <div className="actions">
            <button className="btn primary big" onClick={() => onStart(makeCode(), true)}>New meeting</button>
            <form onSubmit={join} className="codeform">
              <input placeholder="Enter a code or link" value={text}
                onChange={(e) => { setText(e.target.value); setErr(''); }} />
              <button type="submit" className="btn text" disabled={!text.trim()}>Join</button>
            </form>
          </div>
          {err && <div className="error">{err}</div>}
        </div>
        <div className="hero-art slide-up delay">
          <div className="art-card"><Brand /><p>Start a meeting, share the code, and everyone joins in a click. Up to 12 people.</p></div>
        </div>
      </main>
    </div>
  );
}
