// Draws Baton's pixel-art icon (a tracking box catching a baton, white and grey on black) as PNG files.
// Usage: node scripts/make-icon.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';

// '#' white, '+' grey. A tracking box catching the baton, with the dashed ray it arrived on.
const GLYPH = [
  '................',
  '................',
  '...###....###...',
  '...#........#...',
  '...#........#...',
  '................',
  '................',
  '+.+..######.....',
  '+.+..######.....',
  '................',
  '................',
  '...#........#...',
  '...#........#...',
  '...###....###...',
  '................',
  '................',
];
const SHADE = { '#': 255, '+': 140 };

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (const b of buf) {
    c = (crc ^ b) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

function png(size) {
  const cell = size / 16;
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const shade = SHADE[GLYPH[Math.floor(y / cell)][Math.floor(x / cell)]] ?? 0;
      raw.fill(shade, y * (size * 3 + 1) + 1 + x * 3, y * (size * 3 + 1) + 4 + x * 3);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

fs.writeFileSync('build/icon.png', png(512));
fs.mkdirSync('site/public', { recursive: true });
fs.writeFileSync('site/public/favicon.png', png(64));
console.log('wrote build/icon.png and site/public/favicon.png');
