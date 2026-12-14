import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
await mkdir('public/icons', { recursive: true });
for (const size of [16, 32, 48, 128]) {
  await sharp('public/icon.svg', { density: 576 }).resize(size, size).png().toFile(`public/icons/icon-${size}.png`);
}
console.log('Extension icons updated.');
