import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'extension', 'icons');
const SIZES = [16, 48, 128];

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([lenBuf, combined, crcBuf]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filter: None
    const srcStart = y * width * 4;
    const dstStart = y * (width * 4 + 1) + 1;
    for (let x = 0; x < width * 4; x++) {
      raw[dstStart + x] = rgba[srcStart + x];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([signature, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function mixRgb(c1, c2, t) {
  return [mix(c1[0], c2[0], t), mix(c1[1], c2[1], t), mix(c1[2], c2[2], t)];
}

function blendOver(dst, srcRgb, srcAlpha) {
  const a = clamp01(srcAlpha);
  dst[0] = mix(dst[0], srcRgb[0], a);
  dst[1] = mix(dst[1], srcRgb[1], a);
  dst[2] = mix(dst[2], srcRgb[2], a);
  dst[3] = a + dst[3] * (1 - a);
}

function addGlow(dst, srcRgb, intensity) {
  const k = Math.max(0, intensity);
  dst[0] = Math.min(255, dst[0] + srcRgb[0] * k);
  dst[1] = Math.min(255, dst[1] + srcRgb[1] * k);
  dst[2] = Math.min(255, dst[2] + srcRgb[2] * k);
}

// Signed distance to a rounded rectangle centered at (0, 0)
function sdRoundedBox(px, py, bx, by, r) {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return outside + inside - r;
}

const ARCS = [
  { startDeg: -78, endDeg: 18, c0: [34, 211, 238], c1: [99, 102, 241] },   // cyan -> indigo
  { startDeg: 42, endDeg: 138, c0: [139, 92, 246], c1: [236, 72, 153] },   // violet -> pink
  { startDeg: 162, endDeg: 258, c0: [244, 114, 182], c1: [34, 211, 238] }, // pink -> cyan
];

// Shortest distance from (x, y) to a circular arc segment centered at (0, 0) with radius R
function arcDistance(x, y, R, startDeg, endDeg) {
  const sRad = (startDeg * Math.PI) / 180;
  const eRad = (endDeg * Math.PI) / 180;
  const midRad = (sRad + eRad) * 0.5;
  const halfSpan = (eRad - sRad) * 0.5;

  const angle = Math.atan2(y, x);
  let diff = angle - midRad;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  if (Math.abs(diff) <= halfSpan) {
    const t = clamp01((diff + halfSpan) / (halfSpan * 2));
    return { dist: Math.abs(Math.hypot(x, y) - R), t };
  }

  const sx = Math.cos(sRad) * R;
  const sy = Math.sin(sRad) * R;
  const ex = Math.cos(eRad) * R;
  const ey = Math.sin(eRad) * R;
  const ds = Math.hypot(x - sx, y - sy);
  const de = Math.hypot(x - ex, y - ey);
  return ds <= de ? { dist: ds, t: 0 } : { dist: de, t: 1 };
}

// Render normalized icon pixel at (u, v) in [0, 1]^2 (matches brand/icon.svg geometry)
function sampleIcon(u, v) {
  const x = u * 1024;
  const y = v * 1024;
  const cx = x - 512;
  const cy = y - 512;

  // Squircle clip mask (rx=230 on 1024x1024)
  const boxD = sdRoundedBox(cx, cy, 512, 512, 230);
  const maskA = 1 - smoothstep(-2.0, 2.0, boxD);
  if (maskA <= 0) return [0, 0, 0, 0];

  // Base cosmic gradient #0B0B1A -> #12102B -> #1A1037
  const diag = clamp01((u + v) * 0.5);
  let bg = diag < 0.52
    ? mixRgb([11, 11, 26], [18, 16, 43], diag / 0.52)
    : mixRgb([18, 16, 43], [26, 16, 55], (diag - 0.52) / 0.48);

  const px = [bg[0], bg[1], bg[2], 1];

  // Ambient center aura
  const rNorm = Math.hypot(cx, cy) / 532;
  if (rNorm < 1) {
    const auraViolet = Math.pow(1 - rNorm, 1.8) * 0.28;
    const auraCyan = Math.pow(1 - rNorm, 2.4) * 0.12;
    addGlow(px, [139, 92, 246], auraViolet);
    addGlow(px, [34, 211, 238], auraCyan);
  }

  // Subtle top glass sheen
  const sheenEdge = 460 - 120 * Math.sin(clamp01(u) * Math.PI);
  if (y < sheenEdge) {
    const sheenT = clamp01(1 - y / sheenEdge);
    blendOver(px, [255, 255, 255], sheenT * sheenT * 0.12);
  }

  // Subtle orbital guide ring
  const guideDist = Math.abs(Math.hypot(cx, cy) - 250);
  if (guideDist < 6) {
    blendOver(px, [255, 255, 255], (1 - smoothstep(1, 5, guideDist)) * 0.055);
  }

  // Soft outer glow behind the 3 prism arcs (R=250, half-stroke=32)
  const arcRadius = 250;
  const arcHalfWidth = 34; // slightly bolder for crisp 16px/48px legibility
  for (const arc of ARCS) {
    const { dist, t } = arcDistance(cx, cy, arcRadius, arc.startDeg, arc.endDeg);
    const col = mixRgb(arc.c0, arc.c1, t);
    const glowDist = Math.max(0, dist - arcHalfWidth);
    if (glowDist < 72) {
      const g = Math.exp(-(glowDist * glowDist) / (2 * 26 * 26)) * 0.42;
      addGlow(px, col, g);
    }
  }

  // Crisp 3 prism arcs
  for (const arc of ARCS) {
    const { dist, t } = arcDistance(cx, cy, arcRadius, arc.startDeg, arc.endDeg);
    const col = mixRgb(arc.c0, arc.c1, t);
    const a = 1 - smoothstep(arcHalfWidth - 3, arcHalfWidth + 3, dist);
    if (a > 0) blendOver(px, col, a);
  }

  // Center luminous halo
  const distC = Math.hypot(cx, cy);
  if (distC < 175) {
    const halo = Math.exp(-(distC * distC) / (2 * 56 * 56));
    addGlow(px, [139, 92, 246], halo * 0.58);
    addGlow(px, [165, 243, 252], Math.exp(-(distC * distC) / (2 * 38 * 38)) * 0.65);
  }

  // Core orb (R=52)
  if (distC < 56) {
    const orbT = clamp01(Math.hypot(cx + 12, cy + 14) / 56);
    const orbCol = orbT < 0.45
      ? mixRgb([255, 255, 255], [224, 242, 254], orbT / 0.45)
      : mixRgb([224, 242, 254], [34, 211, 238], (orbT - 0.45) / 0.55);
    const orbA = 1 - smoothstep(46, 52, distC);
    blendOver(px, orbCol, orbA);
  }

  // 4-point crisp white prism star inside core
  const ax = Math.abs(cx) / 80;
  const ay = Math.abs(cy) / 80;
  if (ax < 1.05 && ay < 1.05) {
    // Astroid-like concave diamond (|x|^0.55 + |y|^0.55 <= 1)
    const starVal = Math.pow(ax, 0.55) + Math.pow(ay, 0.55);
    const starA = (1 - smoothstep(0.92, 1.02, starVal)) * 0.96;
    if (starA > 0) blendOver(px, [255, 255, 255], starA);
  }

  // Subtle squircle inner rim highlight
  const rimDist = Math.abs(boxD + 4);
  if (rimDist < 5) {
    const rimCol = diag < 0.5
      ? mixRgb([255, 255, 255], [139, 92, 246], diag * 2)
      : mixRgb([139, 92, 246], [34, 211, 238], (diag - 0.5) * 2);
    blendOver(px, rimCol, (1 - smoothstep(1.5, 4.5, rimDist)) * 0.22);
  }

  return [px[0], px[1], px[2], maskA];
}

function renderIcon(size) {
  const ss = size <= 48 ? 4 : 3;
  const rgba = new Uint8Array(size * size * 4);
  const invTotal = 1 / (ss * ss);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = (x + (sx + 0.5) / ss) / size;
          const v = (y + (sy + 0.5) / ss) / size;
          const [sr, sg, sb, sa] = sampleIcon(u, v);
          r += sr * sa;
          g += sg * sa;
          b += sb * sa;
          a += sa;
        }
      }
      const outA = a * invTotal;
      const idx = (y * size + x) * 4;
      if (outA > 0) {
        rgba[idx] = Math.round(Math.min(255, r / a));
        rgba[idx + 1] = Math.round(Math.min(255, g / a));
        rgba[idx + 2] = Math.round(Math.min(255, b / a));
        rgba[idx + 3] = Math.round(Math.min(255, outA * 255));
      }
    }
  }

  return encodePng(size, size, rgba);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const size of SIZES) {
  const png = renderIcon(size);
  const file = path.join(OUT_DIR, `icon-${size}.png`);
  fs.writeFileSync(file, png);
  console.log(`Generated ${path.relative(process.cwd(), file)} (${png.length} bytes)`);
}
