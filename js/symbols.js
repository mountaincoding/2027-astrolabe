// All geometry is authored locally. No markup or paths are taken from user input.
export const SVG_NS = 'http://www.w3.org/2000/svg';
// Astronomical engravings are generated from mathematical primitives, then
// used unchanged by SVG dials and the canvas renderer.
const TAU = 2 * Math.PI;
/** @param {number} n */
const fmt = (n) => Number(n.toFixed(3));
/** @param {number} x @param {number} y */
const xy = (x, y) => `${fmt(x)} ${fmt(y)}`;
/** @param {number} x @param {number} y @param {number} r @param {number} a @returns {[number,number]} */
const polar = (x, y, r, a) => [x + r * Math.cos(a), y + r * Math.sin(a)];
/** @param {[number,number]} p */
const position = (p) => xy(...p);
/** @param {[number,number]} a @param {[number,number]} b */
const line = (a, b) => `M${position(a)} L${position(b)}`;
/** @param {[number,number][]} points */
const poly = (points, close = false) => 'M' + points.map(position).join(' L') + (close ? ' Z' : '');
/** @param {number} x @param {number} y @param {number} r */
const circle = (x, y, r) =>
  `M${xy(x + r, y)} A${fmt(r)} ${fmt(r)} 0 1 0 ${xy(x - r, y)} A${fmt(r)} ${fmt(r)} 0 1 0 ${xy(x + r, y)} Z`;
/** @param {number} x @param {number} y @param {number} r */
const cross = (x, y, r) => line([x - r, y], [x + r, y]) + ' ' + line([x, y - r], [x, y + r]);
/** @param {number} x @param {number} y @param {number} r */
const diamond = (x, y, r) =>
  poly(
    [
      [x, y - r],
      [x + r, y],
      [x, y + r],
      [x - r, y],
    ],
    true,
  );
/** @param {number} x @param {number} y @param {number} r @param {number} count */
const ticks = (x, y, r, count, major = 6) =>
  Array.from({ length: count }, (_, i) => {
    const a = (i * TAU) / count - Math.PI / 2;
    return line(polar(x, y, r, a), polar(x, y, r - (i % major === 0 ? 4 : 1.7), a));
  }).join(' ');
const frame = (count = 72) =>
  [circle(50, 50, 47), circle(50, 50, 42.7), ticks(50, 50, 46, count)].join(' ');
/** @param {number} x @param {number} y @param {number} r @param {number} a @param {number} b */
const arc = (x, y, r, a, b) =>
  `M${position(polar(x, y, r, a))} A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${position(polar(x, y, r, b))}`;
