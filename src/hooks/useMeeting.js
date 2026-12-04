import { useEffect, useRef, useState } from 'react';
import Peer from 'peerjs';
import { peerIdFor } from '../utils.js';

const MAX_PEOPLE = 12;
const MAX_FILE = 10 * 1024 * 1024; // 10 MB

// Full-mesh WebRTC via PeerJS.
// Roles: the person who clicked "New meeting" is the HOST and owns the peer id for the code.
// Everyone else is a PARTICIPANT: connects to the host, receives the list of people, then connects to all of them.
// Host controls are sent as messages and obeyed only when they come from the host connection (app-level only, no server).
export default function useMeeting({ name, code, isHost, stream }) {
  const [remotes, setRemotes] = useState({});
  const [messages, setMessages] = useState([]);
  const [mic, setMic] = useState(() => stream.getAudioTracks().some((t) => t.enabled));
  const [cam, setCam] = useState(() => stream.getVideoTracks().some((t) => t.enabled));
  const [localView, setLocalView] = useState(stream);
  const [sharing, setSharing] = useState(false);
  const [cc, setCc] = useState(false);
  const [caps, setCaps] = useState([]);
  const [ccErr, setCcErr] = useState('');
  const [status, setStatus] = useState('connecting'); // connecting | live | ended
  const [endReason, setEndReason] = useState('');
  const hostId = peerIdFor(code);
  const S = useRef({ peer: null, conns: {}, calls: {}, left: false, mic: true, cam: true, out: stream, screen: null });

  const patch = (id, p) => setRemotes((r) => ({ ...r, [id]: { ...(r[id] || {}), ...p } }));
  const addCap = (who, text) => setCaps((c) => [...c.filter((x) => x.name !== who), { name: who, text, ts: Date.now() }].slice(-3));
  const patchName = (id, n) => n || 'Guest';
  const finish = (reason) => { if (S.current.done) return; S.current.done = true; setEndReason(reason); setStatus('ended'); };

  useEffect(() => {
    const t = setInterval(() => setCaps((c) => { const k = c.filter((x) => Date.now() - x.ts < 6000); return k.length === c.length ? c : k; }), 1500);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const st = S.current;
    st.left = false;
    st.out = stream;
    st.done = false;
    st.mic = stream.getAudioTracks().some((t) => t.enabled);
    st.cam = stream.getVideoTracks().some((t) => t.enabled);

    const broadcast = (msg) => Object.values(st.conns).forEach((c) => c.open && c.send(msg));

    const setupConn = (c) => {
      st.conns[c.peer] = c;
      c.on('open', () => { c.send({ t: 'hi', name, mic: st.mic, cam: st.cam }); if (st.screen) c.send({ t: 'share', on: true }); if (st.cc) c.send({ t: 'ccreq', on: true }); });
      c.on('data', (d) => {
        if (d.t === 'hi') patch(c.peer, { name: d.name, mic: d.mic, cam: d.cam });
        else if (d.t === 'state') patch(c.peer, { mic: d.mic, cam: d.cam });
        else if (d.t === 'share') patch(c.peer, { sharing: d.on });
        else if (d.t === 'cap') addCap(d.name, d.text);
        else if (d.t === 'ccreq') { if (d.on) st.ccReq.add(c.peer); else st.ccReq.delete(c.peer); st.sync(); }
        else if (d.t === 'file') {
          if (d.data && d.data.byteLength <= MAX_FILE + 1024) {
            const url = URL.createObjectURL(new Blob([d.data], { type: d.type || 'application/octet-stream' }));
            setMessages((m) => [...m, { from: patchName(c.peer, d.from), file: { name: String(d.name).slice(0, 120), size: d.size, url } }]);
          }
        }
        else if (d.t === 'chat') setMessages((m) => [...m, { from: d.name, text: d.text }]);
        else if (d.t === 'peers') d.ids.forEach((id) => { if (id !== st.peer.id && !st.conns[id]) callPeer(id); });
        else if (d.t === 'full') finish('This meeting is full (maximum 12 people).');
        else if (c.peer === hostId && !isHost) {
          if (d.t === 'end') finish('The host ended the meeting.');
          if (d.t === 'cmd') {
            if (d.a === 'mute') { stream.getAudioTracks().forEach((t) => (t.enabled = false)); st.mic = false; setMic(false); broadcast({ t: 'state', mic: false, cam: st.cam }); }
            if (d.a === 'camoff') { stream.getVideoTracks().forEach((t) => (t.enabled = false)); st.cam = false; setCam(false); broadcast({ t: 'state', mic: st.mic, cam: false }); }
            if (d.a === 'remove') { st.left = true; finish('You were removed from the meeting by the host.'); }
          }
        }
      });
      c.on('close', () => {
        delete st.conns[c.peer]; st.ccReq.delete(c.peer); st.sync();
        setRemotes((r) => { const n = { ...r }; delete n[c.peer]; return n; });
        if (c.peer === hostId && !isHost && !st.left) finish('The host left, so the meeting ended.');
      });
    };

    const callPeer = (id) => {
      setupConn(st.peer.connect(id));
      const call = st.peer.call(id, st.out);
      st.calls[id] = call;
      call.on('stream', (s) => patch(id, { stream: s }));
    };

    // Live captions: Chrome Web Speech API on my own mic. Runs while I (or anyone) has CC on. Never sends while I'm muted.
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    st.ccReq = new Set(); st.cc = false; st.recog = null;
    const want = () => !!SR && (st.cc || st.ccReq.size > 0);
    st.sync = () => {
      if (want() && !st.recog) {
        const r = new SR();
        r.continuous = true; r.interimResults = true; r.lang = navigator.language || 'en-US';
        r.onresult = (ev) => {
          if (!st.mic) return;
          let text = '';
          for (let i = ev.resultIndex; i < ev.results.length; i++) text += ev.results[i][0].transcript;
          text = text.trim();
          if (!text) return;
          addCap(name, text);
          broadcast({ t: 'cap', name, text });
        };
        r.onerror = (e) => {
          if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { st.recog = null; setCcErr('Captions need microphone and speech-service access (works in Chrome).'); }
        };
        r.onend = () => { if (st.recog === r) { if (want()) { try { r.start(); } catch {} } else st.recog = null; } };
        st.recog = r;
        try { r.start(); } catch {}
      } else if (!want() && st.recog) { const r = st.recog; st.recog = null; try { r.stop(); } catch {} }
    };
    const peer = isHost ? new Peer(hostId) : new Peer();
    st.peer = peer;
    peer.on('open', () => { setStatus('live'); if (!isHost) callPeer(hostId); });
    peer.on('connection', (c) => {
      if (isHost && !st.conns[c.peer] && Object.keys(st.conns).length >= MAX_PEOPLE - 1) {
        c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); });
        return;
      }
      setupConn(c);
      if (isHost) c.on('open', () => c.send({ t: 'peers', ids: Object.keys(st.conns).filter((x) => x !== c.peer) }));
    });
    peer.on('call', (call) => {
      if (isHost && !st.conns[call.peer] && Object.keys(st.conns).length >= MAX_PEOPLE - 1) return;
      call.answer(st.out);
      st.calls[call.peer] = call;
      call.on('stream', (s) => patch(call.peer, { stream: s }));
    });
    peer.on('error', (e) => {
      if (e.type === 'unavailable-id') finish('This meeting code is already in use. Start a new meeting.');
      else if (e.type === 'peer-unavailable' && String(e.message).includes(hostId)) finish('This meeting has not started or has already ended. Check the code or ask the host.');
      else if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') finish('Could not reach the meeting server. Check your internet and try again.');
    });

    return () => { st.left = true; st.cc = false; st.ccReq.clear(); st.sync(); peer.destroy(); st.conns = {}; st.calls = {}; };
  }, [name, code, isHost, stream]);

  const bcast = (msg) => Object.values(S.current.conns).forEach((c) => c.open && c.send(msg));
  const toggleMic = () => {
    const t = stream.getAudioTracks(); if (!t.length) return;
    t.forEach((x) => (x.enabled = !x.enabled));
    S.current.mic = t[0].enabled; setMic(t[0].enabled);
    bcast({ t: 'state', mic: S.current.mic, cam: S.current.cam });
  };
  const toggleCam = () => {
    const t = stream.getVideoTracks(); if (!t.length) return;
    t.forEach((x) => (x.enabled = !x.enabled));
    S.current.cam = t[0].enabled; setCam(t[0].enabled);
    bcast({ t: 'state', mic: S.current.mic, cam: S.current.cam });
  };
  const sendMessage = (text) => {
    bcast({ t: 'chat', name, text });
    setMessages((m) => [...m, { from: 'You', text }]);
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
    st.out = stream;
    swapVideo(stream.getVideoTracks()[0] || null);
    setLocalView(stream); setSharing(false);
    bcast({ t: 'share', on: false });
  };
  const startShare = async () => {
    const st = S.current;
    if (st.screen) return stopShare();
    if (!navigator.mediaDevices.getDisplayMedia) { alert('Screen sharing is not supported in this browser.'); return; }
    try {
      const d = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const tr = d.getVideoTracks()[0];
      st.screen = tr;
      st.out = new MediaStream([tr, ...stream.getAudioTracks()]);
      swapVideo(tr);
      setLocalView(new MediaStream([tr])); setSharing(true);
      bcast({ t: 'share', on: true });
      tr.onended = () => stopShare();
    } catch (e) { /* user cancelled */ }
  };
  const toggleCC = () => {
    const on = !S.current.cc;
    S.current.cc = on; setCc(on); setCcErr('');
    if (!on) setCaps([]);
    bcast({ t: 'ccreq', on });
    S.current.sync();
  };
  const sendFile = async (file) => {
    if (!file) return 'No file';
    if (file.size > MAX_FILE) return 'File is too large (maximum 10 MB).';
    if (!Object.keys(S.current.conns).length) return 'Nobody else is in the meeting yet.';
    const data = await file.arrayBuffer();
    bcast({ t: 'file', from: name, name: file.name, size: file.size, type: file.type, data });
    setMessages((m) => [...m, { from: 'You', file: { name: file.name, size: file.size, url: URL.createObjectURL(file) } }]);
    return '';
  };
  // Host-only actions
  const hostAction = (id, a) => { const c = S.current.conns[id]; if (isHost && c && c.open) c.send({ t: 'cmd', a }); };
  const actions = {
    mute: (id) => hostAction(id, 'mute'),
    camOff: (id) => hostAction(id, 'camoff'),
    remove: (id) => { hostAction(id, 'remove'); const c = S.current.conns[id]; setTimeout(() => c && c.close(), 400); },
  };
  const endForAll = () => { bcast({ t: 'end' }); };
  return { cc, caps, ccErr, toggleCC, sendFile, localView, sharing, startShare, stopShare, remotes, messages, mic, cam, status, endReason, hostId, toggleMic, toggleCam, sendMessage, actions, endForAll };
}
