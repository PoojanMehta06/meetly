import { useEffect, useRef, useState } from 'react';
import Brand from './Brand.jsx';
import { MicIcon, MicOffIcon, VideoIcon, VideoOffIcon } from './Icons.jsx';

// No forced aspect ratio or crop: ask for a size hint that matches the device. Phones in portrait get a portrait
// frame (720x1280), laptops and landscape get 1280x720. The browser may pick the closest size the camera supports.
const videoConstraints = () => {
  const phone = window.matchMedia('(pointer: coarse)').matches && Math.min(window.innerWidth, window.innerHeight) < 820;
  const portrait = window.innerHeight > window.innerWidth;
  if (phone) return { facingMode: 'user', width: { ideal: portrait ? 720 : 1280 }, height: { ideal: portrait ? 1280 : 720 }, frameRate: { ideal: 30 } };
  return { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
};

export default function Lobby({ code, isHost, claim, onJoin, onBack }) {
  const [name, setName] = useState(localStorage.getItem('meetly-name') || '');
  const [stream, setStream] = useState(null);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [note, setNote] = useState('');
  const vref = useRef();

  useEffect(() => {
    let s, dead = false;
    (async () => {
      try { s = await navigator.mediaDevices.getUserMedia({ video: videoConstraints(), audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
      catch {
        try { s = await navigator.mediaDevices.getUserMedia({ audio: true }); setCam(false); setNote('Camera not available'); }
        catch { s = new MediaStream(); setCam(false); setMic(false); setNote('No camera or microphone access. You can still join and chat.'); }
      }
      if (dead) return s.getTracks().forEach((t) => t.stop());
      setStream(s);
    })();
    return () => { dead = true; };
  }, []);
  useEffect(() => { if (vref.current) vref.current.srcObject = stream; }, [stream]);

  const toggle = (kind) => {
    if (!stream) return;
    const tr = kind === 'mic' ? stream.getAudioTracks() : stream.getVideoTracks();
    if (!tr.length) return;
    tr.forEach((t) => (t.enabled = !t.enabled));
    kind === 'mic' ? setMic(tr[0].enabled) : setCam(tr[0].enabled);
  };
  const go = (e) => {
    e.preventDefault();
    if (!name.trim() || !stream) return;
    localStorage.setItem('meetly-name', name.trim());
    onJoin(name.trim(), stream, mic, cam);
  };
  return (
    <div className="page fade-in">
      <header className="topbar"><Brand /></header>
      <main className="lobby">
        <div className="preview slide-up">
          <video ref={vref} autoPlay playsInline muted style={{ opacity: cam ? 1 : 0 }} />
          {!cam && <div className="avatar big">{(name || '?')[0].toUpperCase()}</div>}
          <div className="preview-bar">
            <button className={'round ' + (mic ? '' : 'off')} onClick={() => toggle('mic')} title="Microphone">{mic ? <MicIcon /> : <MicOffIcon />}</button>
            <button className={'round ' + (cam ? '' : 'off')} onClick={() => toggle('cam')} title="Camera">{cam ? <VideoIcon /> : <VideoOffIcon />}</button>
          </div>
        </div>
        <form className="joinbox slide-up delay" onSubmit={go}>
          <h2>{isHost ? 'Ready to start?' : claim ? 'Welcome back, host' : 'Ready to join?'}</h2>
          <div className="codechip">{code}</div>
          <p className="muted">{isHost ? 'You will be the host.' : claim ? 'This browser started this room, so you get host back.' : 'You will join as a member.'}</p>
          <input autoFocus placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
          {note && <div className="note">{note}</div>}
          <button className="btn primary big" type="submit" disabled={!name.trim() || !stream}>{isHost ? 'Start meeting' : claim ? 'Rejoin as host' : 'Join now'}</button>
          <button type="button" className="btn ghost" onClick={onBack}>Back</button>
        </form>
      </main>
    </div>
  );
}
