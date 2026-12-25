// Every shape the board can draw, as plain geometry. One definition feeds both the gallery tile (an SVG in a
// 24x24 box) and the drawing itself (the same points mapped into the drag rectangle), so a tile can never
// promise something the board will not draw.
//
// A shape is a list of paths; each path is a list of [x, y] points in a 0..1 box. Closed shapes set closed:true.

const star = (points, inner = 0.42) => {
  const pts = [];
  const step = Math.PI / points;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : 0.5;
    const a = -Math.PI / 2 + i * step;
    pts.push([0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)]);
  }
  return pts;
};
const polygon = (n, rot = -Math.PI / 2) => {
  const pts = [];
  for (let i = 0; i < n; i++) { const a = rot + (i * 2 * Math.PI) / n; pts.push([0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)]); }
  return pts;
};
const ellipsePts = (n = 48) => polygon(n, 0);
const rect = [[0, 0], [1, 0], [1, 1], [0, 1]];
const rounded = (r = 0.18) => {
  const pts = []; const c = [[1 - r, r, -Math.PI / 2, 0], [1 - r, 1 - r, 0, Math.PI / 2], [r, 1 - r, Math.PI / 2, Math.PI], [r, r, Math.PI, 1.5 * Math.PI]];
  c.forEach(([cx, cy, a0, a1]) => { for (let i = 0; i <= 6; i++) { const a = a0 + ((a1 - a0) * i) / 6; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } });
  return pts;
};
const head = (from, to, size = 0.22) => {
  const [x1, y1] = from; const [x2, y2] = to;
  const a = Math.atan2(y2 - y1, x2 - x1);
  return [
    [x2 - size * Math.cos(a - 0.5), y2 - size * Math.sin(a - 0.5)],
    [x2, y2],
    [x2 - size * Math.cos(a + 0.5), y2 - size * Math.sin(a + 0.5)],
  ];
};
const wave = (y0, amp = 0.12) => { const pts = []; for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push([u, y0 + amp * Math.sin(u * Math.PI * 2)]); } return pts; };

export const SHAPE_CATS = ['Lines', 'Rectangles', 'Basic shapes', 'Arrows', 'Flowchart', 'Stars & banners'];

