import VideoTile from './VideoTile.jsx';

export default function VideoGrid({ name, isHost, local, mic, cam, sharing, remotes, hostId }) {
  const n = 1 + Object.keys(remotes).length;
  const anyShare = sharing || Object.values(remotes).some((r) => r.sharing);
  let style;
  if (anyShare && n > 1) style = { gridTemplateColumns: '3fr 1fr', gridTemplateRows: `repeat(${n - 1}, 1fr)` };
  else style = { gridTemplateColumns: `repeat(${n <= 1 ? 1 : n <= 4 ? 2 : 3}, 1fr)` };
  const big = anyShare && n > 1 ? { gridRow: `1 / span ${n - 1}` } : undefined;
  return (
    <div className={'grid' + (anyShare && n > 1 ? ' has-share' : '')} style={style}>
      <VideoTile stream={local} name={name + ' (You)'} muted isHost={isHost} mic={mic} cam={sharing ? true : cam} sharing={sharing} style={sharing ? big : undefined} />
      {Object.entries(remotes).map(([id, r]) => (
        <VideoTile key={id} stream={r.stream} name={r.name || 'Guest'} isHost={id === hostId} mic={r.mic !== false} cam={r.sharing ? true : r.cam !== false} sharing={!!r.sharing} style={r.sharing ? big : undefined} />
      ))}
    </div>
  );
}
