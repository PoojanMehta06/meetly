import Select from './Select.jsx';
import { useState } from 'react';

export default function Rooms({ isHost, rooms, myRoom, people, hostId, remotes = {}, onSplit, onAssign, onMove, onVisit, onClose }) {
  const [n, setN] = useState(2);
  const [mode, setMode] = useState('auto');
  const [draft, setDraft] = useState({});
  const ids = Object.keys(remotes);
  const nm = (id) => (remotes[id] && remotes[id].name) || (id === hostId ? 'Host' : 'Guest');
  const maxRoom = Math.max(n, ...Object.values(rooms).filter(Boolean), 1);
  const active = Object.keys(rooms).some((k) => k !== hostId);
  const nums = [...new Set(Object.entries(rooms).filter(([k]) => k !== hostId).map(([, v]) => v))].sort();
  if (!isHost)
    return (
      <div className="rooms">
        <p className="muted">{active ? (myRoom ? 'You are in Breakout room ' + myRoom + '. You only see and hear the people in this room.' : 'Breakouts are running. The host will place you in a room.') : 'No breakout rooms right now. The host can split the class into small rooms.'}</p>
      </div>
    );
  return (
    <div className="rooms">
      {!active && (
        <div className="card2">
          <div className="pq">Create breakout rooms</div>
          <div className="row" style={{ justifyContent: 'flex-start', gap: 8 }}>
            <button className={'btn small' + (mode === 'auto' ? ' primary' : '')} onClick={() => setMode('auto')}>Automatic</button>
            <button className={'btn small' + (mode === 'manual' ? ' primary' : '')} onClick={() => setMode('manual')}>Manual</button>
            <Select className="small" label="Number of rooms" value={n} onChange={setN} options={[2, 3, 4, 5, 6].map((x) => ({ value: x, label: x + ' rooms' }))} />
          </div>
          {mode === 'auto' && <p className="muted">Members are shuffled evenly. {people} in the meeting.</p>}
          {mode === 'manual' && (
            <div className="assign">
              {ids.length === 0 && <p className="muted">Nobody else is here yet.</p>}
              {ids.map((id) => (
                <div className="person" key={id}>
                  <div className="pname">{nm(id)}</div>
                  <Select label={'Room for ' + nm(id)} value={draft[id] || 0} onChange={(v) => setDraft({ ...draft, [id]: v })} options={[{ value: 0, label: 'Not placed' }, ...Array.from({ length: n }, (_, i) => ({ value: i + 1, label: 'Room ' + (i + 1) }))]} />
                </div>
              ))}
            </div>
          )}
          <div className="row" style={{ justifyContent: 'flex-start' }}>
            {mode === 'auto'
              ? <button className="btn primary small" disabled={people < 2} onClick={() => onSplit(n)}>Split now</button>
              : <button className="btn primary small" disabled={!Object.values(draft).some(Boolean)} onClick={() => onAssign(draft)}>Start rooms</button>}
          </div>
        </div>
      )}
      {active && (
        <>
          <p className="muted">Breakouts are running. You are {myRoom ? 'visiting room ' + myRoom : 'watching all rooms'}.</p>
          {nums.map((r) => {
            const members = Object.entries(rooms).filter(([k, v]) => v === r && k !== hostId).length;
            return (
              <div className="person" key={r}>
                <div className="pname">Breakout room {r}<div className="muted">{members} member{members === 1 ? '' : 's'}</div></div>
                <button className={'btn small' + (myRoom === r ? ' primary' : '')} onClick={() => onVisit(r)}>{myRoom === r ? 'Here' : 'Visit'}</button>
              </div>
            );
          })}
          <div className="pq">Move people</div>
          {ids.map((id) => (
            <div className="person" key={id}>
              <div className="pname">{nm(id)}</div>
              <Select label={'Move ' + nm(id)} value={rooms[id] || 0} onChange={(v) => onMove(id, v)} options={[{ value: 0, label: 'Not placed' }, ...Array.from({ length: maxRoom }, (_, i) => ({ value: i + 1, label: 'Room ' + (i + 1) }))]} />
            </div>
          ))}
          <div className="row" style={{ justifyContent: 'flex-start' }}>
            <button className="btn small" onClick={() => onVisit(0)}>Watch all</button>
            <button className="btn danger small" onClick={onClose}>Bring everyone back</button>
          </div>
        </>
      )}
      <p className="muted">Breakouts hide other rooms' video and audio on each person's screen. The app does the split, there is no server, so it is a classroom tool and not a security wall.</p>
    </div>
  );
}
