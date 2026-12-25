import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { UndoIcon, RedoIcon, HandIcon } from './Icons.jsx';
import { SHAPES, SHAPE_CATS, shapeById, mapPath, tileSvg } from '../shapes.js';

const W = 1600, H = 900;
const BG = '#FBF7EC';
const COLORS = ['#111111', '#d93025', '#1a73e8', '#188038', '#f9ab00', '#9334e6'];
const FONT = 'Manrope, system-ui, -apple-system, sans-serif';
const uid = () => Math.random().toString(36).slice(2, 10);

// Every item lives in board coordinates (0..1 of the 1600x900 board), so a phone and a projector show the
// same picture. Pen items carry `pts`; shapes, text and images are single objects.
const isPen = (it) => !it.k || it.k === 'pen';

// A pen line is a curve, not a chain of straight segments: each point is the control point of a quadratic
// that ends at the midpoint to the next point. Same data, visibly smoother strokes.
function penPath(pts) {
  const p = new Path2D();
  const n = pts.length;
  if (!n) return p;
  const x = (i) => pts[i][0] * W, y = (i) => pts[i][1] * H;
  if (n === 1) { p.arc(x(0), y(0), 0.6, 0, Math.PI * 2); return p; }
  p.moveTo(x(0), y(0));
  for (let i = 1; i < n - 1; i++) p.quadraticCurveTo(x(i), y(i), (x(i) + x(i + 1)) / 2, (y(i) + y(i + 1)) / 2);
  p.lineTo(x(n - 1), y(n - 1));
  return p;
}

const arrowHead = (ctx, x1, y1, x2, y2, w) => {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const len = Math.max(14, w * 3.2);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - len * Math.cos(a - 0.42), y2 - len * Math.sin(a - 0.42));
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - len * Math.cos(a + 0.42), y2 - len * Math.sin(a + 0.42));
  ctx.stroke();
};

function drawShape(ctx, it) {
  const def = shapeById(it.shape);
  let x1 = it.x1, y1 = it.y1, x2 = it.x2, y2 = it.y2;
  if (def.square) {
    // Square and circle keep their proportions instead of following the drag's aspect.
    const side = Math.min(Math.abs(x2 - x1), Math.abs(y2 - y1)) * (H / W);
    x2 = x1 + Math.sign(x2 - x1 || 1) * side;
    y2 = y1 + Math.sign(y2 - y1 || 1) * (side * (W / H));
  }
  ctx.strokeStyle = it.c; ctx.fillStyle = it.c; ctx.lineWidth = it.w;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  def.paths.forEach((pts) => {
    const mapped = mapPath(pts, x1, y1, x2, y2);
    ctx.beginPath();
    mapped.forEach(([u, v], i) => (i ? ctx.lineTo(u * W, v * H) : ctx.moveTo(u * W, v * H)));
    if (def.closed) ctx.closePath();
    ctx.stroke();
  });
}

function drawText(ctx, it) {
  ctx.fillStyle = it.c;
  ctx.font = `600 ${it.size}px ${FONT}`;
  ctx.textBaseline = 'top';
  String(it.text || '').split('\n').forEach((line, i) => ctx.fillText(line, it.x * W, it.y * H + i * it.size * 1.28));
}

const imgCache = new Map();
function imageFor(src) {
  let rec = imgCache.get(src);
  if (!rec) { const img = new Image(); rec = { img, done: false }; img.onload = () => { rec.done = true; imgCache.set(src, rec); }; img.src = src; imgCache.set(src, rec); }
  return rec;
}

