import { useEffect, useRef, useState } from 'react';
import VideoTile from './VideoTile.jsx';

const GAP = 8;
// Each tile follows its own video's real shape (portrait phone feed = portrait tile, laptop = landscape).
// Tiles are packed into centred rows; the row height is the largest one at which everything fits on screen.
function pack(asp, W, H) {
  const rowsFor = (h) => {
    const rows = []; let cur = [], w = 0;
    asp.forEach((a, i) => {
      const tw = h * a;
      if (cur.length && w + GAP + tw > W) { rows.push(cur); cur = []; w = 0; }
      cur.push(i); w += (cur.length > 1 ? GAP : 0) + tw;
    });
    if (cur.length) rows.push(cur);
    return rows;
  };
  const ok = (h) => { const r = rowsFor(h); return r.length * h + (r.length - 1) * GAP <= H && r.every((row) => row.reduce((s, i) => s + h * asp[i], 0) + (row.length - 1) * GAP <= W + 0.5); };
  let lo = 20, hi = H;
  for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; ok(m) ? (lo = m) : (hi = m); }
  const h = Math.floor(lo);
  return asp.map((a) => ({ w: Math.floor(h * a), h }));
}

export default function VideoGrid({ onFlip, mirror = true, name, isHost, local, mic, cam, sharing, hand, remotes, hostId, hands, canSee, netQ = {}, floats = [] }) {
  const mine = floats.filter((f) => f.from === 'me');
  const vis = Object.entries(remotes).filter(([id]) => canSee(id));
  const n = 1 + vis.length;
  const anyShare = sharing || vis.some(([, r]) => r.sharing);
  const box = useRef();
  const [sz, setSz] = useState({ W: 800, H: 600 });
  const [page, setPage] = useState(0);
  const touch = useRef(null);
  const [pin, setPin] = useState(null);
  const [aspects, setAspects] = useState({});
  const setAsp = (k, v) => setAspects((o) => (Math.abs((o[k] || 0) - v) < 0.01 ? o : { ...o, [k]: v }));
  useEffect(() => {
    const b = box.current; if (!b) return;
    const f = () => setSz({ W: b.clientWidth, H: b.clientHeight });
    f(); const ro = new ResizeObserver(f); ro.observe(b); return () => ro.disconnect();
  }, [anyShare, pin]);

  const tiles = [
    { id: 'me', el: (k, cls, st) => <VideoTile key={k} cls={cls} style={st} floats={mine} onAspect={(v) => setAsp(k, v)} pinned={pin === k} onPin={n > 1 ? () => setPin(pin === k ? null : k) : undefined} mirror={mirror} onFlip={onFlip} stream={local} name={name + ' (You)'} muted isHost={isHost} mic={mic} cam={sharing ? true : cam} sharing={sharing} hand={hand} /> },
    ...vis.map(([id, r]) => ({ id, el: (k, cls, st) => <VideoTile key={k} cls={cls} style={st} floats={floats.filter((f) => f.from === id)} onAspect={(v) => setAsp(k, v)} pinned={pin === k} onPin={n > 1 ? () => setPin(pin === k ? null : k) : undefined} net={netQ[id]} reconnecting={!!r.reconnecting} stream={r.stream} name={r.name || (id === hostId ? 'Host' : 'Guest')} isHost={id === hostId} mic={r.mic !== false} cam={r.sharing ? true : r.cam !== false} sharing={!!r.sharing} hand={!!hands[id]} /> })),
  ];

  if (anyShare && n > 1) {
    const style = { gridTemplateColumns: '3fr 1fr', gridTemplateRows: `repeat(${n - 1}, 1fr)` };
    const big = { gridRow: `1 / span ${n - 1}` };
    // One big cell only. With two people sharing, both used to be given the same row and column and drew on
    // top of each other; now the first sharer takes it and everyone else, sharers included, goes in the strip.
    const firstSharer = sharing ? 'me' : (vis.find(([, r]) => r.sharing) || [])[0];
    const bigFor = (id) => (id === firstSharer ? big : undefined);
    return (
      <div className="grid has-share" style={style}>
        <VideoTile stream={local} mirror={mirror} onFlip={onFlip} name={name + ' (You)'} muted isHost={isHost} mic={mic} cam={sharing ? true : cam} sharing={sharing} hand={hand} style={bigFor('me')} />
        {vis.map(([id, r]) => (
          <VideoTile key={id} floats={floats.filter((f) => f.from === id)} reconnecting={!!r.reconnecting} stream={r.stream} name={r.name || (id === hostId ? 'Host' : 'Guest')} isHost={id === hostId} mic={r.mic !== false} cam={r.sharing ? true : r.cam !== false} sharing={!!r.sharing} hand={!!hands[id]} style={bigFor(id)} />
        ))}
      </div>
    );
  }

  const pinId = !anyShare && n > 1 && pin && tiles.some((t) => t.id === pin) ? pin : null;
  if (pinId) {
    const ph = sz.W < 560 && sz.H > sz.W;
    const ordered = [tiles.find((t) => t.id === pinId), ...tiles.filter((t) => t.id !== pinId)];
    const dflt0 = ph ? 3 / 4 : 16 / 9;
    const as = ordered.map((t) => Math.min(2, Math.max(0.5, aspects[t.id] || dflt0)));
    const bigBox = ph ? { W: sz.W, H: sz.H * 0.62 } : { W: sz.W * 0.74, H: sz.H };
    const stripBox = ph ? { W: sz.W, H: sz.H * 0.38 - GAP } : { W: sz.W * 0.26 - GAP, H: sz.H };
    const bs = pack([as[0]], bigBox.W, bigBox.H)[0];
    const ss = pack(as.slice(1), stripBox.W, stripBox.H);
    const sty0 = (s) => ({ width: s.w, height: s.h, flex: 'none' });
    return (
      <div className="gridwrap" ref={box}>
        <div className={'pinlayout' + (ph ? ' v' : '')}>
          <div className="pinbig">{ordered[0].el(ordered[0].id, 'pinned', sty0(bs))}</div>
          <div className={'pinstrip' + (ph ? ' v' : '')}>{ordered.slice(1).map((t, i) => t.el(t.id, '', sty0(ss[i])))}</div>
        </div>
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
  const dflt = phone ? 3 / 4 : 16 / 9;
  const asp = slice.map((t) => Math.min(2, Math.max(0.5, aspects[t.id] || dflt)));
  const sizes = pip ? pack([asp[1] ?? dflt], sz.W, H) : pack(asp, sz.W, H);
  const sty = (i) => ({ width: sizes[i].w, height: sizes[i].h, flex: 'none' });
  const go = (d) => setPage((p) => Math.max(0, Math.min(pages - 1, p + d)));
  return (
    <div className="gridwrap" ref={box}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => { if (touch.current == null) return; const dx = e.changedTouches[0].clientX - touch.current; touch.current = null; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); }}>
      <div className={'grid fit flow' + (pip ? ' pipwrapgrid' : '') + (phone ? ' phonegrid' : '')}>
        {pip
          ? [<div key="pipwrap" className="pipwrap" style={sty(0)}>{tiles[1].el(tiles[1].id, '', { width: '100%', height: '100%' })}{tiles[0].el(tiles[0].id, 'pip', { aspectRatio: String(Math.min(2, Math.max(0.5, aspects[tiles[0].id] || dflt))) })}</div>]
          : slice.map((t, i) => t.el(t.id, '', phone && slice.length <= 2 ? { width: '100%', height: '100%', gridColumn: '1 / -1', gridRow: '1 / -1' } : sty(i)))}
      </div>
      {pages > 1 && (
        <div className="dots">
          {Array.from({ length: pages }, (_, i) => <button key={i} aria-label={'Page ' + (i + 1)} className={i === pg ? 'on' : ''} onClick={() => setPage(i)} />)}
        </div>
      )}
    </div>
  );
}
