import { useState } from 'react';

export default function Polls({ polls, isHost, myId, onCreate, onVote, onClose }) {
  const [q, setQ] = useState('');
  const [opts, setOpts] = useState(['', '']);
  const create = (e) => {
    e.preventDefault();
    const o = opts.map((x) => x.trim()).filter(Boolean);
    if (!q.trim() || o.length < 2) return;
    onCreate(q.trim(), o);
    setQ(''); setOpts(['', '']);
  };
  return (
    <div className="polls">
      {isHost && (
        <form className="pollform" onSubmit={create}>
          <input placeholder="Ask the room a question" value={q} onChange={(e) => setQ(e.target.value)} maxLength={200} />
          {opts.map((o, i) => (
            <input key={i} placeholder={'Option ' + (i + 1)} value={o} maxLength={80}
              onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))} />
          ))}
          <div className="row">
            {opts.length < 6 && <button type="button" className="btn small" onClick={() => setOpts([...opts, ''])}>Add option</button>}
            <button type="submit" className="btn primary small" disabled={!q.trim() || opts.filter((x) => x.trim()).length < 2}>Launch poll</button>
          </div>
        </form>
      )}
      {polls.length === 0 && <p className="muted">{isHost ? 'Polls you launch show up for everyone here.' : 'No polls yet. When the host launches one it appears here.'}</p>}
      {[...polls].reverse().map((p) => {
        const total = Object.keys(p.votes).length;
        const mine = p.votes[myId || 'self'];
        return (
          <div className="poll slide-in" key={p.id}>
            <div className="pq">{p.q}</div>
            <div className="muted">{total} vote{total === 1 ? '' : 's'} - {p.open ? 'open' : 'closed'}</div>
            {p.opts.map((o, i) => {
              const n = Object.values(p.votes).filter((v) => v === i).length;
              const pct = total ? Math.round((n / total) * 100) : 0;
              return (
                <button key={i} className={'popt' + (mine === i ? ' mine' : '')} disabled={!p.open} onClick={() => onVote(p.id, i)}>
                  <span className="pbar" style={{ width: pct + '%' }} />
                  <span className="ptext">{o}</span><span className="pnum">{n} ({pct}%)</span>
                </button>
              );
            })}
            {isHost && p.open && <button className="btn small" onClick={() => onClose(p.id)}>Close poll</button>}
          </div>
        );
      })}
    </div>
  );
}
