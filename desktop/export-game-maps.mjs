import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {contourColor} from './simplify-lines.mjs';
import {gameLandmarks} from './game-landmarks.mjs';

// EQ has four visibility buttons. Numbered app files can instead be dungeon
// floors, so combine their records before assigning native visibility layers.
const [source,output,flag,folder,snapshot]=process.argv.slice(2);
if (!source || !output || (flag && (flag!=='--landmarks' || !folder))) throw Error('Usage: node desktop/export-game-maps.mjs GENERATED_PACK NEW_FOLDER [--landmarks BREWELL_FOLDER [OVERLAY_JSON]]');
const landmarks=folder?await gameLandmarks(folder,snapshot):null;
const zones=new Map();
for (const name of (await readdir(source)).sort()) {
  const zone=/^([a-z][a-z0-9]*)(?:_\d+)?\.txt$/.exec(name)?.[1];
  if (!zone) continue;
  if (!zones.has(zone)) zones.set(zone,[]);
  zones.get(zone).push(name);
}
if (!zones.size) throw Error('No zone maps found');
await mkdir(output);
const totals=[0,0,0,0];
for (const [zone,files] of zones) {
  const layers=totals.map(()=>[]);
  const bounds={minX:Infinity,maxX:-Infinity,minY:Infinity,maxY:-Infinity,minZ:Infinity,maxZ:-Infinity};
  const texts=await Promise.all(files.map(file=>readFile(join(source,file),'utf8')));
  const header=texts[0].match(/^# EQL palette: (.+)$/m);
  if (!header) throw Error(`Missing generated palette for ${zone}. Use a v5 or newer pack.`);
  const palette=Object.fromEntries(header[1].split(';').map(pair=>pair.split('=')));
  for (const text of texts) for (const row of text.split(/\r?\n/)) {
    if (!row || row.startsWith('#')) continue;
    const fields=row.slice(2).split(',').map(s=>s.trim());
    const point=row.startsWith('P ');
    if ((!point && !row.startsWith('L ')) || fields.length!==(point?8:9)) throw Error(`Invalid record in ${zone}`);
    const color=fields.slice(6).join(',');
    if (landmarks && !point) for (const start of [0,3]) {
      const [x,y,z]=fields.slice(start,start+3).map(Number);
      bounds.minX=Math.min(bounds.minX,x);bounds.maxX=Math.max(bounds.maxX,x);
      bounds.minY=Math.min(bounds.minY,y);bounds.maxY=Math.max(bounds.maxY,y);
      bounds.minZ=Math.min(bounds.minZ,z);bounds.maxZ=Math.max(bounds.maxZ,z);
    }
    const layer=point?3:color===contourColor?(landmarks?1:2):color===palette.Roads || color===palette.Water?1:0;
    layers[layer].push(`${row[0]} ${fields.join(', ')}`);
  }
  if (landmarks) layers[2]=await landmarks(zone,bounds);
  for (const [i,rows] of layers.entries()) {
    if (!rows.length) continue;
    await writeFile(join(output,`${zone}${i?'_'+i:''}.txt`),rows.join('\r\n')+'\r\n',{flag:'wx'});
    totals[i]+=rows.length;
  }
}
console.log(`${zones.size} zones. Base: ${totals[0]}, ${landmarks?'terrain':'roads/water'}: ${totals[1]}, ${landmarks?'landmarks':'contours'}: ${totals[2]}, exits: ${totals[3]}`);
