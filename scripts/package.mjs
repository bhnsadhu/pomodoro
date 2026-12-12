import { mkdir, rm, copyFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
await mkdir('release', { recursive: true });
await rm('release/pomo-chrome.zip', { force: true });
execFileSync('zip', ['-qr', '../release/pomo-chrome.zip', '.'], { cwd: 'dist' });
await copyFile('docs/BROWSER_INSTALL.md', 'release/INSTALL.md');
console.log('Ready to install: release/pomo-chrome.zip');
