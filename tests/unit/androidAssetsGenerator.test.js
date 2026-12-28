import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const generator = path.join(root, 'scripts/generate-android-assets.mjs');

test('Android asset generator creates valid density PNGs and adaptive/splash XML without dependencies', () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), 'titan-android-assets-'));
  try {
    execFileSync(process.execPath, [generator, '--output', output], { cwd: root, stdio: 'pipe' });
    const expected = [['mdpi',48],['hdpi',72],['xhdpi',96],['xxhdpi',144],['xxxhdpi',192]];
    for (const [density,size] of expected) {
      const file = path.join(output, `mipmap-${density}/ic_launcher.png`);
      const png = fs.readFileSync(file);
      assert.deepEqual([...png.subarray(0,8)], [137,80,78,71,13,10,26,10]);
      assert.equal(png.readUInt32BE(16), size);
      assert.equal(png.readUInt32BE(20), size);
    }
    for (const file of [
      'drawable/titan_launcher_foreground.xml',
      'mipmap-anydpi-v26/ic_launcher.xml',
      'drawable/titan_splash.xml',
      'values/titan_colors.xml',
    ]) assert.ok(fs.statSync(path.join(output,file)).size > 40, file);
    // A second run must be deterministic and safe when outputs already match.
    execFileSync(process.execPath, [generator, '--output', output], { cwd: root, stdio: 'pipe' });
  } finally {
    fs.rmSync(output, { recursive: true, force: true });
  }
});
