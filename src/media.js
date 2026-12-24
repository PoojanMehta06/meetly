// Natural camera mode: no forced aspect ratio or crop. Only a width hint is sent.
export const videoConstraints = (facing, deviceId) => {
  // Natural camera mode: only a width hint, no height or aspect ratio, so the browser never crops or zooms the sensor feed.
  const phone = window.matchMedia('(pointer: coarse)').matches && Math.min(window.innerWidth, window.innerHeight) < 820;
  // Laptops ask for 1080p where the camera and bandwidth allow; the sender ladder scales it down
  // as the call grows. Phones stay at 720p to save battery and uplink.
  const base = phone ? { width: { ideal: 1280 }, frameRate: { ideal: 30 } } : { width: { ideal: 1920 }, frameRate: { ideal: 30 } };
  // An explicit device wins over the facing hint: that is how a laptop picks a second webcam.
  if (deviceId) return { ...base, deviceId: { exact: deviceId } };
  return phone ? { ...base, facingMode: facing || 'user' } : base;
};

// Get one fresh track from the device. Used to turn the camera or mic back on after it was released.
export async function getTrack(kind, facing, deviceId) {
  const s = await navigator.mediaDevices.getUserMedia(kind === 'audio'
    ? { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: { ideal: 1 }, sampleRate: { ideal: 48000 }, ...(deviceId ? { deviceId: { exact: deviceId } } : {}) } }
    : { video: videoConstraints(facing, deviceId) });
  const t = s.getTracks()[0];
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
