import { useEffect, useRef, useState } from 'react';

const fmt = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB');

export default function Chat({ messages, onSend, onFile }) {
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const end = useRef();
  const pick = useRef();
  useEffect(() => { end.current && end.current.scrollIntoView({ behavior: 'smooth' }); }, [messages]);
  const submit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text.trim());
    setText('');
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
            {m.file
              ? <a className="filechip" href={m.file.url} download={m.file.name}>{m.file.name} <small>({fmt(m.file.size)}) - download</small></a>
              : <span>{m.text}</span>}
          </div>
        ))}
        <div ref={end} />
      </div>
      {err && <div className="note" style={{ padding: '0 12px' }}>{err}</div>}
      <p className="muted" style={{ padding: '0 12px' }}>Only open files from people you trust. Max 10 MB.</p>
      <form onSubmit={submit}>
        <input type="file" ref={pick} onChange={choose} hidden />
        <button type="button" className="btn small attach" title="Share a file" onClick={() => pick.current.click()}>Attach</button>
        <input placeholder="Send a message" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="btn primary">Send</button>
      </form>
    </div>
  );
}
