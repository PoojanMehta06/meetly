import { useState } from 'react';
import { makeCode } from '../utils.js';

const pad = (n) => String(n).padStart(2, '0');
const stamp = (d) => d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + '00Z';
const esc = (t) => String(t).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');

export function buildIcs({ title, start, mins, link }) {
  const end = new Date(start.getTime() + mins * 60000);
  const uid = Math.random().toString(36).slice(2) + '@meetly';
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Meetly//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT', 'UID:' + uid, 'DTSTAMP:' + stamp(new Date()), 'DTSTART:' + stamp(start), 'DTEND:' + stamp(end), 'SUMMARY:' + esc(title), 'DESCRIPTION:' + esc('Join the meeting: ' + link), 'LOCATION:' + esc(link), 'URL:' + link, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
export const gcalUrl = ({ title, start, mins, link }) => {
  const end = new Date(start.getTime() + mins * 60000);
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(title) + '&dates=' + stamp(start) + '/' + stamp(end) + '&details=' + encodeURIComponent('Join the meeting: ' + link) + '&location=' + encodeURIComponent(link);
};

export default function Schedule({ onClose, onStart }) {
  const soon = new Date(Date.now() + 3600000);
  const [title, setTitle] = useState('Class meeting');
  const [date, setDate] = useState(soon.getFullYear() + '-' + pad(soon.getMonth() + 1) + '-' + pad(soon.getDate()));
  const [time, setTime] = useState(pad(soon.getHours()) + ':00');
  const [mins, setMins] = useState(45);
  const [code] = useState(() => makeCode());
  const [copied, setCopied] = useState(false);
  const link = location.origin + '/?room=' + code;
  const start = new Date(date + 'T' + time);
  const ok = !isNaN(start.getTime());
  const data = { title: title.trim() || 'Meeting', start, mins: Number(mins) || 30, link };
  const download = () => {
    const url = URL.createObjectURL(new Blob([buildIcs(data)], { type: 'text/calendar' }));
    const a = document.createElement('a'); a.href = url; a.download = 'meetly-' + code + '.ics'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {} };
  return (
    <div className="modal" role="dialog" aria-label="Schedule a meeting">
      <div className="card slide-up sched">
        <h2>Schedule a meeting</h2>
        <label>Title<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} /></label>
        <div className="row2"><label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label>Time<input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
          <label>Minutes<input type="number" min="5" max="480" value={mins} onChange={(e) => setMins(e.target.value)} /></label></div>
        <p className="muted">Your invite link: <b className="schedlink">{link}</b></p>
        <div className="row2">
          <button className="btn" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
          <button className="btn" disabled={!ok} onClick={download}>Download .ics</button>
          <a className={'btn ' + (ok ? '' : 'disabled')} href={ok ? gcalUrl(data) : undefined} target="_blank" rel="noreferrer">Google Calendar</a>
        </div>
        <p className="muted">Nothing is stored anywhere. The calendar file is made in your browser. The meeting starts when you press Start; guests can join once you have.</p>
        <div className="row2"><button className="btn primary" onClick={() => onStart(code, true)}>Start it now</button><button className="btn ghost" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}
