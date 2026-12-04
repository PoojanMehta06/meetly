import VideoTile from './VideoTile.jsx';

export default function VideoGrid({ name, isHost, local, mic, cam, sharing, hand, remotes, hostId, hands, canSee }) {
  const vis = Object.entries(remotes).filter(([id]) => canSee(id));
  const n = 1 + vis.length;
  const anyShare = sharing || vis.some(([, r]) => r.sharing);
  let style;
  if (anyShare && n > 1) style = { gridTemplateColumns: '3fr 1fr', gridTemplateRows: `repeat(${n - 1}, 1fr)` };
  else style = { gridTemplateColumns: `repeat(${n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4}, 1fr)` };
  const big = anyShare && n > 1 ? { gridRow: `1 / span ${n - 1}` } : undefined;
  return (
    <div className={'grid' + (anyShare && n > 1 ? ' has-share' : '')} style={style}>
      <VideoTile stream={local} name={name + ' (You)'} muted isHost={isHost} mic={mic} cam={sharing ? true : cam} sharing={sharing} hand={hand} style={sharing ? big : undefined} />
      {vis.map(([id, r]) => (
        <VideoTile key={id} stream={r.stream} name={r.name || 'Guest'} isHost={id === hostId} mic={r.mic !== false} cam={r.sharing ? true : r.cam !== false} sharing={!!r.sharing} hand={!!hands[id]} style={r.sharing ? big : undefined} />
      ))}
    </div>
  );
}
