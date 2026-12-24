// Packaging helper: builds into release/ but never fights a locked folder.
//
// Background: on Windows, a running (or recently crashed) Electron app keeps a
// handle on resources/app.asar. That handle can outlive the process and block
// deletion/overwrite of the whole release tree, leaving zombie folders that
// only a reboot clears. To avoid ever recreating that situation:
//
//   1. Each pack run writes to a fresh timestamped folder (releases/<stamp>).
//   2. After a successful pack, older release folders are pruned; folders that
//      cannot be deleted (locked) are simply left behind and reported.
//   3. A "release" symlink/junction points at the newest build, so the path
//      you always launch is stable.
//
// Usage: node pack.js

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const RELEASES_DIR = path.join(ROOT, 'releases');
const STAMP = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 13); // YYYYMMDD-HH
const OUT_DIR = path.join(RELEASES_DIR, STAMP);
const APP_NAME = 'MP3 Player';

fs.mkdirSync(RELEASES_DIR, { recursive: true });

console.log(`Packaging into ${path.relative(ROOT, OUT_DIR)} ...`);
execFileSync(
  process.execPath,
  [
    path.join(ROOT, 'node_modules', 'electron-packager', 'bin', 'electron-packager.js'),
    '.',
    APP_NAME,
    '--platform=win32',
    '--arch=x64',
    `--out=${OUT_DIR}`,
    '--overwrite',
    '--icon=build/icon.ico',
    '--asar',
    // Never package build output or previous releases into the new app.
    '--ignore=^/releases$',
    '--ignore=^/dist-test$',
    '--ignore=^/test$',
    '--ignore=^/build$',
    '--ignore=^/\\.git$'
  ],
  { cwd: ROOT, stdio: 'inherit' }
);

const newAppDir = path.join(OUT_DIR, `${APP_NAME}-win32-x64`);
if (!fs.existsSync(path.join(newAppDir, `${APP_NAME}.exe`))) {
  console.error('Packaging failed: exe not found in output.');
  process.exit(1);
}

// Point the stable "releases/current" junction at the new build.
// mklink /J fails if the link already exists, so remove it first. rmSync on a
// junction deletes only the link, never the target.
const currentLink = path.join(RELEASES_DIR, 'current');
try {
  fs.rmSync(currentLink, { recursive: true, force: true });
} catch { /* best effort; mklink below reports if it still exists */ }
try {
  execFileSync('cmd', ['/c', 'mklink', '/J', currentLink, newAppDir], { stdio: 'pipe' });
  console.log(`Updated junction: releases\\current -> ${path.relative(RELEASES_DIR, newAppDir)}`);
} catch (e) {
  console.warn(`Could not update releases\\current junction: ${e.message}`);
}

// Prune older builds (best effort: locked ones are reported, not fatal).
for (const entry of fs.readdirSync(RELEASES_DIR)) {
  if (entry === STAMP || entry === 'current') continue;
  const full = path.join(RELEASES_DIR, entry);
  try {
    fs.rmSync(full, { recursive: true, force: true });
    console.log(`Pruned old build: ${entry}`);
  } catch {
    console.warn(`Could not prune ${entry} (file locked - delete after reboot).`);
  }
}

console.log(`\nDone. Launch: ${path.join(currentLink, `${APP_NAME}.exe`)}`);