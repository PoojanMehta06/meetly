import { HandIcon } from './Icons.jsx';

export default function People({ onAttend, myId, canMod, cohosts, onCohost, mode, onMode, waiting, onAdmit, name, isHost, remotes, hostId, mic, cam, actions, hands, onLower, reqs, onAsk }) {
  const row = (id, key, n, host, me, m, c) => (
    <div className="person slide-in" key={id}>
      <div className="avatar small" style={{ background: hue(n) }}>{(n || '?')[0].toUpperCase()}</div>
      <div className="pname">{n}{me ? ' (You)' : ''} {host && <em className="badge">Host</em>}{!host && !me && cohosts.has(id) && <em className="badge">Co-host</em>}{!host && me && cohosts.has(myId) && <em className="badge">Co-host</em>}
        <div className="muted">{m ? 'Mic on' : 'Muted'} - {c ? 'Camera on' : 'Camera off'}</div>
        {reqs[id] && <div className={'reqstate ' + reqs[id].state}>{reqText(reqs[id])}</div>}</div>
      {hands[key] && <button className="handchip" title={isHost ? 'Lower hand' : 'Hand raised'} onClick={() => (isHost || me) && onLower(key)}><HandIcon size={16} /></button>}
      {canMod && !me && !host && (
        <div className="pactions">
          <button className="btn small" onClick={() => actions.mute(id)} disabled={!m}>Mute</button>
          <button className="btn small" onClick={() => actions.camOff(id)} disabled={!c}>Cam off</button>
          <button className="btn small danger" onClick={() => actions.remove(id)}>Remove</button>
          {isHost && <button className="btn small" onClick={() => onCohost(id, !cohosts.has(id))}>{cohosts.has(id) ? 'Remove co-host' : 'Make co-host'}</button>}
          {isHost && !m && <button className="btn small ask" disabled={reqs[id] && reqs[id].state === 'pending'} onClick={() => onAsk(id, 'mic')}>Ask to unmute</button>}
          {isHost && !c && <button className="btn small ask" disabled={reqs[id] && reqs[id].state === 'pending'} onClick={() => onAsk(id, 'cam')}>Ask camera on</button>}
        </div>
      )}
    </div>
  );
  const ids = ['me', ...Object.keys(remotes)];
  const order = (k) => (hands[k] ? hands[k] : Infinity);
  const sorted = [...ids].sort((a, b) => order(a) - order(b));
  const raised = ids.filter((k) => hands[k]).length;
  return (
    <div className="people">
      {isHost && <div className="modebox"><button className="btn small" onClick={onAttend}>Download attendance (CSV)</button></div>}
      {isHost && <div className="modebox"><label>Who can join
        <select value={mode} onChange={(e) => onMode(e.target.value)}>
          <option value="open">Anyone with the link</option>
          <option value="wait">Waiting room (host admits)</option>
          <option value="locked">Locked (nobody new)</option>
        </select></label></div>}
      {!isHost && mode !== 'open' && <div className="note">{mode === 'locked' ? 'Meeting is locked.' : 'Waiting room is on.'}</div>}
      {canMod && Object.keys(waiting).length > 0 && <div className="waitbox"><b>Waiting to join</b>
        {Object.entries(waiting).map(([id, w]) => <div className="person" key={id}><div className="pname">{w.name}</div><div className="pactions"><button className="btn small primary" onClick={() => onAdmit(id, true)}>Admit</button><button className="btn small danger" onClick={() => onAdmit(id, false)}>Deny</button></div></div>)}</div>}
      {raised > 0 && <div className="note">{raised} hand{raised === 1 ? '' : 's'} raised, first at the top.</div>}
      {sorted.map((k) => (k === 'me' ? row('me', 'me', name, isHost, true, mic, cam) : row(k, k, remotes[k].name || 'Guest', k === hostId, false, remotes[k].mic !== false, remotes[k].cam !== false)))}
      {canMod && <p className="muted">Host controls work inside this app only. There is no server enforcing them.</p>}
    </div>
  );
}
const TONES = ['#4a6fa5', '#5f8f7a', '#a0705a', '#7a6aa5', '#a5855a', '#5a8fa0', '#a05a6f', '#6f8f4a'];
export const hue = (n = '?') => {
  let h = 0; for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) % TONES.length;
  return TONES[h];
};
const reqText = (r) => {
  const w = r.kind === 'mic' ? 'unmute' : 'turn camera on';
  return r.state === 'pending' ? 'Asked to ' + w + ', waiting for a reply...' : r.state === 'accepted' ? 'Accepted: ' + w : r.state === 'declined' ? 'Declined: ' + w : 'No answer yet to: ' + w;
};
