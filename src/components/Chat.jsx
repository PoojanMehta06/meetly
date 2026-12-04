import { useEffect, useRef, useState } from 'react';

const fmt = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB');

export default function Chat({ messages, onSend, onFile }) {
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [reply, setReply] = useState(null);
  const [emo, setEmo] = useState(false);
  const end = useRef();
  const pick = useRef();
  useEffect(() => { end.current && end.current.scrollIntoView({ behavior: 'smooth' }); }, [messages]);
  const submit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text.trim(), reply || undefined);
    setText(''); setReply(null); setEmo(false);
  };
  const choose = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) setErr(await onFile(f));
  };
  return (
    <div className="chat">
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
      <p className="muted" style={{ padding: '0 12px' }}>Only open files from people you trust. Max 10 MB.</p>
      {reply && <div className="replying"><span><b>{reply.from}</b> {reply.text.slice(0, 60)}</span><button type="button" aria-label="Cancel reply" onClick={() => setReply(null)}>x</button></div>}
      {emo && <div className="emotray">{['😀','😂','😊','😍','👍','👏','🙏','🎉','❤️','🔥','😮','😢','🤔','✅'].map((e) => <button type="button" key={e} onClick={() => setText((t) => t + e)}>{e}</button>)}</div>}
      <form onSubmit={submit}>
        <input type="file" ref={pick} accept="*/*" onChange={choose} hidden />
        <button type="button" className="btn small attach" title="Share a file" onClick={() => pick.current.click()}>Attach</button>
        <button type="button" className="btn small emobtn" aria-label="Emoji" onClick={() => setEmo((v) => !v)}>:)</button>
        <input placeholder="Send a message" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="btn primary">Send</button>
      </form>
    </div>
  );
}
