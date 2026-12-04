import { MicIcon, MicOffIcon, VideoIcon, VideoOffIcon, PresentIcon, ChatIcon, PeopleIcon, EndIcon, HandIcon, PollIcon, RoomsIcon } from './Icons.jsx';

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
    </nav>
  );
}

export default function Dock({ canShare = true, onNoShare, mic, cam, isHost, sharing, onShare, cc, onCC, hand, onHand, onMic, onCam, onEnd }) {
  return (
    <div className="dock">
      <button className={'round ' + (mic ? '' : 'off')} onClick={onMic} title={mic ? 'Mute' : 'Unmute'}>{mic ? <MicIcon /> : <MicOffIcon />}</button>
      <button className={'round ' + (cam ? '' : 'off')} onClick={onCam} title={cam ? 'Turn off camera' : 'Turn on camera'}>{cam ? <VideoIcon /> : <VideoOffIcon />}</button>
      <button className={'round ' + (hand ? 'active' : '')} onClick={onHand} title={hand ? 'Lower hand' : 'Raise hand'}><HandIcon /></button>
      <button className={'round ' + (sharing ? 'active' : '')} onClick={canShare ? onShare : onNoShare} title={canShare ? (sharing ? 'Stop presenting' : 'Present your screen') : 'Screen sharing is not available on mobile browsers'} style={canShare ? undefined : { opacity: 0.45 }}><PresentIcon /></button>
      <button className={'round cc ' + (cc ? 'active' : '')} onClick={onCC} title={cc ? 'Turn off captions' : 'Turn on live captions'}>CC</button>
      <button className="round end" onClick={onEnd} title={isHost ? 'End meeting for all' : 'Leave'}><EndIcon /></button>
    </div>
  );
}
