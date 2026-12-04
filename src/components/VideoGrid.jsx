import { useEffect, useRef, useState } from 'react';
import VideoTile from './VideoTile.jsx';

const GAP = 8;
// Meet-style: every tile on a page has the same size and shape (16:9 on wide screens, 4:3 on phones),
// with the number of columns chosen so the tiles come out as large as possible and all fit on screen.
function fit(n, W, H, a) {
  let best = { cols: 1, w: 0, h: 0 };
  for (let c = 1; c <= n; c++) {
    const r = Math.ceil(n / c);
    const w = Math.min((W - (c - 1) * GAP) / c, ((H - (r - 1) * GAP) / r) * a);
    if (w > best.w) best = { cols: c, w: Math.floor(w), h: Math.floor(w / a) };
  }
  return best;
}

export default function VideoGrid({ name, isHost, local, mic, cam, sharing, hand, remotes, hostId, hands, canSee }) {
  const vis = Object.entries(remotes).filter(([id]) => canSee(id));
  const n = 1 + vis.length;
  const anyShare = sharing || vis.some(([, r]) => r.sharing);
  const box = useRef();
  const [sz, setSz] = useState({ W: 800, H: 600 });
  const [page, setPage] = useState(0);
  const touch = useRef(null);
  useEffect(() => {
    const b = box.current; if (!b) return;
    const f = () => setSz({ W: b.clientWidth, H: b.clientHeight });
    f(); const ro = new ResizeObserver(f); ro.observe(b); return () => ro.disconnect();
  }, [anyShare]);

  const tiles = [
    { id: 'me', el: (k, cls) => <VideoTile key={k} cls={cls} stream={local} name={name + ' (You)'} muted isHost={isHost} mic={mic} cam={sharing ? true : cam} sharing={sharing} hand={hand} /> },
    ...vis.map(([id, r]) => ({ id, el: (k, cls) => <VideoTile key={k} cls={cls} stream={r.stream} name={r.name || 'Guest'} isHost={id === hostId} mic={r.mic !== false} cam={r.sharing ? true : r.cam !== false} sharing={!!r.sharing} hand={!!hands[id]} /> })),
  ];

  if (anyShare && n > 1) {
    const style = { gridTemplateColumns: '3fr 1fr', gridTemplateRows: `repeat(${n - 1}, 1fr)` };
    const big = { gridRow: `1 / span ${n - 1}` };
    return (
      <div className="grid has-share" style={style}>
        <VideoTile stream={local} name={name + ' (You)'} muted isHost={isHost} mic={mic} cam={sharing ? true : cam} sharing={sharing} hand={hand} style={sharing ? big : undefined} />
        {vis.map(([id, r]) => (
          <VideoTile key={id} stream={r.stream} name={r.name || 'Guest'} isHost={id === hostId} mic={r.mic !== false} cam={r.sharing ? true : r.cam !== false} sharing={!!r.sharing} hand={!!hands[id]} style={r.sharing ? big : undefined} />
        ))}
      </div>
    );
  }

  const phone = sz.W < 560 && sz.H > sz.W;
  const per = phone ? 6 : 12;
  const pages = Math.max(1, Math.ceil(n / per));
  const pg = Math.min(page, pages - 1);
  const slice = tiles.slice(pg * per, pg * per + per);
  const H = Math.max(sz.H - (pages > 1 ? 22 : 0), 100);
  const pip = phone && n === 2 && pages === 1;
  let gridStyle, tileStyle;
  if (pip || (phone && n === 1)) { gridStyle = { gridTemplateColumns: '1fr', gridTemplateRows: '1fr' }; }
  else {
    const f = fit(slice.length, sz.W, H, phone ? 4 / 3 : 16 / 9);
    gridStyle = { gridTemplateColumns: `repeat(${f.cols}, ${f.w}px)`, gridAutoRows: f.h + 'px', justifyContent: 'center', alignContent: 'center' };
  }
  const go = (d) => setPage((p) => Math.max(0, Math.min(pages - 1, p + d)));
  return (
    <div className="gridwrap" ref={box}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => { if (touch.current == null) return; const dx = e.changedTouches[0].clientX - touch.current; touch.current = null; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); }}>
      <div className={'grid fit' + (pip ? ' pipmode' : '')} style={gridStyle}>
        {pip ? [tiles[1], tiles[0]].map((t, i) => t.el(t.id, i === 1 ? 'pip' : '')) : slice.map((t) => t.el(t.id))}
      </div>
      {pages > 1 && (
        <div className="dots">
          {Array.from({ length: pages }, (_, i) => <button key={i} aria-label={'Page ' + (i + 1)} className={i === pg ? 'on' : ''} onClick={() => setPage(i)} />)}
        </div>
      )}
    </div>
  );
}
