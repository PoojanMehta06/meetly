import { useEffect, useRef, useState } from 'react';
import { UndoIcon, RedoIcon } from './Icons.jsx';

const W = 1600, H = 900;
const COLORS = ['#111111', '#d93025', '#1a73e8', '#188038', '#f9ab00', '#9334e6'];

// Draw just the points added since last time. The whiteboard used to redraw every stroke on every incoming
// batch, which is O(total points) per batch and gets slower the longer a session runs.
function drawSegment(ctx, s, from, to) {
  // The board is white, so erasing paints white rather than punching transparent holes: the canvas data then
  // matches what a PNG export produces, and an erase still only touches the new points.
  const erasing = !!s.er;
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = erasing ? '#ffffff' : s.c;
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = s.w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const start = Math.max(0, from - 1);
  const p0 = s.pts[start];
  if (!p0) { ctx.globalCompositeOperation = 'source-over'; return; }
  if (to - start === 1) { ctx.beginPath(); ctx.arc(p0[0] * W, p0[1] * H, ctx.lineWidth / 2, 0, 7); ctx.fill(); }
  else {
    ctx.beginPath(); ctx.moveTo(p0[0] * W, p0[1] * H);
    for (let i = start + 1; i < to; i++) { const q = s.pts[i]; ctx.lineTo(q[0] * W, q[1] * H); }
    ctx.stroke();
  }
}

export function drawAll(ctx, strokes, bg) {
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  strokes.forEach((s) => {
    if (!s.pts.length) return;
    ctx.strokeStyle = s.er ? bg : s.c; ctx.fillStyle = s.er ? bg : s.c; ctx.lineWidth = s.w;
    ctx.beginPath();
    const p0 = s.pts[0]; ctx.moveTo(p0[0] * W, p0[1] * H);
    if (s.pts.length === 1) { ctx.arc(p0[0] * W, p0[1] * H, ctx.lineWidth / 2, 0, 7); ctx.fill(); return; }
    s.pts.forEach((q, i) => { if (i) ctx.lineTo(q[0] * W, q[1] * H); });
    ctx.stroke();
  });
}