function lunarDiagram() {
  const orbit = 30.5,
    radius = 7.05,
    phases = 8,
    cx = 50,
    cy = 50;
  const centers = Array.from({ length: phases }, (_, i) =>
    polar(cx, cy, orbit, (i * TAU) / phases - Math.PI / 2),
  );
  const parts = [frame(72), circle(cx, cy, 20.2), circle(cx, cy, 40.1)];
  // The orbit is a true circle, interrupted only by the eight phase discs.
  const gap = 2 * Math.asin(radius / (2 * orbit)) + 0.012;
  for (const [i, [x, y]] of centers.entries()) {
    const a = (i * TAU) / phases - Math.PI / 2;
    parts.push(arc(cx, cy, orbit, a + gap, a + TAU / phases - gap));
    const next = centers[(i + 1) % phases];
    if (!next) throw new Error('Lunar orbit is incomplete');
    const [nx, ny] = next;
    // Common external tangent to the two consecutive lunar circles.
    const mid = a + TAU / (2 * phases),
      dx = radius * Math.cos(mid),
      dy = radius * Math.sin(mid);
    parts.push(line([x + dx, y + dy], [nx + dx, ny + dy]));
  }
  for (const [i, [x, y]] of centers.entries()) {
    const phase = (i * TAU) / phases,
      waxing = i <= 4,
      cos = Math.cos(phase);
    parts.push(circle(x, y, radius));
    // An orthographic terminator. The illuminated region is engraved with
    // monoline hatch strokes instead of a filled silhouette or shading.
    if (i !== 0 && i !== 4) {
      /** @type {[number,number][]} */
      const pts = Array.from({ length: 49 }, (_, j) => {
        const t = -Math.PI / 2 + (j * Math.PI) / 48;
        return [x + (waxing ? 1 : -1) * cos * radius * Math.cos(t), y + radius * Math.sin(t)];
      });
      parts.push(poly(pts));
    }
    if (i !== 0) {
      for (let h = -5; h <= 5; h++) {
        const yy = h * 1.03,
          half = Math.sqrt(radius * radius - yy * yy);
        const left = waxing ? cos * half : -half,
          right = waxing ? half : -cos * half;
        if (right - left > 0.7)
          parts.push(line([x + left + 0.36, y + yy], [x + right - 0.36, y + yy]));
      }
    }
    if (i === 4) {
      // Short rays mark opposition/full moon without introducing a heavy fill.
      for (let j = 0; j < 8; j++) {
        const a = (j * TAU) / 8;
        parts.push(line(polar(x, y, radius + 0.8, a), polar(x, y, radius + 2, a)));
      }
    }
  }
  // A central celestial crosshair and engraved coordinate subdivisions.
  parts.push(circle(cx, cy, 12.8), circle(cx, cy, 9.3), circle(cx, cy, 1.75));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    parts.push(line(polar(cx, cy, 2.3, a), polar(cx, cy, 18.1, a)));
  }
  for (let i = 0; i < 24; i++) {
    const a = (i * TAU) / 24;
    parts.push(line(polar(cx, cy, 12.8, a), polar(cx, cy, i % 3 === 0 ? 10.4 : 11.6, a)));
  }
  return parts.join(' ');
}

