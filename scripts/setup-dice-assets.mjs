import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = process.cwd();
const srcDist = resolve(root, 'node_modules/@3d-dice/dice-box/dist');
const dest = resolve(root, 'public/assets/dice-box');

if (!existsSync(srcDist)) {
  console.warn('[setup-dice-assets] @3d-dice/dice-box not installed yet, skipping.');
  process.exit(0);
}

mkdirSync(dest, { recursive: true });

// Copy static assets (ammo, themes)
const srcAssets = join(srcDist, 'assets');
if (existsSync(srcAssets)) {
  cpSync(srcAssets, dest, { recursive: true, force: true });
}

// Copy worker / engine bundles referenced under /assets/dice-box/
for (const file of ['Dice.min.js', 'world.offscreen.min.js', 'world.onscreen.min.js']) {
  const from = join(srcDist, file);
  if (existsSync(from)) {
    cpSync(from, join(dest, file), { force: true });
  }
}

console.log('[setup-dice-assets] DiceBox assets ready in public/assets/dice-box');
