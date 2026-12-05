import { useState } from 'react';
import ThemeToggle from './ThemeToggle.jsx';
import { loadPrefs, savePrefs } from '../settings.js';

const Tg = ({ on, onChange, label }) => <button type="button" role="switch" aria-checked={on} aria-label={label} className={'tg' + (on ? ' on' : '')} onClick={() => onChange(!on)}><i /></button>;
const Row = ({ label, sub, children }) => <div className="srow"><div className="slbl"><b>{label}</b>{sub && <small>{sub}</small>}</div>{children}</div>;
const CAPS = [['mute', 'Mute anyone'], ['camoff', 'Turn cameras off'], ['remove', 'Remove people'], ['admit', 'Admit from the waiting room'], ['share', 'Approve screen-share requests']];

// Outside a meeting, changes are saved on this device as defaults. Inside a meeting (live), they apply to that meeting only.
export default function Settings({ onClose, live }) {
  const inCall = !!live;
  const showHost = !inCall || live.isHost;
  const [tab, setTab] = useState('me');
  const [prefs, setPrefs] = useState(loadPrefs);
  const [name, setName] = useState(() => localStorage.getItem('meetly-name') || '');
  const [autoPip, setAutoPipS] = useState(inCall ? live.autoPip : prefs.autoPip);
  const hs = inCall ? live.hs : prefs.host;
  const setPref = (p) => setPrefs(savePrefs(p));
  const setHs = (patch) => {
    if (inCall) live.setHs(patch);
    else setPrefs(savePrefs({ host: { ...prefs.host, ...patch, caps: { ...prefs.host.caps, ...(patch.caps || {}) } } }));
  };
  return (
    <div className="modal" role="dialog" aria-label="Settings" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="card setcard slide-up">
        <div className="sethead"><h2>Settings</h2><button className="linkbtn" onClick={onClose}>Close</button></div>
        {showHost && <div className="settabs" role="tablist"><button role="tab" aria-selected={tab === 'me'} className={tab === 'me' ? 'on' : ''} onClick={() => setTab('me')}>For me</button><button role="tab" aria-selected={tab === 'host'} className={tab === 'host' ? 'on' : ''} onClick={() => setTab('host')}>Host controls</button></div>}
        {tab === 'me' && (
          <div className="setbody">
            <Row label="Theme" sub="Saved as your default"><ThemeToggle /></Row>
            {!inCall && <Row label="Display name" sub="Shown to everyone in calls"><input className="setinp" value={name} maxLength={40} placeholder="Your name" onChange={(e) => { setName(e.target.value); localStorage.setItem('meetly-name', e.target.value.trim()); }} /></Row>}
            {!inCall && <Row label="Join with microphone on"><Tg on={prefs.joinMic} label="Join with microphone on" onChange={(v) => setPref({ joinMic: v })} /></Row>}
            {!inCall && <Row label="Join with camera on"><Tg on={prefs.joinCam} label="Join with camera on" onChange={(v) => setPref({ joinCam: v })} /></Row>}
            <Row label="Mini call window when I switch tabs" sub="Picture-in-Picture, where the browser allows it"><Tg on={autoPip} label="Mini call window" onChange={(v) => { setAutoPipS(v); inCall ? live.setAutoPip(v) : setPref({ autoPip: v }); }} /></Row>
          </div>
        )}
        {tab === 'host' && showHost && (
          <div className="setbody">
            <Row label="Who can present"><div className="seg"><button className={hs.present === 'all' ? 'on' : ''} onClick={() => setHs({ present: 'all' })}>Everyone</button><button className={hs.present === 'host' ? 'on' : ''} onClick={() => setHs({ present: 'host' })}>Only me</button></div></Row>
            <Row label="Participants can unmute themselves" sub="If off, someone you muted raises a hand to ask"><Tg on={hs.selfUnmute} label="Participants can unmute themselves" onChange={(v) => setHs({ selfUnmute: v })} /></Row>
            <Row label="Participants can chat"><Tg on={hs.chat} label="Participants can chat" onChange={(v) => setHs({ chat: v })} /></Row>
            <div className="ssect">Approvals</div>
            <Row label="Waiting room" sub="You approve each person before they join"><Tg on={hs.wait} label="Waiting room" onChange={(v) => setHs({ wait: v })} /></Row>
            <Row label="Approve screen-share requests" sub="Participants ask before presenting"><Tg on={hs.shareApproval} label="Approve screen-share requests" onChange={(v) => setHs({ shareApproval: v })} /></Row>
            <Row label="Lock once started" sub="Nobody new can join after you lock"><Tg on={hs.lock} label="Lock once started" onChange={(v) => setHs({ lock: v })} /></Row>
            <div className="ssect">Co-hosts</div>
            <Row label="Allow co-hosts" sub="When on, you can make anyone a co-host from the People panel. Only the things you switch on below are allowed for co-hosts."><Tg on={hs.cohosts} label="Allow co-hosts" onChange={(v) => setHs({ cohosts: v })} /></Row>
            {hs.cohosts ? <div className="setchild"><small>A co-host can:</small>{CAPS.map(([k, l]) => <Row key={k} label={l}><Tg on={hs.caps[k]} label={l} onChange={(v) => setHs({ caps: { [k]: v } })} /></Row>)}</div>
              : <small className="setnote">Off: the Make co-host option does not appear in the meeting at all.</small>}
          </div>
        )}
        <p className="setfoot">{inCall ? 'Changes here apply to this meeting only. Your saved defaults return for the next one.' : 'Defaults are saved on this device only (no account). Changing a setting during a meeting applies to that meeting only; your saved defaults return for the next one.'}</p>
      </div>
    </div>
  );
}
