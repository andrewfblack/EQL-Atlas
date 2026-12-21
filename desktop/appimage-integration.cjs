const fs = require('node:fs/promises');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

function appImagePaths(home, dataHome) {
  const data = path.isAbsolute(dataHome || '') ? dataHome : path.join(home, '.local', 'share');
  const id = 'io.github.andrewfblack.EQLMapTools.AppImage';
  return {
    image: path.join(home, 'Applications', 'EQLMapTools.AppImage'),
    launcher: path.join(data, 'applications', `${id}.desktop`),
    icon: path.join(data, 'icons', 'hicolor', '512x512', 'apps', `${id}.png`),
    receipt: path.join(data, 'eql-map-tools', 'appimage-install.json'),
    id,
  };
}

function readInstallRecord(paths) {
  try {
    const record = JSON.parse(readFileSync(paths.receipt, 'utf8'));
    return record.image === paths.image && typeof record.profile === 'string' && path.isAbsolute(record.profile) &&
      path.basename(record.profile) === 'EQLogTools-data' ? record : null;
  } catch { return null; }
}

const readInstallProfile = paths => readInstallRecord(paths)?.profile || null;

async function claimAppImagePrompt({ source, paths, version }) {
  if (source === paths.image || !/^\d+\.\d+\.\d+$/.test(version)) return false;
  const installed = readInstallRecord(paths)?.version;
  if (installed && /^\d+\.\d+\.\d+$/.test(installed)) {
    const parts = installed.split('.');
    const comparison = version.split('.').map((part, i) => Number(part) - Number(parts[i])).find(n => n !== 0) || 0;
    if (comparison <= 0) return false;
  }
  const marker = path.join(path.dirname(paths.receipt), `prompted-${version}`);
  await fs.mkdir(path.dirname(marker), {recursive:true});
  try { await fs.writeFile(marker, '', {flag:'wx', mode:0o600}); return true; }
  catch (error) { if (error.code === 'EEXIST') return false; throw error; }
}

function launcherText(paths) {
  // Exec has a quoting layer on top of desktop-entry string escapes. Percent
  // signs must be doubled so the menu doesn't interpret them as field codes.
  if (/[\x00-\x1f\x7f]/.test(paths.image)) throw Error('The install path contains unsupported characters.');
  const executable = paths.image.replace(/["`$\\]/g, '\\$&').replace(/\\/g, '\\\\').replace(/%/g, '%%');
  return `[Desktop Entry]\nType=Application\nName=EQL Map Tools\nComment=EverQuest Legends maps and log tools\nExec="${executable}"\nIcon=${paths.id}\nTerminal=false\nCategories=Game;\nStartupWMClass=${paths.id}\n`;
}

async function writeAtomic(target, write, replace) {
  await fs.mkdir(path.dirname(target), { recursive: true });
  const temp = path.join(path.dirname(target), `.eql-install-${randomUUID()}`);
  try {
    await write(temp);
    if (replace) await fs.rename(temp, target);
    else await fs.link(temp, target);
  } finally {
    await fs.unlink(temp).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
}

async function installAppImage({ source, paths, profile, icon, version, replace = false, move = false }) {
  const previous = readInstallRecord(paths);
  const sameImage = source === paths.image;
  const managed = Boolean(previous);
  if (!path.isAbsolute(source) || !(await fs.stat(source)).isFile()) throw Error('Could not find the running AppImage.');
  const original = move && !sameImage ? await fs.lstat(source) : null;
  if (!path.isAbsolute(profile) || path.basename(profile) !== 'EQLogTools-data') throw Error('Could not identify the existing profile.');
  if (!sameImage && replace && !managed) throw Error('An unmanaged AppImage cannot be replaced.');
  const entry = launcherText(paths);
  // A failed copy must leave the existing executable and profile alone.
  const existingImage = await fs.lstat(paths.image).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  if (existingImage && (!existingImage.isFile() || (!sameImage && !(replace && managed)))) {
    throw Error(`A file already exists at ${paths.image}. It was not overwritten.`);
  }
  if (!sameImage) {
    await writeAtomic(paths.image, async temp => {
      await fs.copyFile(source, temp);
      await fs.chmod(temp, 0o755);
    }, replace && managed);
  }
  if (!previous) {
    try {
      await writeAtomic(paths.receipt, temp => fs.writeFile(temp, JSON.stringify({ image: paths.image, profile }) + '\n', { mode: 0o600 }), true);
    } catch (error) {
      if (!sameImage) await fs.unlink(paths.image).catch(() => {});
      throw error;
    }
  }
  await writeAtomic(paths.icon, temp => fs.copyFile(icon, temp), true);
  await writeAtomic(paths.launcher, temp => fs.writeFile(temp, entry), true);
  if (version) await writeAtomic(paths.receipt, temp => fs.writeFile(temp, JSON.stringify({ image: paths.image, profile: previous?.profile || profile, version }) + '\n', { mode: 0o600 }), true);
  let moved = false;
  if (original?.isFile()) {
    try {
      const current = await fs.lstat(source);
      if (current.dev === original.dev && current.ino === original.ino && current.mtimeMs === original.mtimeMs && current.size === original.size) {
        await fs.unlink(source);
        moved = true;
      }
    } catch { /* The app is installed; leave anything we couldn't safely remove alone. */ }
  }
  return { image: paths.image, moved };
}

module.exports = { appImagePaths, readInstallProfile, claimAppImagePrompt, launcherText, installAppImage };
