import { getTrack, videoConstraints } from '../media.js';
import { levelOf, peak } from '../audioLevel.js';
import { useEffect, useRef, useState } from 'react';
import { loadPrefs } from '../settings.js';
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

  // Friendly permission step: nothing is requested at launch. If the browser already grants camera+mic,
  // the preview starts straight away; otherwise the person taps "Allow camera and mic" (a real gesture) first.
  const [stage, setStage] = useState('ask'); // ask | ready | denied
  const acquire = async () => {
    const aud = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: { ideal: 1 }, sampleRate: { ideal: 48000 } };
    let s = null;
    try { s = await navigator.mediaDevices.getUserMedia({ video: videoConstraints(), audio: aud }); } catch {}
    if (!s) {
      try { s = await navigator.mediaDevices.getUserMedia({ audio: true }); setCam(false); setNote('Camera not available'); }
      catch {
        try { s = await navigator.mediaDevices.getUserMedia({ video: videoConstraints() }); setMic(false); setNote('Microphone not available'); }
        catch { s = null; }
      }
    }
    if (!s) { setStage('denied'); return; }
    // Saved defaults: join with mic / camera off if that is what the person chose in Settings.
    const pf = loadPrefs();
    if (!pf.joinMic) { s.getAudioTracks().forEach((t) => { t.stop(); s.removeTrack(t); }); setMic(false); }
    if (!pf.joinCam) { s.getVideoTracks().forEach((t) => { t.stop(); s.removeTrack(t); }); setCam(false); }
    sref.current = s; setStream(s); setStage('ready');
  };
  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const q = (n) => navigator.permissions.query({ name: n }).then((r) => r.state).catch(() => 'prompt');
        const [c, m] = await Promise.all([q('camera'), q('microphone')]);
        if (!dead && c === 'granted' && m === 'granted') acquire();
      } catch {}
    })();
    // Leaving the lobby without joining (back, or the page closes) releases the camera and mic.
    return () => { dead = true; if (!joined.current && sref.current) sref.current.getTracks().forEach((t) => t.stop()); };
  }, []);
  useEffect(() => { if (vref.current) vref.current.srcObject = stream; }, [stream]);

  const [busy, setBusy] = useState(false);
  const [asp, setAsp] = useState(0);
  // Mic level in the lobby: the point is to see that your microphone actually picks you up before you join,
  // not to find out from other people once you are in the call.
  const [level, setLevel] = useState(0);
  useEffect(() => {
    if (!stream) return undefined;
    const t = stream.getAudioTracks()[0];
    const n = t && t.readyState === 'live' ? levelOf(t) : null;
    let dead = false; let smooth = 0;
    const iv = setInterval(() => {
      if (dead) return;
      const v = n && mic ? Math.min(1, peak(n) / 55) : 0;
      smooth = smooth * 0.55 + v * 0.45;
      setLevel(Math.round(smooth * 100) / 100);
    }, 100);
    return () => { dead = true; clearInterval(iv); };
  }, [stream, mic]);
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
  const skip = () => {
    sref.current = new MediaStream(); setStream(sref.current); setMic(false); setCam(false); setStage('ready');
    setNote('Joining without camera or microphone. You can watch and chat.');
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
        <div className={"preview slide-up" + (stage !== 'ready' ? ' perm' : '')} style={asp && stage === 'ready' ? { aspectRatio: String(Math.min(2, Math.max(0.5, asp))), width: `min(92vw, 640px, ${(55 * Math.min(2, Math.max(0.5, asp))).toFixed(1)}vh)`, maxHeight: 'none', margin: '0 auto' } : undefined}>
          {stage !== 'ready' && (
            <div className="permcard">
              {stage === 'ask' && (<>
                <h3>Allow your camera and microphone</h3>
                <p className="muted">Meetly needs them so people can see and hear you. Your audio and video go only to the people in this call - nothing is recorded or stored.</p>
                <button type="button" className="btn primary" onClick={acquire}>Allow camera and mic</button>
                <button type="button" className="btn ghost" onClick={skip}>Continue without them</button>
              </>)}
              {stage === 'denied' && (<>
                <h3>Camera and mic are blocked</h3>
                <p className="muted">Tap the lock or settings icon in the address bar, allow Camera and Microphone for this site, then try again.</p>
                <button type="button" className="btn primary" onClick={acquire}>Try again</button>
                <button type="button" className="btn ghost" onClick={skip}>Continue without them</button>
              </>)}
            </div>
          )}
          {stage === 'ready' && <video ref={vref} autoPlay playsInline muted onLoadedMetadata={(e) => setAsp(e.target.videoWidth / e.target.videoHeight)} onResize={(e) => setAsp(e.target.videoWidth / e.target.videoHeight)} style={{ opacity: cam ? 1 : 0 }} />}
          {stage === 'ready' && !cam && <div className="avatar big">{(name || '?')[0].toUpperCase()}</div>}
          {stage === 'ready' && <div className="preview-bar">
            <button className={'round ' + (mic ? '' : 'off')} onClick={() => toggle('mic')} title="Microphone">{mic ? <MicIcon /> : <MicOffIcon />}</button>
            <button className={'round ' + (cam ? '' : 'off')} onClick={() => toggle('cam')} title="Camera">{cam ? <VideoIcon /> : <VideoOffIcon />}</button>
          </div>}
          {stage === 'ready' && (
            <div className={'micmeter' + (mic ? '' : ' off')} role="status" aria-live="off" aria-label="Microphone level">
              <span className="micbar"><i style={{ width: Math.round((mic ? level : 0) * 100) + '%' }} /></span>
              <span className="miclabel">{mic ? (level > 0.04 ? 'Microphone is picking you up' : 'Say something to test your microphone') : 'Microphone is off'}</span>
            </div>
          )}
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
