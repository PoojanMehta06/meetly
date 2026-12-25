import { useEffect, useRef, useState } from 'react';
import { startEffect } from '../effects.js';
import { getTrack, blank } from '../media.js';
import Peer from 'peerjs';
import { peerIdFor } from '../utils.js';
import { loadPrefs, cleanHs, DEFAULT_HS, modeOf } from '../settings.js';
import { isApp, startNativeShare, callServiceStart, callServiceStop } from '../native.js';
import { loadIceServers } from '../ice.js';

// The app's only sound: a soft two-note chime, rising for hand raise, falling for lower.
let chimeAc = null;
function chime(up) {
  try {
    chimeAc = chimeAc || new (window.AudioContext || window.webkitAudioContext)();
    const ac = chimeAc; if (ac.state === 'suspended') ac.resume();
    const t0 = ac.currentTime + 0.01;
    (up ? [523.25, 784.0] : [659.25, 493.88]).forEach((f, i) => {
      const o = ac.createOscillator(); const g = ac.createGain();
      o.type = 'sine'; o.frequency.value = f;
      const s = t0 + i * 0.1;
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(0.8, s + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.3);
      o.connect(g); g.connect(ac.destination); o.start(s); o.stop(s + 0.32);
    });
  } catch {}
}

// A stable id for this browser, kept in localStorage. It is not the connection id: the connection id changes
// on every rejoin, which is why a phone that dropped and came back used to appear twice. Two live tabs share
// this id on purpose, so it is only used to replace an entry that has gone quiet, never a live one.
const DEV_KEY = 'meetly-dev';
const deviceId = () => {
  try {
    let v = localStorage.getItem(DEV_KEY);
    if (!v) { v = Math.random().toString(36).slice(2, 10); localStorage.setItem(DEV_KEY, v); }
    return v;
  } catch { return ''; }
};

// A per-tab id, kept in sessionStorage. It survives a reload of the same tab and dies with the tab, so a
// reload is recognised as the same participant while a second tab stays a separate one.
const INST_KEY = 'meetly-inst';
const instanceId = () => {
  try {
    let v = sessionStorage.getItem(INST_KEY);
    if (!v) { v = Math.random().toString(36).slice(2, 10); sessionStorage.setItem(INST_KEY, v); }
    return v;
  } catch { return ''; }
};

const MAX_PEOPLE = 12;
// How long the room holds the host's place while its link is being rebuilt. A phone that switched apps
// can be gone for a minute or more and still come back to the same room, so this is generous on purpose.
const HOST_GRACE = 5 * 60 * 1000;
const MAX_FILE = 10 * 1024 * 1024; // 10 MB

// Full-mesh WebRTC via PeerJS.
// Roles: the person who clicked "New meeting" is the HOST and owns the peer id for the code.
// Everyone else is a PARTICIPANT: connects to the host, receives the list of people, then connects to all of them.
// Host controls are sent as messages and obeyed only when they come from the host connection (app-level only, no server).
// What to tell someone when a microphone or camera could not be switched or picked. Silence here used to
// leave the button unchanged with no explanation, which reads as the app ignoring the tap.
const deviceMsg = (kind, e) => {
  const what = kind === 'audio' ? 'microphone' : 'camera';
  const n = e && e.name;
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'The browser blocked the ' + what + '. Allow it in the site settings and try again.';
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'That ' + what + ' is not available any more. Pick another one.';
  if (n === 'NotReadableError' || n === 'AbortError') return 'The ' + what + ' is busy in another app. Close it and try again.';
  return 'The ' + what + ' could not be started. Try again.';
};

const sha = async (t) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))).map((b) => b.toString(16).padStart(2, '0')).join('');

