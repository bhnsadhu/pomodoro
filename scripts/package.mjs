import { mkdir, rm, copyFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
await mkdir('release', { recursive: true });
await rm('release/still-chrome.zip', { force: true });
execFileSync('zip', ['-qr', '../release/still-chrome.zip', '.'], { cwd: 'dist' });
await copyFile('docs/INSTALL.md', 'release/INSTALL.md');
console.log('Ready to install: release/still-chrome.zip');
