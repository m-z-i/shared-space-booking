#!/usr/bin/env node
// Generates placeholder PWA icons (emerald tile with a white calendar-check) without dependencies.
// Replace with real branding later (OQ-011). Usage: node scripts/generate-icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { deflateSync } from 'node:zlib';

const root = path.resolve(import.meta.dirname, '..');
const BG = [5, 150, 105, 255]; // emerald-600
const FG = [255, 255, 255, 255];

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) raw.set(pixel(x / size, y / size), y * (size * 4 + 1) + 1 + x * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Pixel function in unit coordinates; `inset` shrinks the glyph for maskable safe zone. */
function icon({ rounded, inset }) {
  const s = (v) => 0.5 + (v - 0.5) * inset;
  const near = (a, b, w) => Math.abs(a - b) <= w;
  return (x, y) => {
    if (rounded) {
      const r = 0.22;
      const cx = Math.min(Math.max(x, r), 1 - r);
      const cy = Math.min(Math.max(y, r), 1 - r);
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) return [0, 0, 0, 0];
    }
    const t = 0.06 * inset;
    const [l, rgt, top, bot] = [s(0.22), s(0.78), s(0.28), s(0.78)];
    const inBox = x >= l - t / 2 && x <= rgt + t / 2 && y >= top - t / 2 && y <= bot + t / 2;
    const frame = inBox && (near(x, l, t / 2) || near(x, rgt, t / 2) || near(y, top, t / 2) || near(y, bot, t / 2));
    const header = inBox && near(y, s(0.42), t / 2);
    const rings = (near(x, s(0.37), t / 2) || near(x, s(0.63), t / 2)) && y >= s(0.2) && y <= s(0.34);
    // check mark: two segments
    const seg = (x1, y1, x2, y2) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const k = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(x - (x1 + k * dx), y - (y1 + k * dy)) <= t / 2;
    };
    const check = seg(s(0.37), s(0.6), s(0.47), s(0.68)) || seg(s(0.47), s(0.68), s(0.64), s(0.52));
    return frame || header || rings || check ? FG : BG;
  };
}

const out = (file, buf) => {
  const full = path.join(root, 'public', file);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, buf);
  console.log(`wrote public/${file}`);
};

out('icons/icon-192.png', png(192, icon({ rounded: true, inset: 1 })));
out('icons/icon-512.png', png(512, icon({ rounded: true, inset: 1 })));
out('icons/icon-maskable-512.png', png(512, icon({ rounded: false, inset: 0.7 })));
out('apple-touch-icon.png', png(180, icon({ rounded: false, inset: 0.85 })));
