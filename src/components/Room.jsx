import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
import Select from './Select.jsx';
import SettingsButton from './SettingsButton.jsx';
import { loadPrefs } from '../settings.js';
import { startPipCompositor, watchSpeaking } from '../pipCanvas.js';
import { inviteLink } from '../utils.js';
import { isApp, noShareReason } from '../native.js';
import { ChatIcon, PeopleIcon, HandIcon, PollIcon, MicIcon, MicOffIcon, VideoIcon, VideoOffIcon, EndIcon, FlipIcon } from './Icons.jsx';

const PHONE = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches && Math.min(window.screen.width, window.screen.height) < 820;
const TITLES = { chat: 'Chat', people: 'People', polls: 'Polls', rooms: 'Breakout rooms', board: 'Whiteboard' };

export default function Room({ name, code, isHost: isHostProp, claim, stream, onExit }) {
  const m = useMeeting({ name, code, isHost: isHostProp, claim, stream });
  const isHost = m.isHost;
  const [panel, setPanel] = useState('chat');
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const closePanel = () => { if (closing) return; setClosing(true); setTimeout(() => { setOpen(false); setClosing(false); }, 170); };
  const [copied, setCopied] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [backAsk, setBackAsk] = useState(false);
  // Android app back button: close the open panel or dialog first, otherwise ask before leaving.
  const backRef = useRef(null);
  backRef.current = () => { if (confirmEnd) { setConfirmEnd(false); return true; } if (open) { closePanel(); return true; } setConfirmEnd(true); return true; };
  useEffect(() => { window.meetlyBack = () => backRef.current(); return () => { delete window.meetlyBack; }; }, []);

  // Picture-in-Picture: a floating mini-call window. Document PiP (recent Chrome/Edge desktop) shows live tiles
  // for everyone; elsewhere it falls back to the browser's single-video PiP. The media-session handler below lets
  // Chrome open it automatically when the tab goes to the background, where the browser allows that.
  // Wide screens (tablet, laptop, unfolded foldable) dock the panel beside the video grid; phones keep the centred sheet. Follows live resize and fold changes.
  const [dock, setDock] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 761px)').matches);
  useEffect(() => { const mq = window.matchMedia('(min-width: 761px)'); const f = () => setDock(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, []);
  const [dockWide, setDockWide] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 1000px)').matches);
  useEffect(() => { const mq = window.matchMedia('(min-width: 1000px)'); const f = () => setDockWide(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, []);
  const [pipWin, setPipWin] = useState(null);
  const [pipSpk, setPipSpk] = useState(() => new Set());
  const [pipVideo, setPipVideo] = useState(false);
  const comp = useRef(null);
  const tilesRef = useRef(() => []);
  tilesRef.current = () => [{ id: 'me', stream: m.localView, name, cam: m.cam, mic: m.mic, you: true }, ...Object.entries(m.remotes).map(([id, r]) => ({ id, stream: r.stream, name: r.name || (id === m.hostId ? 'Host' : 'Guest'), cam: r.cam !== false, mic: r.mic !== false }))];
  // Browser back and the Android swipe-back gesture would navigate away and end the call. One guard entry is
  // pushed when the room opens, so a back gesture lands here instead: it asks, and Stay re-arms the same guard
  // so a second back asks again. Outside a call no guard is present, so normal back navigation is untouched.
  useEffect(() => {
    const arm = () => { try { history.pushState({ meetlyCall: 1 }, ''); } catch {} };
    arm();
    const onPop = () => setBackAsk(true);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const stayInCall = () => { setBackAsk(false); try { history.pushState({ meetlyCall: 1 }, ''); } catch {} };
  const leaveFromBack = () => { setBackAsk(false); if (isHost) setConfirmEnd(true); else onExit(); };
  const hasDocPip = typeof window !== 'undefined' && !!(window.documentPictureInPicture && window.documentPictureInPicture.requestWindow);
  useEffect(() => { if (!pipWin) return undefined; return watchSpeaking(() => tilesRef.current(), setPipSpk); }, [pipWin]);
  const ensureComp = () => { if (!comp.current) comp.current = startPipCompositor(() => tilesRef.current()); return comp.current; };
  const dropComp = () => { if (comp.current) { comp.current.stop(); comp.current = null; } setPipVideo(false); };
  useEffect(() => () => { if (comp.current) comp.current.stop(); }, []);
  // Prepare the canvas video ahead of time on browsers that auto-enter PiP from the media session (no user tap at that moment).
  useEffect(() => { if (!hasDocPip && document.pictureInPictureEnabled) { ensureComp(); return () => dropComp(); } return undefined; }, []);
  // Always automatic: entered when the person leaves the tab or app. Closing the window never ends the call.
  const openPip = async () => {
    if (pipWin) return;
    if (document.pictureInPictureElement) return;
    try {
      if (window.documentPictureInPicture && window.documentPictureInPicture.requestWindow) {
        const w = await window.documentPictureInPicture.requestWindow({ width: 380, height: 260, copyStyleSheets: true });
        // Inline the PiP's own rules first so the window is styled even if the copied
        // stylesheet is slow or blocked; the full sheet follows for fonts and extras.
        const st = w.document.createElement('style');
        st.textContent = 'body.pipbody{margin:0;background:#0e1514;font-family:Manrope,system-ui,sans-serif}.piproot{display:flex;flex-direction:column;height:100vh}.pipgrid{display:flex;flex-wrap:wrap;gap:6px;padding:6px;flex:1;min-height:0;box-sizing:border-box;align-content:center;justify-content:center}.pipctrls{display:flex;gap:6px;justify-content:center;align-items:center;padding:6px 6px 8px}.pipbtn{width:34px;height:34px;border-radius:50%;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.1);color:#e8e4da;display:flex;align-items:center;justify-content:center;cursor:pointer}.pipbtn.off{background:#b3261e;border-color:#b3261e;color:#fff}.pipbtn.end{background:#b3261e;border-color:#b3261e;color:#fff;width:42px;border-radius:17px}.piptile{position:relative;flex:1 1 42%;min-width:110px;max-height:46vh;aspect-ratio:4/3;border-radius:10px;overflow:hidden;background:#000}.piptile video{width:100%;height:100%;object-fit:contain;background:#05080a;display:block}.piptile.spk{box-shadow:inset 0 0 0 3px #6fd3cc}.pipavatar{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:34px;color:#e8e4da;background:#1d2a28}.piplabel{position:absolute;left:6px;bottom:4px;font-size:11px;color:#fff;text-shadow:0 1px 2px #000;max-width:90%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}';
        w.document.head.appendChild(st);
        [...document.styleSheets].forEach((s) => {
          try {
            if (s.href) { const l = w.document.createElement('link'); l.rel = 'stylesheet'; l.href = s.href; w.document.head.appendChild(l); }
            else if (s.ownerNode) w.document.head.appendChild(s.ownerNode.cloneNode(true));
          } catch {}
        });
        w.document.documentElement.className = document.documentElement.className;
        Object.keys(document.documentElement.dataset).forEach((k) => { w.document.documentElement.dataset[k] = document.documentElement.dataset[k]; });
        w.document.body.className = 'pipbody';
        setPipWin(w);
        w.addEventListener('pagehide', () => setPipWin(null));
      } else {
        // Android Chrome / Safari: float one canvas that holds every tile (fitted, with speaker ring and "You").
        const c = ensureComp(); await c.ready;
        if (c.video.requestPictureInPicture) {
          await c.video.requestPictureInPicture();
          
        }
      }
    } catch {}
  };

  // Keep the call usable in the background: lock-screen / notification controls and auto Picture-in-Picture where the browser has them.
  const ctl = useRef({});
  useEffect(() => { if (m.shareDenied) pop('The host declined your screen share.', 'ask'); }, [m.shareDenied]);
  // A microphone or camera that would not switch says why, instead of leaving the button unchanged.
  useEffect(() => { if (m.devErr) pop(m.devErr, 'ask'); }, [m.devErr]); ctl.current = { mic: m.toggleMic, cam: m.toggleCam, leave: () => setConfirmEnd(true), pip: openPip };
  useEffect(() => {
    const ms = navigator.mediaSession; if (!ms) return undefined;
    const set = (a, f) => { try { ms.setActionHandler(a, f); } catch {} };
    try { ms.metadata = new window.MediaMetadata({ title: 'Meetly call', artist: code, album: 'Meetly' }); ms.playbackState = 'playing'; } catch {}
    set('togglemicrophone', () => ctl.current.mic());
    set('togglecamera', () => ctl.current.cam());
    set('hangup', () => ctl.current.leave());
    // The browser fires this action on its own automatic picture-in-picture. It is still the same
    // preference: with the setting off, nothing pops the call out, including this path.
    set('enterpictureinpicture', () => { if (loadPrefs().autoPip) ctl.current.pip(); });
    return () => { ['togglemicrophone', 'togglecamera', 'hangup', 'enterpictureinpicture'].forEach((x) => set(x, null)); try { ms.metadata = null; ms.playbackState = 'none'; } catch {} };
  }, [code]);
  // Keep the screen awake during a call where the browser allows it: Chrome on Android, Chrome and Edge on
  // desktop. iOS Safari has no Screen Wake Lock API, so there the screen can still sleep - nothing pretends
  // otherwise. The browser drops the lock whenever the page goes to the background, so it is re-requested on
  // the way back.
  useEffect(() => {
    let lock = null; let dead = false;
    const want = async () => {
      if (dead || !navigator.wakeLock || document.visibilityState !== 'visible') return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (lock && lock.addEventListener) lock.addEventListener('release', () => { lock = null; });
      } catch { /* refused: the screen sleeps as usual, the call itself is unaffected */ }
    };
    want();
    const onVis = () => { if (document.visibilityState === 'visible' && !lock) want(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { dead = true; document.removeEventListener('visibilitychange', onVis); try { lock && lock.release(); } catch {} };
  }, []);
  // Browsers can refuse to start remote audio before the first tap on the page. One gesture anywhere plays
  // every remote track that was held back, so audio never depends on which button someone happened to press.
  useEffect(() => {
    const kick = () => { document.querySelectorAll('audio[data-meetly-audio]').forEach((a) => { if (a.paused) a.play().catch(() => {}); }); };
    document.addEventListener('pointerdown', kick);
    document.addEventListener('keydown', kick);
    return () => { document.removeEventListener('pointerdown', kick); document.removeEventListener('keydown', kick); };
  }, []);
  // Leaving the tab: try to float the call. Browsers usually only allow this from the media-session action, so a failure here is silent and the call just keeps running.
  useEffect(() => {
    const vis = () => { if (document.visibilityState === 'hidden' && loadPrefs().autoPip) ctl.current.pip(); };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, []);
  // Switching the setting off mid-call closes a small window that is already open, so "off" means off
  // immediately rather than from the next tab switch.
  useEffect(() => {
    const onPrefs = (e) => { const p = e && e.detail; if (p && p.autoPip === false && pipWin) { try { pipWin.close(); } catch {} setPipWin(null); } };
    window.addEventListener('meetly-prefs', onPrefs);
    return () => window.removeEventListener('meetly-prefs', onPrefs);
  }, [pipWin]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(inviteLink(code)); } catch { window.prompt && window.prompt('Copy this link', inviteLink(code)); }
    setCopied(true); setTimeout(() => setCopied(false), 1800);
  };
  const choosePanel = (p) => { if (open && panel === p) closePanel(); else { setPanel(p); setOpen(true); setClosing(false); if (p === 'board' && isHost) m.wbOpen(); } };
  useEffect(() => { if (!open) return undefined; const k = (e) => { if (e.key === 'Escape') closePanel(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open, closing]);
  const end = () => { m.endForAll(); setTimeout(onExit, 300); };
  const leaveHost = () => { if (m.leaveAsHost()) setTimeout(onExit, 600); else end(); };
  // The whiteboard needs room: docked from 1000px up, a centred sheet on narrower tablets and foldables.
  const docked = dock && (panel !== 'board' || dockWide);
  // One source of truth for who is actually here: a tile that is only holding a place for a reconnecting
  // person is not counted as present, and is shown as such.
  const remotesArr = Object.values(m.remotes);
  const reconnectingN = remotesArr.filter((r) => r.reconnecting).length;
  const people = 1 + remotesArr.filter((r) => !r.reconnecting).length;
  const othersHere = people > 1;
  const openPolls = m.polls.filter((p) => p.open && p.votes[m.myId || 'self'] === undefined).length;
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
    if (others.length && !chatOpen) {
      others.forEach((x) => pop(`${x.from}: ${x.text || (x.file ? 'sent a file' : '')}`.slice(0, 90), 'chat'));
      setUnread((u) => u + others.length);
    }
  }, [m.messages.length, chatOpen]);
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
  const wbPingSeen = useRef(0);
  useEffect(() => {
    if (m.wbOpenPing > wbPingSeen.current) { wbPingSeen.current = m.wbOpenPing; if (!isHost) { setPanel('board'); setOpen(true); setClosing(false); } }
  }, [m.wbOpenPing]);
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
        <span className="role">{isHost ? 'Host' : 'Member'} - {people} here{reconnectingN ? `, ${reconnectingN} reconnecting` : ''}</span>
        {m.myRoom > 0 && <span className="role">Breakout room {m.myRoom}</span>}
        {m.sharing && <span className="presenting-banner">You are presenting <button className="btn small danger" onClick={m.stopShare}>Stop</button></span>}
        {m.status === 'connecting' && <span className="muted">Connecting...</span>}{!isHost && m.link === 'connecting' && m.status === 'live' && !m.remotes[m.hostId] && <span className="muted">Reaching the host...</span>}
        {!isHost && m.link === 'waiting' && <span className="waitbar" role="status" aria-live="polite">Waiting for the host... <button className="btn small" onClick={m.retryLink}>Retry now</button></span>}
        {!isHost && m.link === 'reconnecting' && <span className="waitbar" role="status" aria-live="polite">The host&apos;s connection dropped. Reconnecting - your call with everyone else keeps running. <button className="btn small" onClick={m.retryLink}>Retry now</button></span>}
        {isHost && m.roomNotice && <span className="waitbar" role="status" aria-live="polite">{m.roomNotice}</span>}{!PHONE && m.cam && <Select className="fxsel" label="Background effect" value={m.effect} onChange={m.chooseEffect} options={[{ value: 'none', label: 'Background: none' }, ...Object.entries(BACKGROUNDS).map(([k, v]) => ({ value: k, label: v }))]} />}
        {m.effErr && <span className="muted">{m.effErr}</span>}
        <span style={{ marginLeft: 'auto' }}><SettingsButton live={{ isHost, hs: m.hs, setHs: m.setHs, }} /></span></div>
      <div className="stage">
        <Rail panel={open ? panel : ''} onPanel={choosePanel} pollBadge={openPolls} handsCount={handsCount} chatBadge={unread} roomsBadge={m.myRoom > 0 && !(open && panel === 'rooms') ? 1 : 0} />
        <div className="gridhost">
          <VideoGrid name={name} isHost={isHost} local={m.localView} mic={m.mic} cam={m.cam} sharing={m.sharing} hand={m.hand} remotes={m.remotes} hostId={m.hostId} hands={m.hands} canSee={m.canSee} netQ={m.netQ} floats={m.floats} mirror={m.facing !== 'environment'} onFlip={m.canFlip && m.cam ? m.flipCam : undefined} />
        </div>
        {open && (
          <div className={docked ? 'dockwrap' : 'sheetwrap' + (closing ? ' out' : '')} onMouseDown={(e) => { if (!docked && e.target === e.currentTarget) closePanel(); }}>
          <aside className={docked ? 'side docked' + (closing ? ' out' : '') + (panel === 'board' ? ' bigdock' : '') : 'side sheet' + (panel === 'board' ? ' wide' : '')} role="dialog" aria-modal={docked ? undefined : 'true'} aria-label={TITLES[panel]}>
            <div className="sidehead">{TITLES[panel]}{panel === 'people' ? ` (${people})` : ''}
              <button className="linkbtn" onClick={closePanel}>Close</button></div>
            {panel === 'board' && <Whiteboard strokes={m.wb} canDraw={m.canDraw()} isHost={isHost} canMod={m.canMod} allow={m.wbAllow} onStroke={m.wbStroke} onClear={m.wbClear} onAllow={m.wbSetAllow} onUndo={m.wbUndo} onRedo={m.wbRedo} canRedo={m.wbRedoLen > 0} onItem={m.wbItem} onDel={m.wbDel} page={m.wbPageNo} onPage={m.wbPage} lasers={m.wbLasers} onLaser={m.wbLaser} me={m.myId} ver={m.wbVer} who={(id) => (id === 'me' ? 'You' : (m.remotes[id] && m.remotes[id].name) || (id === m.hostId ? 'Host' : 'Guest'))} />}
            {panel === 'chat' && (m.canChat() ? <Chat messages={m.messages} onSend={m.sendMessage} onFile={m.sendFile} /> : <div className="note" style={{ margin: 16 }}>The host turned chat off for this meeting.</div>)}
            {panel === 'people' && <People onAttend={m.downloadAttendance} myId={m.myId} canMod={m.canMod} cohosts={m.cohosts} onCohost={m.setCohost} mode={m.mode} onMode={m.setMode} waiting={m.waiting} onAdmit={m.admit} name={name} isHost={isHost} remotes={m.remotes} hostId={m.hostId} mic={m.mic} cam={m.cam} actions={m.actions} hands={m.hands} onLower={m.lowerHand} reqs={m.reqs} onAsk={m.askUser} can={m.can} hs={m.hs} />}
            {panel === 'polls' && <Polls polls={m.polls} isHost={isHost} myId={m.myId} onCreate={m.createPoll} onVote={m.votePoll} onClose={m.closePoll} />}
            {panel === 'rooms' && <Rooms isHost={isHost} rooms={m.rooms} myRoom={m.myRoom} people={people} hostId={m.hostId} remotes={m.remotes} onSplit={m.splitRooms} onAssign={m.setRoomsMap} onMove={m.moveToRoom} onVisit={m.visitRoom} onClose={m.closeRooms} />}
          </aside>
          </div>
        )}
      </div>
      <div className="snacks" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className="snack slide-up"><span className="snackic">{{ chat: <ChatIcon size={18} />, join: <PeopleIcon size={18} />, leave: <PeopleIcon size={18} />, hand: <HandIcon size={18} />, poll: <PollIcon size={18} />, ask: <MicIcon size={18} /> }[t.icon]}</span><span>{t.text}</span></div>)}
      </div>
      {pipWin && createPortal(
        <div className="piproot">
          <div className="pipgrid">
            <PipTile stream={m.localView} name="You" mic={m.mic} cam={m.cam} mirror speaking={pipSpk.has('me')} />
            {Object.entries(m.remotes).map(([id, r]) => <PipTile key={id} stream={r.stream} name={r.name || (id === m.hostId ? 'Host' : 'Guest')} mic={r.mic !== false} cam={r.cam !== false} speaking={pipSpk.has(id)} />)}
          </div>
          <div className="pipctrls">
            <button className={'pipbtn' + (m.mic ? '' : ' off')} onClick={m.toggleMic} title={m.mic ? 'Mute' : 'Unmute'} aria-label={m.mic ? 'Mute microphone' : 'Unmute microphone'}>{m.mic ? <MicIcon size={16} /> : <MicOffIcon size={16} />}</button>
            <button className={'pipbtn' + (m.cam ? '' : ' off')} onClick={m.toggleCam} title={m.cam ? 'Turn off camera' : 'Turn on camera'} aria-label={m.cam ? 'Turn off camera' : 'Turn on camera'}>{m.cam ? <VideoIcon size={16} /> : <VideoOffIcon size={16} />}</button>
            <button className="pipbtn end" onClick={() => (isHost ? leaveHost() : onExit())} title={isHost ? 'Leave meeting' : 'Leave'} aria-label={isHost ? 'Leave meeting' : 'Leave'}><EndIcon size={16} /></button>
          </div>
        </div>,
        pipWin.document.body
      )}
      <Dock onReact={m.react} canShare={canShare} onNoShare={() => pop(noShareReason(), 'ask')} mic={m.mic} cam={m.cam} isHost={isHost} sharing={m.sharing} onShare={async () => { const r = await m.requestShare(); if (typeof r === 'string') pop(r, 'ask'); }} 
        hand={m.hand} onHand={m.toggleHand} onMic={m.toggleMic} onCam={m.toggleCam}
        canFlip={m.canFlip && m.cam}
        onFlip={m.flipCam}
        micList={m.devs.mics} camList={m.devs.cams} micId={m.picked.audio} camId={m.picked.video} onPickDevice={m.pickDevice}
        onEnd={() => (isHost ? setConfirmEnd(true) : onExit())} />
      {Object.entries(m.shareReqs).map(([id, n]) => (
        <div className="askbar slide-up" role="alert" key={id}>
          <span>{n} wants to share their screen.</span>
          <button className="btn primary small" onClick={() => m.answerShareReq(id, true)}>Allow</button>
          <button className="btn small" onClick={() => m.answerShareReq(id, false)}>Decline</button>
        </div>
      ))}
      {m.shareGrant && !m.sharing && (
        <div className="askbar slide-up" role="alert"><span>You can present now.</span><button className="btn primary small" onClick={async () => { const r = await m.startGrantedShare(); if (typeof r === 'string') pop(r, 'ask'); }}>Share screen</button></div>
      )}
      {m.micLocked && <div className="askbar slide-up" role="status"><span>The host muted you. Raise a hand to ask to speak.</span><button className="btn small" onClick={m.toggleHand}>{m.hand ? 'Hand raised' : 'Raise hand'}</button></div>}
      {backAsk && (
        <div className="overlay fade-in"><div className="card slide-up">
          <h2>Leave the meeting?</h2>
          <p className="muted">The back button would take you out of the call. Stay keeps you in exactly as you are.</p>
          <div className="stack">
            <button className="btn primary" onClick={stayInCall}>Stay</button>
            <button className="btn danger" onClick={leaveFromBack}>Leave</button></div>
        </div></div>
      )}
      {confirmEnd && (
        <div className="overlay fade-in"><div className="card slide-up">
          <h2>Leave or end?</h2>
          <p className="muted">You are the host. {othersHere ? (m.nextHostName ? `If you leave, ${m.nextHostName} becomes host and the meeting keeps going. You can take host back by reopening this link in this browser.` : 'Someone else is still in the meeting. If you leave, the meeting stays open for them.') : 'Nobody else is here, so leaving ends the meeting.'}</p>
          <div className="stack">
            {othersHere && <button className="btn primary" onClick={leaveHost}>Leave meeting</button>}
            <button className="btn danger" onClick={end}>End meeting for all</button>
            <button className="btn ghost" onClick={() => setConfirmEnd(false)}>Cancel</button></div>
        </div></div>
      )}
    </div>
  );
}

// One live tile inside the Picture-in-Picture window. Clones the stream, so the main grid is untouched.
function PipTile({ stream, name, mic, cam, mirror = false, speaking = false }) {
  const r = useRef();
  useEffect(() => {
    const v = r.current;
    if (v) { v.srcObject = stream || null; if (stream) v.play().catch(() => {}); }
  }, [stream]);
  return (
    <div className={'piptile' + (speaking ? ' spk' : '')}>
      <video ref={r} autoPlay playsInline muted style={{ opacity: cam ? 1 : 0, transform: mirror ? 'scaleX(-1)' : undefined }} />
      {!cam && <div className="pipavatar">{((name || '?')[0] || '?').toUpperCase()}</div>}
      <span className="piplabel">{mic ? '' : '\u{1F507} '}{name}</span>
    </div>
  );
}