export default function Whiteboard({ strokes, canDraw, isHost, canMod, allow, onStroke, onClear, onAllow, onUndo, onRedo, canRedo, who }) {
  const cv = useRef();
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(4);
  const [esize, setEsize] = useState(30);
  const [scale, setScale] = useState(0.3);
  const [tags, setTags] = useState({});
  const [log, setLog] = useState({});
  const seen = useRef({});
  const drawn = useRef(new Map());
  const [eraser, setEraser] = useState(false);
  const cur = useRef(null);
  useEffect(() => {
    const cvs = cv.current; if (!cvs) return;
    const ctx = cvs.getContext('2d');
    // A full redraw only when strokes went away (clear, undo) or a stroke got shorter; otherwise just the
    // new points, so a busy board does not redraw everything for every batch.
    const full = strokes.length < drawn.current.size || strokes.some((s) => (drawn.current.get(s.id) || 0) > s.pts.length);
    if (full) { drawAll(ctx, strokes, '#ffffff'); drawn.current = new Map(strokes.map((s) => [s.id, s.pts.length])); }
    else strokes.forEach((s) => {
      const was = drawn.current.get(s.id);
      if (was === undefined) { drawSegment(ctx, s, 0, s.pts.length); drawn.current.set(s.id, s.pts.length); }
      else if (s.pts.length > was) { drawSegment(ctx, s, was, s.pts.length); drawn.current.set(s.id, s.pts.length); }
    });
    const r = cvs.getBoundingClientRect(); if (r.width && Math.abs(r.width / W - scale) > 0.001) setScale(r.width / W);
    // Who is drawing or erasing: a name tag at the newest point of each stroke that grew, plus per-person totals.
    const now = Date.now(); let tg = null; let lg = null;
    strokes.forEach((s) => {
      const n = s.pts.length; const was = seen.current[s.id];
      if (was === undefined && !s.by) { seen.current[s.id] = n; return; }
      if (was === undefined) { seen.current[s.id] = n; lg = lg || { ...log }; const k = s.by; const e = lg[k] || { draw: 0, erase: 0 }; lg[k] = s.er ? { ...e, erase: e.erase + 1 } : { ...e, draw: e.draw + 1 }; }
      if (n !== (was === undefined ? n : was) || was === undefined) { seen.current[s.id] = n; if (n && s.by && s.by !== 'me') { const q = s.pts[n - 1]; tg = tg || { ...tags }; tg[s.by] = { x: q[0], y: q[1], er: s.er, t: now }; } }
    });
    if (lg) setLog(lg); if (tg) setTags(tg);
    if (!strokes.length) { seen.current = {}; if (Object.keys(log).length) setLog({}); }
  });
  useEffect(() => { const i = setInterval(() => setTags((t) => { const k = Object.keys(t).filter((x) => Date.now() - t[x].t < 2500); return k.length === Object.keys(t).length ? t : Object.fromEntries(k.map((x) => [x, t[x]])); }), 700); return () => clearInterval(i); }, []);
  const pt = (e) => { const r = cv.current.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
  const flush = () => { const c = cur.current; if (c && c.buf.length) { onStroke(c.sk, c.buf); c.buf = []; } };
  const down = (e) => {
    if (!canDraw) return;
    e.preventDefault(); cv.current.setPointerCapture(e.pointerId);
    const sk = { id: Math.random().toString(36).slice(2, 10), c: color, w: eraser ? esize : size, er: eraser };
    cur.current = { sk, buf: [pt(e)], t: 0 }; flush();
  };
  const move = (e) => {
    const c = cur.current; if (!c) return;
    c.buf.push(pt(e));
    if (Date.now() - c.t > 50) { c.t = Date.now(); flush(); }
  };
  const up = () => { flush(); cur.current = null; };
  const exportPng = () => {
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    drawAll(out.getContext('2d'), strokes, '#ffffff');
    out.toBlob((b) => { const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = 'meetly-whiteboard.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); });
  };
  return (
    <div className="boardwrap slide-up">
      <div className="boardbar">
        {COLORS.map((c) => <button key={c} className={'swatch' + (!eraser && color === c ? ' on' : '')} style={{ background: c }} aria-label={'Colour ' + c} onClick={() => { setColor(c); setEraser(false); }} />)}
        <button className={'btn small' + (!eraser ? ' primary' : '')} aria-pressed={!eraser} onClick={() => setEraser(false)}>Pen</button>
        <button className={'btn small' + (eraser ? ' primary' : '')} aria-pressed={eraser} onClick={() => setEraser(true)}>Eraser</button>
        <button className="btn small icon" aria-label="Undo my last stroke" disabled={!canDraw || !strokes.some((s) => s.by === 'me')} title="Undo my last stroke" onClick={onUndo}><UndoIcon size={14} /></button>
        <button className="btn small icon" aria-label="Redo my stroke" disabled={!canDraw || !canRedo} title="Redo my stroke" onClick={onRedo}><RedoIcon size={14} /></button>
        <span className="wbbreak" aria-hidden="true" />
        <label className="sizectl">
          <input type="range" min={eraser ? 8 : 1} max={eraser ? 120 : 30} step="1" value={eraser ? esize : size} aria-label={eraser ? 'Eraser size' : 'Pen size'} onChange={(e) => (eraser ? setEsize(+e.target.value) : setSize(+e.target.value))} />
          <span className="sizedot" aria-hidden="true"><i style={{ width: Math.max(2, (eraser ? esize : size) * scale), height: Math.max(2, (eraser ? esize : size) * scale), background: eraser ? 'transparent' : color, border: eraser ? '1.5px solid #888' : 'none' }} /></span>
          <b>{eraser ? esize : size}</b></label>
        <span className="sp" />
        {isHost && <label className="allow"><input type="checkbox" checked={allow} onChange={(e) => onAllow(e.target.checked)} /> Everyone can draw</label>}
        {canMod && <button className="btn small danger" onClick={onClear}>Clear</button>}
        <button className="btn small" onClick={exportPng}>Export PNG</button>
      </div>
      <canvas ref={cv} width={W} height={H} className="boardcv" style={{ touchAction: 'none', cursor: canDraw ? 'crosshair' : 'not-allowed' }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      <div className="wbtags" aria-hidden="true">{Object.entries(tags).map(([id, g]) => <span key={id} className="wbtag" style={{ left: (cv.current ? cv.current.offsetLeft + g.x * cv.current.offsetWidth : 0), top: (cv.current ? cv.current.offsetTop + g.y * cv.current.offsetHeight : 0) }}>{who(id)} {g.er ? 'erasing' : 'drawing'}</span>)}</div>
      {canMod && Object.keys(log).length > 0 && <div className="wblog" aria-label="Whiteboard activity">{Object.entries(log).map(([id, e]) => <span key={id}><b>{who(id)}</b> {e.draw} drawn{e.erase ? ', ' + e.erase + ' erased' : ''}</span>)}</div>}
      {!canDraw && <div className="boardnote">View only. The host can let everyone draw.</div>}
    </div>
  );
}
