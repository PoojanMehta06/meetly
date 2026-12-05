// Bridge to the Android app (Capacitor wrapper). All of this is a no-op in a normal browser.
export const isApp = () => typeof window !== 'undefined' && !!window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform();
export const isAndroidBrowser = () => !isApp() && /Android/i.test(navigator.userAgent);
// iPad, iPhone or iPod in a normal browser (iPadOS can report as a Mac with touch).
export const isAppleMobileBrowser = () => !isApp() && (/iPad|iPhone|iPod/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1));
// Why this browser cannot share, for the share button's not-available message.
export const noShareReason = () => {
  if (isAndroidBrowser()) return APK_LIVE ? 'Install the Android app to share your screen.' : "Chrome on Android can't capture the screen. Present from a laptop browser (Chrome, Edge, Firefox or Safari).";
  if (isAppleMobileBrowser()) {
    const dev = /iPhone|iPod/i.test(navigator.userAgent) ? 'iPhone' : 'iPad';
    return `Safari on ${dev} can't capture the screen. Present from a laptop browser (Chrome, Edge, Firefox or Safari).`;
  }
  return "This browser can't share the screen. Present from Chrome, Edge, Firefox or Safari on a laptop.";
};
export const isInAppBrowser = () => !isApp() && /FBAN|FBAV|Instagram|WhatsApp|Snapchat|TikTok|LinkedInApp|Twitter/i.test(navigator.userAgent || '');
export const APK_URL = 'https://github.com/PoojanMehta06/meetly/releases/latest/download/Meetly.apk';
// Flip to true when the GitHub Release APK is published; until then Android browsers are not offered the APK (link would 404).
export const APK_LIVE = false;
const plugin = () => (isApp() && window.Capacitor.Plugins && window.Capacitor.Plugins.ScreenShare) || (isApp() && window.Capacitor.registerPlugin ? window.Capacitor.registerPlugin('ScreenShare') : null);

// Starts native screen capture and returns { track, stop } where track is a canvas-backed video track
// that the existing WebRTC share path can send like a getDisplayMedia track.
export async function startNativeShare(onEnded) {
  const P = plugin();
  if (!P) throw new Error('no-plugin');
  const canvas = document.createElement('canvas');
  canvas.width = 640; canvas.height = 360;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  const stream = canvas.captureStream(8);
  const track = stream.getVideoTracks()[0];
  let busy = false, done = false;
  const onFrame = async (f) => {
    if (busy || done) return; busy = true;
    try {
      const bin = atob(f.data); const u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const bmp = await createImageBitmap(new Blob([u], { type: 'image/jpeg' }));
      if (canvas.width !== bmp.width || canvas.height !== bmp.height) { canvas.width = bmp.width; canvas.height = bmp.height; }
      ctx.drawImage(bmp, 0, 0); bmp.close && bmp.close();
    } catch {} busy = false;
  };
  const h1 = await P.addListener('frame', onFrame);
  const stop = async () => {
    if (done) return; done = true;
    try { h1.remove(); h2.remove(); } catch {}
    try { await P.stop(); } catch {}
    try { track.stop(); } catch {}
  };
  const h2 = await P.addListener('ended', () => { stop(); onEnded && onEnded(); });
  try { await P.start(); } catch (e) { await stop(); throw e; }
  return { track, stop };
}

// Foreground service that keeps call audio alive in the background (Android app only; no-op in browsers).
const callPlugin = () => (isApp() && window.Capacitor.Plugins && window.Capacitor.Plugins.CallService) || null;
export const callServiceStart = () => { try { const P = callPlugin(); P && P.start(); } catch {} };
export const callServiceStop = () => { try { const P = callPlugin(); P && P.stop(); } catch {} };