export const SHAPES = [
  // Lines
  { id: 'line', label: 'Line', cat: 'Lines', paths: [[[0, 1], [1, 0]]] },
  { id: 'arrow', label: 'Arrow', cat: 'Lines', paths: [[[0, 1], [1, 0]], head([0, 1], [1, 0])] },
  { id: 'doubleArrow', label: 'Double arrow', cat: 'Lines', paths: [[[0, 1], [1, 0]], head([0, 1], [1, 0]), head([1, 0], [0, 1])] },
  { id: 'elbow', label: 'Elbow connector', cat: 'Lines', paths: [[[0, 1], [1, 1], [1, 0]], head([1, 1], [1, 0])] },
  { id: 'curve', label: 'Curve', cat: 'Lines', paths: [[[0, 1], ...wave(0.62, 0.16).map(([u, v]) => [u, v - 0.1]), [1, 0]]] },
  // Rectangles
  { id: 'rect', label: 'Rectangle', cat: 'Rectangles', closed: true, paths: [rect] },
  { id: 'roundedRect', label: 'Rounded rectangle', cat: 'Rectangles', closed: true, paths: [rounded(0.18)] },
  { id: 'square', label: 'Square', cat: 'Rectangles', closed: true, square: true, paths: [rect] },
  { id: 'roundedSquare', label: 'Rounded square', cat: 'Rectangles', closed: true, square: true, paths: [rounded(0.22)] },
  // Basic shapes
  { id: 'ellipse', label: 'Ellipse', cat: 'Basic shapes', closed: true, paths: [ellipsePts()] },
  { id: 'circle', label: 'Circle', cat: 'Basic shapes', closed: true, square: true, paths: [ellipsePts()] },
  { id: 'triangle', label: 'Triangle', cat: 'Basic shapes', closed: true, paths: [[[0.5, 0], [1, 1], [0, 1]]] },
  { id: 'rightTriangle', label: 'Right triangle', cat: 'Basic shapes', closed: true, paths: [[[0, 0], [0, 1], [1, 1]]] },
  { id: 'diamond', label: 'Diamond', cat: 'Basic shapes', closed: true, paths: [[[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]]] },
  { id: 'pentagon', label: 'Pentagon', cat: 'Basic shapes', closed: true, paths: [polygon(5)] },
  { id: 'hexagon', label: 'Hexagon', cat: 'Basic shapes', closed: true, paths: [polygon(6, 0)] },
  { id: 'octagon', label: 'Octagon', cat: 'Basic shapes', closed: true, paths: [polygon(8, Math.PI / 8)] },
  { id: 'trapezoid', label: 'Trapezoid', cat: 'Basic shapes', closed: true, paths: [[[0.2, 0], [0.8, 0], [1, 1], [0, 1]]] },
  { id: 'parallelogram', label: 'Parallelogram', cat: 'Basic shapes', closed: true, paths: [[[0.22, 0], [1, 0], [0.78, 1], [0, 1]]] },
  { id: 'cross', label: 'Cross', cat: 'Basic shapes', closed: true, paths: [[[0.34, 0], [0.66, 0], [0.66, 0.34], [1, 0.34], [1, 0.66], [0.66, 0.66], [0.66, 1], [0.34, 1], [0.34, 0.66], [0, 0.66], [0, 0.34], [0.34, 0.34]]] },
  // Arrows
  { id: 'arrowRight', label: 'Right arrow', cat: 'Arrows', closed: true, paths: [[[0, 0.32], [0.6, 0.32], [0.6, 0.08], [1, 0.5], [0.6, 0.92], [0.6, 0.68], [0, 0.68]]] },
  { id: 'arrowLeft', label: 'Left arrow', cat: 'Arrows', closed: true, paths: [[[1, 0.32], [0.4, 0.32], [0.4, 0.08], [0, 0.5], [0.4, 0.92], [0.4, 0.68], [1, 0.68]]] },
  { id: 'arrowUp', label: 'Up arrow', cat: 'Arrows', closed: true, paths: [[[0.32, 1], [0.32, 0.4], [0.08, 0.4], [0.5, 0], [0.92, 0.4], [0.68, 0.4], [0.68, 1]]] },
  { id: 'arrowDown', label: 'Down arrow', cat: 'Arrows', closed: true, paths: [[[0.32, 0], [0.32, 0.6], [0.08, 0.6], [0.5, 1], [0.92, 0.6], [0.68, 0.6], [0.68, 0]]] },
  { id: 'arrowLeftRight', label: 'Left-right arrow', cat: 'Arrows', closed: true, paths: [[[0, 0.5], [0.22, 0.16], [0.22, 0.36], [0.78, 0.36], [0.78, 0.16], [1, 0.5], [0.78, 0.84], [0.78, 0.64], [0.22, 0.64], [0.22, 0.84]]] },
  { id: 'arrowQuad', label: 'Four-way arrow', cat: 'Arrows', closed: true, paths: [[[0.36, 0], [0.64, 0], [0.64, 0.36], [1, 0.36], [1, 0.64], [0.64, 0.64], [0.64, 1], [0.36, 1], [0.36, 0.64], [0, 0.64], [0, 0.36], [0.36, 0.36]]] },
  { id: 'arrowBent', label: 'Bent arrow', cat: 'Arrows', closed: true, paths: [[[0.08, 1], [0.08, 0.3], [0.6, 0.3], [0.6, 0.1], [1, 0.42], [0.6, 0.74], [0.6, 0.54], [0.3, 0.54], [0.3, 1]]] },
  // Flowchart
  { id: 'fcProcess', label: 'Process', cat: 'Flowchart', closed: true, paths: [rect] },
  { id: 'fcDecision', label: 'Decision', cat: 'Flowchart', closed: true, paths: [[[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]]] },
  { id: 'fcTerminator', label: 'Terminator', cat: 'Flowchart', closed: true, paths: [rounded(0.5)] },
  { id: 'fcData', label: 'Data', cat: 'Flowchart', closed: true, paths: [[[0.22, 0], [1, 0], [0.78, 1], [0, 1]]] },
  { id: 'fcDocument', label: 'Document', cat: 'Flowchart', closed: true, paths: [[[0, 0], [1, 0], [1, 0.82], ...wave(0.82, 0.14).map(([u, v]) => [1 - u, v]).slice(1), [0, 0.82]]] },
  { id: 'fcPredefined', label: 'Predefined process', cat: 'Flowchart', closed: true, paths: [rect, [[0.16, 0], [0.16, 1]], [[0.84, 0], [0.84, 1]]] },
  { id: 'fcConnector', label: 'Connector', cat: 'Flowchart', closed: true, paths: [ellipsePts(40)] },
  { id: 'fcDatabase', label: 'Database', cat: 'Flowchart', closed: true, paths: [[[0, 0.14], ...ellipsePts(40).slice(0, 21).map(([u, v]) => [u, 0.14 * v]), [1, 0.86], ...ellipsePts(40).slice(21).map(([u, v]) => [u, 0.86 + 0.14 * v]), [0, 0.14]]] },
  // Stars and banners
  { id: 'star4', label: '4-point star', cat: 'Stars & banners', closed: true, paths: [star(4, 0.32)] },
  { id: 'star5', label: '5-point star', cat: 'Stars & banners', closed: true, paths: [star(5, 0.42)] },
  { id: 'star6', label: '6-point star', cat: 'Stars & banners', closed: true, paths: [star(6, 0.46)] },
  { id: 'star8', label: '8-point star', cat: 'Stars & banners', closed: true, paths: [star(8, 0.52)] },
  { id: 'banner', label: 'Banner', cat: 'Stars & banners', closed: true, paths: [[[0, 0], [1, 0], [0.92, 0.5], [1, 1], [0, 1], [0.08, 0.5]]] },
  { id: 'ribbon', label: 'Ribbon', cat: 'Stars & banners', closed: true, paths: [[[0.1, 0], [0.9, 0], [1, 0.5], [0.9, 1], [0.1, 1], [0, 0.5]], [[0.1, 0], [0.1, 1]], [[0.9, 0], [0.9, 1]]] },
];

export const shapeById = (id) => SHAPES.find((s) => s.id === id) || SHAPES[0];

// Points for one path, mapped from the unit box into the drag rectangle.
export const mapPath = (pts, x1, y1, x2, y2) => {
  const x = Math.min(x1, x2), y = Math.min(y1, y2), w = Math.abs(x2 - x1), h = Math.abs(y2 - y1);
  return pts.map(([u, v]) => [x + u * w, y + v * h]);
};

// SVG for a gallery tile: the same geometry, drawn into a 24x24 box with a small margin.
export const tileSvg = (shape) => {
  const m = 3, s = 24 - m * 2;
  return shape.paths.map((pts) => {
    const d = pts.map(([u, v], i) => `${i ? 'L' : 'M'}${(m + u * s).toFixed(2)} ${(m + v * s).toFixed(2)}`).join(' ');
    return d + (shape.closed ? ' Z' : '');
  });
};
