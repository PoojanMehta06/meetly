import { useEffect, useRef, useState } from 'react';
import { MicOffIcon, HandIcon, FlipIcon } from './Icons.jsx';
import { hue } from './People.jsx';
import { levelOf, peak } from '../audioLevel.js';

export default function VideoTile({ stream, name, muted, isHost, mic = true, cam = true, sharing = false, hand = false, style, cls = '', onAspect, mirror = false, pinned = false, onPin, onFlip, net, reconnecting = false, floats = [] }) {
  const ref = useRef();
  const aref = useRef();
  const box = useRef();
  const [hasFrame, setHasFrame] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  // Active speaker: watch the audio level of this stream (remote or own) and light up the tile border.
  useEffect(() => {
    const at = stream && stream.getAudioTracks()[0];
    if (!at || !mic || at.readyState !== 'live') { setSpeaking(false); return; }
    let raf, on = false, last = 0;
    const n = levelOf(at);
    if (!n) { setSpeaking(false); return undefined; }
    const tick = () => {
      const m = peak(n);
      const now = performance.now();
      if (m > 14) last = now;
      const s = now - last < 700;
      if (s !== on) { on = s; setSpeaking(s); }
      raf = setTimeout(tick, 120);
    };
    tick();
    return () => { clearTimeout(raf); };
  }, [stream, mic, stream && stream.getAudioTracks().length]);
  useEffect(() => { if (ref.current) ref.current.srcObject = stream || null; }, [stream]);
  // Audio has its own element, and it is never tied to whether the video element has frames. A person with
  // their camera off sends a placeholder video track that produces no frames at all, and a <video> element
  // that never receives a frame never starts playing - so their voice was silent for everyone else until a
  // camera was turned on. Playing the audio track on its own fixes that for every combination of cameras.
  useEffect(() => {
    const a = aref.current;
    if (!a) return;
    a.srcObject = stream || null;
    if (stream && a.paused) a.play().catch(() => {});
  }, [stream]);
  // Fill the tile (cover) only when the camera frame and the tile have a similar shape, so faces are not cut.
  // A portrait phone frame in a landscape tile (or the reverse) is shown whole instead. Re-checked on rotation / resize.
  useEffect(() => {
    const v = ref.current, b = box.current;
    if (!v || !b) return;
    // The tile follows the real shape of the incoming frame. It also tracks whether any frame ever arrived,
    // because a peer whose media never turns up would otherwise be a black rectangle with a name on it.
    const calc = () => {
      const gotFrame = !!v.videoWidth;
      setHasFrame((h) => (h === gotFrame ? h : gotFrame));
      if (!gotFrame || !b.clientWidth) return;
      if (onAspect) onAspect(v.videoWidth / v.videoHeight);
    };
    calc();
    v.addEventListener('loadedmetadata', calc); v.addEventListener('resize', calc); v.addEventListener('timeupdate', calc);
    const ro = new ResizeObserver(calc); ro.observe(b);
    return () => { v.removeEventListener('loadedmetadata', calc); v.removeEventListener('resize', calc); v.removeEventListener('timeupdate', calc); ro.disconnect(); };
  }, [stream, sharing]);
  return (
    <div ref={box} className={'tile pop-in' + (sharing ? ' sharing' : '') + (hand ? ' hand' : '') + (speaking ? ' speaking' : '') + (cls ? ' ' + cls : '')} style={style}>
      <video ref={ref} autoPlay playsInline muted style={{ opacity: cam && hasFrame ? 1 : 0, objectFit: 'contain', transform: mirror && !sharing ? 'scaleX(-1)' : undefined }} />
      {!muted && <audio ref={aref} autoPlay playsInline data-meetly-audio />}
      {(!cam || !hasFrame) && <div className="avatar" style={{ background: hue(name) }}>{(name || '?')[0].toUpperCase()}</div>}
      {onFlip && cam && !sharing && <button className="pinbtn flipbtn" onClick={onFlip} title="Switch camera" aria-label="Switch camera"><FlipIcon size={16} /></button>}
      {onPin && !sharing && <button className={'pinbtn' + (pinned ? ' on' : '')} onClick={onPin} title={pinned ? 'Unpin' : 'Pin this person'} aria-label={pinned ? 'Unpin' : 'Pin'}><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M16 9V4h1V2H7v2h1v5l-2 3v2h5v7l1 1 1-1v-7h5v-2z" /></svg></button>}
      {hand && <div className="handflag"><HandIcon size={18} /></div>}
      {floats.map((f) => <span key={f.id} className="tilefloat">{f.e}</span>)}
      <div className="label">
        {!mic && <MicOffIcon size={14} />}
        <span>{name}{sharing ? ' (presenting)' : ''}</span>{net && net !== 'good' && <em className={'netq ' + net} title={net === 'weak' ? 'Weak connection: video is reduced to keep audio clear' : 'Connection is fair: video quality lowered'}>{net === 'weak' ? 'Weak connection' : 'Fair'}</em>}
        {!stream && <em className="badge">Connecting</em>}
        {reconnecting && <em className="badge">Reconnecting</em>}
        {isHost && !reconnecting && <em className="badge">Host</em>}
      </div>
    </div>
  );
}
