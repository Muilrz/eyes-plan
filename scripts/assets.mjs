import { mkdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';

const icon = await readFile('public/icons/icon.svg', 'utf8');
for (const [name, size] of [['pwa-192', 192], ['pwa-512', 512], ['apple-touch', 180], ['maskable-512', 512]]) {
  const source = name === 'maskable-512' || name === 'apple-touch'
    ? icon.replace('rx="112"', 'rx="0"').replace('<path d="M115', '<g transform="translate(38.4 38.4) scale(.85)"><path d="M115').replace('</svg>', '</g></svg>')
    : icon;
  await sharp(Buffer.from(source)).resize(size, size).png().toFile('public/icons/' + name + '.png');
}

if (process.argv[2]) {
  await mkdir('public/images', { recursive: true });
  await sharp(process.argv[2]).trim().resize({ width: 430, height: 430, fit: 'inside' }).webp({ quality: 88 }).toFile('public/images/kitten.webp');
}

