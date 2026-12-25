import { useEffect, useState } from 'react';
import { MicIcon, MicOffIcon, VideoIcon, VideoOffIcon, PresentIcon, ChatIcon, PeopleIcon, EndIcon, HandIcon, PollIcon, RoomsIcon, BoardIcon, PipIcon, FlipIcon } from './Icons.jsx';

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

// The microphone and camera pickers live at the top right of the video area, not tucked under the call
// buttons at the bottom: they are settings for the call, not call controls, and they have to be readable
// on a light background too.
export function DevicePickers({ micList, camList, micId, camId, onPick, canFlip = false, onFlip }) {
  const [open, setOpen] = useState(null);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (!e.target.closest || !e.target.closest('.devwrap')) setOpen(null); };
    document.addEventListener('pointerdown', off);
    return () => document.removeEventListener('pointerdown', off);
  }, [open]);
  const name = (list, cur, kind) => { const d = (list || []).find((x) => x.id === cur); return d ? d.label : (kind === 'audio' ? 'Microphone' : 'Camera'); };
  const group = (kind, list, cur, Icon) => {
    if (!list || list.length < 2) return null;
    const isMic = kind === 'audio';
    return (
      <div className="devwrap" key={kind}>
        <button className={'devbtn' + (open === kind ? ' on' : '')} onClick={() => setOpen(open === kind ? null : kind)}
          title={(isMic ? 'Change microphone' : 'Change camera') + ': ' + name(list, cur, kind)}
          aria-label={isMic ? 'Change microphone' : 'Change camera'} aria-expanded={open === kind} aria-haspopup="menu">
          <Icon size={16} /><span className="devname">{name(list, cur, kind)}</span><span className="caret">▾</span>
        </button>
        {open === kind && (
          <div className="devpanel" role="menu">
            {list.map((d) => (
              <button key={d.id} role="menuitemradio" aria-checked={d.id === cur} className={'devitem' + (d.id === cur ? ' on' : '')}
                onClick={() => { onPick(kind, d.id); setOpen(null); }}>{d.label}{d.id === cur ? ' ✓' : ''}</button>
            ))}
          </div>
        )}
      </div>
    );
  };
  return (
    <div className="devdock">
      {canFlip && (
        <button className="devbtn" onClick={onFlip} title="Switch between the front and back camera" aria-label="Switch camera">
          <FlipIcon size={16} /><span className="devname">Switch camera</span>
        </button>
      )}
      {group('audio', micList, micId, MicIcon)}{group('video', camList, camId, VideoIcon)}
    </div>
  );
}

const EMOJI = ['\u{1F44D}', '\u{1F44F}', '\u2764\uFE0F', '\u{1F602}', '\u{1F62E}', '\u{1F389}'];
export default function Dock({ onReact, canShare = true, onNoShare, mic, cam, isHost, sharing, onShare, hand, onHand, onMic, onCam, onEnd, canPip = false, onPip, canFlip = false, onFlip, micList, camList, micId, camId, onPickDevice }) {
  const [tray, setTray] = useState(false);
  // A chevron beside the mic or camera only when there is something to choose between, and only on
  // pointer-first machines (a phone has one mic and uses the flip for its cameras).
  const dev = (kind, list, cur, round) => <div className="devwrap">{round}</div>;
  const micBtn = <button className={'round ' + (mic ? '' : 'off')} onClick={onMic} title={mic ? 'Mute' : 'Unmute'}>{mic ? <MicIcon /> : <MicOffIcon />}</button>;
  const camBtn = <button className={'round ' + (cam ? '' : 'off')} onClick={onCam} title={cam ? 'Turn off camera' : 'Turn on camera'}>{cam ? <VideoIcon /> : <VideoOffIcon />}</button>;
  return (
    <div className="dock">
      {tray && <div className="reacttray">{EMOJI.map((e) => <button key={e} onClick={() => { onReact(e); setTray(false); }}>{e}</button>)}</div>}
      {dev('audio', micList, micId, micBtn)}
      {dev('video', camList, camId, camBtn)}
      {canFlip && <button className="round" onClick={onFlip} title="Switch camera" aria-label="Switch camera"><FlipIcon /></button>}
      <button className={'round ' + (tray ? 'active' : '')} onClick={() => setTray(!tray)} title="Reactions" aria-label="Reactions">{'\u{1F642}'}</button>
      <button className={'round ' + (hand ? 'active' : '')} onClick={onHand} title={hand ? 'Lower hand' : 'Raise hand'}><HandIcon /></button>
      <button className={'round ' + (sharing ? 'active' : '')} onClick={canShare ? onShare : onNoShare} title={canShare ? (sharing ? 'Stop presenting' : 'Present your screen') : 'Screen sharing is not available on mobile browsers'} style={canShare ? undefined : { opacity: 0.45 }}><PresentIcon /></button>
      {canPip && onPip && <button className="round" onClick={onPip} title="Pop the call out into a small window" aria-label="Pop out the call"><PipIcon /></button>}
      <button className="round end" onClick={onEnd} title={isHost ? 'End meeting for all' : 'Leave'}><EndIcon /></button>
    </div>
  );
}
