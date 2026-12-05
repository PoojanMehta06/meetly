// One shared AudioContext for every level meter (speaker highlight on tiles, mini window).
// Meters are cached per audio track and are never torn down while the call runs.
// Earlier each tile made and closed its own AudioContext on every re-render (opening a panel re-lays out the tiles).
// On Android Chrome that churn on the microphone track could silence what other people hear until a mute/unmute.
let ac = null;
const cache = new WeakMap();
export function levelOf(track) {
  if (!track || track.readyState !== 'live') return null;
  let n = cache.get(track);
  if (n) return n;
  try {
    if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A(); }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const an = ac.createAnalyser(); an.fftSize = 512;
    ac.createMediaStreamSource(new MediaStream([track])).connect(an);
    n = { an, buf: new Uint8Array(an.fftSize) }; cache.set(track, n);
    return n;
  } catch { return null; }
}
// Peak deviation 0..128 of the latest audio block.
export const peak = (n) => { n.an.getByteTimeDomainData(n.buf); let m = 0; for (let i = 0; i < n.buf.length; i++) m = Math.max(m, Math.abs(n.buf[i] - 128)); return m; };
