import { useEffect, useRef, useState } from 'react';
import { MicOffIcon, HandIcon } from './Icons.jsx';
import { hue } from './People.jsx';

export default function VideoTile({ stream, name, muted, isHost, mic = true, cam = true, sharing = false, hand = false, style, cls = '', onAspect, mirror = false, pinned = false, onPin, net }) {
  const ref = useRef();
  const box = useRef();
  const [fit, setFit] = useState('contain');
  const [speaking, setSpeaking] = useState(false);
  // Active speaker: watch the audio level of this stream (remote or own) and light up the tile border.
  useEffect(() => {
    const at = stream && stream.getAudioTracks()[0];
    if (!at || !mic || at.readyState !== 'live') { setSpeaking(false); return; }
    let ac, raf, on = false, last = 0;
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const an = ac.createAnalyser(); an.fftSize = 512;
      ac.createMediaStreamSource(new MediaStream([at])).connect(an);
      const buf = new Uint8Array(an.fftSize);
      const tick = () => {
        an.getByteTimeDomainData(buf);
        let m = 0; for (let i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i] - 128));
        const now = performance.now();
        if (m > 14) last = now;
        const s = now - last < 700;
        if (s !== on) { on = s; setSpeaking(s); }
        raf = setTimeout(tick, 120);
      };
      tick();
    } catch {}
    return () => { clearTimeout(raf); try { ac && ac.close(); } catch {} };
  }, [stream, mic, stream && stream.getAudioTracks().length]);
  useEffect(() => { if (ref.current) ref.current.srcObject = stream || null; }, [stream]);
  // Fill the tile (cover) only when the camera frame and the tile have a similar shape, so faces are not cut.
  // A portrait phone frame in a landscape tile (or the reverse) is shown whole instead. Re-checked on rotation / resize.
  useEffect(() => {
    const v = ref.current, b = box.current;
    if (!v || !b) return;
    const calc = () => {
      if (!v.videoWidth || !b.clientWidth) return;
      const sa = v.videoWidth / v.videoHeight, ta = b.clientWidth / b.clientHeight;
      if (sharing) { onAspect && onAspect(sa); return; }
      const r = Math.max(sa, ta) / Math.min(sa, ta);
      if (onAspect) onAspect(sa);
      setFit(r < 1.3 && (sa >= 1) === (ta >= 1) ? 'cover' : 'contain');
    };
    calc();
    v.addEventListener('loadedmetadata', calc); v.addEventListener('resize', calc);
    const ro = new ResizeObserver(calc); ro.observe(b);
    return () => { v.removeEventListener('loadedmetadata', calc); v.removeEventListener('resize', calc); ro.disconnect(); };
  }, [stream, sharing]);
  return (
    <div ref={box} className={'tile pop-in' + (sharing ? ' sharing' : '') + (hand ? ' hand' : '') + (speaking ? ' speaking' : '') + (cls ? ' ' + cls : '')} style={style}>
      <video ref={ref} autoPlay playsInline muted={muted} style={{ opacity: cam ? 1 : 0, objectFit: sharing ? 'contain' : fit, transform: mirror && !sharing ? 'scaleX(-1)' : undefined }} />
      {!cam && <div className="avatar" style={{ background: hue(name) }}>{(name || '?')[0].toUpperCase()}</div>}
      {onPin && !sharing && <button className={'pinbtn' + (pinned ? ' on' : '')} onClick={onPin} title={pinned ? 'Unpin' : 'Pin this person'} aria-label={pinned ? 'Unpin' : 'Pin'}><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M16 9V4h1V2H7v2h1v5l-2 3v2h5v7l1 1 1-1v-7h5v-2z" /></svg></button>}
      {hand && <div className="handflag"><HandIcon size={18} /></div>}
      <div className="label">
        {!mic && <MicOffIcon size={14} />}
        <span>{name}{sharing ? ' (presenting)' : ''}</span>{net && net !== 'good' && <em className={'netq ' + net} title={net === 'weak' ? 'Weak connection: video is reduced to keep audio clear' : 'Connection is fair: video quality lowered'}>{net === 'weak' ? 'Weak connection' : 'Fair'}</em>}
        {isHost && <em className="badge">Host</em>}
      </div>
    </div>
  );
}
