import {copyFile,mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync,gunzipSync} from 'node:zlib';
import {readZoneExits} from './zone-exits.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const directory=join(root,'line-maps');

// Store only line geometry and floor metadata. The shared route index supplies
// exits, and the app's interactive overlays supply every other type of marker.
export async function packLines(source) {
  const zones=new Map();
  for (const file of await readdir(source)) {
    const m=/^([a-z][a-z0-9]*)(?:_(\d+))?\.txt$/.exec(file);
    if (!m) continue;
    if (!zones.has(m[1])) zones.set(m[1],[]);
    zones.get(m[1]).push({file,layer:Number(m[2]||0)});
  }
  if (!zones.size) throw Error('No generated zone maps');
  await mkdir(directory,{recursive:true});
  for (const [zone,files] of zones) {
    const texts=[];
    for (const {file} of files.sort((a,b)=>a.layer-b.layer)) {
      const rows=(await readFile(join(source,file),'utf8')).split(/\r?\n/).filter(row=>row.startsWith('L ') || /^# EQL (floor cuts|palette): /.test(row));
      if (!rows.some(row=>row.startsWith('L '))) throw Error(`No geometry in ${file}`);
      texts.push(rows.join('\n'));
    }
    if (!texts[0].includes('# EQL palette: ')) throw Error(`Expected generated app pack: ${zone}`);
    await writeFile(join(directory,zone+'.gz'),gzipSync(JSON.stringify(texts),{level:9}));
  }
  console.log(`Packed ${zones.size} zones`);
}

export async function bundledHTML(webFolder) {
  const lines={};
  if (webFolder) await mkdir(webFolder,{recursive:true});
  for (const file of (await readdir(directory)).sort()) {
    if (!/^[a-z][a-z0-9]*\.gz$/.test(file)) continue;
    const zone=file.slice(0,-3),path=join(directory,file);
    const bytes=await readFile(path);
    const layers=JSON.parse(gunzipSync(bytes));
    if (!layers.length || layers.some(text=>!/^L /m.test(text) || /^P /m.test(text))) throw Error(`Invalid clean pack: ${zone}`);
    if (webFolder) await copyFile(path,join(webFolder,zone+'.bin'));
    lines[zone]=webFolder?true:bytes.toString('base64');
  }
  if (!Object.keys(lines).length) throw Error('Missing line pack');
  const exits=[...(await readZoneExits()).values()].flat().filter(e=>lines[e.from] && lines[e.to]);
  const data=JSON.stringify({lines,exits}).replaceAll('<','\\u003c');
  const html=await readFile(join(root,'EQLogTools.html'),'utf8');
  return html.replace('<!-- built-in-line-maps -->',()=>`<script type="application/json" id="builtInMaps">${data}</script>`);
}

export async function writeWebLineMaps(folder) {
  await mkdir(folder,{recursive:true});
  const zones=[];
  for (const file of (await readdir(directory)).sort()) {
    if (!/^[a-z][a-z0-9]*\.gz$/.test(file)) continue;
    const zone=file.slice(0,-3);
    const layers=JSON.parse(gunzipSync(await readFile(join(directory,file))));
    if (!layers.length || layers.some(text=>!/^L /m.test(text) || /^P /m.test(text))) throw Error(`Invalid clean pack: ${zone}`);
    await writeFile(join(folder,`${zone}.json`),JSON.stringify(layers));
    zones.push(zone);
  }
  if (!zones.length) throw Error('Missing line maps');
  return zones;
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  if (process.argv[2]) await packLines(process.argv[2]);
  await mkdir(join(root,'dist'),{recursive:true});
  await writeFile(join(root,'dist/EQLogTools.html'),await bundledHTML());
}
