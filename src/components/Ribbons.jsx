import Art from './Art.jsx';
// Decorative liquid-glass sheet: one outermost arc behind the right side.
// Pure SVG, transform-only drift (compositor), no filters or canvas.
const SHEET = {
  f: 'M1000 -40 C 700 200, 700 700, 1100 940 L1560 940 L1560 -40 Z',
  e: 'M1000 -40 C 700 200, 700 700, 1100 940',
};
export default function Ribbons() {
  return (
    <div className="rib" aria-hidden="true">
      <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="rbfill" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--rb-glow)" stopOpacity="0" />
            <stop offset=".5" stopColor="var(--rb-glow)" stopOpacity=".55" />
            <stop offset="1" stopColor="var(--rb-glow)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g className="flow">
          <path className="fillg" opacity={0.85} d={SHEET.f} />
          <path className="edge" fill="none" strokeWidth="1.5" d={SHEET.e} />
        </g>
      </svg>
      <Art v="l2" />
    </div>
  );
}
