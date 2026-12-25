import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MicIcon, MicOffIcon, VideoIcon, VideoOffIcon, PresentIcon, ChatIcon, PeopleIcon, EndIcon, HandIcon, PollIcon, RoomsIcon, BoardIcon, FlipIcon } from './Icons.jsx';

// Left rail = class tools. Floating dock = call controls.
export function Rail({ panel, onPanel, pollBadge, handsCount, chatBadge = 0, roomsBadge = 0 }) {
  const t = (id, label, Icon, badge) => (
    <button key={id} className={'railbtn' + (panel === id ? ' active' : '')} onClick={() => onPanel(id)} title={label}>
      <Icon size={22} /><span>{label}</span>{badge > 0 && <i className="dot">{badge > 9 ? '9+' : badge}</i>}
    </button>
  );
  return (
    <nav className="rail">
      {t('people', 'People', PeopleIcon, handsCount)}
      {t('chat', 'Chat', ChatIcon, chatBadge)}
      {t('polls', 'Polls', PollIcon, pollBadge)}
      {t('rooms', 'Rooms', RoomsIcon, roomsBadge)}
      {t('board', 'Board', BoardIcon, 0)}
    </nav>
  );
}

const Chevron = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
);

const EMOJI = ['\u{1F44D}', '\u{1F44F}', '\u2764\uFE0F', '\u{1F602}', '\u{1F62E}', '\u{1F389}'];
export default function Dock({ onReact, canShare = true, onNoShare, mic, cam, isHost, sharing, onShare, hand, onHand, onMic, onCam, onEnd, canFlip = false, onFlip, micList, camList, micId, camId, onPickDevice }) {
  const [tray, setTray] = useState(false);
  // The device lists belong to the mic and camera buttons themselves: a small arrow on the button's top
  // right corner opens its list upward, right-aligned to the button. Nothing floats over the video any more.
  const [openDev, setOpenDev] = useState(null);
  const [pop, setPop] = useState(null);
  const popRef = useRef(null);
  useEffect(() => {
    if (!openDev) return undefined;
    const off = (e) => {
      const t = e.target;
      if (popRef.current && popRef.current.contains(t)) return;
      if (t && t.closest && t.closest('.devwrap')) return;
      setOpenDev(null);
    };
    const esc = (e) => { if (e.key === 'Escape') setOpenDev(null); };
    const re = () => setOpenDev(null);
    document.addEventListener('pointerdown', off);
    document.addEventListener('keydown', esc);
    window.addEventListener('resize', re);
    window.addEventListener('scroll', re, true);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc); window.removeEventListener('resize', re); window.removeEventListener('scroll', re, true); };
  }, [openDev]);

  const openPicker = (kind, el) => {
    if (openDev === kind) { setOpenDev(null); return; }
    const r = el.getBoundingClientRect();
    // Never wider than the screen allows, and the panel's left edge is clamped so it stays fully visible
    // on a narrow phone instead of hanging off the edge.
    const width = Math.min(320, Math.max(176, window.innerWidth - 16));
    const left = Math.max(8, Math.min(r.right - width, window.innerWidth - 8 - width));
    setPop({ left, bottom: Math.max(8, window.innerHeight - r.top + 10), width });
    setOpenDev(kind);
  };

  const listOf = (kind) => (kind === 'audio' ? micList : camList) || [];
  const curOf = (kind) => (kind === 'audio' ? micId : camId);
  const hasChoices = (kind) => listOf(kind).length >= 2 || (kind === 'video' && canFlip);
  const wrap = (kind, btn) => (
    <div className={'devwrap' + (openDev === kind ? ' open' : '')} key={kind}>
      {btn}
      {hasChoices(kind) && (
        <button type="button" className="devcaret" aria-label={kind === 'audio' ? 'Choose microphone' : 'Choose camera'}
          aria-haspopup="menu" aria-expanded={openDev === kind} title={kind === 'audio' ? 'Choose microphone' : 'Choose camera'}
          onClick={(e) => openPicker(kind, e.currentTarget.parentElement)}><Chevron /></button>
      )}
    </div>
  );

  const micBtn = <button className={'round ' + (mic ? '' : 'off')} onClick={onMic} title={mic ? 'Mute' : 'Unmute'} aria-label={mic ? 'Mute microphone' : 'Unmute microphone'}>{mic ? <MicIcon /> : <MicOffIcon />}</button>;
  const camBtn = <button className={'round ' + (cam ? '' : 'off')} onClick={onCam} title={cam ? 'Turn off camera' : 'Turn on camera'} aria-label={cam ? 'Turn off camera' : 'Turn on camera'}>{cam ? <VideoIcon /> : <VideoOffIcon />}</button>;
  const rows = openDev ? listOf(openDev) : [];
  return (
    <div className="dock">
      {tray && <div className="reacttray">{EMOJI.map((e) => <button key={e} onClick={() => { onReact(e); setTray(false); }}>{e}</button>)}</div>}
      {openDev && pop && createPortal((
        <div className="devpop" role="menu" ref={popRef} style={{ left: pop.left + 'px', bottom: pop.bottom + 'px', width: pop.width + 'px' }}>
          <span className="devhead">{openDev === 'audio' ? 'Microphone' : 'Camera'}</span>
          {rows.map((d) => (
            <button key={d.id} type="button" role="menuitemradio" aria-checked={d.id === curOf(openDev)}
              className={'devitem' + (d.id === curOf(openDev) ? ' on' : '')}
              onClick={() => { if (onPickDevice) onPickDevice(openDev, d.id); setOpenDev(null); }}>{d.label}{d.id === curOf(openDev) ? ' \u2713' : ''}</button>
          ))}
          {openDev === 'video' && canFlip && (
            <button type="button" role="menuitem" className="devitem fliprow" onClick={() => { if (onFlip) onFlip(); setOpenDev(null); }}><FlipIcon size={15} /> Switch camera</button>
          )}
          {!rows.length && !(openDev === 'video' && canFlip) && <span className="devempty">No other device found</span>}
        </div>
      ), document.body)}
      {wrap('audio', micBtn)}
      {wrap('video', camBtn)}
      {canFlip && <button className="round" onClick={onFlip} title="Switch camera" aria-label="Switch camera"><FlipIcon /></button>}
      <button className={'round ' + (tray ? 'active' : '')} onClick={() => setTray(!tray)} title="Reactions" aria-label="Reactions">{'\u{1F642}'}</button>
      <button className={'round ' + (hand ? 'active' : '')} onClick={onHand} title={hand ? 'Lower hand' : 'Raise hand'}><HandIcon /></button>
      <button className={'round ' + (sharing ? 'active' : '')} onClick={canShare ? onShare : onNoShare} title={canShare ? (sharing ? 'Stop presenting' : 'Present your screen') : 'Screen sharing is not available on mobile browsers'} style={canShare ? undefined : { opacity: 0.45 }}><PresentIcon /></button>
      <button className="round end" onClick={onEnd} title={isHost ? 'End meeting for all' : 'Leave'}><EndIcon /></button>
    </div>
  );
}
