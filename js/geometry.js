import {
  FULL_TURN,
  POSITION_EPSILON,
  RAY_EPSILON,
  VIEWPORT_HEIGHT,
  SNAP_ANGLES,
  SNAP_ANGLE_TOLERANCE,
  SNAP_MIN_DISTANCE,
  SNAP_ORBIT_TOLERANCE,
  SNAP_SPIRAL_TOLERANCE,
  GOLDEN_RATIO,
} from './constants.js';
/** @typedef {import('./types.js').Pixel} Pixel */
/** @typedef {import('./types.js').Size} Size */
/** @typedef {import('./types.js').Bounds} Bounds */
/** @typedef {import('./types.js').PolarPosition} PolarPosition */
// Pure zenith-relative geometry. Pixel values exist only at the view boundary.
/** @param {number} value @param {number} min @param {number} max */
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
/** @param {number} degrees */
export const rad = (degrees) => (degrees * Math.PI) / 180;
/** @param {number} radians */
export const deg = (radians) => (radians * 180) / Math.PI;
/** @param {number} angle */
export const wrapAngle = (angle) =>
  angle >= 0 && angle < FULL_TURN ? angle : ((angle % FULL_TURN) + FULL_TURN) % FULL_TURN;
/** @param {number} angle */
export const signedAngle = (angle) => ((angle + 540) % FULL_TURN) - 180;
/** @param {number} cx @param {number} cy @param {number} radius @param {number} angle @returns {[number,number]} */
export const point = (cx, cy, radius, angle) => [
  cx + radius * Math.cos(rad(angle)),
  cy + radius * Math.sin(rad(angle)),
];
/** @param {Size} scene */
export const zenith = ({ width, height }) => ({ x: width / 2, y: height / 2 });

/** @param {Size} scene @param {Size} dial @param {Size} plate @returns {Bounds} */
export function safeBounds(scene, dial, plate) {
  const halfWidth = Math.max(dial.width, plate.width) / 2;
  const halfHeight = dial.height / 2;
  const margin = Math.min(16, scene.width * 0.03);
  // Place the entire nameplate, not just the dial, within the chart.
  const bounds = {
    left: Math.min(scene.width / 2, halfWidth + margin),
    right: Math.max(scene.width / 2, scene.width - halfWidth - margin),
    top: Math.min(scene.height / 2, halfHeight + 32),
    bottom: Math.max(scene.height / 2, scene.height - halfHeight - plate.height - 35),
  };
  return bounds;
}

/** @param {Size} scene @param {Bounds} bounds @param {number} angle */
export function rayReach(scene, bounds, angle) {
  const center = zenith(scene),
    dx = Math.cos(rad(angle)),
    dy = -Math.sin(rad(angle));
  const hits = [];
  if (dx > RAY_EPSILON) hits.push((bounds.right - center.x) / dx);
  if (dx < -RAY_EPSILON) hits.push((bounds.left - center.x) / dx);
  if (dy > RAY_EPSILON) hits.push((bounds.bottom - center.y) / dy);
  if (dy < -RAY_EPSILON) hits.push((bounds.top - center.y) / dy);
  return Math.max(0, Math.min(...hits));
}

/** @param {PolarPosition} position @param {Size} scene @param {Bounds} bounds @returns {Pixel} */
export function projectPolar(position, scene, bounds) {
  const center = zenith(scene);
  const radius = clamp(position.radius, 0, 1) * rayReach(scene, bounds, position.angle);
  const [x, y] = point(center.x, center.y, radius, -position.angle);
  return { x, y };
}

/** @param {Pixel} pixel @param {Size} scene @param {Bounds} bounds @returns {PolarPosition} */
export function normalizePoint(pixel, scene, bounds, previousAngle = 0) {
  const center = zenith(scene),
    dx = pixel.x - center.x,
    dy = center.y - pixel.y;
  const distance = Math.hypot(dx, dy);
  const angle =
    distance < POSITION_EPSILON ? wrapAngle(previousAngle) : wrapAngle(deg(Math.atan2(dy, dx)));
  const reach = rayReach(scene, bounds, angle);
  return { angle, radius: reach > POSITION_EPSILON ? clamp(distance / reach, 0, 1) : 0 };
}

/** @param {Pixel} pixel @param {Size} scene */
export function readPolar(pixel, scene) {
  const center = zenith(scene),
    dx = pixel.x - center.x,
    dy = center.y - pixel.y;
  const r = Math.hypot(dx, dy),
    unit = Math.max(1, Math.min(scene.width, scene.height) / 2);
  const angle = r < POSITION_EPSILON ? 0 : wrapAngle(deg(Math.atan2(dy, dx)));
  return {
    angle,
    dec: clamp((dy / Math.max(1, scene.height / 2)) * 90, -90, 90),
    radius: (r / unit) * 100,
    distance: r,
  };
}

/** @param {Pixel[]} points */
export function trajectoryPath(points) {
  let previous = points[0];
  if (!previous) return '';
  let path = `M${previous.x} ${previous.y}`;
  for (const current of points.slice(1)) {
    const mid = (previous.x + current.x) / 2;
    path += ` C${mid} ${previous.y},${mid} ${current.y},${current.x} ${current.y}`;
    previous = current;
  }
  return path;
}

