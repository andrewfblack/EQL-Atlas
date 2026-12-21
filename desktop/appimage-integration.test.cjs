const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { appImagePaths, readInstallProfile, claimAppImagePrompt, launcherText, installAppImage } = require('./appimage-integration.cjs');

async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eql-appimage-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const home = path.join(dir, 'Home with spaces');
  const paths = appImagePaths(home, path.join(dir, 'xdg'));
  const source = path.join(dir, 'download.AppImage');
  const icon = path.join(dir, 'icon.png');
  const profile = path.join(dir, 'EQLogTools-data');
  await fs.mkdir(profile);
  await fs.writeFile(path.join(profile, 'settings'), 'keep my data');
  await fs.writeFile(source, 'AppImage v1');
  await fs.writeFile(icon, 'bundled icon');
  return { source, paths, profile, icon };
}

test('installs an executable copy, an XDG launcher and icon, and reuses the existing profile', { skip: process.platform !== 'linux' }, async t => {
  const options = await fixture(t);
  const { paths, source, profile } = options;
  assert.equal(readInstallProfile(paths), null);
  assert.deepEqual(await installAppImage(options), {image:paths.image,moved:false});
  assert.equal(await fs.readFile(paths.image, 'utf8'), 'AppImage v1');
  assert.equal(await fs.readFile(source, 'utf8'), 'AppImage v1');
  assert.equal((await fs.stat(paths.image)).mode & 0o111, 0o111);
  assert.equal(await fs.readFile(paths.icon, 'utf8'), 'bundled icon');
  const entry = await fs.readFile(paths.launcher, 'utf8');
  assert.ok(entry.includes(`Exec="${paths.image}"\n`));
  assert.ok(entry.includes(`Icon=${paths.id}\n`));
  assert.equal(readInstallProfile(paths), profile);

  await fs.writeFile(source, 'AppImage v2');
  await assert.rejects(installAppImage(options), /was not overwritten/);
  await installAppImage({ ...options, profile: path.join(path.dirname(profile), 'new', 'EQLogTools-data'), replace: true });
  assert.equal(await fs.readFile(paths.image, 'utf8'), 'AppImage v2');
  assert.equal(readInstallProfile(paths), profile);
  assert.equal(await fs.readFile(path.join(profile, 'settings'), 'utf8'), 'keep my data');
  await installAppImage({ ...options, source: paths.image });
});

test('offers the move once per version and removes only an explicitly moved download', { skip: process.platform !== 'linux' }, async t => {
  const options = await fixture(t);
  const { paths, source, profile } = options;
  assert.equal(await claimAppImagePrompt({...options,version:'0.6.1'}), true);
  assert.equal(await claimAppImagePrompt({...options,version:'0.6.1'}), false);
  assert.equal(await claimAppImagePrompt({...options,version:'0.6.2'}), true);
  assert.deepEqual(await installAppImage({...options,version:'0.6.2',move:true}), {image:paths.image,moved:true});
  await assert.rejects(fs.stat(source), {code:'ENOENT'});
  assert.equal(await fs.readFile(path.join(profile,'settings'),'utf8'), 'keep my data');
  assert.equal(await claimAppImagePrompt({...options,version:'0.6.0'}), false);
  assert.equal(await claimAppImagePrompt({...options,source:paths.image,version:'0.6.3'}), false);
  assert.equal(await claimAppImagePrompt({...options,version:'0.6.3'}), true);
});

test('never overwrites an unrelated binary and quotes paths for the Linux menu', { skip: process.platform !== 'linux' }, async t => {
  const options = await fixture(t);
  await fs.mkdir(path.dirname(options.paths.image), { recursive: true });
  await fs.writeFile(options.paths.image, 'user-managed');
  await assert.rejects(installAppImage(options), /was not overwritten/);
  await assert.rejects(installAppImage({ ...options, replace: true }), /unmanaged/);
  assert.equal(await fs.readFile(options.paths.image, 'utf8'), 'user-managed');

  const example = appImagePaths('/home/percent% and "quotes"', 'relative-data');
  assert.ok(example.launcher.startsWith('/home/percent% and "quotes"/.local/share/'));
  assert.ok(launcherText(example).includes(String.raw`Exec="/home/percent%% and \\"quotes\\"/Applications/EQLMapTools.AppImage"`));
  assert.throws(() => launcherText({ ...example, image: '/home/unexpected\nline' }), /unsupported/);
});
