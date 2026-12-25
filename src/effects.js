// Background blur / replacement, fully on this device. The segmentation model and its runtime are served from this site
// (public/mp), so no video or frame ever goes to a third party.
let segPromise = null;
const getSeg = () => {
  if (!segPromise) {
    segPromise = import('@mediapipe/tasks-vision').then(async (m) => {
      const files = await m.FilesetResolver.forVisionTasks('/mp');
      const mk = (delegate) => m.ImageSegmenter.createFromOptions(files, {
        baseOptions: { modelAssetPath: '/mp/selfie_segmenter.tflite', delegate },
        runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false,
      });
      try { return await mk('GPU'); } catch { return await mk('CPU'); }
    });
    segPromise.catch(() => { segPromise = null; });
  }
  return segPromise;
};

export const BACKGROUNDS = {
  blur: 'Blur',
  teal: 'Calm teal',
  slate: 'Slate',
  warm: 'Warm sand',
};
const paintBg = (ctx, kind, w, h) => {
  const g = ctx.createLinearGradient(0, 0, w, h);
  const [a, b] = kind === 'teal' ? ['#0f4c4a', '#1f8a85'] : kind === 'slate' ? ['#263238', '#4a5a63'] : ['#d9c7a8', '#efe4cf'];
  g.addColorStop(0, a); g.addColorStop(1, b); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
};

export async function startEffect(srcTrack, kind, onStats) {
  const seg = await getSeg();
  const vid = document.createElement('video');
  vid.muted = true; vid.playsInline = true; vid.srcObject = new MediaStream([srcTrack]);
  await vid.play();
  await new Promise((r) => { if (vid.videoWidth) r(); else vid.onloadedmetadata = r; });
  const sw = vid.videoWidth, sh = vid.videoHeight;
  // Output keeps the camera's own resolution up to 1280 wide: an effect should not turn a 1080p call into a
  // 640x360 one. The segmentation itself runs on a smaller copy, which is what makes it fast enough to keep
  // the frame rate up while the output stays sharp.
  const sc = Math.min(1, 1280 / sw), W = Math.round(sw * sc), H = Math.round(sh * sc);
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const ctx = out.getContext('2d');
  const person = document.createElement('canvas'); person.width = W; person.height = H;
  const pctx = person.getContext('2d');
  const segW = Math.min(640, W), segH = Math.round(sh * (segW / sw));
  const segc = document.createElement('canvas'); segc.width = segW; segc.height = segH;
  const segctx = segc.getContext('2d');
  const mc = document.createElement('canvas'); const mctx = mc.getContext('2d');
  let stopped = false, frames = 0, t0 = performance.now(), lastT = -1;
  const loop = () => {
    if (stopped) return;
    if (vid.currentTime !== lastT && vid.readyState >= 2) {
      lastT = vid.currentTime;
      try {
        segctx.drawImage(vid, 0, 0, segW, segH);
        const res = seg.segmentForVideo(segc, performance.now());
        const mask = res.confidenceMasks && res.confidenceMasks[0];
        if (mask) {
          const mw = mask.width, mh = mask.height, f = mask.getAsFloat32Array();
          if (mc.width !== mw) { mc.width = mw; mc.height = mh; }
          const img = mctx.createImageData(mw, mh);
          for (let i = 0; i < f.length; i++) { const a = f[i] > 0.6 ? 255 : f[i] < 0.3 ? 0 : Math.round(((f[i] - 0.3) / 0.3) * 255); img.data[i * 4 + 3] = a; }
          mctx.putImageData(img, 0, 0);
          pctx.globalCompositeOperation = 'source-over'; pctx.clearRect(0, 0, W, H);
          pctx.drawImage(vid, 0, 0, W, H);
          pctx.globalCompositeOperation = 'destination-in'; pctx.drawImage(mc, 0, 0, W, H);
          if (kind === 'blur') { ctx.filter = 'blur(10px)'; ctx.drawImage(vid, 0, 0, W, H); ctx.filter = 'none'; }
          else paintBg(ctx, kind, W, H);
          ctx.drawImage(person, 0, 0);
          mask.close();
        }
        res.close && res.close();
        frames++;
        if (frames % 30 === 0 && onStats) onStats(Math.round((frames * 1000) / (performance.now() - t0)));
      } catch { /* skip frame */ }
    }
    if (vid.requestVideoFrameCallback) vid.requestVideoFrameCallback(loop); else setTimeout(loop, 33);
  };
  loop();
  const track = out.captureStream(24).getVideoTracks()[0];
  return { track, stop: () => { stopped = true; try { track.stop(); } catch {} vid.srcObject = null; } };
}
