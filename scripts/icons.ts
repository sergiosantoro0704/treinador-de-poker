// Draws the app icons (a yellow tournament chip on green felt) and writes them as PNG.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';

type Rgb = [number, number, number];
const FELT: Rgb = [10, 74, 62];
const CHIP: Rgb = [246, 196, 69];
const PAPER: Rgb = [253, 253, 251];

/** Colour at (x, y), both from -1 to 1. The chip stays inside the area no phone crops. */
function colour(x: number, y: number): Rgb {
  const r = Math.hypot(x, y) / 0.74;
  if (r > 1) return FELT;
  const turn = ((Math.atan2(y, x) / (2 * Math.PI) + 1) * 8) % 1; // eight edge spots
  if (r > 0.74) return turn > 0.25 && turn < 0.75 ? CHIP : PAPER;
  if (r > 0.66) return FELT;
  // A spade in the middle: two lobes, a point and a stem.
  const px = Math.abs(x) / 0.36, py = y / 0.36;
  const body = Math.hypot(px - 0.42, py - 0.2) < 0.46 || (py > -1 && py < 0.2 && px < (py + 1) * 0.72);
  const stem = py >= 0.2 && py < 0.95 && px < 0.08 + 0.28 * Math.max(0, py - 0.45);
  return body || stem ? FELT : CHIP;
}

function png(size: number): Buffer {
  const S = 4; // samples per side, for smooth edges
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const sum = [0, 0, 0];
      for (let b = 0; b < S; b++) {
        for (let a = 0; a < S; a++) {
          const c = colour((2 * (i + (a + 0.5) / S)) / size - 1, (2 * (j + (b + 0.5) / S)) / size - 1);
          for (let k = 0; k < 3; k++) sum[k] += c[k];
        }
      }
      for (let k = 0; k < 3; k++) raw[j * (size * 3 + 1) + 1 + i * 3 + k] = Math.round(sum[k] / (S * S));
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = join(import.meta.dirname, '../public');
mkdirSync(out, { recursive: true });
for (const size of [180, 192, 512]) writeFileSync(join(out, `icon-${size}.png`), png(size));
