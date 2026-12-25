import { useEffect, useRef, useState } from 'react';
import { CameraIcon } from './Icons.jsx';

const fmt = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB');

export default function Chat({ messages, onSend, onFile }) {
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [reply, setReply] = useState(null);
  const [drag, setDrag] = useState(false);
  const [shot, setShot] = useState(null); // the in-app camera: { stream } while it is open
  const end = useRef();
  const pick = useRef();
  const snap = useRef();
  const shotVideo = useRef();
  useEffect(() => { end.current && end.current.scrollIntoView({ behavior: 'smooth' }); }, [messages]);
  const submit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    const r = onSend(text.trim(), reply || undefined);
    if (typeof r === 'string' && r) setErr(r); else setErr('');
    setText(''); setReply(null);
  };
  const choose = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) setErr(await onFile(f));
  };
  // Take a photo in the app, on any device: the camera button opens the camera, not a file picker. On a phone
  // the capture input below is the fallback when the camera cannot be opened here.
  const openCamera = async () => {
    setErr('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      setShot({ stream });
    } catch {
      try { snap.current.click(); } catch { setErr('The camera could not be opened.'); }
    }
  };
  const closeCamera = () => {
    if (shot && shot.stream) shot.stream.getTracks().forEach((t) => t.stop());
    setShot(null);
  };
  useEffect(() => { if (shot && shotVideo.current) { shotVideo.current.srcObject = shot.stream; shotVideo.current.play().catch(() => {}); } }, [shot]);
  useEffect(() => () => { if (shot && shot.stream) shot.stream.getTracks().forEach((t) => t.stop()); }, [shot]);
  const takeShot = async () => {
    const v = shotVideo.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.92));
    if (!blob) { setErr('The photo could not be taken.'); return; }
    const f = new File([blob], 'photo-' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.jpg', { type: 'image/jpeg' });
    closeCamera();
    setErr(await onFile(f));
  };
  const dropFile = async (e) => {
    e.preventDefault(); setDrag(false);
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) setErr(await onFile(f));
  };
  const pasteFile = async (e) => {
    const items = [...((e.clipboardData && e.clipboardData.items) || [])];
    const it = items.find((i) => i.kind === 'file');
    if (!it) return;
    e.preventDefault();
    const f = it.getAsFile();
    if (f) setErr(await onFile(f));
  };
  return (
    <div className={'chat' + (drag ? ' dragging' : '')}
      onDragOver={(e) => { e.preventDefault(); if (!drag) setDrag(true); }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDrag(false); }}
      onDrop={dropFile}
      onPaste={pasteFile}>
      <div className="msgs">
        {messages.length === 0 && <p className="muted">Messages and files are visible to everyone in the call.</p>}
        {messages.map((m, i) => (
          <div key={i} className={'msg slide-in ' + (m.from === 'You' ? 'mine' : '')}>
            <b>{m.from}</b>
            {m.reply && <div className="quote"><b>{m.reply.from}</b> {m.reply.text}</div>}
            {m.file
              ? <>{m.file.img && <img className="chatimg" src={m.file.url} alt={m.file.name} />}<a className="filechip" href={m.file.url} download={m.file.name}>{m.file.name} <small>({fmt(m.file.size)}) - download</small></a></>
              : <span>{m.text}</span>}
            <button type="button" className="replybtn" onClick={() => setReply({ from: m.from, text: m.text || (m.file && m.file.name) || '' })}>Reply</button>
          </div>
        ))}
        <div ref={end} />
      </div>
      {err && <div className="note" style={{ padding: '0 12px' }}>{err}</div>}
      <p className="muted chatnote">Only open files from people you trust. Max 10 MB.</p>
      {reply && <div className="replying"><span><b>{reply.from}</b> {Array.from(reply.text).slice(0, 60).join('')}</span><button type="button" aria-label="Cancel reply" onClick={() => setReply(null)}>x</button></div>}
      <form onSubmit={submit}>
        {/* Two inputs on purpose: the first opens the device picker (gallery, files, PDF) and must
            never carry capture, or Android and iOS jump straight to the camera. The second is an
            explicit camera entry, so taking a photo still works from here. */}
        <input type="file" ref={pick} accept="*/*" onChange={choose} hidden />
        <input type="file" ref={snap} accept="image/*" capture="environment" onChange={choose} hidden />
        <button type="button" className="btn small attach" title="Share a file" onClick={() => pick.current.click()}>Attach</button>
        <button type="button" className="btn small attach" title="Take a photo" aria-label="Take a photo" onClick={openCamera}><CameraIcon size={18} /></button>
        <input placeholder="Send a message" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="btn primary">Send</button>
      </form>
      {drag && <div className="dropzone" aria-hidden="true">Drop a file to send it here</div>}
      {shot && (
        <div className="overlay fade-in"><div className="card slide-up shotcard">
          <h2>Take a photo</h2>
          <video ref={shotVideo} autoPlay playsInline muted className="shotview" />
          <div className="stack">
            <button type="button" className="btn primary" onClick={takeShot}>Send photo</button>
            <button type="button" className="btn ghost" onClick={closeCamera}>Cancel</button>
          </div>
        </div></div>
      )}
    </div>
  );
}
