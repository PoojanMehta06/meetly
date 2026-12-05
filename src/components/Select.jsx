import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// Meetly dropdown: replaces the native select sheet. Keyboard: arrows, Home/End, Enter/Space, Esc, type to jump.
export default function Select({ value, onChange, options, label, className = '', block = false }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const [act, setAct] = useState(0);
  const btn = useRef(); const list = useRef(); const id = useId();
  const cur = options.findIndex((o) => String(o.value) === String(value));
  const place = () => {
    const r = btn.current.getBoundingClientRect(); const vh = window.innerHeight; const vw = window.innerWidth;
    const want = Math.min(options.length * 44 + 12, 280); const below = vh - r.bottom - 8; const above = r.top - 8;
    const up = below < want && above > below; const h = Math.min(want, up ? above : below);
    const w = Math.max(r.width, 170); const left = Math.min(Math.max(8, r.left), vw - w - 8);
    setPos({ left, width: w, maxHeight: h, ...(up ? { bottom: vh - r.top + 4 } : { top: r.bottom + 4 }) });
  };
  const show = () => { setAct(cur < 0 ? 0 : cur); place(); setOpen(true); };
  const pick = (i) => { onChange(options[i].value); setOpen(false); btn.current && btn.current.focus(); };
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!list.current?.contains(e.target) && !btn.current?.contains(e.target)) setOpen(false); };
    const close = () => setOpen(false);
    document.addEventListener('pointerdown', away); window.addEventListener('resize', close); window.addEventListener('scroll', close, true);
    return () => { document.removeEventListener('pointerdown', away); window.removeEventListener('resize', close); window.removeEventListener('scroll', close, true); };
  }, [open]);
  useEffect(() => { if (open && list.current) { const el = list.current.children[act]; el && el.scrollIntoView({ block: 'nearest' }); } }, [act, open]);
  const key = (e) => {
    if (!open) { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(); } return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setAct((a) => Math.min(options.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAct((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Home') { e.preventDefault(); setAct(0); }
    else if (e.key === 'End') { e.preventDefault(); setAct(options.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(act); }
    else if (e.key === 'Tab') setOpen(false);
    else if (e.key.length === 1) { const i = options.findIndex((o) => String(o.label).toLowerCase().startsWith(e.key.toLowerCase())); if (i >= 0) setAct(i); }
  };
  return (
    <>
      <button type="button" ref={btn} className={'msel' + (block ? ' block' : '') + (open ? ' open' : '') + (className ? ' ' + className : '')} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={label} onClick={() => (open ? setOpen(false) : show())} onKeyDown={key}>
        <span>{cur >= 0 ? options[cur].label : ''}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && pos && createPortal(
        <div ref={list} id={id} role="listbox" aria-label={label} className="mselist" style={pos} onKeyDown={key} tabIndex={-1}>
          {options.map((o, i) => (
            <div key={String(o.value)} role="option" aria-selected={i === cur} className={'mseopt' + (i === cur ? ' sel' : '') + (i === act ? ' act' : '')} onMouseEnter={() => setAct(i)} onClick={() => pick(i)}>
              <span>{o.label}</span>{i === cur && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>}
            </div>
          ))}
        </div>, document.body)}
    </>
  );
}
