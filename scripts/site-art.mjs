import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const out = 'web/public';
const mark = (await readFile('web/peak.svg', 'utf8')).trim();
const icon = (radius, margin) => mark
  .replace('viewBox=', 'width="64" height="64" viewBox=')
  .replace('>\n', `>
  <rect width="64" height="64" rx="${radius}" fill="#182738"/>
  <g transform="translate(${margin} ${margin}) scale(${1 - margin / 32})">
`)
  .replace('</svg>', '  </g>\n</svg>\n');

const favicon = icon(14, 1);
await writeFile(`${out}/favicon.svg`, favicon);
await writeFile('public/icon.svg', icon(14, 4));

function render(svg, size) {
  return sharp(Buffer.from(svg), { density: 1152 }).resize(size, size).png();
}
for (const size of [180, 192, 512]) {
  // Home screens apply their own rounding.
  const name = size === 180 ? 'apple-touch-icon' : `icon-${size}`;
  await render(icon(0, 6), size).toFile(`${out}/${name}.png`);
}

// A single ICO directory followed by one PNG frame per browser scale.
const sizes = [16, 32, 48];
const directory = Buffer.alloc(6 + 16 * sizes.length);
directory.writeUInt16LE(1, 2);
directory.writeUInt16LE(sizes.length, 4);
const frames = [directory];
let offset = directory.length;
for (const [index, size] of sizes.entries()) {
  const png = await render(favicon, size).toBuffer();
  if (size === 32) await writeFile(`${out}/favicon-32.png`, png);
  const entry = 6 + index * 16;
  directory[entry] = directory[entry + 1] = size;
  directory.writeUInt16LE(1, entry + 4);
  directory.writeUInt16LE(32, entry + 6);
  directory.writeUInt32LE(png.length, entry + 8);
  directory.writeUInt32LE(offset, entry + 12);
  frames.push(png);
  offset += png.length;
}
await writeFile(`${out}/favicon.ico`, Buffer.concat(frames));

// Keep the wordmark and clock inside the center square for cropped previews.
const font = await readFile('node_modules/@fontsource-variable/inter/files/inter-latin-standard-normal.woff2', 'base64');
const scene = await readFile(`${out}/scenes/alpine.webp`, 'base64');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(`<!doctype html><style>
    @font-face { font-family: Inter; font-weight: 100 900; src: url(data:font/woff2;base64,${font}) }
    body {
      margin: 0; color: white; font-family: Inter; -webkit-font-smoothing: antialiased;
      display: grid; place-content: center; justify-items: center; height: 100vh; gap: 18px;
      background: linear-gradient(#09152867, #0a152655 25%, #0a15264c 55%, #060f1e38),
                  url(data:image/webp;base64,${scene}) center / cover;
    }
    header {
      display: flex; align-items: center; gap: 14px; font-size: 36px; transform: translateY(-58px);
      letter-spacing: .145em; font-weight: 690; line-height: 1;
    }
    svg { width: 76px }
    main {
      transform: translateY(-24px); font-size: 207px; line-height: 1; letter-spacing: -.065em;
      padding-right: .065em; font-weight: 380; font-variant-numeric: tabular-nums;
    }
    main span { display: inline-block; transform: translateY(-.12em); margin-inline: .01em }
  </style>
  <header>${mark}POMODORO</header>
  <main>25<span>:</span>00</main>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${out}/pomodoro-alpenglow.jpg`, type: 'jpeg', quality: 91 });
} finally {
  await browser.close();
}
