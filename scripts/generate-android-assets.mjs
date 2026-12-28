#!/usr/bin/env node
/**
 * Generate deterministic, zero-dependency Android launcher and splash resources.
 * Usage: node scripts/generate-android-assets.mjs [--output android/app/src/main/res]
 *
 * Only writes the Titan-owned resource paths listed below. Safe to re-run.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const args = process.argv.slice(2);
const valueAfter = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const output = path.resolve(valueAfter('--output', 'android/app/src/main/res'));
const force = args.includes('--force');
const sizes = [
  ['mdpi', 48], ['hdpi', 72], ['xhdpi', 96],
  ['xxhdpi', 144], ['xxxhdpi', 192],
];

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const name = Buffer.from(type);
  const body = Buffer.concat([name, data]);
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function pixel(x, y, size) {
  const cx = (size - 1) / 2, cy = cx;
  const dx = x - cx, dy = y - cy;
  const radius = size * 0.405;
  const d = Math.hypot(dx, dy);
  // Deep navy rounded-square field.
  let r = 8, g = 18, b = 38;
  if (d < radius + size * 0.055) { r = 16; g = 43; b = 73; }
  if (d < radius) { r = 10; g = 25; b = 48; }
  // Thin cyan orbital ring.
  if (Math.abs(d - size * 0.315) < size * 0.018) { r = 35; g = 211; b = 224; }
  // Bold geometric T mark.
  const u = dx / size, v = dy / size;
  const topBar = Math.abs(v + 0.105) < 0.047 && Math.abs(u) < 0.205;
  const stem = Math.abs(u) < 0.047 && v > -0.10 && v < 0.205;
  const shoulders = Math.abs(v - 0.02) < 0.035 && Math.abs(u) < 0.15;
  if (topBar || stem || shoulders) { r = 239; g = 247; b = 255; }
  // Small gold core accent.
  if (Math.hypot(dx, dy + size * 0.245) < size * 0.025) { r = 255; g = 190; b = 76; }
  return [r, g, b, 255];
}
function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      const p = pixel(x, y, size), off = row + 1 + x * 4;
      raw[off] = p[0]; raw[off + 1] = p[1]; raw[off + 2] = p[2]; raw[off + 3] = p[3];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}
function write(relative, data) {
  const target = path.join(output, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (fs.existsSync(target) && !force) {
    const current = fs.readFileSync(target);
    const next = Buffer.isBuffer(data) ? data : Buffer.from(data);
    if (current.equals(next)) return 'unchanged';
    throw new Error(`Refusing to replace existing ${relative}; rerun with --force after reviewing it.`);
  }
  fs.writeFileSync(target, data);
  return 'written';
}

const written = [];
for (const [density, size] of sizes) {
  written.push([path.join(`mipmap-${density}`, 'ic_launcher.png'), write(path.join(`mipmap-${density}`, 'ic_launcher.png'), png(size))]);
}
const vector = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <path android:fillColor="#0A1930" android:pathData="M0,0h108v108h-108z"/>
    <path android:fillColor="#23D3E0" android:pathData="M54,13a35,35 0,1 0,0.1 0z M54,17a31,31 0,1 1,-0.1 0z"/>
    <path android:fillColor="#EFF7FF" android:pathData="M29,34h50v10h-20v37h-10v-37h-20z"/>
    <path android:fillColor="#FFBE4C" android:pathData="M54,19a3,3 0,1 0,0.1 0z"/>
</vector>`;
const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/titan_icon_background"/>
    <foreground android:drawable="@drawable/titan_launcher_foreground"/>
</adaptive-icon>`;
const splash = `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@color/titan_splash_background"/>
    <item android:gravity="center">
        <bitmap android:src="@mipmap/ic_launcher" android:gravity="center"/>
    </item>
</layer-list>`;
const colors = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="titan_icon_background">#0A1930</color>
    <color name="titan_splash_background">#081226</color>
</resources>`;
const resources = [
  ['drawable/titan_launcher_foreground.xml', vector],
  ['mipmap-anydpi-v26/ic_launcher.xml', adaptive],
  ['drawable/titan_splash.xml', splash],
  ['values/titan_colors.xml', colors],
];
for (const [file, content] of resources) written.push([file, write(file, content)]);
console.log(JSON.stringify({ output, force, resources: written.map(([file, status]) => ({ file, status })) }, null, 2));
