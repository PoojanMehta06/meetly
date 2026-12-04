import { useEffect, useState } from 'react';
import { MicIcon, MicOffIcon, VideoIcon, VideoOffIcon, PresentIcon, ChatIcon, PeopleIcon, EndIcon } from './Icons.jsx';

export default function Controls({ code, mic, cam, isHost, sharing, onShare, cc, onCC, panel, onPanel, onMic, onCam, onEnd, onCopy, copied }) {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(t); }, []);
  const time = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return (
    <div className="bar">
      <div className="barleft">
        <span>{time}</span><span className="sep">|</span>
        <button className="linkbtn" onClick={onCopy} title="Copy invite link">{copied ? 'Link copied!' : code}</button>
      </div>
      <div className="barmid">
        <button className={'round ' + (mic ? '' : 'off')} onClick={onMic} title={mic ? 'Mute' : 'Unmute'}>{mic ? <MicIcon /> : <MicOffIcon />}</button>
        <button className={'round ' + (cam ? '' : 'off')} onClick={onCam} title={cam ? 'Turn off camera' : 'Turn on camera'}>{cam ? <VideoIcon /> : <VideoOffIcon />}</button>
        <button className={'round ' + (sharing ? 'active' : '')} onClick={onShare} title={sharing ? 'Stop presenting' : 'Present your screen'}><PresentIcon /></button>
        <button className={'round cc ' + (cc ? 'active' : '')} onClick={onCC} title={cc ? 'Turn off captions' : 'Turn on live captions'}>CC</button>
        <button className="round end" onClick={onEnd} title={isHost ? 'End meeting for all' : 'Leave call'}><EndIcon /></button>
        {isHost && <span className="endlabel">End for all</span>}
      </div>
      <div className="barright">
        <button className={'round ' + (panel === 'people' ? 'active' : '')} onClick={() => onPanel('people')} title="People"><PeopleIcon /></button>
        <button className={'round ' + (panel === 'chat' ? 'active' : '')} onClick={() => onPanel('chat')} title="Chat"><ChatIcon /></button>
      </div>
    </div>
  );
}