export default function useMeeting({ name, code, isHost: isHostProp, claim, stream }) {
  const [remotes, setRemotes] = useState({});
  const [messages, setMessages] = useState([]);
  const [mic, setMic] = useState(() => stream.getAudioTracks().some((t) => t.enabled));
  const [cam, setCam] = useState(() => stream.getVideoTracks().some((t) => t.enabled));
  const [localView, setLocalView] = useState(stream);
  const [facing, setFacing] = useState('user');
  const isTouch = typeof window !== 'undefined' && !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const [canFlip, setCanFlip] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [netQ, setNetQ] = useState({});
  const [effect, setEffect] = useState('none');
  const [effFps, setEffFps] = useState(0);
  const [effErr, setEffErr] = useState('');
  const [floats, setFloats] = useState([]);
  // A reaction belongs to the person who sent it, so it is anchored to their tile rather than floating over
  // the whole video area: on a full call you should see who reacted, not just that someone did.
  const addFloat = (e, who, from) => { const id = Math.random().toString(36).slice(2); setFloats((f) => [...f.slice(-14), { id, e, who, from }]); setTimeout(() => setFloats((f) => f.filter((x) => x.id !== id)), 3000); };
  const [status, setStatus] = useState('connecting'); // connecting | live | ended
  const [endReason, setEndReason] = useState('');
  const [myId, setMyId] = useState('');
  const [ask, setAsk] = useState(null);
  const [, setTick] = useState(0);
  // Guest-side link health. 'connecting' until the data link to the host opens, 'live' once it has, and
  // 'lost' when it could not be opened (or dropped) and a retry did not bring it back. The room shows
  // these so nobody is left sitting in an empty meeting wondering why nobody is there.
  const [link, setLink] = useState('connecting'); // connecting | live | waiting | reconnecting
  const [devErr, setDevErr] = useState('');
  const hostId = peerIdFor(code);
  const S = useRef({ isHost: isHostProp, hostPeer: peerIdFor(code), peer: null, conns: {}, calls: {}, left: false, mic: true, cam: true, out: stream, screen: null, hands: {}, reqs: {}, hand: false, polls: [], rooms: {}, wb: [], wbAllow: false, wbPts: 0, wbPage: 0, wbLasers: {}, attend: [], hs: isHostProp ? loadPrefs().host : cleanHs(DEFAULT_HS), mode: isHostProp ? modeOf(loadPrefs().host) : 'open', shareReqs: {}, admitted: {}, waiting: {}, cohosts: new Set(), isWaiting: false, hostUp: false, dev: deviceId(), inst: instanceId(), linkTries: 0, linkSince: 0, connAt: 0 });
  const bump = () => setTick((x) => x + 1);

  // A guest who can see the host in the participant list is in the meeting, whatever the data link is doing.
  // So the host turning up clears the "Reaching the host..." state at once instead of waiting on a channel.
  const patch = (id, p) => { if (p.name) (S.current.names = S.current.names || {})[id] = p.name; setRemotes((r) => ({ ...r, [id]: { ...(r[id] || {}), ...p } })); if (id === S.current.hostPeer && !S.current.isHost && !S.current.isWaiting) setLink('live'); };
  const patchName = (id, n) => n || 'Guest';
  const finish = (reason) => { if (S.current.done) return; S.current.done = true; setEndReason(reason); setStatus('ended'); };
  useEffect(() => { window.meetlyLeave = () => { try { const st = S.current; if (st.isHost) Object.values(st.conns).forEach((c) => c.open && c.send({ t: 'end' })); else finish('You left the call.'); } catch {} }; return () => { delete window.meetlyLeave; }; }, []);

  // Video quality: cap each outgoing video by how many people are in the mesh. Every extra person means one more upload of
  // your video, so the per-stream bitrate and resolution step down as the call grows to keep it smooth.
  const applyQuality = () => {
    const st = S.current;
    const n = 1 + Object.keys(st.conns).length;
    const sharingNow = !!st.screen;
    const cam = n <= 2 ? { br: 2500000, scale: 1, fps: 30 } : n <= 4 ? { br: 1200000, scale: 1.25, fps: 30 } : n <= 6 ? { br: 700000, scale: 1.5, fps: 30 } : n <= 9 ? { br: 380000, scale: 2, fps: 24 } : { br: 220000, scale: 2.5, fps: 20 };
    const scr = n <= 2 ? 2500000 : n <= 4 ? 1800000 : n <= 6 ? 1200000 : 800000;
    st.ql = st.ql || {};
    Object.entries(st.calls).forEach(([pid, call]) => {
      const pc = call.peerConnection; if (!pc) return;
      const lv = st.ql[pid] || 0;
      const F = [[1, 1, 1], [0.6, 1.5, 1], [0.35, 2, 0.75], [0.2, 3, 0.5], [0.08, 4, 0.33]][lv];
      pc.getSenders().forEach((snd) => {
        if (!snd.track) return;
        if (snd.track.kind === 'audio') {
          try { snd.track.contentHint = 'speech'; } catch {}
          // Cap Opus: full quality on healthy links, leaner on degraded ones. DTX/FEC flags
          // need SDP rewriting through PeerJS, which is too invasive; the cap is the safe lever.
          try {
            const p = snd.getParameters();
            if (!p.encodings || !p.encodings.length) p.encodings = [{}];
            p.encodings[0].maxBitrate = lv >= 2 ? 32000 : 48000;
            snd.setParameters(p).catch(() => {});
          } catch {}
          return;
        }
        try {
          const p = snd.getParameters();
          if (!p.encodings || !p.encodings.length) p.encodings = [{}];
          const e = p.encodings[0];
          if (sharingNow) {
            try { snd.track.contentHint = 'detail'; } catch {}
            e.maxBitrate = Math.round(scr * F[0]); e.scaleResolutionDownBy = 1; e.maxFramerate = 15;
            p.degradationPreference = 'maintain-resolution';
          } else {
            try { snd.track.contentHint = 'motion'; } catch {}
            e.maxBitrate = Math.round(cam.br * F[0]); e.scaleResolutionDownBy = cam.scale * F[1]; e.maxFramerate = Math.max(8, Math.round(cam.fps * F[2]));
            p.degradationPreference = 'maintain-framerate';
          }
          snd.setParameters(p).catch(() => {});
        } catch {}
      });
    });
  };
  const peerCount = Object.keys(remotes).length;
  useEffect(() => { applyQuality(); const t = setTimeout(applyQuality, 1500); return () => clearTimeout(t); }, [peerCount, sharing]);

  useEffect(() => {
    const st = S.current;
    st.left = false;
    st.startedAt = st.startedAt || Date.now();
    st.out = stream;
    st.mk = (v) => new MediaStream([v || st.effTrack || stream.getVideoTracks()[0] || blank('video'), stream.getAudioTracks()[0] || blank('audio')]);
    st.done = false;
    if (isApp()) callServiceStart();
    st.mic = stream.getAudioTracks().some((t) => t.readyState === 'live');
    st.cam = stream.getVideoTracks().some((t) => t.readyState === 'live');

    const broadcast = (msg) => Object.values(st.conns).forEach((c) => c.open && c.send(msg));

    st.seen = {};
    const dropPeer = (id) => {
      const isTheHost = id === st.hostPeer && !st.isHost;
      if (!st.conns[id] && !st.calls[id] && !st.seen[id]) { if (!isTheHost) setRemotes((r) => { if (!r[id]) return r; const n = { ...r }; delete n[id]; return n; }); return; }
      if (st.attend && !isTheHost) { const r = st.attend.find((x) => x.id === id && !x.left); if (r) r.left = Date.now(); }
      try { st.conns[id] && st.conns[id].close(); } catch {}
      try { st.calls[id] && st.calls[id].close(); } catch {}
      delete st.conns[id]; delete st.calls[id]; delete st.seen[id];
      delete st.hands[id]; bump();
      if (isTheHost) {
        // The host's link closed. That is not the meeting ending: a phone in the background, a dropped socket,
        // a host reconnecting under the same id. Everyone keeps their tiles, chat, polls and whiteboard, the
        // host keeps its place in the list marked as reconnecting, and the retry loop in st.watch owns the
        // redial. Only an explicit end from the host closes the room.
        st.rejoinTries = (st.rejoinTries || 0) + 1;
        markHostGone();
        return;
      }
      setRemotes((r) => { const n = { ...r }; delete n[id]; return n; });
    };
    // Identity, not the connection id, decides who a participant is. The connection id changes on every
    // rejoin, which is why a phone that dropped and came back used to appear twice. A rejoin from the same
    // tab (same instance id) replaces the old entry at once; a rejoin from the same browser after a drop
    // (same device id, older entry gone quiet) replaces it too. The breakout room follows the person.
    st.ident = (id, d) => {
      if (!d || (!d.dev && !d.inst)) return;
      st.ids = st.ids || {};
      st.ids[id] = { dev: d.dev || '', inst: d.inst || '' };
      const mine = st.ids[id];
      Object.keys(st.ids).forEach((other) => {
        if (other === id || !st.ids[other]) return;
        const o = st.ids[other];
        const sameTab = !!(mine.inst && o.inst && mine.inst === o.inst);
        const sameDev = !!(mine.dev && o.dev && mine.dev === o.dev);
        if (!sameTab && !sameDev) return;
        // A same-tab rejoin replaces the old entry at once. A same-browser one has to wait longer than the
        // heartbeat interval (4s), or two tabs in one browser kept deleting each other between beats.
        const quiet = !st.seen[other] || Date.now() - st.seen[other] > (sameTab ? 0 : 9000);
        if (!quiet) return;
        const room = st.rooms[other];
        st.ids[other] = null;
        try { dropPeer(other); } catch {}
        if (room && !st.rooms[id]) { st.rooms[id] = room; if (st.isHost) bcast({ t: 'bo', assign: st.rooms }); }
      });
    };

    // The host looks gone but nothing has closed: keep every connection, keep its tile, and say plainly that
    // its link is being rebuilt. This never removes the host or ends the room.
    const markHostGone = () => {
      if (st.isHost) return;
      st.hostUp = false; st.hostGoneAt = st.hostGoneAt || Date.now();
      setRemotes((r) => (r[st.hostPeer] ? { ...r, [st.hostPeer]: { ...r[st.hostPeer], reconnecting: true } } : r));
      setLink((l) => (l === 'reconnecting' ? l : 'reconnecting'));
    };
    st.markHostGone = markHostGone;
    const setupConn = (c) => {
      st.conns[c.peer] = c;
      c.on('open', () => { if (c.peer === st.hostPeer && !st.isHost) { st.hostUp = true; st.linkTries = 0; st.hostGoneAt = 0; setLink('live'); patch(c.peer, { reconnecting: false }); } c.send({ t: 'hi', name, mic: st.mic, cam: st.cam, hand: st.hand, hts: st.handTs, dev: st.dev, inst: st.inst }); c.send({ t: 'sync', log: st.isHost ? (st.log || []).slice(-30) : undefined, polls: st.polls, rooms: st.isHost ? st.rooms : undefined, wb: st.isHost ? st.wb : undefined, wbAllow: st.isHost ? st.wbAllow : undefined, wbPage: st.isHost ? st.wbPage : undefined, mode: st.isHost ? st.mode : undefined, cohosts: st.isHost ? [...st.cohosts] : undefined, hs: st.isHost ? st.hs : undefined }); if (st.screen) c.send({ t: 'share', on: true }); });
      c.on('data', (d) => {
        st.seen[c.peer] = Date.now();
        if (d.t === 'react') { if (typeof d.e === 'string' && d.e.length <= 8) addFloat(d.e, (st.names && st.names[c.peer]) || '', c.peer); return; }
        if (d.t === 'hb') {
          st.away = st.away || {}; st.away[c.peer] = !!d.away;
          // Same browser, different connection: if the older entry has gone quiet it is a ghost from a drop or
          // a rejoin, so it is removed rather than left as a second copy of the same person.
          st.ident(c.peer, d);
          if (c.peer === st.hostPeer && !st.isHost) st.hostGoneAt = 0;
          if (d.name) patch(c.peer, { name: d.name, mic: d.mic, cam: d.cam });
          // The host's heartbeat carries the room's roster. Anyone missing from this browser's own
          // links is dialled here, so every participant ends up connected to every other one even
          // if a single join-time handshake was missed.
          if (!st.isHost && Array.isArray(d.ids)) {
            st.tried = st.tried || {}; const now = Date.now();
            d.ids.forEach((id) => {
              if (id === st.peer.id || id === st.hostPeer || st.conns[id] || st.calls[id]) return;
              if (st.tried[id] && now - st.tried[id] < 6000) return;
              st.tried[id] = now; try { callPeer(id); } catch {}
            });
          }
          return;
        }
        if (d.t === 'bye') { if (c.peer !== st.hostPeer) dropPeer(c.peer); return; }
        if (d.t === 'hi') {
          st.ident(c.peer, d);
          patch(c.peer, { name: d.name, mic: d.mic, cam: d.cam });
          if (!st.attend.some((x) => x.id === c.peer && !x.left)) st.attend.push({ id: c.peer, name: String(d.name || 'Guest').slice(0, 40), joined: Date.now() });
          if (d.hand) st.hands[c.peer] = d.hts || Date.now();
          if (st.claiming === 'want' && c.peer === st.hostPeer) { st.claiming = 'sent'; c.send({ t: 'reclaim', token: localStorage.getItem('meetly-host-' + code) || '' }); }
          // Breakout rooms are already running: the newcomer goes into the smallest room instead of standing
          // in an empty grid because they were never assigned one.
          if (st.isHost && Object.keys(st.rooms).length && !st.rooms[c.peer]) {
            const counts = {}; Object.values(st.rooms).forEach((v) => { counts[v] = (counts[v] || 0) + 1; });
            const target = Number(Object.keys(counts).sort((a, b) => counts[a] - counts[b])[0] || 1);
            st.rooms[c.peer] = target; broadcast({ t: 'bo', assign: st.rooms });
          }
          bump();
        }
        else if (d.t === 'reqres') {
          if (st.isHost && (d.kind === 'mic' || d.kind === 'cam')) {
            st.reqs[c.peer] = { kind: d.kind, state: d.ok ? 'accepted' : 'declined', ts: Date.now() };
            bump(); setTimeout(() => { if (st.reqs[c.peer] && st.reqs[c.peer].state !== 'pending') { delete st.reqs[c.peer]; bump(); } }, 8000);
          }
        }
        else if (d.t === 'hand') { if (d.on) st.hands[c.peer] = d.ts || Date.now(); else delete st.hands[c.peer]; bump(); }
        else if (d.t === 'poll') { if (c.peer === st.hostPeer && d.poll && !st.polls.some((p) => p.id === d.poll.id)) { st.polls.push({ ...d.poll, votes: d.poll.votes || {} }); bump(); } }
        else if (d.t === 'vote') { const p = st.polls.find((x) => x.id === d.pid); if (p && p.open && Number.isInteger(d.i) && d.i >= 0 && d.i < p.opts.length) { p.votes[c.peer] = d.i; bump(); } }
        else if (d.t === 'pollclose') { const p = st.polls.find((x) => x.id === d.pid); if (p && c.peer === st.hostPeer) { p.open = false; bump(); } }
        else if (d.t === 'sync') {
          // Someone who joined after the conversation started gets the recent messages, not an empty panel.
          if (c.peer === st.hostPeer && Array.isArray(d.log) && d.log.length) {
            const clean = d.log.filter((x) => x && typeof x.text === 'string' && x.id).slice(-30)
              .map((x) => ({ id: String(x.id).slice(0, 20), from: String(x.from || 'Guest').slice(0, 40), text: Array.from(String(x.text)).slice(0, 2000).join(''), reply: x.reply }));
            st.log = [...clean, ...(st.log || [])].slice(-40);
            setMessages((m) => { const have = new Set(m.map((x) => x.id).filter(Boolean)); const add = clean.filter((x) => !have.has(x.id)).map((x) => ({ id: x.id, from: x.from, text: x.text, reply: x.reply })); return add.length ? [...add, ...m] : m; });
          }
          (d.polls || []).forEach((q) => {
            // The sender's own vote arrives keyed to the sender, never to a literal "me": a key that means
            // "me" on the sender's screen would show up as this person's own pick here.
            const vs = {};
            Object.entries(q.votes || {}).forEach(([k, v]) => { vs[k === 'me' || k === 'self' ? c.peer : k] = v; });
            const p = st.polls.find((x) => x.id === q.id);
            if (!p) st.polls.push({ ...q, votes: vs });
            else { p.votes = { ...vs, ...p.votes }; p.open = p.open && q.open; }
          });
          if (c.peer === st.hostPeer && d.rooms) st.rooms = d.rooms;
          if (c.peer === st.hostPeer && d.mode) st.mode = d.mode;
          if (c.peer === st.hostPeer && typeof d.wbAllow === 'boolean') st.wbAllow = d.wbAllow;
          if (c.peer === st.hostPeer && typeof d.wbPage === 'number') st.wbPage = Math.max(0, Math.min(20, d.wbPage | 0));
          if (c.peer === st.hostPeer && Array.isArray(d.wb) && !st.wb.length) { st.wb = d.wb.slice(0, 800).map((x) => ({ ...x, by: x.by === 'me' ? c.peer : x.by })); st.wbPts = st.wb.reduce((n, x) => n + (x.pts ? x.pts.length : 0), 0); if (typeof d.wbPage === 'number') st.wbPage = Math.max(0, Math.min(20, d.wbPage | 0)); st.wbVer = (st.wbVer || 0) + 1; }
          if (c.peer === st.hostPeer && Array.isArray(d.cohosts)) st.cohosts = new Set(d.cohosts.map(String));
          if (c.peer === st.hostPeer && d.hs) { st.hs = cleanHs(d.hs); if (st.hs.selfUnmute) st.lockMic = false; }
          bump();
        }
        else if (d.t === 'bo') { if (c.peer === st.hostPeer) { st.rooms = d.assign || {}; bump(); } }
        else if (d.t === 'state') patch(c.peer, { mic: d.mic, cam: d.cam });
        else if (d.t === 'share') patch(c.peer, { sharing: d.on });
        else if (d.t === 'file') {
          if (!st.hs.chat && c.peer !== st.hostPeer && !st.cohosts.has(c.peer)) return;
          if (d.data && d.data.byteLength <= MAX_FILE + 1024) {
            const url = URL.createObjectURL(new Blob([d.data], { type: d.type || 'application/octet-stream' }));
            setMessages((m) => [...m, { from: patchName(c.peer, d.from), file: { name: String(d.name).slice(0, 120), size: d.size, url, img: /^image\/(png|jpe?g|gif|webp)$/.test(d.type || '') } }]);
          }
        }
        else if (d.t === 'chat') {
          if (!st.hs.chat && c.peer !== st.hostPeer && !st.cohosts.has(c.peer)) return;
          const text = Array.from(String(d.text)).slice(0, 2000).join('');
          const reply = d.reply && { from: Array.from(String(d.reply.from)).slice(0, 40).join(''), text: Array.from(String(d.reply.text)).slice(0, 80).join('') };
          const id = typeof d.id === 'string' ? d.id.slice(0, 20) : '';
          st.log = [...(st.log || []), { id, from: d.name, text, reply }].slice(-40);
          setMessages((m) => (id && m.some((x) => x.id === id) ? m : [...m, { id, from: d.name, text, reply }]));
        }
        else if (d.t === 'host') { if (c.peer === st.hostPeer && d.id) { st.hostPeer = d.id; bump(); } }
        else if (d.t === 'handover') {
          if (c.peer === st.hostPeer && !st.isHost) {
            st.isHost = true; st.hostPeer = st.peer.id; st.tokenHash = d.tokenHash || ''; st.rooms = d.rooms || {}; st.mode = d.mode || 'open'; if (d.hs) st.hs = cleanHs(d.hs); st.cohosts = new Set((d.cohosts || []).filter((x) => x !== st.peer.id));
            delete st.rooms[st.peer.id]; startDesk(); broadcast({ t: 'host', id: st.peer.id }); bump();
          }
        }
        else if (d.t === 'reclaim') {
          if (st.isHost && st.tokenHash && typeof d.token === 'string') {
            sha(d.token).then((h) => {
              if (h !== st.tokenHash || !st.isHost) return;
              const to = c.peer;
              c.send({ t: 'grant', tokenHash: st.tokenHash, rooms: st.rooms, mode: st.mode, hs: st.hs, cohosts: [...st.cohosts] });
              broadcast({ t: 'host', id: to });
              st.isHost = false; st.hostPeer = to; st.tokenHash = '';
              if (st.desk) { try { st.desk.destroy(); } catch {} st.desk = null; }
              bump();
            });
          }
        }
        else if (d.t === 'grant') {
          if (c.peer === st.hostPeer && st.claiming === 'sent' && !st.isHost) {
            st.claiming = ''; st.isHost = true; st.hostPeer = st.peer.id; st.tokenHash = d.tokenHash || ''; st.rooms = d.rooms || {}; st.mode = d.mode || 'open'; if (d.hs) st.hs = cleanHs(d.hs); st.cohosts = new Set(d.cohosts || []);
            startDesk(); broadcast({ t: 'host', id: st.peer.id }); bump();
          }
        }
        else if (d.t === 'wbs') {
          const ok = st.wbAllow || c.peer === st.hostPeer || st.cohosts.has(c.peer);
          if (ok && typeof d.id === 'string' && Array.isArray(d.pts) && d.pts.length <= 300 && st.wbPts < 80000) {
            let sk = st.wb.find((x) => x.id === d.id);
            if (!sk) { sk = { id: d.id.slice(0, 40), c: /^#[0-9a-f]{6}$/i.test(d.c) ? d.c : '#000000', w: Math.min(100, Math.max(1, +d.w || 3)), er: !!d.er, by: c.peer, pts: [] }; st.wb.push(sk); }
            d.pts.forEach((q) => { if (Array.isArray(q) && isFinite(q[0]) && isFinite(q[1])) { sk.pts.push([+q[0], +q[1]]); st.wbPts++; } });
            st.wbVer = (st.wbVer || 0) + 1; bump();
            if (st.onBoard) st.onBoard(c.peer);
          }
        }
        else if (d.t === 'wbopen') { if (c.peer === st.hostPeer || st.cohosts.has(c.peer)) { st.wbOpenPing = (st.wbOpenPing || 0) + 1; bump(); } }
        else if (d.t === 'wbclear') { if (c.peer === st.hostPeer || st.cohosts.has(c.peer)) { st.wb = []; st.wbPts = 0; bump(); } }
        else if (d.t === 'wbundo') { const i = st.wb.findIndex((x) => x.id === d.id && x.by === c.peer); if (i >= 0) { st.wbPts -= st.wb[i].pts.length; st.wb.splice(i, 1); bump(); } }
        else if (d.t === 'wballow') { if (c.peer === st.hostPeer) { st.wbAllow = !!d.on; bump(); } }
        else if (d.t === 'wbi') {
          // Shapes, text and images arrive whole rather than as points. Everything is clamped to the board
          // and to sane limits, because it comes off the wire from another browser.
          const ok = st.wbAllow || c.peer === st.hostPeer || st.cohosts.has(c.peer);
          const it = d.item;
          if (ok && it && typeof it.id === 'string' && st.wb.length < 600) {
            const num = (v, lo, hi) => Math.min(hi, Math.max(lo, +v || 0));
            const kind = it.k === 'shape' || it.k === 'text' || it.k === 'image' ? it.k : null;
            if (kind && !st.wb.some((x) => x.id === it.id)) {
              const base = { id: it.id.slice(0, 40), k: kind, by: c.peer, pg: num(it.pg, 0, 20) | 0, c: /^#[0-9a-f]{6}$/i.test(it.c) ? it.c : '#111111' };
              let item = null;
              if (kind === 'shape') item = { ...base, shape: typeof it.shape === 'string' && /^[a-zA-Z]{2,20}$/.test(it.shape) ? it.shape : 'rect', w: num(it.w, 1, 40), x1: num(it.x1, 0, 1), y1: num(it.y1, 0, 1), x2: num(it.x2, 0, 1), y2: num(it.y2, 0, 1) };
              if (kind === 'text') item = { ...base, x: num(it.x, 0, 1), y: num(it.y, 0, 1), size: num(it.size, 10, 96), text: String(it.text || '').slice(0, 500) };
              if (kind === 'image' && typeof it.src === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(it.src) && it.src.length < 700000) item = { ...base, src: it.src, x: num(it.x, 0, 1), y: num(it.y, 0, 1), w: num(it.w, 0.02, 1), h: num(it.h, 0.02, 1) };
              if (item) { st.wb.push(item); st.wbVer = (st.wbVer || 0) + 1; bump(); if (st.onBoard) st.onBoard(c.peer); }
            }
          }
        }
        else if (d.t === 'wbdel') { const i = st.wb.findIndex((x) => x.id === d.id && x.by === c.peer); if (i >= 0) { st.wb.splice(i, 1); st.wbVer = (st.wbVer || 0) + 1; bump(); } }
        else if (d.t === 'wbpg') { const ok = st.wbAllow || c.peer === st.hostPeer || st.cohosts.has(c.peer); if (ok) { st.wbPage = Math.max(0, Math.min(20, +d.pg || 0)); bump(); } }
        else if (d.t === 'wbl') { if (d.on) { st.wbLasers = { ...st.wbLasers, [c.peer]: { x: Math.min(1, Math.max(0, +d.x || 0)), y: Math.min(1, Math.max(0, +d.y || 0)), t: Date.now() } }; if (!st.wbLaserTick) st.wbLaserTick = setInterval(() => { const now = Date.now(); const live = Object.entries(st.wbLasers).filter(([, v]) => now - v.t < 900); if (live.length !== Object.keys(st.wbLasers).length) { st.wbLasers = Object.fromEntries(live); bump(); } }, 400); } else { const { [c.peer]: _gone, ...rest } = st.wbLasers; st.wbLasers = rest; bump(); } }
        else if (d.t === 'wait') { if (c.peer === hostId || c.peer === st.hostPeer) { st.isWaiting = true; bump(); } }
        else if (d.t === 'locked') finish('This meeting is locked by the host.');
        else if (d.t === 'denied') finish('The host did not let you in.');
        else if (d.t === 'admit') {
          if (st.isWaiting && c.peer === st.hostPeer) {
            st.isWaiting = false;
            const oc = st.conns[st.hostPeer], ocall = st.calls[st.hostPeer];
            delete st.conns[st.hostPeer]; delete st.calls[st.hostPeer]; delete st.seen[st.hostPeer];
            try { oc.removeAllListeners('close'); oc.removeAllListeners('error'); oc.close(); } catch {}
            try { ocall && ocall.removeAllListeners('close'); ocall && ocall.close(); } catch {}
            // Straight out of the waiting room: give the rebuild a fresh budget and start it on the next
            // tick, so the name and the data channel come up as soon as the host admits.
            st.linkTries = 0; st.linkSince = Date.now(); st.hostUp = false; st.lastHostTry = 0; st.connAt = 0; setLink('connecting');
            setTimeout(() => callPeer(st.hostPeer), 200); bump();
          } else if (st.isHost && st.hs.cohosts && st.hs.caps.admit && st.cohosts.has(c.peer) && st.admitFn) st.admitFn(d.id, d.ok);
        }
        else if (d.t === 'mode') { if (c.peer === st.hostPeer && ['open', 'wait', 'locked'].includes(d.mode)) { st.mode = d.mode; bump(); } }
        else if (d.t === 'hs') { if (c.peer === st.hostPeer && d.hs) { st.hs = cleanHs(d.hs); if (st.hs.selfUnmute) st.lockMic = false; bump(); } }
        else if (d.t === 'sharereq') {
          const priv = st.isHost || (st.hs.cohosts && st.hs.caps.share && st.cohosts.has(st.peer.id));
          if (priv && st.hs.shareApproval && st.hs.present === 'all') { st.shareReqs[c.peer] = (st.names && st.names[c.peer]) || 'Someone'; bump(); }
        }
        else if (d.t === 'sharegrant') { if (st.shareAsked && (c.peer === st.hostPeer || (st.hs.cohosts && st.hs.caps.share && st.cohosts.has(c.peer)))) { st.shareAsked = false; st.shareOk = true; bump(); } }
        else if (d.t === 'sharedeny') { if (st.shareAsked) { st.shareAsked = false; st.shareDenied = Date.now(); bump(); } }
        else if (d.t === 'cohosts') { if (c.peer === st.hostPeer && Array.isArray(d.ids)) { st.cohosts = new Set(d.ids.slice(0, 12).map(String)); bump(); } }
        else if (d.t === 'peers') { if (d.host && c.peer === hostId) st.hostPeer = d.host; d.ids.forEach((id) => { if (id !== st.peer.id && !st.conns[id]) callPeer(id); }); }
        else if (d.t === 'full') finish('This meeting is full (maximum 12 people).');
        else if ((c.peer === st.hostPeer || (st.hs.cohosts && st.cohosts.has(c.peer))) && !st.isHost) {
          if (d.t === 'end' && c.peer === st.hostPeer) finish('The host ended the meeting.');
          if (d.t === 'cmd') {
            // A co-host only gets what the host switched on. The host can do everything.
            const okCmd = c.peer === st.hostPeer || (d.a === 'mute' && st.hs.caps.mute) || (d.a === 'camoff' && st.hs.caps.camoff) || (d.a === 'remove' && st.hs.caps.remove);
            if (!okCmd) return;
            if (d.a === 'mute') { if (!st.hs.selfUnmute) st.lockMic = true; if (st.mic) st.toggleDev('audio'); broadcast({ t: 'state', mic: false, cam: st.cam }); }
            if (d.a === 'camoff') { if (st.cam) st.toggleDev('video'); broadcast({ t: 'state', mic: st.mic, cam: false }); }
            if (d.a === 'askmic' || d.a === 'askcam') setAsk({ kind: d.a === 'askmic' ? 'mic' : 'cam' });
            if (d.a === 'lowerhand') { st.hand = false; delete st.hands.me; broadcast({ t: 'hand', on: false }); bump(); }
            if (d.a === 'remove') { st.left = true; finish('You were removed from the meeting by the host.'); }
          }
        }
      });
      c.on('close', () => { if (st.conns[c.peer] === c) dropPeer(c.peer); });
      c.on('error', () => { if (st.conns[c.peer] === c) dropPeer(c.peer); });
      const pc = () => c.peerConnection;
      const iv = setInterval(() => { const x = pc(); if (x && (x.iceConnectionState === 'failed' || x.iceConnectionState === 'closed')) { st.failT = st.failT || {}; const k = c.peer; if (x.iceConnectionState === 'closed' || (st.failT[k] && Date.now() - st.failT[k] > 10000)) { clearInterval(iv); dropPeer(c.peer); } else if (!st.failT[k]) st.failT[k] = Date.now(); } else if (st.failT) delete st.failT[c.peer]; if (st.conns[c.peer] !== c) clearInterval(iv); }, 2000);
    };

    const callPeer = (id) => {
      const old = st.conns[id];
      const prev = st.calls[id];
      const ppc = prev && prev.peerConnection;
      const state = ppc && ppc.connectionState;
      const age = Date.now() - ((st.dialAt && st.dialAt[id]) || 0);
      // A live pair is left alone. A dial that is still negotiating gets a few seconds to finish; anything
      // else is torn down first, because stacking a second connection on top of a dead one leaves the old
      // close handler free to remove the new entry mid-call.
      if (old && old.open && (state === 'connected' || (state === 'connecting' && age < 8000))) return;
      if (prev) { try { prev.close(); } catch {} delete st.calls[id]; }
      if (old) { try { old.close(); } catch {} delete st.conns[id]; }
      st.dialAt = st.dialAt || {}; st.dialAt[id] = Date.now();
      st.connAt = Date.now();
      setupConn(st.peer.connect(id));
      const call = st.peer.call(id, st.mk(st.screen), { metadata: { name } });
      call.on('close', () => { if (st.calls[id] === call) dropPeer(id); });
      st.calls[id] = call;
      call.on('stream', (s) => { patch(id, { stream: s }); setTimeout(applyQuality, 800); });
    };
    // Rebuild the link to the host on demand (the room's "Try again" button).
    st.callHost = () => { if (st.peer && st.peer.open && !st.peer.destroyed) { try { callPeer(st.hostPeer); } catch {} } };

    // A worker timer keeps a steady beat while the page is in the background, where browsers throttle page
    // timers to about once a minute: that is what keeps a phone-hosted room from looking abandoned. The same
    // beat notices a long gap (the tab was frozen) and forgives the silence when it comes back.
    try {
      st.hbWorker = new Worker(URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},4000)'], { type: 'text/javascript' })));
      st.hbWorker.onmessage = () => {
        if (st.left) return;
        const now = Date.now(); const gap = st.hbAt ? now - st.hbAt : 0; st.hbAt = now;
        if (gap > 12000) st.grace && st.grace();
        if (document.visibilityState === 'hidden') {
          st.announce && st.announce();
          if (!st.isHost && !st.isWaiting && st.hostPeer && !st.conns[st.hostPeer] && st.peer && st.peer.open && !st.peer.destroyed) { try { callPeer(st.hostPeer); } catch {} }
        }
      };
    } catch {}
    st.watch = setInterval(() => {
      broadcast({ t: 'hb', name, mic: st.mic, cam: st.cam, away: document.visibilityState !== 'visible', dev: st.dev, inst: st.inst, ids: st.isHost ? Object.keys(st.conns) : undefined });
      const now = Date.now();
      // A big gap between ticks means this page was suspended: everyone looks silent only because we were asleep.
      const slept = st.lastTick && now - st.lastTick > 10000; st.lastTick = now;
      if (slept) st.grace();
      else if (!st.isWaiting && document.visibilityState === 'visible') Object.keys(st.conns).forEach((id) => {
        // A backgrounded phone throttles its timers to about once a minute, so silence is not absence. The
        // host is never dropped by this sweep at all; silence only marks it as away and the room stays up.
        const quiet = st.seen[id] ? now - st.seen[id] : 0;
        // Someone who left the tab open and went quiet for 15s (about four missed beats) has gone: clear the
        // tile and the People row promptly. Someone who told us they are away (app switched, phone locked) is
        // kept for five minutes, because a throttled background tab is quiet by design, not absent.
        const away = !!(st.away && st.away[id]);
        // A backgrounded host sends one beat a minute because the browser throttles it, so a whole minute of
        // silence is the point where "away" stops being an explanation and the room should say reconnecting.
        // Its tile is still kept for the full grace either way; nothing is removed and the call never ends.
        const limit = id === st.hostPeer && !st.isHost ? (away ? 60000 : 15000) : (away ? 300000 : 15000);
        if (!st.seen[id] || quiet <= limit) return;
        if (id === st.hostPeer && !st.isHost) { markHostGone(); return; }
        dropPeer(id);
      });
      // Media health, not just signalling. A connection can stay open while its call never delivered a
      // stream, or dies without closing: the person then sits on a frozen tile that never goes away. Redial
      // once the call has had its chance, and let go if it stays dead past the grace, so a weak link cannot
      // leave a ghost behind.
      if (!st.isWaiting && document.visibilityState === 'visible') {
        st.bad = st.bad || {}; st.lastRedial = st.lastRedial || {};
        Object.keys(st.conns).forEach((id) => {
          if (id === st.hostPeer) return;
          const call = st.calls[id];
          const pc = call && call.peerConnection;
          if (pc && pc.connectionState === 'connected') { delete st.bad[id]; return; }
          if (!st.bad[id]) st.bad[id] = now;
          const dead = now - st.bad[id];
          if (dead > 25000) { delete st.bad[id]; dropPeer(id); return; }
          if (dead > 6000 && now - st.lastRedial[id] > 5000) {
            st.lastRedial[id] = now;
            if (st.tried) delete st.tried[id];
            try { callPeer(id); } catch {}
          }
        });
      }
      // Guest: if the link to the host never opened (or dropped), retry it, then say so plainly instead of
      // leaving the person in an empty room. A lost offer is retried; a link that stays closed is reported.
      if (!st.isHost && !st.left && !st.isWaiting && !st.hostUp) {
        const conn = st.conns[st.hostPeer];
        // A conn object exists from the moment we dial, long before it opens, so only an open one counts.
        const connOpen = !!(conn && conn.open);
        // A connected media call to the host means the person is in the meeting: the host sees and hears
        // them. So that alone counts as reachable, and the data link is rebuilt beside it instead of the
        // person being told the meeting is unreachable while their camera is already on the host's screen.
        const call = st.calls[st.hostPeer];
        const pc = call && call.peerConnection;
        const callUp = !!(pc && pc.connectionState === 'connected');
        const waited = now - (st.linkSince || st.startedAt || now);
        // Retry forever, gently: every 2.5s while the room is open, whether the host is backgrounded, the
        // signalling server dropped us, or the host's peer is still coming back up. Nothing here ends the call.
        if (st.peer && st.peer.open && !st.peer.destroyed && now - (st.lastHostTry || 0) > 2500) {
          st.lastHostTry = now; st.linkTries = (st.linkTries || 0) + 1; st.linkSince = now; st.connAt = now;
          try { if (callUp) setupConn(st.peer.connect(st.hostPeer)); else callPeer(st.hostPeer); } catch {}
        } else if (!callUp && !connOpen && waited > 8000) {
          setLink((l) => (l === 'waiting' || l === 'reconnecting' ? l : (st.hostGoneAt ? 'reconnecting' : 'waiting')));
        }
        // A media connection can stay "connected" for a while after the other side's page is gone, so the ICE
        // state alone is not proof the host is there. Recent data from the host is, and a host that told us it
        // is away (app switched, phone locked) is given the long window it asked for. Otherwise the room keeps
        // saying the host is reconnecting instead of pretending everything is fine.
        const quietLimit = (st.away && st.away[st.hostPeer]) ? 300000 : 15000;
        const heard = st.seen[st.hostPeer] ? now - st.seen[st.hostPeer] : Infinity;
        // Being connected is not the same as being there: a data channel and a media connection can both stay
        // "open" for minutes after the other page is gone. Only recent data proves the host is present.
        const hostLive = (connOpen || callUp) && heard <= quietLimit;
        if (hostLive) { st.hostGoneAt = 0; setLink((l) => (l === 'live' ? l : 'live')); }
      }
      // Anyone with no live data link and no live call is no longer in the meeting. Sweeping here means a tile
      // and a People row cannot outlive the connection that created them, including after an abrupt drop where
      // the other side never got to send a goodbye.
      setRemotes((r) => {
        const keep = {}; let changed = false;
        for (const [id, v] of Object.entries(r)) {
          const c = st.conns[id]; const call = st.calls[id];
          const pc = call && call.peerConnection;
          const live = !!(c && c.open) || !!(call && (call.open || (pc && ['new', 'connecting', 'connected'].includes(pc.connectionState))));
          const hostGrace = !st.isHost && id === st.hostPeer && st.hostGoneAt && Date.now() - st.hostGoneAt < HOST_GRACE;
          if (live || hostGrace) keep[id] = v; else changed = true;
        }
        return changed ? keep : r;
      });
    }, 4000);
    // Network watch: every 2s read RTT and packet loss per link; step video quality down fast, back up slowly. Audio is untouched.
    st.ql = {}; st.good = {}; st.bad = {}; st.ice = {};
    st.netw = setInterval(async () => {
      let changed = false; const q = {};
      for (const [pid, call] of Object.entries(st.calls)) {
        const pc = call.peerConnection; if (!pc || pc.connectionState === 'closed') continue;
        try {
          const rep = await pc.getStats(); let loss = 0, rtt = 0;
          rep.forEach((r) => {
            if (r.type === 'remote-inbound-rtp' && r.kind === 'video') { loss = Math.max(loss, r.fractionLost || 0); if (r.roundTripTime) rtt = Math.max(rtt, r.roundTripTime * 1000); }
            if (r.type === 'candidate-pair' && r.nominated && r.currentRoundTripTime) rtt = Math.max(rtt, r.currentRoundTripTime * 1000);
          });
          const lv = st.ql[pid] || 0;
          const bad = loss > 0.05 || rtt > 400;
          if (bad) { st.good[pid] = 0; if (lv < 4) { st.ql[pid] = lv + 1; changed = true; } }
          else if (loss < 0.02 && rtt < 250) { st.good[pid] = (st.good[pid] || 0) + 1; if (lv > 0 && st.good[pid] >= 5) { st.ql[pid] = lv - 1; st.good[pid] = 0; changed = true; } }
          q[pid] = (st.ql[pid] || 0) >= 3 || pc.iceConnectionState === 'disconnected' ? 'weak' : (st.ql[pid] || 0) >= 1 ? 'fair' : 'good';
          // ICE restart: give a broken link a chance to recover before the peer is dropped. A link that has
          // already failed one restart is pushed onto the relay only, which is what gets two networks that
          // cannot reach each other directly (two carriers, a locked-down office) talking at all.
          if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') {
            if (!st.ice[pid] || Date.now() - st.ice[pid] > 8000) {
              st.ice[pid] = Date.now();
              st.iceTries = st.iceTries || {}; st.iceTries[pid] = (st.iceTries[pid] || 0) + 1;
              try {
                if (st.iceTries[pid] >= 2 && st.iceSrv && st.iceSrv.length) {
                  const cfg = pc.getConfiguration(); cfg.iceTransportPolicy = 'relay'; pc.setConfiguration(cfg);
                }
                pc.restartIce && pc.restartIce();
              } catch {}
            }
          } else if (st.iceTries && st.iceTries[pid]) {
            // The link recovered. Put the candidate policy back to all: a relay-only link that stays relay-only
            // for the rest of the call keeps every later renegotiation on somebody else's data for nothing.
            delete st.iceTries[pid];
            try { const cfg = pc.getConfiguration(); if (cfg.iceTransportPolicy === 'relay') { cfg.iceTransportPolicy = 'all'; pc.setConfiguration(cfg); } } catch {}
          }
        } catch {}
      }
      setNetQ((o) => (JSON.stringify(o) === JSON.stringify(q) ? o : q));
      if (changed) applyQuality();
    }, 2000);
    const bye = () => { try { broadcast({ t: 'bye' }); } catch {} };
    st.bye = bye;
    // 'bye' is only sent on an explicit leave (effect cleanup). It is never sent on pagehide/hidden: phones fire those
    // when the app is just backgrounded, which used to remove the person from the call.
    // Coming back from the background: forgive the silence, reconnect signalling, restart weak links, resume media.
    st.grace = () => { const n = Date.now(); Object.keys(st.seen).forEach((k) => { st.seen[k] = n; }); st.failT = {}; st.lastTick = n; };
    st.resume = () => {
      if (st.left) return;
      st.lastBack = Date.now();
      st.grace();
      try { if (st.peer && st.peer.disconnected && !st.peer.destroyed) st.peer.reconnect(); } catch {}
      Object.values(st.calls).forEach((call) => { try { const pc = call.peerConnection; if (pc && (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed')) pc.restartIce && pc.restartIce(); } catch {} });
      document.querySelectorAll('video,audio').forEach((v) => { if (v.srcObject && v.paused) v.play().catch(() => {}); });
      if (!st.isHost && st.hostPeer && !st.conns[st.hostPeer] && st.peer && st.peer.open) { try { callPeer(st.hostPeer); } catch {} }
    };
    const onVis = () => { st.announce(); if (document.visibilityState === 'visible') st.resume(); };
    const onBack = () => st.resume();
    document.addEventListener('visibilitychange', onVis);
    st.announce = () => { try { broadcast({ t: 'hb', name, mic: st.mic, cam: st.cam, away: document.visibilityState !== 'visible', dev: st.dev, inst: st.inst, ids: st.isHost ? Object.keys(st.conns) : undefined }); } catch {} }; window.addEventListener('pageshow', onBack); window.addEventListener('online', onBack); window.addEventListener('focus', onBack);
    st.unbye = () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('pageshow', onBack); window.removeEventListener('online', onBack); window.removeEventListener('focus', onBack); };
    // Join desk: after a host handover the new host also registers the public code id, so the code keeps working.
    st.deskTries = 0;
    const startDesk = () => {
      if (st.desk || st.peer.id === hostId) return;
      const desk = new Peer(hostId, st.iceSrv && st.iceSrv.length ? { config: { iceServers: st.iceSrv } } : {});
      st.desk = desk;
      desk.on('connection', (c) => {
        c.on('open', () => {
          const full = Object.keys(st.conns).length >= MAX_PEOPLE - 1;
          if (st.mode === 'locked') { c.send({ t: 'locked' }); setTimeout(() => c.close(), 700); return; }
          c.send(full ? { t: 'full' } : { t: 'peers', host: st.peer.id, ids: [st.peer.id, ...Object.keys(st.conns)] });
          setTimeout(() => c.close(), 700);
        });
      });
      desk.on('disconnected', () => { if (!st.left && st.desk === desk) { try { desk.reconnect(); } catch {} } });
      desk.on('error', (e) => {
        if (e.type === 'unavailable-id' && st.deskTries++ < 15 && st.desk === desk && st.isHost) {
          st.desk = null; try { desk.destroy(); } catch {} setTimeout(startDesk, 800);
        }
      });
    };
    const boot = (mode) => {
      // TURN when the deployment has a key: relay candidates are gathered from the very first connection,
      // which is what lets two networks that cannot reach each other directly still make the call.
      const cfg = st.iceSrv && st.iceSrv.length ? { config: { iceServers: st.iceSrv } } : {};
      const peer = mode === 'member' ? new Peer(cfg) : new Peer(hostId, cfg);
      st.peer = peer;
      const retrySignal = () => { if (st.left || st.peer !== peer || peer.destroyed) return; if (peer.disconnected) { try { peer.reconnect(); } catch {} setTimeout(retrySignal, 3000); } };
      peer.on('disconnected', () => { if (st.opened) setTimeout(retrySignal, 800); });
      peer.on('open', () => {
        st.opened = true; st.signalDown = false; st.idHeld = false;
        setMyId(peer.id); setStatus('live');
        if (mode === 'member') callPeer(hostId);
        else {
          st.isHost = true; st.hostPeer = peer.id;
          const tok = localStorage.getItem('meetly-host-' + code);
          if (tok) sha(tok).then((h) => { st.tokenHash = h; });
        }
        bump();
      });
      peer.on('connection', (c) => {
        if (st.isHost && !st.conns[c.peer] && Object.keys(st.conns).length >= MAX_PEOPLE - 1) {
          c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); });
          return;
        }
        if (st.isHost && st.mode !== 'open' && !st.conns[c.peer] && !st.admitted[c.peer]) {
          if (st.mode === 'locked') { c.on('open', () => { c.send({ t: 'locked' }); setTimeout(() => c.close(), 500); }); return; }
          const w = (st.waiting[c.peer] = { name: 'Guest', conn: c, ts: Date.now() });
          c.on('open', () => { c.send({ t: 'wait' }); bump(); });
          c.on('data', (d) => { if (d && d.t === 'hi' && d.name) { w.name = String(d.name).slice(0, 40); bump(); } });
          c.on('close', () => { if (st.waiting[c.peer] === w) { delete st.waiting[c.peer]; bump(); } });
          bump();
          return;
        }
        setupConn(c);
        if (st.isHost) c.on('open', () => {
          c.send({ t: 'peers', ids: Object.keys(st.conns).filter((x) => x !== c.peer) });
          // Everyone already here is told about the newcomer too, so the mesh does not depend on
          // one direction of dialling succeeding.
          Object.values(st.conns).forEach((oc) => { if (oc !== c && oc.open) { try { oc.send({ t: 'peers', ids: [c.peer] }); } catch {} } });
        });
      });
      peer.on('call', (call) => {
        if (st.isHost && st.mode !== 'open' && !st.conns[call.peer] && !st.admitted[call.peer]) {
          // The waiting room has not opened the data link yet (or it could not open). The media offer carries
          // the person's name, so the host sees who is waiting instead of a plain "Guest".
          const w = st.waiting[call.peer];
          if (w && call.metadata && call.metadata.name) { w.name = String(call.metadata.name).slice(0, 40); bump(); }
          return;
        }
        if (st.isHost && !st.conns[call.peer] && Object.keys(st.conns).length >= MAX_PEOPLE - 1) return;
        call.answer(st.mk(st.screen));
        st.calls[call.peer] = call;
        if (call.metadata && call.metadata.name) patch(call.peer, { name: call.metadata.name });
        call.on('close', () => dropPeer(call.peer));
        call.on('stream', (s) => { patch(call.peer, { stream: s }); setTimeout(applyQuality, 800); });
      });
      peer.on('error', (e) => {
        if (e.type === 'unavailable-id' && mode === 'claim') {
          // Either our own stale registration after a suspend, or an interim host still holding the code.
          // Try to take the id back first, because after a suspend the stale entry clears within seconds;
          // only after that does it make sense to join as a member and ask the live host to hand host back.
          st.idTries = (st.idTries || 0) + 1;
          try { peer.destroy(); } catch {}
          if (st.idTries <= 4) {
            setTimeout(() => { if (!st.left && !st.isHost) boot('claim'); }, Math.min(6000, 700 * st.idTries));
          } else {
            st.idTries = 0; st.claiming = 'want'; st.isHost = false; st.hostPeer = hostId;
            boot('member');
          }
        } else if (e.type === 'unavailable-id') {
          // Almost always our own stale registration on the signalling server after a suspend, not another
          // person. The room's identity is never given up over this: retry the same id with a backoff that
          // settles at 12 seconds and keep the room mounted. Guests stay where they are and redial.
          st.idTries = (st.idTries || 0) + 1; st.idHeld = st.idTries > 3; bump();
          setTimeout(() => {
            if (st.left) return;
            try { peer.destroy(); } catch {}
            boot(mode);
          }, Math.min(12000, 1200 * st.idTries));
        }
        // The host's peer is not registered on the signalling server this second: a backgrounded host, a
        // reconnect in progress, a dropped socket. That is not the meeting ending, and telling a guest so
        // was wrong. Keep the room open and keep trying; only an explicit end from the host ends it.
        else if (e.type === 'peer-unavailable') {
          if (st.isHost) return;
          if (st.claiming === 'want') {
            // We hold this room's host token and nobody is answering the code id, so whatever is holding it is
            // our own dead registration. Take the room's identity back instead of waiting for a host that is us.
            st.claiming = ''; st.takeTries = (st.takeTries || 0) + 1;
            setTimeout(() => { if (!st.left && !st.isHost) { try { st.peer.destroy(); } catch {} boot('claim'); } }, Math.min(15000, 900 * st.takeTries));
            return;
          }
          st.hostUp = false;
          setLink((l) => (l === 'waiting' ? l : (st.hostGoneAt ? 'reconnecting' : 'waiting')));
        }
        // A bad signal moment is not the meeting ending. Rebuild the signalling connection with a backoff and
        // keep the room mounted; the people already connected keep talking to each other meanwhile.
        else if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') {
          st.signalTries = (st.signalTries || 0) + 1; st.signalDown = true; bump();
          if (!st.isHost && !st.left) setLink((l) => (l === 'reconnecting' ? l : 'reconnecting'));
          setTimeout(() => {
            if (st.left || st.peer !== peer || peer.destroyed) return;
            if (peer.disconnected) { try { peer.reconnect(); } catch {} }
            else if (!peer.open) { try { peer.destroy(); } catch {} boot(mode); }
          }, Math.min(15000, 1500 * (st.signalTries || 1)));
        }
      });
    };
    // Credentials first (capped at 1.5s, null when no key is configured), then the peer, so the first
    // connection already has the relay instead of only the ones built after a retry.
    (async () => {
      st.iceSrv = await loadIceServers();
      if (st.left) return;
      boot(st.isHost ? 'host' : claim ? 'claim' : 'member');
    })();

    return () => { if (!st.handover) { try { st.bye && st.bye(); } catch {} } st.unbye && st.unbye(); if (st.screen) { try { st.screen.stop(); } catch {} st.screen = null; } clearInterval(st.watch); clearInterval(st.netw); if (st.hbWorker) { try { st.hbWorker.terminate(); } catch {} st.hbWorker = null; } st.left = true; if (isApp()) callServiceStop(); try { st.peer.destroy(); } catch {} if (st.desk) { try { st.desk.destroy(); } catch {} st.desk = null; } st.conns = {}; st.calls = {}; };
  }, [name, code, isHostProp, claim, stream]);

  const bcast = (msg) => Object.values(S.current.conns).forEach((c) => c.open && c.send(msg));
  // The camera is fully released when off, so its in-use light goes out. The mic is soft-muted (silenced, not released) so toggling it stays silent.
  // Turning back on gets a fresh track from the device and swaps it into every call.
  const swapTrack = (kind, track) =>
    Object.values(S.current.calls).forEach((c) => {
      const snd = c.peerConnection && c.peerConnection.getSenders().find((x) => (x.track ? x.track.kind === kind : x.__k === kind));
      if (snd) { snd.__k = kind; if (!(kind === 'video' && S.current.screen)) snd.replaceTrack(track).catch(() => {}); }
    });
  const toggleDevice = async (kind) => {
    const st = S.current;
    const isMic = kind === 'audio';
    // The host muted this person and does not let participants unmute themselves: raise a hand instead.
    if (isMic && st.lockMic && !st.mic && !st.isHost) { if (!st.hand) toggleHand(); return; }
    if (st['b' + kind]) return; st['b' + kind] = true;
    const live = isMic ? st.mic : st.cam;
    try {
      if (live) {
        if (isMic) {
          // Soft mute: the mic stays held but sends silence. Fully releasing and re-acquiring it made
          // Android rebuild its audio route on every toggle, which played an audible blip.
          stream.getAudioTracks().forEach((t) => { t.enabled = false; });
          st.mic = false; setMic(false);
        } else {
          if (st.effStop) { st.effStop(); st.effStop = null; st.effTrack = null; setEffect('none'); }
          stream.getVideoTracks().forEach((t) => { t.stop(); stream.removeTrack(t); });
          swapTrack('video', blank('video'));
          st.cam = false; setCam(false);
        }
      } else if (isMic) {
        const cur = stream.getAudioTracks().find((t) => t.readyState === 'live' && t.label);
        if (cur) cur.enabled = true;
        else {
          // Drop the dead line first. Adding a fresh track beside a stopped one left two audio tracks in the
          // local stream, and every later swap picked whichever one came first.
          stream.getAudioTracks().forEach((x) => { if (x.readyState !== 'live') stream.removeTrack(x); });
          const t = await getTrack('audio'); stream.addTrack(t); swapTrack('audio', t);
        }
        st.mic = true; setMic(true);
      } else {
        // The camera picked while it was off is the one to open now.
        const t = await getTrack('video', st.facing || 'user', (picked && picked.video) || undefined);
        stream.addTrack(t);
        swapTrack('video', t);
        st.cam = true; setCam(true);
        setTimeout(applyQuality, 500); setLocalView(stream);
      }
      bcast({ t: 'state', mic: st.mic, cam: st.cam });
    } catch (e) { setDevErr(deviceMsg(kind, e)); setTimeout(() => setDevErr(''), 5000); }
    st['b' + kind] = false;
  };
  S.current.toggleDev = toggleDevice;
  // A phone with more than one camera can switch front/back while the call runs. The old track is
  // stopped and a fresh one takes its place in the local stream and in every sender, so the far
  // side simply sees the other camera and nobody drops or rejoins. Mirroring follows the lens.
  const flipCam = async () => {
    const st = S.current;
    if (st.bfacing || !st.cam || st.screen) return;
    st.bfacing = true;
    const next = (st.facing || 'user') === 'environment' ? 'user' : 'environment';
    try {
      const t = await getTrack('video', next);
      if (t) {
        st.facing = next; setFacing(next);
        stream.getVideoTracks().forEach((x) => { try { x.stop(); } catch {} stream.removeTrack(x); });
        stream.addTrack(t);
        swapTrack('video', t);
        setLocalView(stream);
        if (effect && effect !== 'none') chooseEffect(effect);
        setTimeout(applyQuality, 400);
      }
    } catch { setDevErr('This device could not switch to the other camera.'); setTimeout(() => setDevErr(''), 5000); }
    st.bfacing = false;
  };
  S.current.flipCam = flipCam;
  // Choosing another physical mic or camera mid-call. The new track replaces the old one in the local
  // stream and in every sender, so the far side sees the change and nobody drops or rejoins.
  const pickDevice = async (kind, id) => {
    const st = S.current;
    if (!id || st['bpick' + kind]) return;
    // A camera chosen while the camera is off is remembered, not opened. Opening it here put a live video
    // track into every call while the button, the tile and the state broadcast all still said camera off.
    if (kind === 'video' && !st.cam) { setPicked((p) => ({ ...p, video: id })); return; }
    st['bpick' + kind] = true;
    try {
      const t = await getTrack(kind, st.facing || 'user', id);
      if (t) {
        if (kind === 'video') {
          stream.getVideoTracks().forEach((x) => { try { x.stop(); } catch {} stream.removeTrack(x); });
          stream.addTrack(t); swapTrack('video', t); setLocalView(stream);
          if (effect && effect !== 'none') chooseEffect(effect);
          setTimeout(applyQuality, 400);
        } else {
          t.enabled = st.mic;
          stream.getAudioTracks().forEach((x) => { try { x.stop(); } catch {} stream.removeTrack(x); });
          stream.addTrack(t); swapTrack('audio', t);
        }
        setPicked((p) => ({ ...p, [kind]: id }));
        bcast({ t: 'state', mic: st.mic, cam: st.cam });
      }
    } catch (e) { setDevErr(deviceMsg(kind, e)); setTimeout(() => setDevErr(''), 5000); }
    st['bpick' + kind] = false;
  };
  S.current.pickDevice = pickDevice;
  // Device lists, and which one is live. Only pointer-first machines get the pickers: a phone has
  // one mic and its camera choice is the flip, not a list of camera ids.
  const [devs, setDevs] = useState({ mics: [], cams: [] });
  const [picked, setPicked] = useState({ audio: '', video: '' });
  useEffect(() => {
    let dead = false;
    const scan = async () => {
      try {
        const ds = await navigator.mediaDevices.enumerateDevices();
        if (dead) return;
        const name = (d, i, kind) => (d.label || '').trim() || (kind === 'audio' ? `Microphone ${i + 1}` : `Camera ${i + 1}`);
        setDevs({
          mics: ds.filter((d) => d.kind === 'audioinput').map((d, i) => ({ id: d.deviceId, label: name(d, i, 'audio') })),
          cams: ds.filter((d) => d.kind === 'videoinput').map((d, i) => ({ id: d.deviceId, label: name(d, i, 'video') })),
        });
      } catch { /* no device list available */ }
    };
    scan();
    try { navigator.mediaDevices.addEventListener('devicechange', scan); } catch {}
    return () => { dead = true; try { navigator.mediaDevices.removeEventListener('devicechange', scan); } catch {} };
  }, [cam, mic]);
  // Mark the device that is actually live, so the list shows the current one before anything is picked.
  useEffect(() => {
    const id = (t) => { try { return (t && t.getSettings && t.getSettings().deviceId) || ''; } catch { return ''; } };
    const a = id(stream.getAudioTracks()[0]); const v = id(stream.getVideoTracks()[0]);
    setPicked((p) => ({ audio: p.audio || a, video: p.video || v }));
  }, [cam, mic]);
  // Flip belongs to touch devices only, and only when a real back lens exists. A laptop with two
  // webcams reports two video inputs too, so the camera track's own capabilities decide.
  // A phone or tablet with a camera on always offers the switch. Guessing from facingMode capabilities or the
  // device count hid the control on devices that do have a second camera (and on browsers that report one
  // entry), which is exactly what happened on his phone and tablet. If the switch itself fails, the person is
  // told rather than left wondering whether the tap registered.
  useEffect(() => { setCanFlip(!!isTouch && !!cam); }, [cam, isTouch]);
  // Phone rotated: get a fresh camera frame in the new orientation (the tiles then follow the new real size).
  useEffect(() => {
    const phone = window.matchMedia('(pointer: coarse)').matches && Math.min(window.screen.width, window.screen.height) < 820;
    if (!phone) return;
    let t; const last = { p: window.innerHeight > window.innerWidth };
    const on = () => {
      clearTimeout(t);
      t = setTimeout(async () => {
        const p = window.innerHeight > window.innerWidth; if (p === last.p) return; last.p = p;
        const st = S.current; if (!st.cam || st.screen) return;
        try {
          const nt = await getTrack('video');
          stream.getVideoTracks().forEach((o) => { o.stop(); stream.removeTrack(o); });
          stream.addTrack(nt); swapTrack('video', nt); setLocalView(stream); setTimeout(applyQuality, 500);
        } catch {}
      }, 500);
    };
    window.addEventListener('resize', on); window.addEventListener('orientationchange', on);
    return () => { clearTimeout(t); window.removeEventListener('resize', on); window.removeEventListener('orientationchange', on); };
  }, [stream]);
  const react = (e) => { addFloat(e, 'You', 'me'); bcast({ t: 'react', e }); };
  const chooseEffect = async (kind) => {
    const st = S.current;
    setEffErr('');
    if (st.effStop) { st.effStop(); st.effStop = null; st.effTrack = null; }
    if (kind === 'none') {
      setEffect('none'); setEffFps(0);
      if (!st.screen) { swapVideo(stream.getVideoTracks()[0] || blank('video')); setLocalView(stream); }
      return;
    }
    if (!st.cam) { setEffErr('Turn your camera on first.'); return; }
    setEffect(kind); setEffErr('Loading effect...');
    try {
      const src = stream.getVideoTracks()[0];
      const e = await startEffect(src, kind, setEffFps);
      st.effStop = e.stop; st.effTrack = e.track;
      // The local preview keeps its audio tracks: dropping them silenced the speaker ring and the mic meter
      // on your own tile as soon as an effect was chosen.
      if (!st.screen) { swapVideo(e.track); setLocalView(new MediaStream([e.track, ...stream.getAudioTracks()])); }
      setEffErr('');
    } catch (err) { setEffect('none'); setEffErr('This browser cannot run the effect on this device.'); }
  };
  const toggleMic = () => toggleDevice('audio');
  const toggleCam = () => toggleDevice('video');
  const canChat = () => { const st = S.current; return st.hs.chat || st.isHost || st.cohosts.has(myId); };
  const sendMessage = (text, reply) => {
    if (!canChat()) return 'The host turned chat off for this meeting.';
    const st = S.current;
    const id = Math.random().toString(36).slice(2, 10);
    // Every message is logged with an id so it can be replayed to someone who joins later, and so a message
    // arriving twice is not shown twice.
    st.log = [...(st.log || []), { id, from: name, text, reply }].slice(-40);
    setMessages((m) => [...m, { id, from: 'You', text, reply }]);
    const open = Object.values(st.conns).filter((c) => c.open);
    if (!open.length) return 'Nobody else is in the meeting yet, so this message was not sent to anyone.';
    open.forEach((c) => { try { c.send({ t: 'chat', id, name, text, reply }); } catch {} });
    return '';
  };
  // Screen share: swap the outgoing video track on every call in the mesh
  const swapVideo = (track) =>
    Object.values(S.current.calls).forEach((c) => {
      const snd = c.peerConnection && c.peerConnection.getSenders().find((x) => x.track && x.track.kind === 'video');
      if (snd) snd.replaceTrack(track).catch(() => {});
    });
  const stopShare = () => {
    const st = S.current;
    if (!st.screen) return;
    const tr = st.screen; st.screen = null;
    tr.onended = null; tr.stop();
    if (st.screenAudio) { try { st.screenAudio.stop(); } catch {} st.screenAudio = null; swapTrack('audio', stream.getAudioTracks()[0] || blank('audio')); }
    if (st.nativeStop) { st.nativeStop(); st.nativeStop = null; }
    swapVideo(st.effTrack || stream.getVideoTracks()[0] || blank('video'));
    setLocalView(st.effTrack ? new MediaStream([st.effTrack]) : stream); setSharing(false);
    bcast({ t: 'share', on: false });
  };
  const startShare = async () => {
    const st = S.current;
    if (st.screen) return stopShare();
    const nativeShare = isApp();
    if (!nativeShare && !(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia)) return 'Screen sharing is not supported in this browser.';
    try {
      let tr;
      if (nativeShare) { const n = await startNativeShare(() => stopShare()); tr = n.track; st.nativeStop = n.stop; }
      else {
        // Firefox and Safari reject width/height/frameRate constraints on display capture
        // (OverconstrainedError), so ask plainly first and only add limits where accepted.
        let d;
        // Ask for the screen's sound too: presenting a video was silent for everyone because only the picture
        // was ever captured. Browsers that cannot share audio simply return the video track.
        try { d = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 30 } }, audio: true }); }
        catch (e) { if (e && e.name === 'OverconstrainedError') d = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }); else throw e; }
        tr = d && d.getVideoTracks()[0];
        if (!tr) { d && d.getTracks().forEach((t) => t.stop()); return 'The browser did not provide a screen video track.'; }
      }
      try { tr.contentHint = 'detail'; } catch {}
      st.screen = tr;
      // The display's own audio replaces the microphone while presenting, and comes back afterwards.
      const dispAudio = d && d.getAudioTracks ? d.getAudioTracks()[0] : null;
      if (dispAudio) { st.screenAudio = dispAudio; swapTrack('audio', dispAudio); }
      
      swapVideo(tr);
      setLocalView(new MediaStream([tr])); setSharing(true);
      bcast({ t: 'share', on: true });
      tr.onended = () => stopShare();
    } catch (e) {
      // NotAllowedError = the picker was cancelled or the browser blocked capture; stay quiet
      // on a plain cancel, explain anything else.
      if (!e || e.name === 'NotAllowedError' || e.name === 'AbortError') return;
      if (e.name === 'NotFoundError') return 'No screen or window was available to share.';
      if (e.name === 'NotReadableError') return 'The screen could not be captured. Close other apps using the screen and try again.';
      if (e.name === 'SecurityError') return 'Screen sharing is blocked here. It needs the Meetly site open directly over HTTPS.';
      return 'Screen sharing failed: ' + (e && e.message ? e.message : 'unknown error');
    }
  };
  // Presenting policy: returns a short message when sharing is not allowed or needs approval, otherwise starts/stops the share.
  const requestShare = async () => {
    const st = S.current;
    if (st.screen) return stopShare();
    const priv = st.isHost || (st.hs.cohosts && st.hs.caps.share && st.cohosts.has(myId));
    if (priv) return startShare();
    if (st.hs.present === 'host') return 'Only the host can present in this meeting.';
    if (st.hs.shareApproval && !st.shareOk) {
      const hc = st.conns[st.hostPeer]; if (!hc || !hc.open) return 'Cannot reach the host to ask.';
      st.shareAsked = true; st.shareDenied = 0;
      hc.send({ t: 'sharereq' });
      st.hs.cohosts && st.hs.caps.share && st.cohosts.forEach((id) => { const c = st.conns[id]; if (c && c.open) c.send({ t: 'sharereq' }); });
      bump(); return 'Asked the host to let you present.';
    }
    st.shareOk = false; return startShare();
  };
  const answerShareReq = (id, ok) => {
    const st = S.current; delete st.shareReqs[id];
    const c = st.conns[id]; if (c && c.open) c.send({ t: ok ? 'sharegrant' : 'sharedeny' });
    bump();
  };
  const startGrantedShare = () => { S.current.shareOk = false; return startShare(); };
  const sendFile = async (file) => {
    if (!file) return 'No file';
    if (!canChat()) return 'The host turned chat off.';
    if (file.size > MAX_FILE) return 'File is too large (maximum 10 MB).';
    const add = () => setMessages((m) => [...m, { from: 'You', file: { name: file.name, size: file.size, url: URL.createObjectURL(file), img: /^image\/(png|jpe?g|gif|webp)$/.test(file.type || '') } }]);
    // Alone in the call there is nobody to send to, but the file still belongs in this chat window: showing it,
    // with an honest note, is the difference between "attached" and "nothing happened at all".
    const others = Object.values(S.current.conns).filter((c) => c.open);
    if (!others.length) { add(); return 'Nobody else is in the meeting yet, so this file was not shared with anyone.'; }
    const data = await file.arrayBuffer();
    others.forEach((c) => { try { c.send({ t: 'file', from: name, name: file.name, size: file.size, type: file.type, data }); } catch {} });
    add();
    return '';
  };
  // Host-only actions
  const canMod = S.current.isHost || S.current.cohosts.has(myId);
  // Co-hosts only get what the host switched on.
  const can = (cap) => { const st = S.current; return st.isHost || (st.hs.cohosts && st.cohosts.has(myId) && !!st.hs.caps[cap]); };
  const CMDCAP = { mute: 'mute', camoff: 'camoff', remove: 'remove' };
  const hostAction = (id, a) => { const c = S.current.conns[id]; if (CMDCAP[a] && can(CMDCAP[a]) && c && c.open) c.send({ t: 'cmd', a }); };
  const admitFn = (id, ok) => {
    const st = S.current; const w = st.waiting[id];
    if (!w) return;
    delete st.waiting[id];
    if (ok) { st.admitted[id] = true; try { w.conn.send({ t: 'admit' }); } catch {} setTimeout(() => { try { w.conn.close(); } catch {} }, 600); }
    else { try { w.conn.send({ t: 'denied' }); } catch {} setTimeout(() => { try { w.conn.close(); } catch {} }, 600); }
    bump();
  };
  S.current.admitFn = admitFn;
  const admit = (id, ok = true) => {
    const st = S.current;
    if (st.isHost) admitFn(id, ok);
    else { const hc = st.conns[st.hostPeer]; if (hc && hc.open) hc.send({ t: 'admit', id, ok }); }
  };
  // Guest: tear the link to the host down and build it again (the room's "Try again" button).
  const retryLink = () => {
    const st = S.current;
    if (st.isHost || st.left) return;
    st.linkTries = 0; st.linkSince = Date.now(); st.hostUp = false; st.lastHostTry = 0;
    setLink('connecting');
    const c = st.conns[st.hostPeer];
    if (c) { try { c.removeAllListeners('close'); c.removeAllListeners('error'); c.close(); } catch {} delete st.conns[st.hostPeer]; }
    const call = st.calls[st.hostPeer];
    if (call) { try { call.removeAllListeners('close'); call.close(); } catch {} delete st.calls[st.hostPeer]; }
    if (st.peer && st.peer.disconnected) { try { st.peer.reconnect(); } catch {} }
    if (st.callHost) st.callHost();
  };
  const setMode = (mode) => {
    const st = S.current; if (!st.isHost) return;
    st.hs = { ...st.hs, wait: mode === 'wait', lock: mode === 'locked' };
    st.mode = mode; bcast({ t: 'mode', mode }); bcast({ t: 'hs', hs: st.hs });
    if (mode === 'open') Object.keys(st.waiting).forEach((id) => admitFn(id, true));
    bump();
  };
  // Host settings for this meeting only (saved defaults are changed from Settings outside a meeting).
  const setHs = (patch) => {
    const st = S.current; if (!st.isHost) return;
    const next = cleanHs({ ...st.hs, ...patch, caps: { ...st.hs.caps, ...(patch.caps || {}) } });
    st.hs = next;
    if (patch.wait !== undefined || patch.lock !== undefined) { const m2 = modeOf(next); if (m2 !== st.mode) { st.mode = m2; bcast({ t: 'mode', mode: m2 }); if (m2 === 'open') Object.keys(st.waiting).forEach((id) => admitFn(id, true)); } }
    if (!next.cohosts && st.cohosts.size) { st.cohosts.clear(); bcast({ t: 'cohosts', ids: [] }); }
    bcast({ t: 'hs', hs: next }); bump();
  };
  const setCohost = (id, on) => {
    const st = S.current; if (!st.isHost || (on && !st.hs.cohosts)) return;
    if (on) st.cohosts.add(id); else st.cohosts.delete(id);
    bcast({ t: 'cohosts', ids: [...st.cohosts] }); bump();
  };
  const actions = {
    mute: (id) => hostAction(id, 'mute'),
    camOff: (id) => hostAction(id, 'camoff'),
    remove: (id) => { hostAction(id, 'remove'); const c = S.current.conns[id]; setTimeout(() => c && c.close(), 400); },
  };
  const askUser = (id, kind) => {
    const st = S.current; const c = st.conns[id];
    if (!S.current.isHost || !c || !c.open) return;
    c.send({ t: 'cmd', a: kind === 'mic' ? 'askmic' : 'askcam' });
    st.reqs[id] = { kind, state: 'pending', ts: Date.now() }; bump();
    setTimeout(() => { const r = st.reqs[id]; if (r && r.state === 'pending' && r.kind === kind) { r.state = 'noanswer'; bump(); setTimeout(() => { delete st.reqs[id]; bump(); }, 6000); } }, 60000);
  };
  const answerAsk = async (ok) => {
    const st = S.current; const a = ask; setAsk(null);
    if (!a) return;
    let done = ok;
    if (ok) {
      const isMic = a.kind === 'mic';
      if (isMic) st.lockMic = false;
      if (isMic ? !st.mic : !st.cam) await toggleDevice(isMic ? 'audio' : 'video');
      done = isMic ? st.mic : st.cam;
    }
    const hc = st.conns[st.hostPeer]; if (hc && hc.open) hc.send({ t: 'reqres', kind: a.kind, ok: done });
  };
  // Handover picks a co-host first, then whoever has been in the room longest, never just the first
  // connection in object order.
  const nextHostId = () => {
    const st = S.current; const open = Object.keys(st.conns).filter((k) => st.conns[k].open);
    if (!open.length) return undefined;
    const co = open.find((k) => st.cohosts.has(k));
    if (co) return co;
    const joined = (id) => { const a = (st.attend || []).find((x) => x.id === id && !x.left); return a ? a.joined : Number.MAX_SAFE_INTEGER; };
    return open.slice().sort((a, b) => joined(a) - joined(b))[0];
  };
  const leaveAsHost = () => {
    const st = S.current; const id = nextHostId();
    if (!st.isHost || !id) return false;
    st.conns[id].send({ t: 'handover', tokenHash: st.tokenHash || '', rooms: st.rooms, mode: st.mode, hs: st.hs, cohosts: [...st.cohosts] });
    bcast({ t: 'host', id });
    st.isHost = false; st.hostPeer = id; bump();
    return true;
  };
  const downloadAttendance = () => {
    const st = S.current; const now = Date.now();
    const q = (v) => '"' + String(v).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"';
    const f = (t) => (t ? new Date(t).toLocaleString() : '');
    const rows = [{ name: name + ' (host/you)', joined: st.startedAt, left: now }, ...st.attend.map((r) => ({ name: r.name, joined: r.joined, left: r.left || now, still: !r.left }))];
    const csv = 'Name,Joined,Left,Minutes\r\n' + rows.map((r) => [q(r.name), q(f(r.joined)), q(r.still || r.name.endsWith('(host/you)') ? 'still in meeting' : f(r.left)), Math.max(0, Math.round((r.left - r.joined) / 60000))].join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = 'meetly-attendance-' + code + '.csv'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const canDraw = () => S.current.isHost || S.current.wbAllow || S.current.cohosts.has(myId);
  const wbStroke = (sk, pts) => {
    const st = S.current;
    if (!canDraw()) return;
    st.wbRedo = [];
    let loc = st.wb.find((x) => x.id === sk.id);
    if (!loc) { loc = { ...sk, by: 'me', pts: [] }; st.wb.push(loc); }
    pts.forEach((q) => { loc.pts.push(q); st.wbPts++; });
    st.wbVer = (st.wbVer || 0) + 1;
    bcast({ t: 'wbs', id: sk.id, c: sk.c, w: sk.w, er: sk.er, pts }); bump();
  };
  const wbClear = () => { const st = S.current; if (!(st.isHost || st.cohosts.has(myId))) return; st.wb = []; st.wbPts = 0; bcast({ t: 'wbclear' }); bump(); };
  // Undo removes only your own most recent stroke, for everyone. Redo re-adds it
  // (it lands on top of anything drawn since - last-writer z-order).
  const wbUndo = () => {
    const st = S.current;
    if (!canDraw()) return;
    for (let i = st.wb.length - 1; i >= 0; i--) {
      if (st.wb[i].by === 'me') {
        const gone = st.wb.splice(i, 1)[0];
        st.wbVer = (st.wbVer || 0) + 1;
        if (gone.pts) st.wbPts -= gone.pts.length;
        (st.wbRedo = st.wbRedo || []).push(gone);
        bcast(gone.k ? { t: 'wbdel', id: gone.id } : { t: 'wbundo', id: gone.id }); bump(); return;
      }
    }
  };
  const wbRedoFn = () => {
    const st = S.current;
    if (!canDraw() || !st.wbRedo || !st.wbRedo.length) return;
    const sk = st.wbRedo.pop();
    st.wb.push(sk); st.wbVer = (st.wbVer || 0) + 1;
    if (sk.pts) { st.wbPts += sk.pts.length; bcast({ t: 'wbs', id: sk.id, c: sk.c, w: sk.w, er: sk.er, pts: sk.pts }); }
    else bcast({ t: 'wbi', item: sk });
    bump();
  };
  const wbOpen = () => { const st = S.current; if (!(st.isHost || st.cohosts.has(myId))) return; bcast({ t: 'wbopen' }); };
  // Shapes, text and images: added whole, deleted whole. The pen keeps its point stream.
  const wbItem = (item) => {
    const st = S.current;
    if (!canDraw() || !item || !item.id) return;
    st.wbRedo = [];
    const local = { ...item, by: 'me', pg: st.wbPage | 0 };
    st.wb.push(local); st.wbVer = (st.wbVer || 0) + 1;
    bcast({ t: 'wbi', item: local }); bump();
  };
  const wbDel = (id) => {
    const st = S.current;
    if (!canDraw()) return;
    const i = st.wb.findIndex((x) => x.id === id && x.by === 'me');
    if (i < 0) return;
    st.wbRedo = [];
    st.wb.splice(i, 1); st.wbVer = (st.wbVer || 0) + 1;
    bcast({ t: 'wbdel', id }); bump();
  };
  const wbPage = (pg) => {
    const st = S.current;
    if (!canDraw()) return;
    st.wbPage = Math.max(0, Math.min(20, pg | 0));
    bcast({ t: 'wbpg', pg: st.wbPage }); bump();
  };
  const wbLaser = (x, y, on) => { const st = S.current; if (!canDraw()) return; st.wbLasers = on ? { ...st.wbLasers, me: { x, y, t: Date.now() } } : Object.fromEntries(Object.entries(st.wbLasers).filter(([k]) => k !== 'me')); bcast({ t: 'wbl', x, y, on }); bump(); };
  const wbSetAllow = (on) => { const st = S.current; if (!st.isHost) return; st.wbAllow = on; bcast({ t: 'wballow', on }); bump(); };
  const endForAll = () => { bcast({ t: 'end' }); };
  const st0 = S.current;
  const myRoomOf = (id) => st0.rooms[id] || 0;
  const myRoom = S.current.isHost ? (st0.rooms[S.current.hostPeer] || 0) : (st0.rooms[myId] || 0);
  const canSee = (id) => {
    if (!Object.keys(st0.rooms).length) return true;
    if (S.current.isHost && !st0.rooms[S.current.hostPeer]) return true; // host in "all" view
    return myRoomOf(id) === myRoom;
  };
  const toggleHand = () => {
    const st = S.current;
    st.hand = !st.hand; st.handTs = Date.now();
    chime(st.hand);
    if (st.hand) st.hands.me = st.handTs; else delete st.hands.me;
    bcast({ t: 'hand', on: st.hand, ts: st.handTs }); bump();
  };
  const lowerHand = (id) => {
    const st = S.current;
    if (id === 'me') { if (st.hand) toggleHand(); return; }
    hostAction(id, 'lowerhand'); delete st.hands[id]; bump();
  };
  const createPoll = (q, opts) => {
    const st = S.current;
    if (!S.current.isHost) return;
    const poll = { id: Math.random().toString(36).slice(2, 10), q: String(q).slice(0, 200), opts: opts.map((o) => String(o).slice(0, 80)).slice(0, 6), open: true, votes: {} };
    st.polls.push(poll); bcast({ t: 'poll', poll }); bump();
  };
  const votePoll = (pid, i) => {
    const st = S.current; const p = st.polls.find((x) => x.id === pid);
    if (!p || !p.open) return;
    p.votes[myId || 'self'] = i; bcast({ t: 'vote', pid, i }); bump();
  };
  const closePoll = (pid) => {
    const st = S.current; const p = st.polls.find((x) => x.id === pid);
    if (!S.current.isHost || !p) return;
    p.open = false; bcast({ t: 'pollclose', pid }); bump();
  };
  const splitRooms = (n) => {
    if (!S.current.isHost) return;
    const ids = Object.keys(S.current.conns);
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    const assign = {}; ids.forEach((id, i) => { assign[id] = (i % n) + 1; });
    S.current.rooms = assign; bcast({ t: 'bo', assign }); bump();
  };
  const visitRoom = (n) => {
    if (!S.current.isHost) return;
    const a = { ...S.current.rooms };
    if (n) a[S.current.hostPeer] = n; else delete a[S.current.hostPeer];
    S.current.rooms = a; bcast({ t: 'bo', assign: a }); bump();
  };
  const setRoomsMap = (assign) => { if (!S.current.isHost) return; const a = {}; Object.entries(assign).forEach(([k, v]) => { if (v) a[k] = v; }); if (S.current.rooms[S.current.hostPeer]) a[S.current.hostPeer] = S.current.rooms[S.current.hostPeer]; S.current.rooms = a; bcast({ t: 'bo', assign: a }); bump(); };
  const moveToRoom = (id, n) => { if (!S.current.isHost) return; const a = { ...S.current.rooms }; if (n) a[id] = n; else delete a[id]; S.current.rooms = a; bcast({ t: 'bo', assign: a }); bump(); };
  const closeRooms = () => { if (!S.current.isHost) return; S.current.rooms = {}; bcast({ t: 'bo', assign: {} }); bump(); };
  const sv = S.current;
  return { link, retryLink, devErr, hostReconnecting: !!sv.hostGoneAt && !sv.isHost, roomNotice: sv.idHeld ? 'Reconnecting the room - nobody has been dropped.' : (sv.signalDown ? 'Reconnecting to the meeting server...' : ''), netQ, effect, effFps, effErr, chooseEffect, hs: sv.hs, can, setHs, canChat, micLocked: !!sv.lockMic && !sv.mic, requestShare, answerShareReq, startGrantedShare, shareReqs: sv.shareReqs, shareGrant: !!sv.shareOk, shareAsked: !!sv.shareAsked, shareDenied: sv.shareDenied || 0, wb: sv.wb, wbAllow: sv.wbAllow, canDraw, wbOpen, wbOpenPing: sv.wbOpenPing || 0, wbStroke, wbClear, wbSetAllow, wbUndo, wbItem, wbDel, wbPage: wbPage, wbPageNo: sv.wbPage || 0, wbVer: sv.wbVer || 0, wbLasers: sv.wbLasers || {}, wbLaser, wbRedo: wbRedoFn, wbRedoLen: (sv.wbRedo || []).length, myIdWb: myId, setOnBoard: (f) => { S.current.onBoard = f; }, downloadAttendance, mode: sv.mode, waiting: sv.waiting, isWaiting: sv.isWaiting, canMod, cohosts: sv.cohosts, admit, setMode, setCohost, floats, react, setRoomsMap, moveToRoom, leaveAsHost, nextHostName: (() => { const id = nextHostId(); return id && remotes[id] ? remotes[id].name || 'Guest' : ''; })(), ask, answerAsk, askUser, reqs: S.current.reqs, hands: sv.hands, hand: sv.hand, toggleHand, lowerHand, polls: sv.polls, createPoll, votePoll, closePoll, myId, rooms: sv.rooms, myRoom, canSee, splitRooms, visitRoom, closeRooms, sendFile, localView, sharing, startShare, stopShare, remotes, messages, mic, cam, status, endReason, hostId: S.current.hostPeer, isHost: S.current.isHost, toggleMic, toggleCam, facing, canFlip, flipCam, isTouch, devs, picked, pickDevice, sendMessage, actions, endForAll };
}
