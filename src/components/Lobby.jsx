import { getTrack, videoConstraints, fixPortrait } from '../media.js';
import { useEffect, useRef, useState } from 'react';
import Brand from './Brand.jsx';
import { MicIcon, MicOffIcon, VideoIcon, VideoOffIcon } from './Icons.jsx';

export default function Lobby({ code, isHost, claim, onJoin, onBack }) {
  const [name, setName] = useState(localStorage.getItem('meetly-name') || '');
  const [stream, setStream] = useState(null);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [note, setNote] = useState('');
  const vref = useRef();
  const joined = useRef(false);
  const sref = useRef(null);

  useEffect(() => {
    let s, dead = false;
    (async () => {
      const aud = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
      try { s = await navigator.mediaDevices.getUserMedia({ video: videoConstraints(true), audio: aud }); }
      catch { try { s = await navigator.mediaDevices.getUserMedia({ video: videoConstraints(), audio: aud }); } catch { s = null; } }
      if (!s) {
        try { s = await navigator.mediaDevices.getUserMedia({ audio: true }); setCam(false); setNote('Camera not available'); }
        catch { s = new MediaStream(); setCam(false); setMic(false); setNote('No camera or microphone access. You can still join and chat.'); }
      }
      if (dead) return s.getTracks().forEach((t) => t.stop());
      await Promise.all(s.getVideoTracks().map((t) => fixPortrait(t)));
      sref.current = s; setStream(s);
    })();
    // Leaving the lobby without joining (back, or the page closes) releases the camera and mic.
    return () => { dead = true; if (!joined.current && sref.current) sref.current.getTracks().forEach((t) => t.stop()); };
  }, []);
  useEffect(() => { if (vref.current) vref.current.srcObject = stream; }, [stream]);

  const [busy, setBusy] = useState(false);
  const [asp, setAsp] = useState(0);
  // Turning off really stops the track so the browser's camera/mic light goes out; turning on gets a fresh one.
  const toggle = async (kind) => {
    if (!stream || busy) return;
    const on = kind === 'mic' ? mic : cam;
    const get = () => (kind === 'mic' ? stream.getAudioTracks() : stream.getVideoTracks());
    if (on) {
      get().forEach((t) => { t.stop(); stream.removeTrack(t); });
      kind === 'mic' ? setMic(false) : setCam(false);
    } else {
      setBusy(true);
      try { const t = await getTrack(kind === 'mic' ? 'audio' : 'video'); stream.addTrack(t); kind === 'mic' ? setMic(true) : setCam(true); setNote(''); }
      catch { setNote(kind === 'mic' ? 'Microphone not available' : 'Camera not available'); }
      setBusy(false);
    }
  };
  const go = (e) => {
    e.preventDefault();
    if (!name.trim() || !stream) return;
    localStorage.setItem('meetly-name', name.trim());
    joined.current = true;
    onJoin(name.trim(), stream, mic, cam);
  };
  return (
    <div className="page fade-in">
      <header className="topbar"><Brand /></header>
      <main className="lobby">
        <div className="preview slide-up" style={asp ? { aspectRatio: String(Math.min(2, Math.max(0.5, asp))), width: `min(92vw, 640px, ${(55 * Math.min(2, Math.max(0.5, asp))).toFixed(1)}vh)`, maxHeight: 'none', margin: '0 auto' } : undefined}>
          <video ref={vref} autoPlay playsInline muted onLoadedMetadata={(e) => setAsp(e.target.videoWidth / e.target.videoHeight)} onResize={(e) => setAsp(e.target.videoWidth / e.target.videoHeight)} style={{ opacity: cam ? 1 : 0 }} />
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
