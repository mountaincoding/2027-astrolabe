import { AppError } from './errors.js';
import {
  MIN_STOPS,
  MAX_STOPS,
  BASE_EXPORT_DPR,
  MAX_EXPORT_DPR,
  DOWNLOAD_REVOKE_MS,
} from './constants.js';
/** @typedef {CanvasRenderingContext2D} Context */
/** @typedef {import('./types.js').Stop} Stop */
import {
  ICONS,
  ENGRAVING_STROKE,
  ASTRONOMICAL_GOLD,
  isAstronomicalGold,
  validIcon,
} from './symbols.js';
import { ringWords } from './text.js';
import { trajectoryPath } from './geometry.js';
const themes = {
  midnight: {
    bg: '#101823',
    ink: '#ead9b5',
    muted: '#b2a48b',
    gold: '#c9a66b',
    goldText: '#c3a36a',
    light: '#f1d59c',
    dark: '#5d4227',
    lens: '#263742',
    edge: '#111a24',
    plate: '#111a24',
    lensInk: '#e6c88d',
  },
  parchment: {
    bg: '#e7d6ad',
    ink: '#39291a',
    muted: '#665135',
    gold: '#805a2e',
    goldText: '#694619',
    light: '#976b36',
    dark: '#62401e',
    lens: '#f0e2bd',
    edge: '#c2a36d',
    plate: '#ecdbb4',
    lensInk: '#65451f',
  },
};
/** @param {Context} ctx @param {number} x @param {number} y @param {number} x2 @param {number} y2 */
function line(ctx, x, y, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
/** @param {Context} ctx @param {number} x @param {number} y @param {number} r */
function circle(ctx, x, y, r, fill = false) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  fill ? ctx.fill() : ctx.stroke();
}
/** @param {Context} ctx @param {string} text @param {number} max @param {number} size @param {string} family */
function fitting(ctx, text, max, size, family, weight = 'normal') {
  let n = size;
  do {
    ctx.font = `${weight} ${n}px ${family}`;
    if (ctx.measureText(text).width <= max) break;
    n--;
  } while (n > 10);
  return n;
}
/** @param {Context} ctx @param {string} text @param {number} max */
function wrap(ctx, text, max) {
  const lines = [];
  let row = '';
  for (const word of text.split(/\s+/)) {
    const candidate = row ? row + ' ' + word : word;
    if (ctx.measureText(candidate).width > max && row) {
      lines.push(row);
      row = word;
    } else row = candidate;
    if (ctx.measureText(row).width > max) {
      let chunk = '';
      for (const ch of row) {
        if (ctx.measureText(chunk + ch).width > max && chunk) {
          lines.push(chunk);
          chunk = ch;
        } else chunk += ch;
      }
      row = chunk;
    }
  }
  if (row) lines.push(row);
  return lines;
}
/** @param {Context} ctx @param {string} value @param {number} x @param {number} y @param {string} color */
function text(ctx, value, x, y, color) {
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}
/** @type {Map<import('./types.js').Icon,Path2D>} */
const paths = new Map();
/** @param {import('./types.js').Icon} key */
function iconPath(key) {
  if (!paths.has(key)) paths.set(key, new Path2D(ICONS[key]));
  return /** @type {Path2D} */ (paths.get(key));
}
/** @param {Context} ctx @param {Stop} s @param {number} x @param {number} y @param {number} r @param {typeof themes.midnight} p */
function engraving(ctx, s, x, y, r, p) {
  ctx.save();
  ctx.translate(x, y);
  const gradient = ctx.createLinearGradient(-r, -r, r, r);
  for (const [at, col] of /** @type {[number,string][]} */ ([
    [0, '#f0d49c'],
    [0.23, '#8a633a'],
    [0.45, '#cba466'],
    [0.58, '#eed09a'],
    [0.8, '#684825'],
    [1, '#bb955c'],
  ]))
    gradient.addColorStop(at, col);
  ctx.fillStyle = gradient;
  circle(ctx, 0, 0, r, true);
  ctx.strokeStyle = p.dark;
  ctx.lineWidth = 2;
  circle(ctx, 0, 0, r - 3);
  circle(ctx, 0, 0, r - 8);
  for (let a = 0; a < 360; a += 6) {
    const angle = (a * Math.PI) / 180;
    line(
      ctx,
      Math.cos(angle) * (r - 9),
      Math.sin(angle) * (r - 9),
      Math.cos(angle) * (r - 14),
      Math.sin(angle) * (r - 14),
    );
  }
  const inner = r * 0.72,
    lens = ctx.createRadialGradient(-inner * 0.22, -inner * 0.25, 0, 0, 0, inner);
  lens.addColorStop(0, p.lens);
  lens.addColorStop(1, p.edge);
  ctx.fillStyle = lens;
  circle(ctx, 0, 0, inner, true);
  ctx.strokeStyle = p.light;
  circle(ctx, 0, 0, inner);
  const phrase = ringWords(s.ring).join(' · ') + ' · ',
    repeat = Math.max(1, Math.min(7, Math.round(85 / phrase.length))),
    letters = phrase.repeat(repeat),
    size = Math.min(r * 0.1, (2 * Math.PI * r * 0.83) / (letters.length * 0.61));
  ctx.font = `bold ${size}px monospace`;
  ctx.fillStyle = '#392713';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let angle = -Math.PI / 2;
  const widths = [...letters].map((c) => ctx.measureText(c).width),
    total = widths.reduce((a, b) => a + b, 0);
  [...letters].forEach((c, i) => {
    const arc = ((widths[i] ?? 0) / (total || 1)) * 2 * Math.PI;
    const a = angle + arc / 2;
    ctx.save();
    ctx.rotate(a + Math.PI / 2);
    ctx.fillText(c, 0, -r * 0.845);
    ctx.restore();
    angle += arc;
  });
  ctx.save();
  ctx.translate(-inner * 0.77, -inner * 0.77);
  ctx.scale((inner * 1.54) / 100, (inner * 1.54) / 100);
  ctx.strokeStyle =
    isAstronomicalGold(s.icon) && p !== themes.parchment ? ASTRONOMICAL_GOLD : p.lensInk;
  ctx.lineWidth = ENGRAVING_STROKE;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(iconPath(validIcon(s.icon) ? s.icon : 'compass star'));
  ctx.restore();
  ctx.restore();
}
// Logical drawing units are independent of the output backing-store resolution.
// Baseline 1440px is equivalent to 2x a 720px design. Cap at 3x to bound memory.
/** @param {string} ratio */
export function wallpaperDimensions(ratio, dpr = 1) {
  if (!['9:16', '4:5'].includes(ratio))
    throw new AppError('invalid-export', 'Invalid aspect ratio');
  const pixelRatio = Math.min(
    MAX_EXPORT_DPR,
    Math.max(BASE_EXPORT_DPR, Math.ceil(Number.isFinite(dpr) ? dpr : 1)),
  );
  const scale = pixelRatio / BASE_EXPORT_DPR,
    w = 1440,
    h = ratio === '9:16' ? 2560 : 1800;
  return { w, h, scale, width: w * scale, height: h * scale };
}
/** @param {HTMLCanvasElement} canvas @param {Stop[]} stops @param {import('./types.js').Theme} theme @param {string} ratio */
export function renderWallpaper(canvas, stops, theme, ratio, dpr = 1, preview = false) {
  if (!Array.isArray(stops) || stops.length < MIN_STOPS || stops.length > MAX_STOPS)
    throw new AppError('invalid-export', 'Invalid stop count');
  const dimensions = wallpaperDimensions(ratio, dpr);
  if (preview) {
    dimensions.scale = 0.5;
    dimensions.width = dimensions.w * 0.5;
    dimensions.height = dimensions.h * 0.5;
  }
  const { w, h, scale, width, height } = dimensions,
    p = themes[theme] || themes.midnight;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new AppError('canvas-unavailable', 'Canvas unavailable');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(35, 35, w - 70, h - 70);
  ctx.clip();
  let seed = 43;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  ctx.fillStyle = p.gold;
  for (let i = 0; i < 280; i++) {
    ctx.globalAlpha = 0.08 + random() * 0.45;
    circle(ctx, 40 + random() * (w - 80), 40 + random() * (h - 80), 0.4 + random() * 1.7, true);
  }
  const cx = w / 2,
    cy = h / 2;
  ctx.globalAlpha = 0.13;
  ctx.strokeStyle = p.gold;
  ctx.lineWidth = 1;
  for (let r = 100; r < h * 0.65; r += 80) circle(ctx, cx, cy, r);
  for (let a = 0; a < 360; a += 15) {
    const t = (a * Math.PI) / 180;
    line(ctx, cx, cy, cx + Math.cos(t) * h, cy + Math.sin(t) * h);
  }
  ctx.globalAlpha = 0.32;
  for (const r of [460, 475, 490, 510, 265, 280, 305]) circle(ctx, cx, cy, r);
  for (let a = 0; a < 360; a += 3) {
    const t = (a * Math.PI) / 180,
      r = 510,
      q = r + (a % 15 === 0 ? 16 : 6);
    line(
      ctx,
      cx + Math.cos(t) * r,
      cy + Math.sin(t) * r,
      cx + Math.cos(t) * q,
      cy + Math.sin(t) * q,
    );
  }
  ctx.restore();
  ctx.strokeStyle = p.gold;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(35, 35, w - 70, h - 70);
  ctx.globalAlpha = 0.35;
  ctx.strokeRect(45, 45, w - 90, h - 90);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '20px monospace';
  text(ctx, 'vision board project for handshake ai', 88, 92, p.goldText);
  ctx.font = '84px Georgia';
  text(ctx, '2027 astrolabe', 85, 180, p.ink);
  ctx.font = 'italic 33px Georgia';
  text(ctx, 'a roadmap for the year ahead', 90, 229, p.muted);
  const start = 290,
    end = h - 112,
    row = (end - start) / stops.length,
    r = Math.min(row * 0.32, 150);
  const centers = stops.map((_, i) => ({
    x: i % 2 === 0 ? 320 : 1120,
    y: start + row * (i + 0.5),
  }));
  ctx.strokeStyle = p.gold;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.65;
  ctx.stroke(new Path2D(trajectoryPath(centers)));
  ctx.globalAlpha = 1;
  // Zenith and fine targeting reticles belong to the exported artwork as well.
  ctx.strokeStyle = p.gold;
  ctx.lineWidth = 1.2;
  ctx.globalAlpha = 0.7;
  circle(ctx, cx, cy, 27);
  circle(ctx, cx, cy, 11);
  line(ctx, cx - 38, cy, cx + 38, cy);
  line(ctx, cx, cy - 38, cx, cy + 38);
  ctx.fillStyle = p.gold;
  circle(ctx, cx, cy, 3, true);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.font = '15px monospace';
  text(ctx, 'zenith', cx, cy + 47, p.goldText);
  for (const [i, s] of stops.entries()) {
    const center = centers[i];
    if (!center) throw new AppError('invalid-export', 'Missing wallpaper center');
    const { x, y } = center,
      d = i === stops.length - 1 ? r * 1.08 : r;
    ctx.strokeStyle = p.gold;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.52;
    circle(ctx, x, y, d + 14);
    line(ctx, x - d - 25, y, x - d - 5, y);
    line(ctx, x + d + 5, y, x + d + 25, y);
    line(ctx, x, y - d - 25, x, y - d - 5);
    line(ctx, x, y + d + 5, x, y + d + 25);
    ctx.globalAlpha = 1;
    engraving(ctx, s, x, y, d, p);
    // Keep a clear central gutter for the zenith and trajectory.
    const tx = i % 2 === 0 ? 1055 : 385,
      tw = 570,
      blocks = [];
    const call = s.callsign || 'unnamed stop',
      headline = s.headline || 'untitled';
    const callSize = fitting(ctx, call, tw, 24, 'monospace');
    blocks.push({
      lines: [call],
      font: `${callSize}px monospace`,
      height: callSize * 1.25,
      color: p.goldText,
    });
    const headSize = fitting(ctx, headline, tw, 46, 'Georgia', 'bold');
    blocks.push({
      lines: [headline],
      font: `bold ${headSize}px Georgia`,
      height: headSize * 1.25,
      color: p.ink,
    });
    let noteSize = Math.min(33, Math.floor(row * 0.12));
    /** @type {string[]} */ let notes = [];
    for (; noteSize >= 8; noteSize--) {
      ctx.font = `${noteSize}px Georgia`;
      notes = s.notes.flatMap((n) => wrap(ctx, n, tw - 26));
      if (
        notes.length * noteSize * 1.24 + callSize * 1.25 + headSize * 1.25 + 48 < row * 0.91 ||
        noteSize === 8
      )
        break;
    }
    if (notes.length)
      blocks.push({
        lines: notes,
        font: `${noteSize}px Georgia`,
        height: noteSize * 1.24,
        color: p.muted,
      });
    const blockHeight =
      blocks.reduce((n, b) => n + b.lines.length * b.height, 0) + 10 * (blocks.length - 1);
    const plateX = tx - tw / 2 - 15,
      plateY = y - blockHeight / 2 - 14;
    ctx.fillStyle = p.plate;
    ctx.fillRect(plateX, plateY, tw + 30, blockHeight + 28);
    ctx.strokeStyle = p.gold;
    ctx.globalAlpha = 0.5;
    ctx.strokeRect(plateX, plateY, tw + 30, blockHeight + 28);
    ctx.globalAlpha = 1;
    let yy = y - blockHeight / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const b of blocks) {
      ctx.font = b.font;
      for (const l of b.lines) {
        text(ctx, l, tx, yy + b.height / 2, b.color);
        yy += b.height;
      }
      yy += 10;
    }
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '20px monospace';
  text(ctx, 'polar axis · 2027', w / 2, h - 60, p.muted);
  return { ...dimensions, centers };
}
// On-demand rendering, not an idle animation loop.
/** @param {Stop[]} stops @param {import('./types.js').Theme} theme @param {string} ratio */
export async function exportWallpaper(stops, theme, ratio) {
  const canvas = document.createElement('canvas');
  renderWallpaper(canvas, stops, theme, ratio, window.devicePixelRatio);
  const blob = await /** @type {Promise<Blob>} */ (
    new Promise((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new AppError('png-encoding', 'PNG encoding failed'))),
        'image/png',
      ),
    )
  );
  const url = URL.createObjectURL(blob),
    link = document.createElement('a');
  try {
    link.href = url;
    link.download = `2027-astrolabe-${ratio.replace(':', 'x')}.png`;
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_REVOKE_MS);
  }
}
