import { useState } from 'react';

export default function Rooms({ isHost, rooms, myRoom, people, hostId, onSplit, onVisit, onClose }) {
  const [n, setN] = useState(2);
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
          <div className="pq">Split into breakout rooms</div>
          <p className="muted">Members are shuffled evenly. {people} in the meeting.</p>
          <div className="row" style={{ justifyContent: 'flex-start' }}>
            <select value={n} onChange={(e) => setN(+e.target.value)}>{[2, 3, 4, 5, 6].map((x) => <option key={x} value={x}>{x} rooms</option>)}</select>
            <button className="btn primary small" disabled={people < 2} onClick={() => onSplit(n)}>Split now</button>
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
