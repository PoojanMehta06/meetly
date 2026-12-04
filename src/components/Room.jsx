import { useState } from 'react';
import useMeeting from '../hooks/useMeeting.js';
import VideoGrid from './VideoGrid.jsx';
import Chat from './Chat.jsx';
import People from './People.jsx';
import Controls from './Controls.jsx';
import Brand from './Brand.jsx';
import { inviteLink } from '../utils.js';

export default function Room({ name, code, isHost, stream, onExit }) {
  const m = useMeeting({ name, code, isHost, stream });
  const [panel, setPanel] = useState('chat');
  const [open, setOpen] = useState(true);
  const [copied, setCopied] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);

  const copy = async () => {
    try { await navigator.clipboard.writeText(inviteLink(code)); } catch { window.prompt && window.prompt('Copy this link', inviteLink(code)); }
    setCopied(true); setTimeout(() => setCopied(false), 1800);
  };
  const choosePanel = (p) => { if (open && panel === p) setOpen(false); else { setPanel(p); setOpen(true); } };
  const leave = () => { onExit(); };
  const end = () => { m.endForAll(); setTimeout(onExit, 300); };

  if (m.status === 'ended')
    return (
      <div className="page center fade-in">
        <div className="card slide-up"><Brand /><h2>Meeting ended</h2><p className="muted">{m.endReason}</p>
          <button className="btn primary big" onClick={onExit}>Back to home</button></div>
      </div>
    );
  return (
    <div className="room fade-in">
      <div className="roomtop"><Brand /><span className="role">{isHost ? 'You are the host' : 'Participant'}</span>
        {m.sharing && <span className="presenting-banner">You are presenting <button className="btn small danger" onClick={m.stopShare}>Stop presenting</button></span>}
        {m.status === 'connecting' && <span className="muted">Connecting...</span>}</div>
      <div className="stage">
        <VideoGrid name={name} isHost={isHost} local={m.localView} mic={m.mic} cam={m.cam} sharing={m.sharing} remotes={m.remotes} hostId={m.hostId} />
        {open && (
          <aside className="side slide-in-right">
            <div className="sidehead">{panel === 'chat' ? 'In-call messages' : `People (${1 + Object.keys(m.remotes).length})`}
              <button className="linkbtn" onClick={() => setOpen(false)}>Close</button></div>
            {panel === 'chat'
              ? <Chat messages={m.messages} onSend={m.sendMessage} onFile={m.sendFile} />
              : <People name={name} isHost={isHost} remotes={m.remotes} hostId={m.hostId} mic={m.mic} cam={m.cam} actions={m.actions} />}
          </aside>
        )}
      </div>
      {m.cc && (
        <div className="captions">
          {m.ccErr && <div className="note">{m.ccErr}</div>}
          {!m.ccErr && m.caps.length === 0 && <span className="muted">Captions on. Waiting for someone to speak...</span>}
          {m.caps.map((c) => <div key={c.name} className="cap"><b>{c.name}:</b> {c.text}</div>)}
        </div>
      )}
      <Controls code={code} mic={m.mic} cam={m.cam} isHost={isHost} sharing={m.sharing} onShare={m.startShare} cc={m.cc} onCC={m.toggleCC} panel={open ? panel : ''}
        onPanel={choosePanel} onMic={m.toggleMic} onCam={m.toggleCam}
        onEnd={() => (isHost ? setConfirmEnd(true) : leave())} onCopy={copy} copied={copied} />
      {confirmEnd && (
        <div className="overlay fade-in"><div className="card slide-up">
          <h2>End meeting for everyone?</h2>
          <p className="muted">Because you are the host, the meeting ends for all participants.</p>
          <div className="row"><button className="btn text" onClick={() => setConfirmEnd(false)}>Cancel</button>
            <button className="btn danger" onClick={end}>End for all</button></div>
        </div></div>
      )}
    </div>
  );
}