// Sample the mathematical involute on either flank of each tooth. The shared
// module and pitch radii make the illustrated gears mesh coherently.
/** @param {number} x @param {number} y @param {number} teeth @param {number} pitch */
function involuteGear(x, y, teeth, pitch, phase = 0) {
  const module = (2 * pitch) / teeth,
    root = pitch - 1.25 * module,
    tip = pitch + module;
  const alpha = (20 * Math.PI) / 180,
    base = pitch * Math.cos(alpha);
  /** @param {number} r */
  const inv = (r) => {
    const a = Math.acos(Math.min(1, base / r));
    return Math.tan(a) - a;
  };
  const pitchInv = inv(pitch),
    step = TAU / teeth;
  /** @param {number} r */
  const half = (r) => Math.PI / (2 * teeth) + pitchInv - inv(Math.max(base, r));
  const pts = [];
  for (let i = 0; i < teeth; i++) {
    const center = phase + i * step;
    const h0 = half(Math.max(root, base)),
      ht = half(tip);
    pts.push(polar(x, y, root, center - step / 2), polar(x, y, root, center - h0));
    for (let j = 0; j <= 4; j++) {
      const r = Math.max(root, base) + ((tip - Math.max(root, base)) * j) / 4;
      pts.push(polar(x, y, r, center - half(r)));
    }
    pts.push(polar(x, y, tip, center), polar(x, y, tip, center + ht));
    for (let j = 3; j >= 0; j--) {
      const r = Math.max(root, base) + ((tip - Math.max(root, base)) * j) / 4;
      pts.push(polar(x, y, r, center + half(r)));
    }
    pts.push(polar(x, y, root, center + h0), polar(x, y, root, center + step / 2));
  }
  return poly(pts, true);
}
/** @param {number} x @param {number} y @param {number} teeth @param {number} pitch */
function wheel(x, y, teeth, pitch, phase = 0, spokes = 4) {
  const module = (2 * pitch) / teeth,
    outer = pitch - 1.8 * module,
    hub = Math.max(1.5, pitch * 0.22);
  const parts = [
    involuteGear(x, y, teeth, pitch, phase),
    circle(x, y, outer),
    circle(x, y, hub),
    circle(x, y, hub * 0.47),
  ];
  for (let i = 0; i < spokes; i++) {
    const a = (i * TAU) / spokes + phase;
    for (const sign of [-1, 1])
      parts.push(line(polar(x, y, hub, a + sign * 0.2), polar(x, y, outer, a + sign * 0.1)));
  }
  return parts.join(' ');
}
function antikythera() {
  /** @type {[number,number]} */ const main = [40, 56];
  /** @type {[number,number]} */ const upper = [40, 23.5];
  /** @type {[number,number]} */ const right = [73.5, 45];
  const mainPitch = 20,
    upperPitch = 12.5,
    rightPitch = 15;
  return [
    frame(60),
    arc(50, 50, 39, Math.PI * 1.05, Math.PI * 1.48),
    arc(50, 50, 39, Math.PI * 0.04, Math.PI * 0.42),
    .../** @type {[number,number][]} */ ([
      [50, 10],
      [10, 50],
      [90, 50],
      [50, 90],
    ]).map(([x, y]) => cross(x, y, 1.8)),
    involuteGear(...main, 40, mainPitch, 0.035),
    circle(...main, 17.7),
    circle(...main, 15.6),
    wheel(...upper, 25, upperPitch, 0.18, 4),
    wheel(...right, 30, rightPitch, 0.07, 5),
    wheel(...main, 14, 4.2, 0.09, 0),
    wheel(33.1, 62.9, 18, 5.5, 0.05, 2),
    wheel(46.9, 49.1, 18, 5.5, 0.24, 2),
    line([35, 45], [45, 67]),
    line([29, 58], [51, 54]),
    // Bearing calibration around each shaft; an open, tapered alidade points
    // into the lower sector without obscuring the planetary gearing.
    ...[upper, right].map(([x, y]) => cross(x, y, 3.3)),
    poly(
      [
        [44, 59],
        [73, 77],
        [76, 80],
        [72, 79],
        [43, 61],
      ],
      true,
    ),
    line([73, 77], [79, 82]),
    circle(79, 82, 1.2),
  ].join(' ');
}
function armillary() {
  // A true orthographic projection of spherical rings. The north polar axis
  // is twenty-five degrees off vertical, viewed from above the equatorial plane.
  /** @param {number} d */ const radians = (d) => (d * Math.PI) / 180;
  const tilt = radians(24),
    altitude = radians(28);
  /** @typedef {[number,number,number]} Vec3 */
  /** @param {Vec3} a @param {Vec3} b @returns {Vec3} */
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  /** @param {Vec3} a @param {number} k @returns {Vec3} */
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  /** @param {Vec3} a @param {Vec3} b */
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  /** @param {Vec3} a @param {Vec3} b @returns {Vec3} */
  const vectorCross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  /** @param {Vec3} a */
  const unit = (a) => mul(a, 1 / Math.hypot(...a));
  /** @type {Vec3} */
  const axis = [
    Math.sin(tilt) * Math.cos(altitude),
    -Math.cos(tilt) * Math.cos(altitude),
    Math.sin(altitude),
  ];
  /** @type {Vec3} */
  const leftRight = [Math.cos(tilt), Math.sin(tilt), 0];
  const depth = vectorCross(axis, leftRight);
  const eclipticNormal = add(
    mul(axis, Math.cos(radians(23.44))),
    mul(leftRight, -Math.sin(radians(23.44))),
  );
  /** @typedef {{normal:Vec3,radius:number,lat:number,width:number,kind:string,a:Vec3,b:Vec3}} Band */
  /** @type {Band[]} */
  const bands = [];
  /** @param {Vec3} normal @param {number} radius @param {number} lat @param {number} width @param {string} kind */
  function band(normal, radius, lat, width, kind, seed = axis) {
    // Pick a perpendicular basis within the ring plane.
    let a = vectorCross(normal, seed);
    if (Math.hypot(...a) < 0.01) a = vectorCross(normal, depth);
    a = unit(a);
    const b = vectorCross(normal, a);
    bands.push({ normal, radius, lat, width, kind, a, b });
  }
  // Thin outer meridian hoops, equator and tropics, with the obliquity
  // of the ecliptic represented by its actual 23.44 degree inclination.
  band(depth, 40.5, 0, radians(1.45), 'meridian');
  band(
    add(mul(depth, Math.cos(radians(65))), mul(leftRight, Math.sin(radians(65)))),
    39.8,
    0,
    radians(1.15),
    'meridian',
  );
  band(axis, 38.8, 0, radians(1.25), 'equator', depth);
  band(axis, 38.6, radians(23.44), radians(0.6), 'tropic', depth);
  band(axis, 38.6, radians(-23.44), radians(0.6), 'tropic', depth);
  band(eclipticNormal, 39.9, 0, radians(2.9), 'ecliptic', depth);
  /** @param {Band} b @param {number} angle */
  function onBand(b, angle, lat = b.lat) {
    return add(
      mul(b.normal, b.radius * Math.sin(lat)),
      mul(add(mul(b.a, Math.cos(angle)), mul(b.b, Math.sin(angle))), b.radius * Math.cos(lat)),
    );
  }
  /** @param {Vec3} p @returns {[number,number]} */
  const project = (p) => [50 + p[0], 50 + p[1]];
  // Interrupt the rear trace where the front face of another brass band
  // covers it. This is geometric occlusion, not filled or thick artwork.
  /** @param {Vec3} point @param {Band|null} owner */
  function visible(point, owner) {
    for (const b of bands) {
      if (b === owner) continue;
      const z2 = b.radius * b.radius - point[0] * point[0] - point[1] * point[1];
      if (z2 <= 0) continue;
      const z = Math.sqrt(z2);
      if (z < point[2] + 0.9) continue;
      const latitude = Math.asin(
        Math.max(-1, Math.min(1, dot([point[0], point[1], z], b.normal) / b.radius)),
      );
      if (Math.abs(latitude - b.lat) < b.width + radians(0.45)) return false;
    }
    return true;
  }
  const parts = [];
  /** @param {Band|null} owner @param {Vec3[]} points */
  function trace(owner, points) {
    /** @type {[number,number][]} */
    let run = [];
    const flush = () => {
      if (run.length > 1) parts.push(poly(run));
      run = [];
    };
    for (const p of points) {
      if (visible(p, owner)) run.push(project(p));
      else flush();
    }
    flush();
  }
  // The rod passes through the geometric center and projects beyond both
  // polar bearings. Parallel half-unit edges describe its slender profile.
  const rodSide = unit([axis[1], -axis[0], 0]);
  for (const sign of [-1, 1]) {
    const points = Array.from({ length: 181 }, (_, i) =>
      add(mul(axis, -47 + (i * 94) / 180), mul(rodSide, sign * 0.53)),
    );
    trace(null, points);
  }
  for (const sign of [-1, 1]) {
    const end = mul(axis, sign * 47),
      bearing = mul(axis, sign * 40.8);
    parts.push(line(project(add(end, mul(rodSide, -0.53))), project(add(end, mul(rodSide, 0.53)))));
    parts.push(circle(...project(bearing), 1.75), circle(...project(end), 1.1));
  }
  // Each ring is drawn as an open metal band, with the narrow tropic
  // circles as single mathematical engraving lines.
  for (const b of bands) {
    const edges = b.kind === 'tropic' ? [b.lat] : [b.lat - b.width, b.lat + b.width];
    for (const lat of edges) {
      const points = Array.from({ length: 361 }, (_, i) => onBand(b, (i * TAU) / 360, lat));
      trace(b, points);
    }
    if (b.kind === 'ecliptic') {
      for (let i = 0; i < 72; i++) {
        const a = (i * TAU) / 72,
          from = b.lat - b.width,
          to = from + (i % 6 === 0 ? 1.84 : 1.02) * b.width;
        trace(
          b,
          Array.from({ length: 7 }, (_, j) => onBand(b, a, from + ((to - from) * j) / 6)),
        );
      }
    }
  }
  parts.push(circle(50, 50, 1.35));
  return parts.join(' ');
}

