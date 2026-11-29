/**
 * Generates the candidate PWA icons (03 §9.11: "icons from the S mark") into public/m/icons/.
 * Deterministic and dependency-light (pngjs only): a green-900 rounded square with a cream "S" drawn as
 * two stroked arcs, supersampled 4x for smooth edges. Run: `pnpm --filter @sauti/web icons`.
 * Output is committed: flat two-colour PNGs compress to a few KB each.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "m", "icons");
const GREEN = [0x0a, 0x3f, 0x2a];
const CREAM = [0xf2, 0xeb, 0xdc];
const SS = 4; // supersampling factor

/**
 * Is unit point (x, y) on the "S" stroke? Two circles stacked; angles are y-down (0 = right, PI/2 = down).
 * Upper circle has a gap at the lower right (the S's upper terminal), the lower circle the point-symmetric
 * gap at the upper left, so the strokes meet in the middle as one S.
 */
function inS(x, y, w) {
  const r = 0.155, cx = 0.5, top = 0.5 - r, bot = 0.5 + r, T = 0.35;
  const onRing = (cy) => Math.abs(Math.hypot(x - cx, y - cy) - r) <= w / 2;
  if (onRing(top)) {
    const a = Math.atan2(y - top, x - cx);
    if (!(a > -T && a < Math.PI / 2)) return true;
  }
  if (onRing(bot)) {
    const a = Math.atan2(y - bot, x - cx);
    if (!(a > Math.PI - T || a < -Math.PI / 2)) return true;
  }
  return false;
}

function insideRoundRect(x, y, inset, radius) {
  const lo = inset, hi = 1 - inset;
  if (x < lo || x > hi || y < lo || y > hi) return false;
  const rx = Math.min(Math.max(x, lo + radius), hi - radius);
  const ry = Math.min(Math.max(y, lo + radius), hi - radius);
  return Math.hypot(x - rx, y - ry) <= radius;
}

/** maskable: full-bleed background, glyph inside the 80% safe zone; regular: rounded tile. */
function render(size, { maskable }) {
  const png = new PNG({ width: size, height: size });
  const scale = maskable ? 0.72 : 1; // shrink the glyph into the maskable safe zone
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let bg = 0, fg = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const x = (px + (sx + 0.5) / SS) / size, y = (py + (sy + 0.5) / SS) / size;
        const tile = maskable ? true : insideRoundRect(x, y, 0.04, 0.2);
        if (!tile) continue;
        const gx = 0.5 + (x - 0.5) / scale, gy = 0.5 + (y - 0.5) / scale;
        if (inS(gx, gy, 0.085)) fg++; else bg++;
      }
      const n = SS * SS, a = (bg + fg) / n;
      const mix = (c) => Math.round(fg + bg ? (GREEN[c] * bg + CREAM[c] * fg) / (bg + fg) : 0);
      const i = (py * size + px) * 4;
      png.data[i] = mix(0); png.data[i + 1] = mix(1); png.data[i + 2] = mix(2); png.data[i + 3] = Math.round(a * 255);
    }
  }
  return PNG.sync.write(png, { colorType: 6, deflateLevel: 9 });
}

mkdirSync(OUT, { recursive: true });
const files = [
  ["icon-192.png", 192, false],
  ["icon-512.png", 512, false],
  ["icon-maskable-512.png", 512, true],
  ["apple-touch-icon.png", 180, true],
];
for (const [name, size, maskable] of files) {
  const buf = render(size, { maskable });
  writeFileSync(join(OUT, name), buf);
  console.log(`${name} ${size}px ${(buf.length / 1024).toFixed(1)} KB`);
}
