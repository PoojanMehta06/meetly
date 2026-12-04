import { useEffect, useRef, useState } from 'react';
import useMeeting from '../hooks/useMeeting.js';
import VideoGrid from './VideoGrid.jsx';
import Chat from './Chat.jsx';
import People from './People.jsx';
import Polls from './Polls.jsx';
import Rooms from './Rooms.jsx';
import { BACKGROUNDS } from '../effects.js';
import Whiteboard from './Whiteboard.jsx';
import Dock, { Rail } from './Controls.jsx';
import Brand from './Brand.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import { inviteLink } from '../utils.js';
import { isApp, isAndroidBrowser } from '../native.js';
import { ChatIcon, PeopleIcon, HandIcon, PollIcon, MicIcon } from './Icons.jsx';

const PHONE = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches && Math.min(window.screen.width, window.screen.height) < 820;
const TITLES = { chat: 'Chat', people: 'People', polls: 'Polls', rooms: 'Breakout rooms', board: 'Whiteboard' };
const TR = [['en', 'English'], ['hi', 'Hindi'], ['gu', 'Gujarati'], ['mr', 'Marathi'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German']];
const LANGS = [['en-IN', 'English (India)'], ['hi-IN', 'Hindi'], ['gu-IN', 'Gujarati'], ['en-US', 'English (US)']];

export default function Room({ name, code, isHost: isHostProp, claim, stream, onExit }) {
  const m = useMeeting({ name, code, isHost: isHostProp, claim, stream });
  const isHost = m.isHost;
  const [panel, setPanel] = useState('chat');
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const closePanel = () => { if (closing) return; setClosing(true); setTimeout(() => { setOpen(false); setClosing(false); }, 170); };
  const [copied, setCopied] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  // Android app back button: close the open panel or dialog first, otherwise ask before leaving.
  const backRef = useRef(null);
  backRef.current = () => { if (confirmEnd) { setConfirmEnd(false); return true; } if (open) { closePanel(); return true; } setConfirmEnd(true); return true; };
  useEffect(() => { window.meetlyBack = () => backRef.current(); return () => { delete window.meetlyBack; }; }, []);

  // Keep the call usable in the background: lock-screen / notification controls and auto Picture-in-Picture where the browser has them.
  const ctl = useRef({}); ctl.current = { mic: m.toggleMic, cam: m.toggleCam, leave: () => setConfirmEnd(true) };
  useEffect(() => {
    const ms = navigator.mediaSession; if (!ms) return undefined;
    const set = (a, f) => { try { ms.setActionHandler(a, f); } catch {} };
    try { ms.metadata = new window.MediaMetadata({ title: 'Meetly call', artist: code, album: 'Meetly' }); ms.playbackState = 'playing'; } catch {}
    set('togglemicrophone', () => ctl.current.mic());
    set('togglecamera', () => ctl.current.cam());
    set('hangup', () => ctl.current.leave());
    set('enterpictureinpicture', () => { const v = [...document.querySelectorAll('video')].find((x) => x.srcObject && x.readyState > 1 && !x.paused); if (v && v.requestPictureInPicture) v.requestPictureInPicture().catch(() => {}); });
    return () => { ['togglemicrophone', 'togglecamera', 'hangup', 'enterpictureinpicture'].forEach((x) => set(x, null)); try { ms.metadata = null; ms.playbackState = 'none'; } catch {} };
  }, [code]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(inviteLink(code)); } catch { window.prompt && window.prompt('Copy this link', inviteLink(code)); }
    setCopied(true); setTimeout(() => setCopied(false), 1800);
  };
  const choosePanel = (p) => { if (open && panel === p) closePanel(); else { setPanel(p); setOpen(true); setClosing(false); } };
  useEffect(() => { if (!open) return undefined; const k = (e) => { if (e.key === 'Escape') closePanel(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open, closing]);
  const end = () => { m.endForAll(); setTimeout(onExit, 300); };
  const leaveHost = () => { if (m.leaveAsHost()) setTimeout(onExit, 600); else end(); };
  const people = 1 + Object.keys(m.remotes).length;
  const openPolls = m.polls.filter((p) => p.open && p.votes[m.myId || 'me'] === undefined).length;
  const handsCount = Object.keys(m.hands).length;

  // ---- in-app pops (snackbars) and unread badges ----
  const canShare = isApp() || (typeof navigator !== 'undefined' && !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia));
  const [toasts, setToasts] = useState([]);
  const [unread, setUnread] = useState(0);
  const seen = useRef({ msgs: 0, ids: {}, polls: new Set(), hands: new Set(), ask: null, init: false });
  const pop = (text, icon) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-2), { id, text, icon }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  };
  const waitN = Object.keys(m.waiting).length;
  const waitSeen = useRef(new Set());
  useEffect(() => { Object.entries(m.waiting).forEach(([id, w]) => { if (!waitSeen.current.has(id)) { waitSeen.current.add(id); if (m.canMod) pop(`${w.name} is waiting to join`, 'join'); } }); }, [waitN, Object.values(m.waiting).map((w) => w.name).join(',')]);
  const chatOpen = open && panel === 'chat';
  useEffect(() => {
    const s = seen.current;
    const fresh = m.messages.slice(s.msgs); s.msgs = m.messages.length;
    const others = fresh.filter((x) => x.from !== 'You');
    others.forEach((x) => pop(`${x.from}: ${x.text || (x.file ? 'sent a file' : '')}`.slice(0, 90), 'chat'));
    if (others.length && !chatOpen) setUnread((u) => u + others.length);
  }, [m.messages.length]);
  useEffect(() => { if (chatOpen) setUnread(0); }, [chatOpen, m.messages.length]);
  useEffect(() => {
    const s = seen.current, now = {};
    Object.entries(m.remotes).forEach(([id, r]) => { if (r.name) now[id] = r.name; });
    Object.entries(now).forEach(([id, nm]) => { if (!s.ids[id]) pop(`${nm} joined`, 'join'); });
    Object.entries(s.ids).forEach(([id, nm]) => { if (!now[id]) pop(`${nm} left`, 'leave'); });
    s.ids = now;
  }, [m.remotes]);
  useEffect(() => {
    const s = seen.current;
    Object.keys(m.hands).forEach((id) => {
      if (!s.hands.has(id)) { s.hands.add(id); if (id !== 'me') pop(`${(m.remotes[id] && m.remotes[id].name) || 'Someone'} raised a hand`, 'hand'); }
    });
    [...s.hands].forEach((id) => { if (!(id in m.hands)) s.hands.delete(id); });
  }, [Object.keys(m.hands).join(',')]);
  useEffect(() => {
    const s = seen.current;
    m.polls.forEach((p) => { if (!s.polls.has(p.id)) { s.polls.add(p.id); if (!isHost) pop('New poll: ' + p.q, 'poll'); } });
  }, [m.polls.length]);
  useEffect(() => { if (m.ask) pop(`The host asks you to ${m.ask.kind === 'mic' ? 'unmute' : 'turn on your camera'}`, 'ask'); }, [m.ask && m.ask.kind]);

  if (m.status === 'ended')
    return (
      <div className="page center fade-in">
        <div className="card slide-up"><Brand /><h2>Meeting ended</h2><p className="muted">{m.endReason}</p>
          <button className="btn primary big" onClick={onExit}>Back to home</button></div>
      </div>
    );
  if (m.isWaiting)
    return (
      <div className="page center fade-in">
        <div className="card slide-up"><Brand /><h2>Waiting to be let in</h2><p className="muted">The host will admit you shortly. Your camera and mic stay off for others until then.</p>
          <button className="btn big" onClick={onExit}>Leave</button></div>
      </div>
    );
  return (
    <div className="room fade-in">
      <div className="roomtop"><Brand />
        <button className="codepill" onClick={copy} title="Copy invite link">{copied ? 'Link copied!' : code}</button>
        <span className="role">{isHost ? 'Host' : 'Member'} - {people} here</span>
        {m.myRoom > 0 && <span className="role">Breakout room {m.myRoom}</span>}
        {m.sharing && <span className="presenting-banner">You are presenting <button className="btn small danger" onClick={m.stopShare}>Stop</button></span>}
        {m.status === 'connecting' && <span className="muted">Connecting...</span>}{!PHONE && m.cam && <select className="fxsel" value={m.effect} aria-label="Background effect" onChange={(e) => m.chooseEffect(e.target.value)}><option value="none">Background: none</option>{Object.entries(BACKGROUNDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}
        {m.effErr && <span className="muted">{m.effErr}</span>}{m.effect !== 'none' && !m.effErr && m.effFps > 0 && <span className="muted">{m.effFps} fps</span>}
        <span style={{ marginLeft: 'auto' }}><ThemeToggle /></span></div>
      <div className="stage">
        <Rail panel={open ? panel : ''} onPanel={choosePanel} pollBadge={openPolls} handsCount={handsCount} chatBadge={unread} roomsBadge={m.myRoom > 0 && !(open && panel === 'rooms') ? 1 : 0} />
        <VideoGrid name={name} isHost={isHost} local={m.localView} mic={m.mic} cam={m.cam} sharing={m.sharing} hand={m.hand} remotes={m.remotes} hostId={m.hostId} hands={m.hands} canSee={m.canSee} netQ={m.netQ} />
        {open && (
          <div className={'sheetwrap' + (closing ? ' out' : '')} onMouseDown={(e) => { if (e.target === e.currentTarget) closePanel(); }}>
          <aside className={'side sheet' + (panel === 'board' ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={TITLES[panel]}>
            <div className="sidehead">{TITLES[panel]}{panel === 'people' ? ` (${people})` : ''}
              <button className="linkbtn" onClick={closePanel}>Close</button></div>
            {panel === 'board' && <Whiteboard strokes={m.wb} canDraw={m.canDraw()} isHost={isHost} canMod={m.canMod} allow={m.wbAllow} onStroke={m.wbStroke} onClear={m.wbClear} onAllow={m.wbSetAllow} />}
            {panel === 'chat' && <Chat messages={m.messages} onSend={m.sendMessage} onFile={m.sendFile} />}
            {panel === 'people' && <People onAttend={m.downloadAttendance} myId={m.myId} canMod={m.canMod} cohosts={m.cohosts} onCohost={m.setCohost} mode={m.mode} onMode={m.setMode} waiting={m.waiting} onAdmit={m.admit} name={name} isHost={isHost} remotes={m.remotes} hostId={m.hostId} mic={m.mic} cam={m.cam} actions={m.actions} hands={m.hands} onLower={m.lowerHand} reqs={m.reqs} onAsk={m.askUser} />}
            {panel === 'polls' && <Polls polls={m.polls} isHost={isHost} myId={m.myId} onCreate={m.createPoll} onVote={m.votePoll} onClose={m.closePoll} />}
            {panel === 'rooms' && <Rooms isHost={isHost} rooms={m.rooms} myRoom={m.myRoom} people={people} hostId={m.hostId} remotes={m.remotes} onSplit={m.splitRooms} onAssign={m.setRoomsMap} onMove={m.moveToRoom} onVisit={m.visitRoom} onClose={m.closeRooms} />}
          </aside>
          </div>
        )}
      </div>
      <div className="floaters">{m.floats.map((f) => <span key={f.id} className="floater" style={{ left: f.x + '%' }}>{f.e}<small>{f.who}</small></span>)}</div>
      <div className="snacks" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className="snack slide-up"><span className="snackic">{{ chat: <ChatIcon size={18} />, join: <PeopleIcon size={18} />, leave: <PeopleIcon size={18} />, hand: <HandIcon size={18} />, poll: <PollIcon size={18} />, ask: <MicIcon size={18} /> }[t.icon]}</span><span>{t.text}</span></div>)}
      </div>
      {m.cc && (
        <div className="captions">
          <div className="capmeta"><span>Live captions</span>
            <select value={m.ccLang} onChange={(e) => m.setCcLang(e.target.value)} title="The language you speak">
              {LANGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <select value={m.trLang} onChange={(e) => m.setTrLang(e.target.value)} title="Translate other people's captions into this language (on your device)">
              <option value="">Translate: off</option>{TR.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select></div>
          {m.trLang && <div className="note">{{ unsupported: 'Translation needs a recent desktop Chrome (on-device Translator). Showing original captions.', loading: 'Preparing the language packs on this device...', needgesture: 'Chrome needs you to pick the language again to download the pack.', pair: 'This language pair is not available on this device. Showing the original.', ok: 'Translated on your device. Nothing is sent to a server.' }[m.trStat] || ''}</div>}
          <div className={'ccstat ' + m.ccStat}>{{ unsupported: 'This browser cannot do live captions (use Chrome or Edge).', insecure: 'Captions need a secure (https) page.', muted: 'Your mic is muted, so your speech is not captioned.', starting: 'Starting captions...', listening: 'Listening (' + m.ccLang + ')', hearing: 'Hearing you', blocked: 'Captions blocked. Allow the microphone and speech service for this site, then toggle CC.', retrying: 'Speech service interrupted, retrying...' }[m.ccStat] || ''}</div>
          {Object.keys(m.ccPeerBad).length > 0 && <div className="note">{Object.keys(m.ccPeerBad).map((id) => (m.remotes[id] && m.remotes[id].name) || 'Someone').join(', ')}: this device cannot caption speech, so their words will not appear.</div>}
          {m.ccErr && <div className="note">{m.ccErr}</div>}
          {!m.ccErr && m.caps.length === 0 && <span className="muted">Listening... speak and your words show here.</span>}
          {m.caps.map((c) => <div key={c.name} className="cap"><b>{c.name}:</b> {[...c.finals, c.interim].filter(Boolean).join(' ')}</div>)}
        </div>
      )}
      <Dock onReact={m.react} canShare={canShare} onNoShare={() => pop("Screen sharing isn't available on mobile browsers. Use a laptop to present.", 'ask')} mic={m.mic} cam={m.cam} isHost={isHost} sharing={m.sharing} onShare={m.startShare} cc={m.cc} onCC={m.toggleCC}
        hand={m.hand} onHand={m.toggleHand} onMic={m.toggleMic} onCam={m.toggleCam}
        onEnd={() => (isHost ? setConfirmEnd(true) : onExit())} />
      {m.ask && (
        <div className="askbar slide-up" role="alert">
          <span>The host asks you to {m.ask.kind === 'mic' ? 'unmute your mic' : 'turn on your camera'}.</span>
          <button className="btn primary small" onClick={() => m.answerAsk(true)}>Accept</button>
          <button className="btn small" onClick={() => m.answerAsk(false)}>Decline</button>
        </div>
      )}
      {confirmEnd && (
        <div className="overlay fade-in"><div className="card slide-up">
          <h2>Leave or end?</h2>
          <p className="muted">You are the host. {m.nextHostName ? `If you leave, ${m.nextHostName} becomes host and the meeting keeps going. You can take host back by reopening this link in this browser.` : 'Nobody else is here, so leaving ends the meeting.'}</p>
          <div className="stack">
            {m.nextHostName && <button className="btn primary" onClick={leaveHost}>Leave meeting</button>}
            <button className="btn danger" onClick={end}>End meeting for all</button>
            <button className="btn ghost" onClick={() => setConfirmEnd(false)}>Cancel</button></div>
        </div></div>
      )}
    </div>
  );
}
