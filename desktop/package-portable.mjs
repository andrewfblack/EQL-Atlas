import { createWriteStream } from 'node:fs';
import { chmod, cp, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { execFileSync, spawn } from 'node:child_process';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';
import archiver from 'archiver';
import { bundleLantern } from './bundle-lantern.mjs';
import { bundledHTML } from '../web/line-pack.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const metadata = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const executableName = 'EQLMapTools';
const platform = process.argv[2] || process.platform;
const arch = process.argv[3] || process.arch;
const format = process.argv[4] || 'zip';
if (!['linux', 'win32'].includes(platform) || !['x64', 'arm64'].includes(arch)) {
  throw new Error('Usage: npm run package:portable -- <linux|win32> <x64|arm64> [zip|appimage]');
}
if (format === 'installer') {
  if (platform!=='win32' || arch!=='x64') throw Error('The Windows installer requires a win32 x64 target.');
} else if (format !== 'zip' && (format !== 'appimage' || platform !== 'linux' || process.platform !== 'linux')) throw new Error('AppImage builds require a Linux build host and Linux target.');

async function buildWindowsInstaller(app,stage,dist) {
  // Only remove files from this build. Never recursively delete EQLogTools-data.
  const files=[],dirs=[];
  for (const entry of await readdir(app,{recursive:true,withFileTypes:true})) {
    const name=relative(app,join(entry.parentPath,entry.name)).replaceAll('/','\\');
    if (/["$\r\n]/.test(name) || /^EQLogTools-data/i.test(name)) throw Error(`Unexpected installer path: ${name}`);
    if (entry.isDirectory()) dirs.push(`RMDir "$INSTDIR\\${name}"`);
    else files.push(`Delete "$INSTDIR\\${name}"`);
  }
  const manifest=join(stage,'remove-files.nsh');
  await writeFile(manifest,[...files,...dirs.sort().reverse()].join('\n')+'\n');
  const filename=`${executableName}-Setup-${metadata.version}-x64.exe`;
  const flag=process.platform==='win32'?'/':'-';
  execFileSync(process.env.MAKENSIS || 'makensis',[
    `${flag}V2`,`${flag}DVERSION=${metadata.version}`,`${flag}DPAYLOAD=${app}`,
    `${flag}DOUTPUT=${join(stage,filename)}`,`${flag}DREMOVE_FILES=${manifest}`,
    join(root,'desktop','windows-installer.nsi'),
  ],{stdio:'inherit'});
  await rename(join(stage,filename),join(dist,filename));
  console.log(`Built ${join(dist,filename)}`);
}

async function bundleGdiPlus(app) {
  if (process.arch !== 'x64') throw Error('Build the x64 AppImage on an x64 Linux host.');
  const lantern = join(app, 'resources', 'lantern');
  const native = join(lantern, 'native');
  await mkdir(native);
  const files = execFileSync('dpkg-query', ['-L', 'libgdiplus:amd64'], {encoding:'utf8'}).split('\n');
  const library = files.find(file=>file.endsWith('/libgdiplus.so'));
  if (!library) throw Error('Install libgdiplus on the AppImage build host.');
  const deps = execFileSync('ldd', [library], {encoding:'utf8'});
  if (deps.includes('not found')) throw Error(`Missing libgdiplus dependencies:\n${deps}`);
  await cp(library, join(native,'libgdiplus.so'), {dereference:true});
  await cp('/usr/share/doc/libgdiplus/copyright', join(lantern,'third-party-notices/libgdiplus-copyright'));
  // JPEG and GIF sonames differ across distributions. Keep these private to the extractor.
  for (const [,name,file] of deps.matchAll(/^\s*(lib(?:jpeg|gif)\.so\.\d+) => (\/\S+)/gm)) {
    const source = file.replace(/^\/lib\//,'/usr/lib/');
    const pkg = execFileSync('dpkg-query',['-S',source],{encoding:'utf8'}).split(':')[0];
    await cp(source,join(native,name),{dereference:true});
    await cp(`/usr/share/doc/${pkg}/copyright`,join(lantern,'third-party-notices',`${pkg}-copyright`));
  }
}

async function buildAppImage(app, label, stage, dist) {
  if (arch === 'x64') await bundleGdiPlus(app);
  const appRun = join(app, 'AppRun');
  await Promise.all([
    chmod(app, 0o755),
    writeFile(appRun, '#!/bin/sh\nset -eu\nAPPDIR=${APPDIR:-$(dirname "$(readlink -f "$0")")}\nexec "$APPDIR/' + executableName + '" "$@"\n', { mode: 0o755 }),
    cp(join(root, 'desktop', 'eq-log-tools.desktop'), join(app, 'eq-log-tools.desktop')),
  ]);
  const image = `${label}.AppImage`, output = join(stage, image);
  await new Promise((resolve, reject) => {
    const child = spawn(process.env.APPIMAGETOOL || 'appimagetool', ['--no-appstream', app, output], {
      stdio: 'inherit', env: { ...process.env, ARCH: arch === 'x64' ? 'x86_64' : 'aarch64', APPIMAGE_EXTRACT_AND_RUN: '1' },
    });
    child.once('error', error => reject(new Error('Could not launch appimagetool. Install it or set APPIMAGETOOL to its executable path.', { cause: error })));
    child.once('exit', code => code === 0 ? resolve() : reject(new Error(`appimagetool failed (${code})`)));
  });
  await chmod(output, 0o755);
  const destination = join(dist, image);
  await rename(output, destination);
  console.log(`Built ${destination}`);
}
const dist = join(root, 'dist');
await mkdir(dist, { recursive: true });
const stage = await mkdtemp(join(dist, '.desktop-'));
try {
  const source = join(stage, 'src');
  await mkdir(join(source, 'desktop'), { recursive: true });
  await mkdir(join(source,'web','vendor'), {recursive:true});
  await Promise.all([
    writeFile(join(source, 'EQLogTools.html'), await bundledHTML()),
    ...['desktop/icon.ico','web/favicon.ico','web/icons/apple-touch-icon.png','web/icons/icon-512.png'].map(file=>cp(join(root,file),join(source,file))),
    ...['main.cjs','preload.cjs','direct-connect.cjs','mobile.html','mobile.css','mobile.js','map-generation.cjs','install-game-maps.cjs','map-renderer.html','map-renderer.js'].map(file=>cp(join(root, 'desktop', file), join(source, 'desktop', file))),
    ...['qrcode-generator','yauzl','pend'].map(name=>cp(join(root,'node_modules',name),join(source,'node_modules',name),{recursive:true})),
    // Atlas (deep-zoom) assets for offline/local desktop use.
    cp(join(root,'web','norrath-atlas.html'), join(source,'web','norrath-atlas.html')).catch(()=>{}),
    cp(join(root,'web','norrath-atlas-labels.json'), join(source,'web','norrath-atlas-labels.json')).catch(()=>{}),
    cp(join(root,'web','norrath-atlas-32k.dzi'), join(source,'web','norrath-atlas-32k.dzi')).catch(()=>{}),
    cp(join(root,'web','zone-exits.json'), join(source,'web','zone-exits.json')).catch(()=>{}),
    cp(join(root,'web','norrath-atlas-32k_files'), join(source,'web','norrath-atlas-32k_files'), {recursive:true}).catch(()=>{}),
    cp(join(root,'web','vendor','openseadragon'), join(source,'web','vendor','openseadragon'), {recursive:true}).catch(()=>{}),
    writeFile(join(source, 'package.json'), JSON.stringify({ name: metadata.name, productName: metadata.productName, version: metadata.version, description: metadata.description, main: metadata.main })),
  ]);
  for (const name of ['LICENSE','build/three.module.js','build/three.core.js','examples/jsm/loaders/GLTFLoader.js','examples/jsm/utils/BufferGeometryUtils.js','examples/jsm/utils/SkeletonUtils.js']) {
    const target=join(source,'node_modules','three',name);
    await mkdir(join(target,'..'),{recursive:true});
    await cp(join(root,'node_modules','three',name),target);
  }
  const [app] = await packager({ dir: source, name: metadata.productName, executableName, platform, arch,
    icon: platform === 'win32' ? join(root,'desktop','icon.ico') : undefined,
    electronVersion: metadata.devDependencies.electron, out: join(stage, 'out'), asar: true, prune: false });
  await Promise.all([
    platform === 'linux' && cp(join(root,'web/icons/icon-512.png'),join(app,'eq-log-tools.png')),
    cp(join(root, 'themes'), join(app, 'themes'), { recursive: true, filter: path => !/\.~\d+~$/.test(path) }),
    cp(join(root, 'desktop', 'PORTABLE.md'), join(app, 'README.md')),
    bundleLantern(platform, arch, stage, join(app,'resources','lantern')),
  ]);
  const label = `${executableName}-${platform === 'win32' ? 'windows' : 'linux'}-${arch}`;
  if (format === 'installer') await buildWindowsInstaller(app,stage,dist);
  else if (format === 'appimage') await buildAppImage(app, label, stage, dist);
  else {
    const zip = join(dist, `${label}.zip`);
    const stream = createWriteStream(zip);
    const archive = archiver('zip', { zlib: { level: 6 } });
    const closed = once(stream, 'close');
    const error = new Promise((_, reject) => archive.once('error', reject));
    archive.pipe(stream);
    archive.directory(app, label);
    await Promise.race([Promise.all([archive.finalize(), closed]), error]);
    console.log(`Built ${zip}`);
  }
} finally {
  await rm(stage, { recursive: true, force: true });
}
