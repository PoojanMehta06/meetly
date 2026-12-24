// TURN credentials for this browser, minted by our own endpoint (api/turn-credentials.js).
// Fetched once per session and kept until shortly before they expire. Any failure returns null,
// and the caller keeps PeerJS's built-in servers, so a missing endpoint, a dead key or an offline
// device can never stop a call from starting.
const CACHE = 'meetly-ice';

let pending = null;

const cached = () => {
  try {
    const c = JSON.parse(sessionStorage.getItem(CACHE) || 'null');
    if (c && Array.isArray(c.iceServers) && c.iceServers.length && c.exp > Date.now()) return c.iceServers;
  } catch {}
  return null;
};

const fetchIce = async () => {
  const have = cached();
  if (have) return have;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 1500);
    const res = await fetch('/api/turn-credentials', { method: 'POST', signal: ctl.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const iceServers = data && Array.isArray(data.iceServers) ? data.iceServers : [];
    if (!iceServers.length) return null;
    const ttl = Number(data.ttl) > 0 ? Number(data.ttl) : 3600;
    try { sessionStorage.setItem(CACHE, JSON.stringify({ iceServers, exp: Date.now() + Math.max(60, ttl - 300) * 1000 })); } catch {}
    return iceServers;
  } catch { return null; }
};

export function loadIceServers() {
  if (!pending) pending = fetchIce();
  return pending;
}
