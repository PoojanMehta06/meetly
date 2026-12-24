// Mints short-lived Cloudflare Realtime TURN credentials for one browser.
// The TURN key stays in the deployment's environment and never reaches a client: what the browser
// gets is a username and password that expire on their own, so a copied pair stops working.
const ENDPOINT = 'https://rtc.live.cloudflare.com/v1/turn/keys';
const TTL = 7200; // seconds: longer than any single call, short enough that a leak ages out

// Best effort only. Serverless instances are short-lived and not shared, so this slows a casual
// script down rather than stopping a determined one; the real ceiling is the free tier and the key.
const hits = new Map();
const tooMany = (ip) => {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 3600000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 500) hits.clear();
  return list.length > 20;
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).json({ error: 'method' }); return; }
  const id = process.env.TURN_KEY_ID;
  const secret = process.env.TURN_KEY_API_TOKEN;
  // No key configured: say so plainly, so the app keeps its built-in servers instead of failing.
  if (!id || !secret) { res.status(200).json({ iceServers: [], configured: false }); return; }
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (tooMany(ip)) { res.status(429).json({ error: 'too many requests' }); return; }
  try {
    const r = await fetch(`${ENDPOINT}/${encodeURIComponent(id)}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: TTL }),
    });
    if (!r.ok) { res.status(200).json({ iceServers: [], configured: true }); return; }
    const data = await r.json();
    const iceServers = data && Array.isArray(data.iceServers) ? data.iceServers : [];
    res.status(200).json({ iceServers, ttl: TTL, configured: true });
  } catch {
    res.status(200).json({ iceServers: [], configured: true });
  }
}