// Full-board draw. Pen items keep a cached Path2D keyed by point count, so a long session stays cheap:
// only the stroke being drawn is rebuilt.
export function drawAll(ctx, items, bg, page = 0, paths, margin = false) {
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // Ruled paper: the same look the board was picked for. The margin rule only on wide screens - on a phone
  // it would cut through whatever is being drawn.
  ctx.strokeStyle = 'rgba(17,17,17,.07)'; ctx.lineWidth = 1;
  for (let y = 30; y < H; y += 30) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke(); }
  if (margin) { ctx.strokeStyle = 'rgba(217,48,37,.18)'; ctx.beginPath(); ctx.moveTo(64.5, 0); ctx.lineTo(64.5, H); ctx.stroke(); }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  items.forEach((it) => {
    if ((it.pg | 0) !== page) return;
    if (isPen(it)) {
      if (!it.pts || !it.pts.length) return;
      let rec = paths && paths.get(it.id);
      if (!rec || rec.n !== it.pts.length) { rec = { n: it.pts.length, path: penPath(it.pts) }; paths && paths.set(it.id, rec); }
      ctx.strokeStyle = it.er ? bg : it.c; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = it.w;
      ctx.stroke(rec.path);
      if (it.pts.length === 1) { ctx.beginPath(); ctx.arc(it.pts[0][0] * W, it.pts[0][1] * H, it.w / 2, 0, Math.PI * 2); ctx.fill(); }
    } else if (it.k === 'shape') drawShape(ctx, it);
    else if (it.k === 'text') drawText(ctx, it);
    else if (it.k === 'image') {
      const rec = imageFor(it.src);
      if (rec.done) ctx.drawImage(rec.img, it.x * W, it.y * H, it.w * W, it.h * H);
      else ctx.strokeStyle = 'rgba(0,0,0,.18)', ctx.lineWidth = 2, ctx.strokeRect(it.x * W, it.y * H, it.w * W, it.h * H);
    }
  });
}

