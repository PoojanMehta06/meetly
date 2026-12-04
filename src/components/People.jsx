export default function People({ name, isHost, remotes, hostId, mic, cam, actions }) {
  const row = (id, n, host, me, m, c) => (
    <div className="person slide-in" key={id}>
      <div className="avatar small">{(n || '?')[0].toUpperCase()}</div>
      <div className="pname">{n}{me ? ' (You)' : ''} {host && <em className="badge">Host</em>}
        <div className="muted">{m ? 'Mic on' : 'Muted'} - {c ? 'Camera on' : 'Camera off'}</div></div>
      {isHost && !me && (
        <div className="pactions">
          <button className="btn small" onClick={() => actions.mute(id)} disabled={!m}>Mute</button>
          <button className="btn small" onClick={() => actions.camOff(id)} disabled={!c}>Cam off</button>
          <button className="btn small danger" onClick={() => actions.remove(id)}>Remove</button>
        </div>
      )}
    </div>
  );
  return (
    <div className="people">
      {row('me', name, isHost, true, mic, cam)}
      {Object.entries(remotes).map(([id, r]) => row(id, r.name || 'Guest', id === hostId, false, r.mic !== false, r.cam !== false))}
      {isHost && <p className="muted">Host controls work inside this app only. There is no server enforcing them.</p>}
    </div>
  );
}
