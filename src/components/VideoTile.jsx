import { useEffect, useRef } from 'react';
import { MicOffIcon, HandIcon } from './Icons.jsx';
import { hue } from './People.jsx';

export default function VideoTile({ stream, name, muted, isHost, mic = true, cam = true, sharing = false, hand = false, style }) {
  const ref = useRef();
  useEffect(() => { if (ref.current) ref.current.srcObject = stream || null; }, [stream]);
  return (
    <div className={'tile pop-in' + (sharing ? ' sharing' : '') + (hand ? ' hand' : '')} style={style}>
      <video ref={ref} autoPlay playsInline muted={muted} style={{ opacity: cam ? 1 : 0 }} />
      {!cam && <div className="avatar" style={{ background: hue(name) }}>{(name || '?')[0].toUpperCase()}</div>}
      {hand && <div className="handflag"><HandIcon size={18} /></div>}
      <div className="label">
        {!mic && <MicOffIcon size={14} />}
        <span>{name}{sharing ? ' (presenting)' : ''}</span>
        {isHost && <em className="badge">Host</em>}
      </div>
    </div>
  );
}
