// Settings are saved on this device only (localStorage). No account, nothing sent to a server.
export const DEFAULT_HS = { present: 'all', selfUnmute: true, chat: true, wait: false, lock: false, shareApproval: false, cohosts: false, caps: { mute: true, camoff: true, remove: true, admit: true, share: false } };
export const cleanHs = (d) => {
  const x = d && typeof d === 'object' ? d : {};
  const c = x.caps && typeof x.caps === 'object' ? x.caps : {};
  return { present: x.present === 'host' ? 'host' : 'all', selfUnmute: x.selfUnmute !== false, chat: x.chat !== false, wait: !!x.wait, lock: !!x.lock, shareApproval: !!x.shareApproval, cohosts: !!x.cohosts,
    caps: { mute: !!c.mute, camoff: !!c.camoff, remove: !!c.remove, admit: !!c.admit, share: !!c.share } };
};
const KEY = 'meetly-prefs';
export const loadPrefs = () => {
  let p = {}; try { p = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
  return { joinMic: p.joinMic !== false, joinCam: p.joinCam !== false, autoPip: p.autoPip !== false, host: cleanHs(p.host || DEFAULT_HS) };
};
export const savePrefs = (patch) => { const n = { ...loadPrefs(), ...patch }; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch {} try { window.dispatchEvent(new CustomEvent('meetly-prefs', { detail: n })); } catch {} return n; };
export const modeOf = (hs) => (hs.lock ? 'locked' : hs.wait ? 'wait' : 'open');
