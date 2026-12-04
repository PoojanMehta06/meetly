import { useState } from 'react';
import Schedule from './Schedule.jsx';
import Brand from './Brand.jsx';
import { makeCode, parseCode } from '../utils.js';
import { HandIcon, PollIcon, RoomsIcon, BoardIcon, PeopleIcon, PresentIcon, ChatIcon } from './Icons.jsx';

const Svg = (d) => (p) => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}><path d={d} /></svg>;
const CcIcon = Svg('M19 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm-8 7H9.5v-.5h-2v3h2V13H11v1a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1zm7 0h-1.5v-.5h-2v3h2V13H18v1a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1z');
const ClockIcon = Svg('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm.5 5v5.2l4.5 2.7-.8 1.3L11 13V7z');
const BlurIcon = Svg('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 3a6 6 0 0 1 0 12z');
const InstallIcon = Svg('M5 20h14v-2H5zm7-16v9.2l3.6-3.6L17 11l-5 5-5-5 1.4-1.4L11 13.2V4z');
const LockIcon = Svg('M18 8h-1V6a5 5 0 0 0-10 0v2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2zM9 6a3 3 0 0 1 6 0v2H9zm3 11a2 2 0 1 1 0-4 2 2 0 0 1 0 4z');
const ListIcon = Svg('M3 5h2v2H3zm4 0h14v2H7zM3 11h2v2H3zm4 0h14v2H7zM3 17h2v2H3zm4 0h14v2H7z');
const WaitIcon = Svg('M6 2h12v6l-4 4 4 4v6H6v-6l4-4-4-4z');
const FEATS = [
  [HandIcon, 'Hand raise queue', 'See who speaks next, in order.'],
  [PollIcon, 'Polls', 'Ask and see live results.'],
  [RoomsIcon, 'Breakout rooms', 'Split the group, bring it back.'],
  [BoardIcon, 'Whiteboard', 'Sketch together in real time.'],
  [CcIcon, 'Captions and translation', 'Live captions, translated on your device.'],
  [WaitIcon, 'Waiting room', 'Let people in when you are ready.'],
  [ClockIcon, 'Schedule', 'Plan a meeting and share the link.'],
  [ListIcon, 'Attendance', 'Download who joined.'],
  [BlurIcon, 'Background blur', 'Blur or replace your background.'],
  [InstallIcon, 'Install as an app', 'Add it to your home screen.'],
  [LockIcon, 'No sign-up, nothing stored', 'Calls go peer to peer.'],
];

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
        <section className="showcase slide-up delay" aria-label="Features">
          {FEATS.map(([Ic, t, d]) => (
            <div className="fcard" key={t}><span className="fic"><Ic width="22" height="22" /></span><b>{t}</b><span className="fd">{d}</span></div>
          ))}
        </section>
      </main>
      {sched && <Schedule onClose={() => setSched(false)} onStart={onStart} />}
    </div>
  );
}
