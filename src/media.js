// No forced aspect ratio or crop: ask for a size hint that matches the device. Phones in portrait get a portrait
// frame (720x1280), laptops and landscape get 1280x720. The browser may pick the closest size the camera supports.
export const videoConstraints = () => {
  const phone = window.matchMedia('(pointer: coarse)').matches && Math.min(window.innerWidth, window.innerHeight) < 820;
  const portrait = window.innerHeight > window.innerWidth;
  if (phone) return { facingMode: 'user', width: { ideal: portrait ? 720 : 1280 }, height: { ideal: portrait ? 1280 : 720 }, frameRate: { ideal: 30 } };
  return { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
};


// Get one fresh track from the device. Used to turn the camera or mic back on after it was released.
export async function getTrack(kind) {
  const s = await navigator.mediaDevices.getUserMedia(kind === 'audio'
    ? { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }
    : { video: videoConstraints() });
  return s.getTracks()[0];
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
