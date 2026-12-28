import { $ } from './dom.js';
import { state, chart, sceneFor, say } from './runtime.js';
import { clamp, point, signedAngle, readPolar, zenith } from './geometry.js';
import { SNAP_PULSE_MS } from './constants.js';
/** @typedef {import('./types.js').Pixel} Pixel */

/** @param {Pixel|null} pixel @param {number} omega */
function writeReadouts(pixel, omega) {
  if (!state.runtime.scene || !pixel) return;
  const polar = readPolar(pixel, sceneFor());
  $('ra').value = polar.angle.toFixed(1) + '°';
  $('dec').value = polar.dec.toFixed(1) + '°';
  $('radius').value = polar.radius.toFixed(1) + ' u';
  $('velocity').value = omega.toFixed(1) + '°/s';
}
/** @param {Pixel} pixel @param {number} omega */
function updateReticle(pixel, omega) {
  const scene = sceneFor(),
    center = zenith(scene),
    p = readPolar(pixel, scene);
  writeReadouts(pixel, omega);
  $('reticle').setAttribute('visibility', 'visible');
  $('reticle-lines').setAttribute(
    'd',
    `M${center.x} ${center.y} L${pixel.x} ${pixel.y} M${pixel.x - 22} ${pixel.y} H${pixel.x + 22} M${pixel.x} ${pixel.y - 22} V${pixel.y + 22}`,
  );
  const angle = signedAngle(p.angle),
    r = 34,
    a = point(center.x, center.y, r, 0),
    b = point(center.x, center.y, r, -angle);
  $('reticle-arc').setAttribute(
    'd',
    `M${a.join(' ')} A${r} ${r} 0 0 ${angle < 0 ? 1 : 0} ${b.join(' ')}`,
  );
  $('reticle-target').setAttribute('cx', String(pixel.x));
  $('reticle-target').setAttribute('cy', String(pixel.y));
  $('reticle-text').setAttribute(
    'x',
    String(clamp(pixel.x + 25, 12, Math.max(12, scene.width - 115))),
  );
  $('reticle-text').setAttribute('y', String(clamp(pixel.y - 25, 14, scene.height - 12)));
  $('reticle-text').textContent = p.angle.toFixed(1) + '° · ' + p.radius.toFixed(1) + ' u';
  for (const star of state.runtime.stars) {
    const intensity = Math.max(0, 1 - Math.hypot(pixel.x - star.x, pixel.y - star.y) / 80);
    if (intensity === 0 && star.glow === 0) continue;
    star.glow = intensity;
    star.node.setAttribute('opacity', String(Math.min(1, star.opacity + intensity * 0.65)));
    star.node.setAttribute('r', String(star.r + intensity * 1.7));
  }
}
function clearReticle() {
  $('reticle').setAttribute('visibility', 'hidden');
  $('velocity').value = '0.0°/s';
  for (const star of state.runtime.stars)
    if (star.glow !== 0) {
      star.node.setAttribute('opacity', String(star.opacity));
      star.node.setAttribute('r', String(star.r));
      star.glow = 0;
    }
}
/** @param {string} label */
function pulse(label) {
  chart.classList.add('locked');
  say(label);
  if (state.runtime.lockTimer !== null) clearTimeout(state.runtime.lockTimer);
  state.runtime.lockTimer = setTimeout(() => chart.classList.remove('locked'), SNAP_PULSE_MS);
}

export { writeReadouts, updateReticle, clearReticle, pulse };
