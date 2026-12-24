import { useState } from 'react';
import { MicIcon, MicOffIcon, VideoIcon, VideoOffIcon, PresentIcon, ChatIcon, PeopleIcon, EndIcon, HandIcon, PollIcon, RoomsIcon, BoardIcon } from './Icons.jsx';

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
export default function Dock({ onReact, canShare = true, onNoShare, mic, cam, isHost, sharing, onShare, hand, onHand, onMic, onCam, onEnd, micList, camList, micId, camId, onPickDevice }) {
  const [tray, setTray] = useState(false);
  const [menu, setMenu] = useState(null);
  // A chevron beside the mic or camera only when there is something to choose between, and only on
  // pointer-first machines (a phone has one mic and uses the flip for its cameras).
  const dev = (kind, list, cur, round) => (
    <div className="devwrap">
      {round}
      {list && list.length > 1 && <>
        <button className={'devmore' + (menu === kind ? ' on' : '')} onClick={() => setMenu(menu === kind ? null : kind)}
          title={kind === 'audio' ? 'Choose microphone' : 'Choose camera'} aria-label={kind === 'audio' ? 'Choose microphone' : 'Choose camera'} aria-expanded={menu === kind}>▾</button>
        {menu === kind && <div className="devmenu" role="menu">
          {list.map((d) => (
            <button key={d.id} role="menuitemradio" aria-checked={d.id === cur} className={'devitem' + (d.id === cur ? ' on' : '')}
              onClick={() => { onPickDevice(kind, d.id); setMenu(null); }}>{d.label}{d.id === cur ? ' ✓' : ''}</button>
          ))}
        </div>}
      </>}
    </div>
  );
  const micBtn = <button className={'round ' + (mic ? '' : 'off')} onClick={onMic} title={mic ? 'Mute' : 'Unmute'}>{mic ? <MicIcon /> : <MicOffIcon />}</button>;
  const camBtn = <button className={'round ' + (cam ? '' : 'off')} onClick={onCam} title={cam ? 'Turn off camera' : 'Turn on camera'}>{cam ? <VideoIcon /> : <VideoOffIcon />}</button>;
  return (
    <div className="dock">
      {tray && <div className="reacttray">{EMOJI.map((e) => <button key={e} onClick={() => { onReact(e); setTray(false); }}>{e}</button>)}</div>}
      {dev('audio', micList, micId, micBtn)}
      {dev('video', camList, camId, camBtn)}
      <button className={'round ' + (tray ? 'active' : '')} onClick={() => setTray(!tray)} title="Reactions" aria-label="Reactions">{'\u{1F642}'}</button>
      <button className={'round ' + (hand ? 'active' : '')} onClick={onHand} title={hand ? 'Lower hand' : 'Raise hand'}><HandIcon /></button>
      <button className={'round ' + (sharing ? 'active' : '')} onClick={canShare ? onShare : onNoShare} title={canShare ? (sharing ? 'Stop presenting' : 'Present your screen') : 'Screen sharing is not available on mobile browsers'} style={canShare ? undefined : { opacity: 0.45 }}><PresentIcon /></button>
      <button className="round end" onClick={onEnd} title={isHost ? 'End meeting for all' : 'Leave'}><EndIcon /></button>
    </div>
  );
}
