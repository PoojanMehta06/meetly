// No forced aspect ratio or crop: ask for a size hint that matches the device. Phones in portrait get a portrait
// frame (720x1280), laptops and landscape get 1280x720. The browser may pick the closest size the camera supports.
export const videoConstraints = (strict = false) => {
  const phone = window.matchMedia('(pointer: coarse)').matches && Math.min(window.innerWidth, window.innerHeight) < 820;
  const portrait = window.innerHeight > window.innerWidth;
  if (phone) return portrait
    ? { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 1280 }, aspectRatio: strict ? { exact: 9 / 16 } : { ideal: 9 / 16 }, frameRate: { ideal: 30 } }
    : { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, aspectRatio: { ideal: 16 / 9 }, frameRate: { ideal: 30 } };
  return { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
};

// A phone held upright must give a portrait frame. If the browser still returned a landscape one, ask again for portrait.
export async function fixPortrait(track) {
  try {
    const s = track.getSettings();
    if (s.width && s.height && window.innerHeight > window.innerWidth && s.width > s.height && window.matchMedia('(pointer: coarse)').matches) {
      try { await track.applyConstraints({ width: { ideal: 720 }, height: { ideal: 1280 }, aspectRatio: { exact: 9 / 16 } }); }
      catch { await track.applyConstraints({ width: { ideal: 720 }, height: { ideal: 1280 }, aspectRatio: { ideal: 9 / 16 } }); }
    }
  } catch {}
}

// Get one fresh track from the device. Used to turn the camera or mic back on after it was released.
export async function getTrack(kind) {
  let s;
  if (kind === 'audio') s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  else {
    try { s = await navigator.mediaDevices.getUserMedia({ video: videoConstraints(true) }); }
    catch { s = await navigator.mediaDevices.getUserMedia({ video: videoConstraints() }); }
  }
  const t = s.getTracks()[0];
  if (kind !== 'audio') await fixPortrait(t);
  return t;
}

// Placeholder track (no device, no camera/mic light) so every call always has a video and audio line to swap real tracks into.
const blanks = {};
export function blank(kind) {
  if (blanks[kind] && blanks[kind].readyState === 'live') return blanks[kind];
  if (kind === 'video') { const c = document.createElement('canvas'); c.width = c.height = 2; c.getContext('2d').fillRect(0, 0, 2, 2); blanks.video = c.captureStream(1).getVideoTracks()[0]; }
  else { const ac = new (window.AudioContext || window.webkitAudioContext)(); blanks.audio = ac.createMediaStreamDestination().stream.getAudioTracks()[0]; }
  blanks[kind].enabled = true;
  return blanks[kind];
}
