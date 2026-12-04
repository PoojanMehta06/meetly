// Thin-line illustrations for the home page. Pure SVG strokes, gentle transform-only float, no media.
const Person = ({ x, y, s = 1, hand }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <circle cx="0" cy="-8" r="13" />
    <path d="M-28 36C-28 14-14 6 0 6S28 14 28 36" />
    {hand && <g><path d="M22 14C38 8 42-10 38-30" /><path d="M38-30v-12M32-29v-9M44-29v-9" className="acc" /></g>}
  </g>
);
const Bubble = ({ x, y, w = 96, h = 58 }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect width={w} height={h} rx="18" />
    <path d={`M20 ${h}L12 ${h + 15}L38 ${h}`} />
    <g className="dots"><circle cx={w / 2 - 16} cy={h / 2} r="2.6" /><circle cx={w / 2} cy={h / 2} r="2.6" /><circle cx={w / 2 + 16} cy={h / 2} r="2.6" /></g>
  </g>
);
const Link = ({ x, y }) => (
  <g transform={`translate(${x} ${y}) rotate(-35)`}>
    <rect x="-34" y="-13" width="46" height="26" rx="13" />
    <rect x="-12" y="-13" width="46" height="26" rx="13" className="acc" />
  </g>
);
const Screen = ({ x, y }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect width="116" height="76" rx="12" />
    <path d="M58 54V24M46 36L58 24L70 36" className="acc" />
    <path d="M36 76v10M80 76v10M30 86h56" />
  </g>
);
const Poll = ({ x, y }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect width="104" height="78" rx="14" />
    <path d="M22 56V40M42 56V26M62 56V34M82 56V18" className="acc" />
  </g>
);
const Plus = ({ x, y }) => <path className="acc" d={`M${x} ${y - 7}V${y + 7}M${x - 7} ${y}H${x + 7}`} />;
const F = ({ d = 0, t = 8, children }) => <g className="fl" style={{ animationDelay: `-${d}s`, animationDuration: `${t}s` }}>{children}</g>;

function L1() {
  return (<>
    <F d={2} t={9}>
      <rect x="60" y="90" width="340" height="250" rx="28" />
      <g className="dots"><circle cx="90" cy="112" r="3" /><circle cx="104" cy="112" r="3" /><circle cx="118" cy="112" r="3" /></g>
      <rect x="82" y="132" width="146" height="92" rx="14" /><rect x="236" y="132" width="146" height="92" rx="14" />
      <rect x="82" y="232" width="146" height="92" rx="14" /><rect x="236" y="232" width="146" height="92" rx="14" />
      <Person x={155} y={190} s={.8} /><Person x={297} y={196} s={.8} hand /><Person x={155} y={292} s={.8} /><Person x={309} y={292} s={.8} />
    </F>
    <F d={5} t={7}><Bubble x={420} y={36} /></F>
    <F d={1} t={10}><Link x={470} y={350} /></F>
    <F d={3} t={11}><Plus x={30} y={60} /><Plus x={520} y={200} /><Plus x={40} y={380} /></F>
  </>);
}
function L2() {
  return (<>
    <F d={1} t={9}><Bubble x={40} y={40} /></F>
    <F d={4} t={10}><Person x={300} y={230} s={2} hand /></F>
    <F d={6} t={8}><Screen x={430} y={50} /></F>
    <F d={2} t={7}><Link x={90} y={310} /></F>
    <F d={5} t={11}><Poll x={440} y={290} /></F>
    <F d={3} t={12}><Plus x={200} y={60} /><Plus x={540} y={190} /><Plus x={210} y={380} /></F>
  </>);
}
function L3() {
  return (<>
    <F d={2} t={10}>
      <rect x="100" y="30" width="400" height="160" rx="18" />
      <path d="M140 66H250M140 86H210" />
      <path d="M150 156L215 118L270 138L345 86L420 112L465 80" className="acc" />
      <path d="M300 190v20M300 210h20" />
    </F>
    <F d={5} t={9}>
      <Person x={130} y={310} /><Person x={250} y={314} hand /><Person x={370} y={310} /><Person x={490} y={314} />
      <path d="M95 372H525" />
    </F>
    <F d={1} t={7}><Bubble x={20} y={210} w={84} h={50} /></F>
    <F d={4} t={12}><Plus x={30} y={110} /><Plus x={555} y={230} /></F>
  </>);
}
export default function Art({ v }) {
  const C = { l1: L1, l2: L2, l3: L3 }[v];
  return (
    <div className="art" aria-hidden="true">
      <svg viewBox="0 0 600 440" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><C /></svg>
    </div>
  );
}
