// Mini call window for browsers without Document Picture-in-Picture (Chrome on Android, Safari).
// All tiles are drawn onto one canvas (video is fitted, never cropped), the active speaker gets a teal ring
// and your own tile says "You". The canvas becomes a normal video, which the browser can float with PiP.
// A worker timer keeps drawing while the page is in the background (animation frames stop there).

const ctxAudio = () => { const A = window.AudioContext || window.webkitAudioContext; return A ? new A() : null; };

// Calls onChange(set of ids currently speaking) a few times per second.
export function watchSpeaking(getTiles, onChange) {
  const ac = ctxAudio(); const nodes = new Map(); let last = ''; let dead = false;
  const tick = () => {
    if (dead) return;
    const tiles = getTiles(); const live = new Set(); const out = [];
    tiles.forEach((t) => {
      const s = t.stream; if (!s || !s.getAudioTracks().length) return;
      live.add(t.id);
      let n = nodes.get(t.id);
      if (!n || n.s !== s) {
        try { const src = ac.createMediaStreamSource(new MediaStream(s.getAudioTracks())); const an = ac.createAnalyser(); an.fftSize = 512; src.connect(an); n = { s, an, buf: new Uint8Array(an.fftSize) }; nodes.set(t.id, n); } catch { return; }
      }
      n.an.getByteTimeDomainData(n.buf);
      let sum = 0; for (let i = 0; i < n.buf.length; i++) { const v = (n.buf[i] - 128) / 128; sum += v * v; }
      if (Math.sqrt(sum / n.buf.length) > 0.03 && t.mic !== false) out.push(t.id);
    });
    [...nodes.keys()].forEach((k) => { if (!live.has(k)) nodes.delete(k); });
    const key = out.join(','); if (key !== last) { last = key; onChange(new Set(out)); }
  };
  if (!ac) return () => {};
  const iv = setInterval(tick, 250);
  return () => { dead = true; clearInterval(iv); try { ac.close(); } catch {} };
}

export function startPipCompositor(getTiles) {
  const W = 640; const H = 360;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const vids = new Map(); let speaking = new Set(); let dead = false;
  const vidFor = (t) => {
    let v = vids.get(t.id);
    if (!v || v.srcObject !== t.stream) {
      if (!v) { v = document.createElement('video'); v.muted = true; v.playsInline = true; v.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:0;top:0'; document.body.appendChild(v); vids.set(t.id, v); }
      v.srcObject = t.stream || null; if (t.stream) v.play().catch(() => {});
    }
    return v;
  };
  const stopSpk = watchSpeaking(getTiles, (s) => { speaking = s; });
  const hue = (n = '?') => { let h = 0; for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
  const draw = () => {
    if (dead) return;
    const tiles = getTiles().slice(0, 9); const n = Math.max(1, tiles.length);
    // Speaker first so they are never the one dropped.
    tiles.sort((a, b) => (speaking.has(b.id) ? 1 : 0) - (speaking.has(a.id) ? 1 : 0) || (a.you ? 1 : 0) - (b.you ? 1 : 0));
    g.fillStyle = '#0e1514'; g.fillRect(0, 0, W, H);
    const cols = n === 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 2 : 3; const rows = Math.ceil(n / cols); const gap = 6;
    const cw = (W - gap * (cols + 1)) / cols; const ch = (H - gap * (rows + 1)) / rows;
    tiles.forEach((t, i) => {
      const c = i % cols; const r = Math.floor(i / cols);
      const x = gap + c * (cw + gap); const y = gap + r * (ch + gap);
      g.save(); g.beginPath(); g.roundRect(x, y, cw, ch, 12); g.clip();
      g.fillStyle = '#1d2a28'; g.fillRect(x, y, cw, ch);
      const v = vidFor(t);
      if (t.cam !== false && v.videoWidth > 0 && v.readyState > 1) {
        const s = Math.min(cw / v.videoWidth, ch / v.videoHeight); const dw = v.videoWidth * s; const dh = v.videoHeight * s;
        g.fillStyle = '#05080a'; g.fillRect(x, y, cw, ch);
        if (t.you) { g.translate(x + cw / 2, 0); g.scale(-1, 1); g.drawImage(v, -dw / 2, y + (ch - dh) / 2, dw, dh); }
        else g.drawImage(v, x + (cw - dw) / 2, y + (ch - dh) / 2, dw, dh);
      } else {
        const rad = Math.min(cw, ch) * 0.26;
        g.fillStyle = `hsl(${hue(t.name)},35%,38%)`; g.beginPath(); g.arc(x + cw / 2, y + ch / 2, rad, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff'; g.font = `600 ${Math.round(rad)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(((t.name || '?')[0] || '?').toUpperCase(), x + cw / 2, y + ch / 2 + 2);
      }
      g.restore();
      const label = (t.you ? 'You' : t.name || 'Guest') + (t.mic === false ? ' (muted)' : '');
      g.font = '600 15px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
      const tw = Math.min(cw - 16, g.measureText(label).width + 16);
      g.fillStyle = 'rgba(14,19,18,.72)'; g.beginPath(); g.roundRect(x + 6, y + ch - 28, tw, 22, 8); g.fill();
      g.fillStyle = '#fff'; g.save(); g.beginPath(); g.rect(x + 6, y + ch - 28, tw, 22); g.clip(); g.fillText(label, x + 14, y + ch - 17); g.restore();
      if (speaking.has(t.id)) { g.strokeStyle = '#6fd3cc'; g.lineWidth = 5; g.beginPath(); g.roundRect(x + 2.5, y + 2.5, cw - 5, ch - 5, 11); g.stroke(); }
    });
  };
  // Worker timer: not throttled in background tabs like setInterval / animation frames.
  let worker = null; let fallback = null;
  try {
    worker = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),80)'], { type: 'text/javascript' })));
    worker.onmessage = draw;
  } catch { fallback = setInterval(draw, 80); }
  draw();
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.srcObject = cv.captureStream(15);
  video.style.cssText = 'position:fixed;width:2px;height:2px;opacity:0;pointer-events:none;left:0;top:0';
  document.body.appendChild(video);
  const ready = video.play().catch(() => {});
  return {
    video, ready,
    stop() {
      dead = true; stopSpk(); if (worker) worker.terminate(); if (fallback) clearInterval(fallback);
      vids.forEach((v) => { v.srcObject = null; v.remove(); }); vids.clear();
      try { video.srcObject.getTracks().forEach((t) => t.stop()); } catch {}
      video.srcObject = null; video.remove();
    },
  };
}