/** @param {Pixel} pixel @param {Pixel[]} others @param {Size} scene @param {Bounds} bounds */
export function harmonicSnap(pixel, others, scene, bounds) {
  const center = zenith(scene),
    a = readPolar(pixel, scene);
  const scale = Math.max(1, Math.min(scene.width, scene.height) / VIEWPORT_HEIGHT);
  if (a.distance < SNAP_MIN_DISTANCE * scale) return null;
  for (const other of others) {
    const b = readPolar(other, scene);
    if (b.distance < SNAP_MIN_DISTANCE * scale) continue;
    const delta = signedAngle(a.angle - b.angle);
    const candidates = [];
    for (const target of SNAP_ANGLES) {
      if (Math.abs(Math.abs(delta) - target) < SNAP_ANGLE_TOLERANCE)
        candidates.push({
          angle: b.angle + Math.sign(delta) * target,
          distance: a.distance,
          label: `alignment locked · harmonic ${target}° arc`,
        });
    }
    if (Math.abs(a.distance - b.distance) < SNAP_ORBIT_TOLERANCE * scale)
      candidates.push({
        angle: a.angle,
        distance: b.distance,
        label: 'alignment locked · shared orbit',
      });
    const ratio = GOLDEN_RATIO ** (Math.abs(delta) / 90);
    const r = a.distance > b.distance ? b.distance * ratio : b.distance / ratio;
    if (Math.abs(a.distance - r) < SNAP_SPIRAL_TOLERANCE * scale)
      candidates.push({
        angle: a.angle,
        distance: r,
        label: 'alignment locked · golden ratio spiral',
      });
    for (const candidate of candidates) {
      if (candidate.distance > rayReach(scene, bounds, candidate.angle) + 0.01) continue;
      const [x, y] = point(center.x, center.y, candidate.distance, -candidate.angle);
      return { x, y, label: candidate.label };
    }
  }
  return null;
}

/** @typedef {{halfWidth:number,top:number,bottom:number}} Footprint */
/** @typedef {{center:Pixel,footprint:Footprint}} OccupiedDial */
const COLLISION_GAP_PX = 8;
const COLLISION_EPSILON = 1e-6;

/** @param {Size} dial @param {Size} plate @returns {Footprint} */
export function dialFootprint(dial, plate) {
  return {
    halfWidth: Math.max(dial.width, plate.width) / 2,
    top: dial.height / 2,
    bottom: dial.height / 2 + plate.height + 9,
  };
}

/** @param {Pixel} pixel @param {Footprint} footprint @param {OccupiedDial[]} occupied */
export function overlapsDial(pixel, footprint, occupied) {
  return occupied.some(
    ({ center, footprint: other }) =>
      Math.abs(pixel.x - center.x) < footprint.halfWidth + other.halfWidth + COLLISION_GAP_PX &&
      pixel.y - footprint.top < center.y + other.bottom + COLLISION_GAP_PX &&
      pixel.y + footprint.bottom > center.y - other.top - COLLISION_GAP_PX,
  );
}

/**
 * Find the closest clear center using a bounded set of obstacle edges. The requested center wins if clear;
 * deterministic tie breaking avoids jitter across re-layouts.
 * @param {Pixel} desired @param {Bounds} bounds @param {Footprint} footprint @param {OccupiedDial[]} occupied
 * @returns {Pixel|null}
 */
export function avoidCollision(desired, bounds, footprint, occupied) {
  const origin = {
    x: clamp(desired.x, bounds.left, bounds.right),
    y: clamp(desired.y, bounds.top, bounds.bottom),
  };
  if (!overlapsDial(origin, footprint, occupied)) return origin;
  // The nearest clear point lies on a boundary of the forbidden rectangles or
  // their intersections. Test those edges instead of scanning a pixel grid.
  const xs = new Set([origin.x, bounds.left, bounds.right]);
  const ys = new Set([origin.y, bounds.top, bounds.bottom]);
  for (const { center, footprint: other } of occupied) {
    const horizontal = footprint.halfWidth + other.halfWidth + COLLISION_GAP_PX + COLLISION_EPSILON;
    xs.add(clamp(center.x - horizontal, bounds.left, bounds.right));
    xs.add(clamp(center.x + horizontal, bounds.left, bounds.right));
    ys.add(
      clamp(
        center.y - other.top - footprint.bottom - COLLISION_GAP_PX - COLLISION_EPSILON,
        bounds.top,
        bounds.bottom,
      ),
    );
    ys.add(
      clamp(
        center.y + other.bottom + footprint.top + COLLISION_GAP_PX + COLLISION_EPSILON,
        bounds.top,
        bounds.bottom,
      ),
    );
  }
  /** @type {Pixel|null} */ let best = null;
  let distance = Infinity;
  for (const y of ys)
    for (const x of xs) {
      const candidate = { x, y },
        delta = Math.hypot(x - origin.x, y - origin.y);
      if (delta < distance && !overlapsDial(candidate, footprint, occupied)) {
        best = candidate;
        distance = delta;
      }
    }
  return best;
}
