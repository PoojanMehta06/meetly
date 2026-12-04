import { useEffect, useRef, useState } from 'react';
import { startEffect } from '../effects.js';
import { getTrack, blank } from '../media.js';
import Peer from 'peerjs';
import { peerIdFor } from '../utils.js';
import { isApp, startNativeShare } from '../native.js';

const MAX_PEOPLE = 12;
const MAX_FILE = 10 * 1024 * 1024; // 10 MB

// Full-mesh WebRTC via PeerJS.
// Roles: the person who clicked "New meeting" is the HOST and owns the peer id for the code.
// Everyone else is a PARTICIPANT: connects to the host, receives the list of people, then connects to all of them.
// Host controls are sent as messages and obeyed only when they come from the host connection (app-level only, no server).
const sha = async (t) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))).map((b) => b.toString(16).padStart(2, '0')).join('');

export default function useMeeting({ name, code, isHost: isHostProp, claim, stream }) {
  const [remotes, setRemotes] = useState({});
  const [messages, setMessages] = useState([]);
  const [mic, setMic] = useState(() => stream.getAudioTracks().some((t) => t.enabled));
  const [cam, setCam] = useState(() => stream.getVideoTracks().some((t) => t.enabled));
  const [localView, setLocalView] = useState(stream);
  const [sharing, setSharing] = useState(false);
  const [trLang, setTrLangState] = useState(() => localStorage.getItem('meetly-trlang') || '');
  const [trStat, setTrStat] = useState('');
  const [netQ, setNetQ] = useState({});
  const [effect, setEffect] = useState('none');
  const [effFps, setEffFps] = useState(0);
  const [effErr, setEffErr] = useState('');
  const [cc, setCc] = useState(false);
  const [caps, setCaps] = useState([]);
  const [ccErr, setCcErr] = useState('');
  const [ccStat, setCcStat] = useState('off'); // off | unsupported | insecure | muted | starting | listening | hearing | blocked | retrying
  const [ccPeerBad, setCcPeerBad] = useState({});
  const [floats, setFloats] = useState([]);
  const addFloat = (e, who) => { const id = Math.random().toString(36).slice(2); setFloats((f) => [...f.slice(-14), { id, e, who, x: 8 + Math.random() * 80 }]); setTimeout(() => setFloats((f) => f.filter((x) => x.id !== id)), 3200); };
  const [ccLang, setCcLangState] = useState(() => localStorage.getItem('meetly-cclang') || 'en-IN');
  const [status, setStatus] = useState('connecting'); // connecting | live | ended
  const [endReason, setEndReason] = useState('');
  const [myId, setMyId] = useState('');
  const [ask, setAsk] = useState(null);
  const [, setTick] = useState(0);
  const hostId = peerIdFor(code);
  const S = useRef({ isHost: isHostProp, hostPeer: peerIdFor(code), peer: null, conns: {}, calls: {}, left: false, mic: true, cam: true, out: stream, screen: null, hands: {}, reqs: {}, hand: false, polls: [], rooms: {}, wb: [], wbAllow: false, wbPts: 0, attend: [], mode: 'open', admitted: {}, waiting: {}, cohosts: new Set(), isWaiting: false });
  const bump = () => setTick((x) => x + 1);

  const patch = (id, p) => { if (p.name) (S.current.names = S.current.names || {})[id] = p.name; setRemotes((r) => ({ ...r, [id]: { ...(r[id] || {}), ...p } })); };
  const addCap = (who, text, fin) => setCaps((c) => {
    const cur = c.find((x) => x.name === who) || { finals: [] };
    const finals = fin ? [...cur.finals, text].slice(-2) : cur.finals;
    return [...c.filter((x) => x.name !== who), { name: who, finals, interim: fin ? '' : text, ts: Date.now() }].slice(-3);
  });
  const patchName = (id, n) => n || 'Guest';
  const finish = (reason) => { if (S.current.done) return; S.current.done = true; setEndReason(reason); setStatus('ended'); };

  // Video quality: cap each outgoing video by how many people are in the mesh. Every extra person means one more upload of
  // your video, so the per-stream bitrate and resolution step down as the call grows to keep it smooth.
  const applyQuality = () => {
    const st = S.current;
    const n = 1 + Object.keys(st.conns).length;
    const sharingNow = !!st.screen;
    const cam = n <= 2 ? { br: 1500000, scale: 1, fps: 30 } : n <= 4 ? { br: 900000, scale: 1, fps: 30 } : n <= 6 ? { br: 600000, scale: 1.5, fps: 30 } : n <= 9 ? { br: 350000, scale: 2, fps: 24 } : { br: 220000, scale: 2.5, fps: 20 };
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
    const t = setInterval(() => setCaps((c) => { const k = c.filter((x) => Date.now() - x.ts < 7000); return k.length === c.length ? c : k; }), 1500);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const st = S.current;
    st.left = false;
    st.startedAt = st.startedAt || Date.now();
    st.out = stream;
    st.mk = (v) => new MediaStream([v || st.effTrack || stream.getVideoTracks()[0] || blank('video'), stream.getAudioTracks()[0] || blank('audio')]);
    st.done = false;
    st.lang = ccLang;
    st.trLang = localStorage.getItem('meetly-trlang') || '';
    st.mic = stream.getAudioTracks().some((t) => t.readyState === 'live');
    st.cam = stream.getVideoTracks().some((t) => t.readyState === 'live');

    st.trs = {};
    const getTr = async (from, to) => {
      const k = from + '>' + to;
      if (st.trs[k]) return st.trs[k];
      if (typeof self === 'undefined' || !('Translator' in self)) throw new Error('unsupported');
      const av = await self.Translator.availability({ sourceLanguage: from, targetLanguage: to });
      if (av === 'unavailable') throw new Error('pair');
      const t = await self.Translator.create({ sourceLanguage: from, targetLanguage: to });
      st.trs[k] = t; return t;
    };
    st.getTr = getTr;
    const translateCap = async (who, text, lang) => {
      const from = String(lang).split('-')[0];
      try {
        const t = await getTr(from, st.trLang);
        const out = await t.translate(text);
        setTrStat('ok'); addCap(who, out, true);
      } catch (e) {
        setTrStat(String(e && e.message) === 'unsupported' ? 'unsupported' : String(e && e.name) === 'NotAllowedError' ? 'needgesture' : 'pair');
        addCap(who, text, true);
      }
    };
    const broadcast = (msg) => Object.values(st.conns).forEach((c) => c.open && c.send(msg));

    st.seen = {};
    const dropPeer = (id) => {
      if (!st.conns[id] && !st.calls[id] && !st.seen[id]) { setRemotes((r) => { if (!r[id]) return r; const n = { ...r }; delete n[id]; return n; }); return; }
      if (st.attend) { const r = st.attend.find((x) => x.id === id && !x.left); if (r) r.left = Date.now(); }
      try { st.conns[id] && st.conns[id].close(); } catch {}
      try { st.calls[id] && st.calls[id].close(); } catch {}
      delete st.conns[id]; delete st.calls[id]; delete st.seen[id]; st.ccReq.delete(id); st.sync();
      delete st.hands[id]; bump();
      setRemotes((r) => { const n = { ...r }; delete n[id]; return n; });
      if (id === st.hostPeer && !st.isHost && !st.left) {
        // Just back from the background (or still in it): the link may have been dropped while we slept. Try to rejoin first.
        if ((document.visibilityState !== 'visible' || Date.now() - (st.lastBack || 0) < 30000) && (st.rejoinTries = (st.rejoinTries || 0) + 1) <= 8) {
          setTimeout(() => { if (!st.left && !st.conns[id] && st.peer && st.peer.open) { try { callPeer(id); } catch {} } }, 1500);
        } else finish('The host left, so the meeting ended.');
      }
    };
    const setupConn = (c) => {
      st.conns[c.peer] = c;
      c.on('open', () => { c.send({ t: 'hi', name, mic: st.mic, cam: st.cam, hand: st.hand, hts: st.handTs }); c.send({ t: 'sync', polls: st.polls, rooms: st.isHost ? st.rooms : undefined, wb: st.isHost ? st.wb : undefined, wbAllow: st.isHost ? st.wbAllow : undefined, mode: st.isHost ? st.mode : undefined, cohosts: st.isHost ? [...st.cohosts] : undefined }); if (st.screen) c.send({ t: 'share', on: true }); if (st.cc) c.send({ t: 'ccreq', on: true }); });
      c.on('data', (d) => {
        st.seen[c.peer] = Date.now();
        if (d.t === 'react') { if (typeof d.e === 'string' && d.e.length <= 8) addFloat(d.e, (st.names && st.names[c.peer]) || ''); return; }
        if (d.t === 'ccbad') { setCcPeerBad((o) => ({ ...o, [c.peer]: true })); return; }
        if (d.t === 'hb') { if (d.name) patch(c.peer, { name: d.name, mic: d.mic, cam: d.cam }); return; }
        if (d.t === 'bye') { if (c.peer !== st.hostPeer) dropPeer(c.peer); return; }
        if (d.t === 'hi') {
          patch(c.peer, { name: d.name, mic: d.mic, cam: d.cam });
          if (!st.attend.some((x) => x.id === c.peer && !x.left)) st.attend.push({ id: c.peer, name: String(d.name || 'Guest').slice(0, 40), joined: Date.now() });
          if (d.hand) st.hands[c.peer] = d.hts || Date.now();
          if (st.claiming === 'want' && c.peer === st.hostPeer) { st.claiming = 'sent'; c.send({ t: 'reclaim', token: localStorage.getItem('meetly-host-' + code) || '' }); }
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
          (d.polls || []).forEach((q) => {
            const p = st.polls.find((x) => x.id === q.id);
            if (!p) st.polls.push({ ...q, votes: q.votes || {} });
            else { p.votes = { ...q.votes, ...p.votes }; p.open = p.open && q.open; }
          });
          if (c.peer === st.hostPeer && d.rooms) st.rooms = d.rooms;
          if (c.peer === st.hostPeer && d.mode) st.mode = d.mode;
          if (c.peer === st.hostPeer && typeof d.wbAllow === 'boolean') st.wbAllow = d.wbAllow;
          if (c.peer === st.hostPeer && Array.isArray(d.wb) && !st.wb.length) { st.wb = d.wb.slice(0, 800); st.wbPts = st.wb.reduce((n, x) => n + x.pts.length, 0); }
          if (c.peer === st.hostPeer && Array.isArray(d.cohosts)) st.cohosts = new Set(d.cohosts.map(String));
          bump();
        }
        else if (d.t === 'bo') { if (c.peer === st.hostPeer) { st.rooms = d.assign || {}; bump(); } }
        else if (d.t === 'state') patch(c.peer, { mic: d.mic, cam: d.cam });
        else if (d.t === 'share') patch(c.peer, { sharing: d.on });
        else if (d.t === 'cap') {
          const nm = String(d.name).slice(0, 40), tx = String(d.text).slice(0, 500), from = String(d.lang || '').split('-')[0];
          if (st.trLang && d.final && from && from !== st.trLang && /^[a-z]{2,3}$/.test(from)) translateCap(nm, tx, from);
          else addCap(nm, tx, !!d.final);
        }
        else if (d.t === 'ccreq') { if (d.on) st.ccReq.add(c.peer); else st.ccReq.delete(c.peer); st.sync(); }
        else if (d.t === 'file') {
          if (d.data && d.data.byteLength <= MAX_FILE + 1024) {
            const url = URL.createObjectURL(new Blob([d.data], { type: d.type || 'application/octet-stream' }));
            setMessages((m) => [...m, { from: patchName(c.peer, d.from), file: { name: String(d.name).slice(0, 120), size: d.size, url, img: /^image\/(png|jpe?g|gif|webp)$/.test(d.type || '') } }]);
          }
        }
        else if (d.t === 'chat') setMessages((m) => [...m, { from: d.name, text: Array.from(String(d.text)).slice(0, 2000).join(''), reply: d.reply && { from: Array.from(String(d.reply.from)).slice(0, 40).join(''), text: Array.from(String(d.reply.text)).slice(0, 80).join('') } }]);
        else if (d.t === 'host') { if (c.peer === st.hostPeer && d.id) { st.hostPeer = d.id; bump(); } }
        else if (d.t === 'handover') {
          if (c.peer === st.hostPeer && !st.isHost) {
            st.isHost = true; st.hostPeer = st.peer.id; st.tokenHash = d.tokenHash || ''; st.rooms = d.rooms || {}; st.mode = d.mode || 'open'; st.cohosts = new Set((d.cohosts || []).filter((x) => x !== st.peer.id));
            delete st.rooms[st.peer.id]; startDesk(); broadcast({ t: 'host', id: st.peer.id }); bump();
          }
        }
        else if (d.t === 'reclaim') {
          if (st.isHost && st.tokenHash && typeof d.token === 'string') {
            sha(d.token).then((h) => {
              if (h !== st.tokenHash || !st.isHost) return;
              const to = c.peer;
              c.send({ t: 'grant', tokenHash: st.tokenHash, rooms: st.rooms, mode: st.mode, cohosts: [...st.cohosts] });
              broadcast({ t: 'host', id: to });
              st.isHost = false; st.hostPeer = to; st.tokenHash = '';
              if (st.desk) { try { st.desk.destroy(); } catch {} st.desk = null; }
              bump();
            });
          }
        }
        else if (d.t === 'grant') {
          if (c.peer === st.hostPeer && st.claiming === 'sent' && !st.isHost) {
            st.claiming = ''; st.isHost = true; st.hostPeer = st.peer.id; st.tokenHash = d.tokenHash || ''; st.rooms = d.rooms || {}; st.mode = d.mode || 'open'; st.cohosts = new Set(d.cohosts || []);
            startDesk(); broadcast({ t: 'host', id: st.peer.id }); bump();
          }
        }
        else if (d.t === 'wbs') {
          const ok = st.wbAllow || c.peer === st.hostPeer || st.cohosts.has(c.peer);
          if (ok && typeof d.id === 'string' && Array.isArray(d.pts) && d.pts.length <= 300 && st.wbPts < 80000) {
            let sk = st.wb.find((x) => x.id === d.id);
            if (!sk) { sk = { id: d.id.slice(0, 40), c: /^#[0-9a-f]{6}$/i.test(d.c) ? d.c : '#000000', w: Math.min(40, Math.max(1, +d.w || 3)), er: !!d.er, pts: [] }; st.wb.push(sk); }
            d.pts.forEach((q) => { if (Array.isArray(q) && isFinite(q[0]) && isFinite(q[1])) { sk.pts.push([+q[0], +q[1]]); st.wbPts++; } });
            st.wbVer = (st.wbVer || 0) + 1; bump();
            if (st.onBoard) st.onBoard(c.peer);
          }
        }
        else if (d.t === 'wbclear') { if (c.peer === st.hostPeer || st.cohosts.has(c.peer)) { st.wb = []; st.wbPts = 0; bump(); } }
        else if (d.t === 'wballow') { if (c.peer === st.hostPeer) { st.wbAllow = !!d.on; bump(); } }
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
            setTimeout(() => callPeer(st.hostPeer), 200); bump();
          } else if (st.isHost && st.cohosts.has(c.peer) && st.admitFn) st.admitFn(d.id, d.ok);
        }
        else if (d.t === 'mode') { if (c.peer === st.hostPeer && ['open', 'wait', 'locked'].includes(d.mode)) { st.mode = d.mode; bump(); } }
        else if (d.t === 'cohosts') { if (c.peer === st.hostPeer && Array.isArray(d.ids)) { st.cohosts = new Set(d.ids.slice(0, 12).map(String)); bump(); } }
        else if (d.t === 'peers') { if (d.host && c.peer === hostId) st.hostPeer = d.host; d.ids.forEach((id) => { if (id !== st.peer.id && !st.conns[id]) callPeer(id); }); }
        else if (d.t === 'full') finish('This meeting is full (maximum 12 people).');
        else if ((c.peer === st.hostPeer || st.cohosts.has(c.peer)) && !st.isHost) {
          if (d.t === 'end' && c.peer === st.hostPeer) finish('The host ended the meeting.');
          if (d.t === 'cmd') {
            if (d.a === 'mute') { if (st.mic) st.toggleDev('audio'); broadcast({ t: 'state', mic: false, cam: st.cam }); }
            if (d.a === 'camoff') { if (st.cam) st.toggleDev('video'); broadcast({ t: 'state', mic: st.mic, cam: false }); }
            if (d.a === 'askmic' || d.a === 'askcam') setAsk({ kind: d.a === 'askmic' ? 'mic' : 'cam' });
            if (d.a === 'lowerhand') { st.hand = false; delete st.hands.me; broadcast({ t: 'hand', on: false }); bump(); }
            if (d.a === 'remove') { st.left = true; finish('You were removed from the meeting by the host.'); }
          }
        }
      });
      c.on('close', () => dropPeer(c.peer));
      c.on('error', () => dropPeer(c.peer));
      const pc = () => c.peerConnection;
      const iv = setInterval(() => { const x = pc(); if (x && (x.iceConnectionState === 'failed' || x.iceConnectionState === 'closed')) { st.failT = st.failT || {}; const k = c.peer; if (x.iceConnectionState === 'closed' || (st.failT[k] && Date.now() - st.failT[k] > 10000)) { clearInterval(iv); dropPeer(c.peer); } else if (!st.failT[k]) st.failT[k] = Date.now(); } else if (st.failT) delete st.failT[c.peer]; if (st.conns[c.peer] !== c) clearInterval(iv); }, 2000);
    };

    const callPeer = (id) => {
      setupConn(st.peer.connect(id));
      const call = st.peer.call(id, st.mk(st.screen), { metadata: { name } });
      call.on('close', () => dropPeer(id));
      st.calls[id] = call;
      call.on('stream', (s) => { patch(id, { stream: s }); setTimeout(applyQuality, 800); });
    };

    // Live captions: Chrome Web Speech API on my own mic, in my chosen language. Chrome ends a session by itself
    // after silence or about a minute, so every end starts a fresh recogniser after a short delay (with backoff).
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    st.ccReq = new Set(); st.cc = false; st.recog = null; st.fatal = false; st.backoff = 300;
    const want = () => !!SR && !st.fatal && !st.left && st.mic && (st.cc || st.ccReq.size > 0);
    const startRecog = () => {
      if (st.recog || !want()) return;
      const r = new SR();
      r.continuous = true; r.interimResults = true; r.maxAlternatives = 1; r.lang = st.lang || 'en-IN';
      r.onstart = () => { st.recStart = Date.now(); setCcErr(''); setCcStat('listening'); };
      r.onspeechstart = () => setCcStat('hearing');
      r.onspeechend = () => setCcStat('listening');
      r.onresult = (ev) => {
        if (!st.mic) return;
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const text = ev.results[i][0].transcript.trim();
          if (!text) continue;
          const fin = ev.results[i].isFinal;
          addCap(name, text, fin);
          broadcast({ t: 'cap', name, text, final: fin, lang: st.lang });
          if (fin && st.trLang && String(st.lang).split('-')[0] !== st.trLang) translateCap(name, text, st.lang);
        }
        st.backoff = 300;
      };
      r.onerror = (e) => {
        if (e.error === 'no-speech' || e.error === 'aborted') return;
        if (e.error === 'language-not-supported') { setCcErr('This device does not support captions in the chosen language. Pick another language.'); setCcStat('blocked'); st.fatal = true; return; }
        setCcStat(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'blocked' : 'retrying');
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { st.fatal = true; setCcErr('Captions need microphone and speech-service access (works in Chrome). Allow the mic and try again.'); }
        else if (e.error === 'network') setCcErr('Speech service not reachable, retrying...');
        else if (e.error === 'audio-capture') setCcErr('Captions cannot use the microphone right now, retrying...');
      };
      r.onend = () => {
        if (st.recog !== r) return;
        st.recog = null;
        if (!want()) return;
        setCcStat((s) => (s === 'blocked' ? s : 'starting'));
        const quick = Date.now() - (st.recStart || 0) < 2000;
        st.backoff = quick ? Math.min(st.backoff * 2, 5000) : 300;
        setTimeout(startRecog, st.backoff);
      };
      st.recog = r;
      try { r.start(); } catch { st.recog = null; setTimeout(startRecog, 1000); }
    };
    st.sync = () => {
      const on = st.cc || st.ccReq.size > 0;
      if (on) {
        if (!SR) { setCcStat('unsupported'); if (!st.ccBadSent) { st.ccBadSent = true; broadcast({ t: 'ccbad' }); } }
        else if (!window.isSecureContext) setCcStat('insecure');
        else if (!st.mic) setCcStat('muted');
        else if (!st.recog) setCcStat((s) => (s === 'blocked' || s === 'retrying' ? s : 'starting'));
      } else setCcStat('off');
      if (want()) startRecog();
      else if (st.recog) { const r = st.recog; st.recog = null; try { r.abort(); } catch {} }
    };
    st.restartRecog = () => { if (st.recog) { const r = st.recog; try { r.abort(); } catch {} } };
    st.watch = setInterval(() => {
      if (want() && !st.recog) startRecog();
      broadcast({ t: 'hb', name, mic: st.mic, cam: st.cam });
      const now = Date.now();
      // A big gap between ticks means this page was suspended: everyone looks silent only because we were asleep.
      const slept = st.lastTick && now - st.lastTick > 10000; st.lastTick = now;
      if (slept) st.grace();
      else if (!st.isWaiting && document.visibilityState === 'visible') Object.keys(st.conns).forEach((id) => { if (st.seen[id] && now - st.seen[id] > 45000) dropPeer(id); });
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
          // ICE restart: give a broken link a chance to recover before the peer is dropped
          if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') {
            if (!st.ice[pid] || Date.now() - st.ice[pid] > 8000) { st.ice[pid] = Date.now(); try { pc.restartIce && pc.restartIce(); } catch {} }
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
    const onVis = () => { if (document.visibilityState === 'visible') st.resume(); };
    const onBack = () => st.resume();
    document.addEventListener('visibilitychange', onVis); window.addEventListener('pageshow', onBack); window.addEventListener('online', onBack); window.addEventListener('focus', onBack);
    st.unbye = () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('pageshow', onBack); window.removeEventListener('online', onBack); window.removeEventListener('focus', onBack); };
    // Join desk: after a host handover the new host also registers the public code id, so the code keeps working.
    st.deskTries = 0;
    const startDesk = () => {
      if (st.desk || st.peer.id === hostId) return;
      const desk = new Peer(hostId);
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
      const peer = mode === 'member' ? new Peer() : new Peer(hostId);
      st.peer = peer;
      const retrySignal = () => { if (st.left || st.peer !== peer || peer.destroyed) return; if (peer.disconnected) { try { peer.reconnect(); } catch {} setTimeout(retrySignal, 3000); } };
      peer.on('disconnected', () => { if (st.opened) setTimeout(retrySignal, 800); });
      peer.on('open', () => {
        st.opened = true;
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
        if (st.isHost) c.on('open', () => c.send({ t: 'peers', ids: Object.keys(st.conns).filter((x) => x !== c.peer) }));
      });
      peer.on('call', (call) => {
        if (st.isHost && st.mode !== 'open' && !st.conns[call.peer] && !st.admitted[call.peer]) return;
        if (st.isHost && !st.conns[call.peer] && Object.keys(st.conns).length >= MAX_PEOPLE - 1) return;
        call.answer(st.mk(st.screen));
        st.calls[call.peer] = call;
        if (call.metadata && call.metadata.name) patch(call.peer, { name: call.metadata.name });
        call.on('close', () => dropPeer(call.peer));
        call.on('stream', (s) => { patch(call.peer, { stream: s }); setTimeout(applyQuality, 800); });
      });
      peer.on('error', (e) => {
        if (e.type === 'unavailable-id' && mode === 'claim') {
          // The code is held by an interim host: join as a member, then ask to reclaim host with the token.
          try { peer.destroy(); } catch {}
          st.claiming = 'want'; st.isHost = false; st.hostPeer = hostId;
          boot('member');
        } else if (e.type === 'unavailable-id') finish('This meeting code is already in use. Start a new meeting.');
        else if (e.type === 'peer-unavailable' && String(e.message).includes(hostId)) finish('This meeting has not started or has already ended. Check the code or ask the host.');
        else if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') { if (st.opened) setTimeout(retrySignal, 2000); else finish('Could not reach the meeting server. Check your internet and try again.'); }
      });
    };
    boot(st.isHost ? 'host' : claim ? 'claim' : 'member');

    return () => { if (!st.handover) { try { st.bye && st.bye(); } catch {} } st.unbye && st.unbye(); if (st.screen) { try { st.screen.stop(); } catch {} st.screen = null; } clearInterval(st.watch); clearInterval(st.netw); st.left = true; st.cc = false; st.ccReq.clear(); st.sync(); try { st.peer.destroy(); } catch {} if (st.desk) { try { st.desk.destroy(); } catch {} st.desk = null; } st.conns = {}; st.calls = {}; };
  }, [name, code, isHostProp, claim, stream]);

  const bcast = (msg) => Object.values(S.current.conns).forEach((c) => c.open && c.send(msg));
  // Mic and camera are really released when off (track.stop()), so the browser's in-use light goes out.
  // Turning back on gets a fresh track from the device and swaps it into every call.
  const swapTrack = (kind, track) =>
    Object.values(S.current.calls).forEach((c) => {
      const snd = c.peerConnection && c.peerConnection.getSenders().find((x) => (x.track ? x.track.kind === kind : x.__k === kind));
      if (snd) { snd.__k = kind; if (!(kind === 'video' && S.current.screen)) snd.replaceTrack(track).catch(() => {}); }
    });
  const toggleDevice = async (kind) => {
    const st = S.current;
    if (st['b' + kind]) return; st['b' + kind] = true;
    const isMic = kind === 'audio';
    const live = isMic ? st.mic : st.cam;
    try {
      if (live) {
        if (!isMic && st.effStop) { st.effStop(); st.effStop = null; st.effTrack = null; setEffect('none'); }
        (isMic ? stream.getAudioTracks() : stream.getVideoTracks()).forEach((t) => { t.stop(); stream.removeTrack(t); });
        swapTrack(kind, blank(kind));
        isMic ? (st.mic = false, setMic(false)) : (st.cam = false, setCam(false));
        if (isMic) st.sync();
      } else {
        const t = await getTrack(kind);
        stream.addTrack(t);
        swapTrack(kind, t);
        isMic ? (st.mic = true, setMic(true)) : (st.cam = true, setCam(true));
        if (!isMic) { setTimeout(applyQuality, 500); setLocalView(stream); }
        if (isMic) st.sync();
      }
      bcast({ t: 'state', mic: st.mic, cam: st.cam });
    } catch { /* device unavailable */ }
    st['b' + kind] = false;
  };
  S.current.toggleDev = toggleDevice;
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
  const react = (e) => { addFloat(e, 'You'); bcast({ t: 'react', e }); };
  const setTrLang = async (l) => {
    const st = S.current; st.trLang = l; setTrLangState(l); setTrStat('');
    if (l) localStorage.setItem('meetly-trlang', l); else localStorage.removeItem('meetly-trlang');
    if (!l) return;
    if (!('Translator' in self)) { setTrStat('unsupported'); return; }
    // Download the language pack now (this click counts as the user gesture Chrome needs), from the other languages we can hear.
    try {
      const froms = ['en', 'hi', 'gu'].filter((f) => f !== l);
      setTrStat('loading');
      const r = await Promise.all(froms.map((f) => st.getTr(f, l).catch(() => null)));
      setTrStat(r.some(Boolean) ? 'ok' : 'pair');
    } catch { setTrStat('pair'); }
  };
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
      if (!st.screen) { swapVideo(e.track); setLocalView(new MediaStream([e.track])); }
      setEffErr('');
    } catch (err) { setEffect('none'); setEffErr('This browser cannot run the effect on this device.'); }
  };
  const toggleMic = () => toggleDevice('audio');
  const toggleCam = () => toggleDevice('video');
  const sendMessage = (text, reply) => {
    bcast({ t: 'chat', name, text, reply });
    setMessages((m) => [...m, { from: 'You', text, reply }]);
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
    if (st.nativeStop) { st.nativeStop(); st.nativeStop = null; }
    swapVideo(st.effTrack || stream.getVideoTracks()[0] || blank('video'));
    setLocalView(st.effTrack ? new MediaStream([st.effTrack]) : stream); setSharing(false);
    bcast({ t: 'share', on: false });
  };
  const startShare = async () => {
    const st = S.current;
    if (st.screen) return stopShare();
    const nativeShare = isApp();
    if (!nativeShare && !navigator.mediaDevices.getDisplayMedia) { alert('Screen sharing is not supported in this browser.'); return; }
    try {
      let tr;
      if (nativeShare) { const n = await startNativeShare(() => stopShare()); tr = n.track; st.nativeStop = n.stop; }
      else {
        const d = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 30 }, width: { max: 1920 }, height: { max: 1080 } }, audio: false });
        tr = d.getVideoTracks()[0];
      }
      try { tr.contentHint = 'detail'; } catch {}
      st.screen = tr;
      
      swapVideo(tr);
      setLocalView(new MediaStream([tr])); setSharing(true);
      bcast({ t: 'share', on: true });
      tr.onended = () => stopShare();
    } catch (e) { /* user cancelled */ }
  };
  const toggleCC = () => {
    const on = !S.current.cc;
    S.current.cc = on; S.current.fatal = false; setCc(on); setCcErr('');
    if (!on) setCaps([]);
    bcast({ t: 'ccreq', on });
    S.current.sync();
  };
  const setCcLang = (l) => { localStorage.setItem('meetly-cclang', l); S.current.lang = l; setCcLangState(l); if (S.current.restartRecog) S.current.restartRecog(); };
  const sendFile = async (file) => {
    if (!file) return 'No file';
    if (file.size > MAX_FILE) return 'File is too large (maximum 10 MB).';
    if (!Object.keys(S.current.conns).length) return 'Nobody else is in the meeting yet.';
    const data = await file.arrayBuffer();
    bcast({ t: 'file', from: name, name: file.name, size: file.size, type: file.type, data });
    setMessages((m) => [...m, { from: 'You', file: { name: file.name, size: file.size, url: URL.createObjectURL(file), img: /^image\/(png|jpe?g|gif|webp)$/.test(file.type) } }]);
    return '';
  };
  // Host-only actions
  const canMod = S.current.isHost || S.current.cohosts.has(myId);
  const hostAction = (id, a) => { const c = S.current.conns[id]; if ((S.current.isHost || S.current.cohosts.has(myId)) && c && c.open) c.send({ t: 'cmd', a }); };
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
  const setMode = (mode) => {
    const st = S.current; if (!st.isHost) return;
    st.mode = mode; bcast({ t: 'mode', mode });
    if (mode === 'open') Object.keys(st.waiting).forEach((id) => admitFn(id, true));
    bump();
  };
  const setCohost = (id, on) => {
    const st = S.current; if (!st.isHost) return;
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
      if (isMic ? !st.mic : !st.cam) await toggleDevice(isMic ? 'audio' : 'video');
      done = isMic ? st.mic : st.cam;
    }
    const hc = st.conns[st.hostPeer]; if (hc && hc.open) hc.send({ t: 'reqres', kind: a.kind, ok: done });
  };
  const nextHostId = () => { const c = S.current.conns; return Object.keys(c).find((k) => c[k].open); };
  const leaveAsHost = () => {
    const st = S.current; const id = nextHostId();
    if (!st.isHost || !id) return false;
    st.conns[id].send({ t: 'handover', tokenHash: st.tokenHash || '', rooms: st.rooms, mode: st.mode, cohosts: [...st.cohosts] });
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
    let loc = st.wb.find((x) => x.id === sk.id);
    if (!loc) { loc = { ...sk, pts: [] }; st.wb.push(loc); }
    pts.forEach((q) => { loc.pts.push(q); st.wbPts++; });
    bcast({ t: 'wbs', id: sk.id, c: sk.c, w: sk.w, er: sk.er, pts }); bump();
  };
  const wbClear = () => { const st = S.current; if (!(st.isHost || st.cohosts.has(myId))) return; st.wb = []; st.wbPts = 0; bcast({ t: 'wbclear' }); bump(); };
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
    p.votes[myId || 'me'] = i; bcast({ t: 'vote', pid, i }); bump();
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
  return { netQ, trLang, setTrLang, trStat, effect, effFps, effErr, chooseEffect, wb: sv.wb, wbAllow: sv.wbAllow, canDraw, wbStroke, wbClear, wbSetAllow, myIdWb: myId, setOnBoard: (f) => { S.current.onBoard = f; }, downloadAttendance, mode: sv.mode, waiting: sv.waiting, isWaiting: sv.isWaiting, canMod, cohosts: sv.cohosts, admit, setMode, setCohost, floats, react, setRoomsMap, moveToRoom, ccStat, ccPeerBad, leaveAsHost, nextHostName: (() => { const id = nextHostId(); return id && remotes[id] ? remotes[id].name || 'Guest' : ''; })(), ask, answerAsk, askUser, reqs: S.current.reqs, ccLang, setCcLang, hands: sv.hands, hand: sv.hand, toggleHand, lowerHand, polls: sv.polls, createPoll, votePoll, closePoll, myId, rooms: sv.rooms, myRoom, canSee, splitRooms, visitRoom, closeRooms, cc, caps, ccErr, toggleCC, sendFile, localView, sharing, startShare, stopShare, remotes, messages, mic, cam, status, endReason, hostId: S.current.hostPeer, isHost: S.current.isHost, toggleMic, toggleCam, sendMessage, actions, endForAll };
}
