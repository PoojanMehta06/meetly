import { useState } from 'react';
import { MicIcon, MicOffIcon, VideoIcon, VideoOffIcon, PresentIcon, ChatIcon, PeopleIcon, EndIcon, HandIcon, PollIcon, RoomsIcon, BoardIcon, PipIcon } from './Icons.jsx';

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

const EMOJI = ['\u{1F44D}', '\u{1F44F}', '\u2764\uFE0F', '\u{1F602}', '\u{1F62E}', '\u{1F389}'];
export default function Dock({ onReact, canShare = true, onNoShare, mic, cam, isHost, sharing, onShare, pip, canPip, onPip, hand, onHand, onMic, onCam, onEnd }) {
  const [tray, setTray] = useState(false);
  return (
    <div className="dock">
      {tray && <div className="reacttray">{EMOJI.map((e) => <button key={e} onClick={() => { onReact(e); setTray(false); }}>{e}</button>)}</div>}
      <button className={'round ' + (mic ? '' : 'off')} onClick={onMic} title={mic ? 'Mute' : 'Unmute'}>{mic ? <MicIcon /> : <MicOffIcon />}</button>
      <button className={'round ' + (cam ? '' : 'off')} onClick={onCam} title={cam ? 'Turn off camera' : 'Turn on camera'}>{cam ? <VideoIcon /> : <VideoOffIcon />}</button>
      <button className={'round ' + (tray ? 'active' : '')} onClick={() => setTray(!tray)} title="Reactions" aria-label="Reactions">{'\u{1F642}'}</button>
      <button className={'round ' + (hand ? 'active' : '')} onClick={onHand} title={hand ? 'Lower hand' : 'Raise hand'}><HandIcon /></button>
      <button className={'round ' + (sharing ? 'active' : '')} onClick={canShare ? onShare : onNoShare} title={canShare ? (sharing ? 'Stop presenting' : 'Present your screen') : 'Screen sharing is not available on mobile browsers'} style={canShare ? undefined : { opacity: 0.45 }}><PresentIcon /></button>
      {canPip && <button className={'round ' + (pip ? 'active' : '')} onClick={onPip} title={pip ? 'Close the mini call window' : 'Open a mini call window (Picture-in-Picture)'}><PipIcon /></button>}
      <button className="round end" onClick={onEnd} title={isHost ? 'End meeting for all' : 'Leave'}><EndIcon /></button>
    </div>
  );
}
