import { useEffect, useRef, useState } from 'react';
import Brand from './Brand.jsx';
import { MicIcon, MicOffIcon, VideoIcon, VideoOffIcon } from './Icons.jsx';

export default function Lobby({ code, isHost, onJoin, onBack }) {
  const [name, setName] = useState(localStorage.getItem('meetly-name') || '');
  const [stream, setStream] = useState(null);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [note, setNote] = useState('');
  const vref = useRef();

  useEffect(() => {
    let s, dead = false;
    (async () => {
      try { s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true }); }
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
          <h2>{isHost ? 'Your new meeting' : 'Ready to join?'}</h2>
          <div className="codechip">{code}</div>
          <p className="muted">{isHost ? 'You will be the host.' : 'You will join as a participant.'}</p>
          <input autoFocus placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
          {note && <div className="note">{note}</div>}
          <button className="btn primary big" type="submit" disabled={!name.trim() || !stream}>{isHost ? 'Start meeting' : 'Join now'}</button>
          <button type="button" className="btn text" onClick={onBack}>Back</button>
        </form>
      </main>
    </div>
  );
}