function windrose() {
  const points = Array.from({ length: 32 }, (_, i) => {
    const a = (i * TAU) / 32 - Math.PI / 2;
    const r = i % 2 ? 18 : i % 8 === 0 ? 39.5 : i % 4 === 0 ? 34.5 : 29.5;
    return polar(50, 50, r, a);
  });
  return [
    frame(72),
    circle(50, 50, 36.5),
    circle(50, 50, 26),
    circle(50, 50, 14),
    circle(50, 50, 6),
    poly(points, true),
    ...Array.from({ length: 16 }, (_, i) => {
      const a = (i * TAU) / 16 - Math.PI / 2;
      const tip = points[i * 2];
      if (!tip) throw new Error('Windrose is incomplete');
      return line(polar(50, 50, 6, a), tip);
    }),
    ...Array.from({ length: 4 }, (_, i) => {
      const a = (i * Math.PI) / 2 - Math.PI / 2;
      return diamond(...polar(50, 50, 40.6, a), 1.2);
    }),
    cross(50, 50, 9),
    circle(50, 50, 2),
  ].join(' ');
}
export const ENGRAVING_STROKE = 0.58;
export const ASTRONOMICAL_GOLD = '#E5D9B6';
/** @param {unknown} key */
export const isAstronomicalGold = (key) => key === 'moon' || key === 'calipers';
/** @type {Readonly<Partial<Record<import('./types.js').Icon,string>>>} */
export const ICON_LABELS = Object.freeze({
  moon: 'lunar phases',
  gears: 'antikythera',
  calipers: 'armillary sphere',
  'compass star': 'celestial windrose',
});
export const ICONS = Object.freeze({
  moon: lunarDiagram(),
  gears: antikythera(),
  calipers: armillary(),
  'compass star': windrose(),
  hourglass:
    'M27 13 H73 V20 H27 Z M27 80 H73 V87 H27 Z M31 20 C31 34 41 44 50 50 C59 56 69 66 69 80 M69 20 C69 34 59 44 50 50 C41 56 31 66 31 80 M36 75 L50 58 64 75 Z M39 29 H61 L50 41 Z M50 4 A46 46 0 1 0 50 96 A46 46 0 1 0 50 4',
  flame:
    'M51 8 C60 30 32 34 35 54 C18 42 16 67 30 81 C43 97 70 90 78 70 C86 47 63 34 65 21 C57 31 57 16 51 8 Z M50 44 C61 60 39 63 43 76 C48 88 64 81 64 68 C64 58 56 53 50 44 Z M50 3 A47 47 0 1 0 50 97 A47 47 0 1 0 50 3',
  wave: 'M8 62 Q20 44 35 58 T63 58 T92 58 M8 74 Q20 56 35 70 T63 70 T92 70 M8 86 Q20 68 35 82 T63 82 T92 82 M50 13 A17 17 0 1 0 50 47 A17 17 0 1 0 50 13 M50 6 V1 M31 13 L26 7 M69 13 L74 7 M25 30 H17 M75 30 H83',
  mountain:
    'M7 79 L35 25 51 55 65 12 94 79 Z M25 43 L35 25 44 44 35 39 Z M57 35 L65 12 76 37 65 30 Z M17 87 H83 M15 92 H85 M18 13 L21 20 28 23 21 26 18 33 15 26 8 23 15 20 Z M85 13 L87 18 92 20 87 22 85 27 83 22 78 20 83 18 Z',
});
export const iconKeys = Object.freeze(
  /** @type {import('./types.js').Icon[]} */ (Object.keys(ICONS)),
);
/** @param {unknown} key @returns {key is import('./types.js').Icon} */
export const validIcon = (key) => typeof key === 'string' && Object.hasOwn(ICONS, key);
/** @template {keyof SVGElementTagNameMap} Tag @param {Tag} tag @param {Record<string,string|number|boolean>} attrs @returns {SVGElementTagNameMap[Tag]} */
export function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  return el;
}
/** @param {unknown} key */
export function engraving(key) {
  const svg = svgEl('svg', { viewBox: '0 0 100 100', class: 'engraving', 'aria-hidden': 'true' });
  const icon = validIcon(key) ? key : 'compass star';
  svg.append(
    svgEl('path', {
      d: ICONS[icon],
      'stroke-width': ENGRAVING_STROKE,
      fill: 'none',
      ...(isAstronomicalGold(icon)
        ? { class: 'astronomical-gold', stroke: ASTRONOMICAL_GOLD }
        : {}),
    }),
  );
  return svg;
}
