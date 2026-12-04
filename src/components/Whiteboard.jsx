import { useEffect, useRef, useState } from 'react';

const W = 1600, H = 900;
const COLORS = ['#111111', '#d93025', '#1a73e8', '#188038', '#f9ab00', '#9334e6'];

export function drawAll(ctx, strokes, bg) {
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  strokes.forEach((s) => {
    if (!s.pts.length) return;
    ctx.strokeStyle = s.er ? bg : s.c; ctx.fillStyle = s.er ? bg : s.c; ctx.lineWidth = s.er ? s.w * 4 : s.w;
    ctx.beginPath();
    const p0 = s.pts[0]; ctx.moveTo(p0[0] * W, p0[1] * H);
    if (s.pts.length === 1) { ctx.arc(p0[0] * W, p0[1] * H, ctx.lineWidth / 2, 0, 7); ctx.fill(); return; }
    s.pts.forEach((q, i) => { if (i) ctx.lineTo(q[0] * W, q[1] * H); });
    ctx.stroke();
  });
}

export default function Whiteboard({ strokes, canDraw, isHost, canMod, allow, onStroke, onClear, onAllow }) {
  const cv = useRef();
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(4);
  const [eraser, setEraser] = useState(false);
  const cur = useRef(null);
  useEffect(() => { drawAll(cv.current.getContext('2d'), strokes, '#ffffff'); });
  const pt = (e) => { const r = cv.current.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
  const flush = () => { const c = cur.current; if (c && c.buf.length) { onStroke(c.sk, c.buf); c.buf = []; } };
  const down = (e) => {
    if (!canDraw) return;
    e.preventDefault(); cv.current.setPointerCapture(e.pointerId);
    const sk = { id: Math.random().toString(36).slice(2, 10), c: color, w: size, er: eraser };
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
        <button className={'btn small' + (eraser ? ' primary' : '')} onClick={() => setEraser((v) => !v)}>Eraser</button>
        <select value={size} onChange={(e) => setSize(+e.target.value)} aria-label="Pen size"><option value={2}>Thin</option><option value={4}>Medium</option><option value={8}>Thick</option><option value={14}>Marker</option></select>
        <span className="wbbreak" aria-hidden="true" />
        <span className="sp" />
        {isHost && <label className="allow"><input type="checkbox" checked={allow} onChange={(e) => onAllow(e.target.checked)} /> Everyone can draw</label>}
        {canMod && <button className="btn small danger" onClick={onClear}>Clear</button>}
        <button className="btn small" onClick={exportPng}>Export PNG</button>
      </div>
      <canvas ref={cv} width={W} height={H} className="boardcv" style={{ touchAction: 'none', cursor: canDraw ? 'crosshair' : 'not-allowed' }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      {!canDraw && <div className="boardnote">View only. The host can let everyone draw.</div>}
    </div>
  );
}