export default function Whiteboard({ strokes, canDraw, isHost, canMod, allow, onStroke, onClear, onAllow, onUndo, onRedo, canRedo, who, onItem, onDel, page = 0, onPage, lasers = {}, onLaser, me = 'me', ver = 0 }) {
  const cv = useRef();
  const wrap = useRef();
  const stage = useRef();
  const [tool, setTool] = useState('pen'); // pen | eraser | shape | text | laser | pan
  const [shape, setShape] = useState('rect');
  const [galPos, setGalPos] = useState(null);
  const [shapeOpen, setShapeOpen] = useState(false);
  const [menuPos, setMenuPos] = useState(null);
  const shapeWrap = useRef(null);
  const [wide, setWide] = useState(() => (typeof window === 'undefined' ? true : window.matchMedia('(min-width: 761px)').matches));
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(4);
  const [esize, setEsize] = useState(30);
  const [tsize, setTsize] = useState(30);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [editing, setEditing] = useState(null); // {x, y, text}
  const [scale, setScale] = useState(0.3);
  const [tags, setTags] = useState({});
  const [log, setLog] = useState({});
  const seen = useRef({});
  const paths = useRef(new Map());
  const dirty = useRef(true);
  const cur = useRef(null);       // pen stroke in progress
  const drag = useRef(null);      // shape drag in progress
  const panning = useRef(null);
  const trail = useRef([]);       // laser trail, {x,y,t}
  const lastLaser = useRef(0);
  const hadFx = useRef(false);
  const lastPt = useRef(null);

  const pageItems = useMemo(() => strokes.filter((s) => (s.pg | 0) === (page | 0)), [strokes, page]);

  // One render loop: everything that changes marks the board dirty, and the next frame redraws it. The laser
  // trail fades on its own, so the loop keeps running while one is on the board.
  useEffect(() => {
    let raf = 0; let stop = false;
    const frame = () => {
      if (stop) return;
      const cvs = cv.current;
      const fx = trail.current.length || Object.keys(lasers).length;
      if (cvs && (dirty.current || fx || hadFx.current)) {
        dirty.current = false;
        const ctx = cvs.getContext('2d');
        drawAll(ctx, strokes, BG, page | 0, paths.current, wide);
        // shape being dragged
        if (drag.current && drag.current.moved) {
          drawShape(ctx, { ...drag.current.item, x2: drag.current.x2, y2: drag.current.y2 });
        }
        // laser: local trail plus everyone else's pointer
        const now = Date.now();
        trail.current = trail.current.filter((p) => now - p.t < 750);
        const dots = [...trail.current.map((p) => ({ ...p, mine: true })), ...Object.entries(lasers).map(([id, v]) => ({ x: v.x, y: v.y, t: v.t, mine: id === me }))];
        hadFx.current = !!fx;
        dots.forEach((p) => {
          const age = Math.min(1, (now - p.t) / 750);
          const a = 1 - age;
          if (a <= 0.02) return;
          const r = (p.mine ? 9 : 11) * (0.55 + 0.45 * a);
          const g = ctx.createRadialGradient(p.x * W, p.y * H, 0, p.x * W, p.y * H, r);
          g.addColorStop(0, `rgba(255,64,64,${0.85 * a})`);
          g.addColorStop(0.5, `rgba(255,64,64,${0.45 * a})`);
          g.addColorStop(1, 'rgba(255,64,64,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x * W, p.y * H, r, 0, Math.PI * 2); ctx.fill();
        });
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { stop = true; cancelAnimationFrame(raf); };
  }, [strokes, page, lasers, me, wide]);

  // The board's item list is mutated in place by the meeting hook, so identity alone cannot say whether
  // anything changed: `ver` is the hook's own counter and changes on every add, delete and pen point batch.
  useEffect(() => { dirty.current = true; }, [strokes, page, ver]);
  useEffect(() => { const mq = window.matchMedia('(min-width: 761px)'); const f = () => { setWide(mq.matches); dirty.current = true; }; mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, []);
  // The shape list closes on a pick or on a press anywhere else.
  useEffect(() => {
    if (!shapeOpen) return undefined;
    const off = (e) => { if (shapeWrap.current && shapeWrap.current.contains(e.target)) return; setShapeOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setShapeOpen(false); };
    document.addEventListener('pointerdown', off);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc); };
  }, [shapeOpen]);
  // Board scale, for the size preview dot and the tag positions.
  useEffect(() => {
    const measure = () => { const r = cv.current && cv.current.getBoundingClientRect(); if (r && r.width) setScale(r.width / W); };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [zoom]);
  // Who is drawing: a name tag at the newest point of each stroke that grew, plus per-person totals.
  useEffect(() => {
    const now = Date.now(); let tg = null; let lg = null;
    strokes.forEach((s) => {
      if (!isPen(s)) return;
      const n = s.pts.length; const was = seen.current[s.id];
      if (was === undefined && !s.by) { seen.current[s.id] = n; return; }
      if (was === undefined) { seen.current[s.id] = n; lg = lg || { ...log }; const k = s.by; const e = lg[k] || { draw: 0, erase: 0 }; lg[k] = s.er ? { ...e, erase: e.erase + 1 } : { ...e, draw: e.draw + 1 }; }
      if (n !== was) { seen.current[s.id] = n; if (n && s.by && s.by !== 'me') { const q = s.pts[n - 1]; tg = tg || { ...tags }; tg[s.by] = { x: q[0], y: q[1], er: s.er, t: now }; } }
    });
    if (lg) setLog(lg); if (tg) setTags(tg);
    if (!strokes.length) { seen.current = {}; if (Object.keys(log).length) setLog({}); }
  }, [strokes, ver]);
  useEffect(() => { const i = setInterval(() => setTags((t) => { const k = Object.keys(t).filter((x) => Date.now() - t[x].t < 2500); return k.length === Object.keys(t).length ? t : Object.fromEntries(k.map((x) => [x, t[x]])); }), 700); return () => clearInterval(i); }, []);

  // Pointer position in board coordinates. The stage is transformed for zoom and pan, so the canvas rect is
  // what maps screen to board - it already includes the transform.
  const pt = (e) => {
    const r = cv.current.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };
  const flush = () => { const c = cur.current; if (c && c.buf.length) { onStroke(c.sk, c.buf); c.buf = []; } };

  const down = (e) => {
    if (tool === 'pan' || e.button === 1) { panning.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }; e.preventDefault(); return; }
    if (!canDraw) return;
    e.preventDefault();
    cv.current.setPointerCapture(e.pointerId);
    const p = pt(e);
    lastPt.current = p;
    if (tool === 'pen' || tool === 'eraser') {
      const sk = { id: uid(), c: color, w: tool === 'eraser' ? esize : size, er: tool === 'eraser', pg: page | 0 };
      cur.current = { sk, buf: [p], t: 0 }; flush();
    } else if (tool === 'shape') {
      drag.current = { item: { id: uid(), k: 'shape', shape, c: color, w: size, x1: p[0], y1: p[1], pg: page | 0 }, x2: p[0], y2: p[1], moved: false };
      dirty.current = true;
    } else if (tool === 'text') {
      setEditing({ x: p[0], y: p[1], text: '' });
    } else if (tool === 'laser') {
      trail.current.push({ x: p[0], y: p[1], t: Date.now() });
      onLaser && onLaser(p[0], p[1], true);
    }
  };
  const move = (e) => {
    if (panning.current) { setPan({ x: panning.current.px + (e.clientX - panning.current.x), y: panning.current.py + (e.clientY - panning.current.y) }); return; }
    const p = pt(e);
    lastPt.current = p;
    if (cur.current) {
      cur.current.buf.push(p);
      if (Date.now() - cur.current.t > 50) { cur.current.t = Date.now(); flush(); }
      return;
    }
    if (drag.current) { drag.current.x2 = p[0]; drag.current.y2 = p[1]; drag.current.moved = Math.abs(p[0] - drag.current.item.x1) + Math.abs(p[1] - drag.current.item.y1) > 0.004; dirty.current = true; return; }
    if (tool === 'laser' && e.buttons) {
      trail.current.push({ x: p[0], y: p[1], t: Date.now() });
      if (Date.now() - lastLaser.current > 60) { lastLaser.current = Date.now(); onLaser && onLaser(p[0], p[1], true); }
    }
  };
  const up = () => {
    if (panning.current) { panning.current = null; return; }
    if (cur.current) { flush(); cur.current = null; return; }
    if (drag.current) {
      const d = drag.current; drag.current = null; dirty.current = true;
      if (d.moved && onItem) onItem({ ...d.item, x2: d.x2, y2: d.y2 });
      return;
    }
    if (tool === 'laser') onLaser && onLaser(0, 0, false);
  };
  // Pinch and wheel zoom, centred on the pointer.
  useEffect(() => {
    const el = wrap.current; if (!el) return undefined;
    const wheel = (e) => {
      if (!e.ctrlKey && !e.metaKey && Math.abs(e.deltaY) < 4) return;
      e.preventDefault();
      setZoom((z) => Math.min(4, Math.max(0.6, z * (e.deltaY < 0 ? 1.12 : 0.89))));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);
  const fit = () => { setZoom(1); setPan({ x: 0, y: 0 }); };

  const commitText = (text) => {
    const t = (text || '').trim();
    setEditing(null);
    if (t && onItem) onItem({ id: uid(), k: 'text', x: editing.x, y: editing.y, size: tsize, c: color, text: t.slice(0, 500), pg: page | 0 });
  };
  const pickImage = (file) => {
    if (!file) return;
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const maxW = 900;
      const k = Math.min(1, maxW / img.width);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const src = c.toDataURL('image/jpeg', 0.75);
      const w = Math.min(0.8, c.width / W), h = w * (c.height / c.width) * (W / H);
      onItem && onItem({ id: uid(), k: 'image', src, x: 0.5 - w / 2, y: 0.5 - h / 2, w, h, pg: page | 0 });
    };
    img.src = url;
  };
  const exportPng = () => {
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    drawAll(out.getContext('2d'), strokes, BG, page | 0, null, wide);
    out.toBlob((b) => { const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = 'meetly-whiteboard.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); });
  };

  const eraseMode = tool === 'eraser';
  const activeSize = eraseMode ? esize : tool === 'text' ? tsize : size;
  const pages = Math.max((page | 0) + 1, ...strokes.map((s) => (s.pg | 0) + 1));
  return (
    <div className="boardwrap slide-up">
      <div className="boardbar">
        <div className="barrow">
        <div className="grp">
          <button className={'btn small' + (tool === 'pen' ? ' primary' : '')} aria-pressed={tool === 'pen'} onClick={() => setTool('pen')}>Pen</button>
          <button className={'btn small' + (eraseMode ? ' primary' : '')} aria-pressed={eraseMode} onClick={() => setTool('eraser')}>Eraser</button>
          <button className={'btn small' + (tool === 'text' ? ' primary' : '')} aria-pressed={tool === 'text'} onClick={() => setTool('text')}>Text</button>
          <button className={'btn small' + (tool === 'laser' ? ' primary' : '')} aria-pressed={tool === 'laser'} onClick={() => setTool('laser')} title="Laser pointer: trails and fades, draws nothing" aria-label="Laser pointer"><span className="laserlabel">Laser</span><span aria-hidden="true" className="lasericon">✳</span></button>
          <button className={'btn small icon' + (tool === 'pan' ? ' primary' : '')} aria-pressed={tool === 'pan'} title="Pan the board" aria-label="Pan the board" onClick={() => setTool('pan')}><HandIcon size={14} /></button>
          <div className="shapes" ref={shapeWrap}>
            <button type="button" className={'btn small shapebtn' + (tool === 'shape' ? ' primary' : '')} aria-haspopup="menu" aria-expanded={shapeOpen}
              aria-label={'Shapes: ' + shapeById(shape).label}
              onClick={(e) => {
                if (shapeOpen) { setShapeOpen(false); return; }
                const r = e.currentTarget.getBoundingClientRect();
                const vw = window.innerWidth, vh = window.innerHeight;
                // The call dock is the one thing a popover must never cover: its top edge is the floor for the
                // gallery on a wide screen.
                const dock = document.querySelector('.dock');
                const floor = dock ? dock.getBoundingClientRect().top : vh;
                if (vw < 761) {
                  // Phone: a sheet anchored to the bottom, height capped, its own scroll, safe-area padding.
                  // Sit above the call dock rather than over the hang-up button, and cap the height.
                  const above = Math.max(8, vh - floor + 8);
                  setGalPos({ mode: 'phone', style: { left: 8, right: 8, bottom: above, maxHeight: Math.min(vh * 0.55, 440) } });
                } else if (vw < 1000) {
                  // Tablet: centred across the viewport with a margin at both ends, scroll inside.
                  const width = Math.min(420, vw - 32);
                  setGalPos({ mode: 'tablet', style: { left: Math.round((vw - width) / 2), top: 12, width, maxHeight: vh - 24 } });
                } else {
                  const width = Math.min(470, vw - 24);
                  const left = Math.max(8, Math.min(r.left, vw - 8 - width));
                  const top = Math.max(8, Math.min(r.bottom + 6, floor - 160));
                  setGalPos({ mode: 'desktop', style: { left, top, width, maxHeight: Math.max(180, Math.min(floor - 12, vh - 12) - top) } });
                }
                setShapeOpen(true);
              }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true" style={{ flex: 'none' }}>
                {tileSvg(shapeById(shape)).map((d, i) => <path key={i} d={d} />)}
              </svg>
              <span className="shapename">{shapeById(shape).label}</span><i className="caret" aria-hidden="true">▾</i>
            </button>
            {shapeOpen && galPos && createPortal((
              <div className={'shapegallery mode-' + galPos.mode} role="menu" aria-label="Shapes" style={galPos.style}>
                {SHAPE_CATS.map((cat) => (
                  <div className="galcat" key={cat}>
                    <div className="galhead">{cat}</div>
                    <div className="galgrid">
                      {SHAPES.filter((x) => x.cat === cat).map((x) => (
                        <button key={x.id} type="button" role="menuitemradio" aria-checked={shape === x.id} aria-label={x.label} title={x.label}
                          className={'galtile' + (shape === x.id ? ' on' : '')}
                          onClick={() => { setShape(x.id); setTool('shape'); setShapeOpen(false); }}>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
                            {tileSvg(x).map((d, i) => <path key={i} d={d} />)}
                          </svg>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ), document.body)}
          </div>
        </div>
        <div className="spacer" />
        <div className="inkcard">
          {COLORS.map((c) => <button key={c} className={'swatch' + (color === c ? ' on' : '')} style={{ background: c }} aria-label={'Colour ' + c} onClick={() => setColor(c)} />)}
          <label className="customswatch" title="Custom colour">
            <input type="color" value={color} aria-label="Custom colour" onChange={(e) => setColor(e.target.value)} />
          </label>
          <span className="sizectl">
            <input type="range" min={eraseMode ? 8 : tool === 'text' ? 14 : 1} max={eraseMode ? 120 : tool === 'text' ? 96 : 30} step="1" value={activeSize}
              aria-label={eraseMode ? 'Eraser size' : tool === 'text' ? 'Text size' : 'Pen size'}
              onChange={(e) => { const v = +e.target.value; eraseMode ? setEsize(v) : tool === 'text' ? setTsize(v) : setSize(v); }} />
            <b>{activeSize}</b>
          </span>
        </div>
        </div>
        <div className="barrow">
        <div className="grp actions">
          <button className="btn small icon" aria-label="Undo my last stroke" disabled={!canDraw || !strokes.some((s) => s.by === 'me')} title="Undo my last stroke" onClick={onUndo}><UndoIcon size={14} /></button>
          <button className="btn small icon" aria-label="Redo my stroke" disabled={!canDraw || !canRedo} title="Redo my stroke" onClick={onRedo}><RedoIcon size={14} /></button>
          <span className="pages" aria-label="Board pages">
            <button className="btn small icon" aria-label="Previous board" disabled={page <= 0} onClick={() => onPage(page - 1)}>‹</button>
            <span className="pageno">Board {(page | 0) + 1} of {pages}</span>
            <button className="btn small icon" aria-label="Next board" disabled={page >= 20} onClick={() => onPage(page + 1)}>›</button>
            <button className="btn small" title="Add another board" onClick={() => onPage(Math.max(pages, page + 1))}>+</button>
          </span>
          <span className="zoomctl">
            <button className="btn small icon" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.6, z * 0.85))}>−</button>
            <button className="btn small" onClick={fit} title="Fit the board to the screen">Fit</button>
            <button className="btn small icon" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(4, z * 1.15))}>+</button>
            <span className="zoomval">{Math.round(zoom * 100)}%</span>
          </span>
          <label className="btn small filebtn" title="Insert an image onto the board"><span className="imglabel">Image</span><span aria-hidden="true" className="imgicon">▣</span>
            <input type="file" accept="image/*" onChange={(e) => { pickImage(e.target.files && e.target.files[0]); e.target.value = ''; }} />
          </label>
          {isHost && <label className="allow" title={allow ? 'Everyone can draw (click to make it view-only)' : 'View only (click to let everyone draw)'}><input type="checkbox" checked={allow} onChange={(e) => onAllow(e.target.checked)} aria-label="Everyone can draw" /><span className="allowlabel">Everyone</span></label>}
          {canMod && <button className="btn small danger" onClick={onClear}>Clear</button>}
          <button className="btn small" onClick={exportPng}>PNG</button>
        </div>
        </div>
      </div>
      <div className="boardcanvaswrap" ref={wrap}>
        <div className="boardstage" ref={stage} style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}>
          <canvas ref={cv} width={W} height={H} className="boardcv"
            style={{ touchAction: 'none', cursor: !canDraw ? 'not-allowed' : tool === 'pan' ? 'grab' : tool === 'text' ? 'text' : 'crosshair' }}
            onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
          {editing && (
            <textarea className="boardtext" autoFocus style={{ left: (editing.x * 100) + '%', top: (editing.y * 100) + '%', color, fontSize: Math.max(10, tsize * (scale || 0.3)) + 'px' }}
              placeholder="Type, then click away" onBlur={(e) => commitText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') { setEditing(null); } if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commitText(e.currentTarget.value); } }} />
          )}
          <div className="wbtags" aria-hidden="true">{Object.entries(tags).map(([id, g]) => <span key={id} className="wbtag" style={{ left: (g.x * 100) + '%', top: (g.y * 100) + '%' }}>{who(id)} {g.er ? 'erasing' : 'drawing'}</span>)}</div>
        </div>
      </div>
      {canMod && Object.keys(log).length > 0 && <div className="wblog" aria-label="Whiteboard activity">{Object.entries(log).map(([id, e]) => <span key={id}><b>{who(id)}</b> {e.draw} drawn{e.erase ? ', ' + e.erase + ' erased' : ''}</span>)}</div>}
      {!canDraw && <div className="boardnote">View only. The host can let everyone draw.</div>}
    </div>
  );
}
