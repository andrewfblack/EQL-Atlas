import { copyFile, mkdir, mkdtemp, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const [destination=join(root,'dist/pages'),source=join(root,'pages-maps')]=process.argv.slice(2);
const out=resolve(destination);
const records=[], used=new Set();
const pairs=[];
async function scan(dir) {
  for (const entry of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))) {
    const file=join(dir,entry.name);
    if (entry.isDirectory()) await scan(file);
    else if (entry.isFile() && /^[a-z0-9][a-z0-9_-]*\.json$/.test(entry.name)) pairs.push(file);
  }
}
await scan(resolve(source)).catch(error=>{if (error.code!=='ENOENT') throw error;});
for (const json of pairs) {
  const file=basename(json,'.json')+'.png', png=join(dirname(json),file);
  const pngStat=await stat(png).catch(()=>null);
  if (!pngStat?.isFile() || pngStat.size>32*1024*1024) throw Error(`Missing or oversized approved PNG: ${png}`);
  if (used.has(file)) throw Error(`Duplicate map filename: ${file}`);
  used.add(file);
  const d=JSON.parse(await readFile(json,'utf8'));
  const {xMin:minX,yMin:minY,xMax:maxX,yMax:maxY}=d.mapCoordinates||{};
  const {min:low,max:high}=d.elevationBand||{};
  const {width,height,pixelsPerGameUnit:scale}=d;
  const header=(await readFile(png)).subarray(0,24);
  if (!/^[a-z][a-z0-9]*$/.test(d.zone) || d.projection!=='orthographic' || d.orientation!=='north-up' ||
      ![minX,minY,maxX,maxY,low,high,scale].every(Number.isFinite) || minX>=maxX || minY>=maxY || low>high || scale<=0 ||
      ![width,height].every(n=>Number.isInteger(n)&&n>0&&n<=8192) || width*height>32*1024*1024 ||
      Math.abs((maxX-minX)*scale-width)>.01 || Math.abs((maxY-minY)*scale-height)>.01 ||
      header.length!==24 || header.toString('hex',0,8)!=='89504e470d0a1a0a' || header.toString('ascii',12,16)!=='IHDR' ||
      header.readUInt32BE(16)!==width || header.readUInt32BE(20)!==height) throw Error(`Invalid map pair: ${json}`);
  records.push({entry:{zone:d.zone,file,minX,minY,maxX,maxY,low,high},png});
}
if (process.env.REQUIRE_PAGES_MAPS==='1' && !records.length) throw Error('No approved color maps in pages-maps/. See web/README.md.');
// Never copy game folders, installed profiles, raw logs, or entire dist directories.
await mkdir(out,{recursive:true});
const target=await mkdtemp(join(out,'.build-'));
const repo=process.env.GITHUB_REPOSITORY || '';
// Embed the two shipped themes so the installed app can restore them offline.
const themePackages={};
for (const [id,image] of [['moonlit','assets/moonrise.svg'],['sunlit','assets/sunrise.svg']]) {
  const dir=join(root,'themes',id);
  themePackages[id]={'theme.json':await readFile(join(dir,'theme.json'),'utf8'),[image]:await readFile(join(dir,image),'utf8')};
}
const releases=/^[\w.-]+\/[\w.-]+$/.test(repo)?`<meta name="portable-releases" content="https://github.com/${repo}/releases">`:'';
const app=(await readFile(join(root,'EQLogTools.html'),'utf8')).replace(/<link rel="icon" href="data:[^"]+">/,`<link rel="icon" href="./favicon.ico">
${[16,32,48,64].map(size=>`<link rel="icon" type="image/png" sizes="${size}x${size}" href="./icons/favicon-${size}.png">`).join('\n')}
<link rel="apple-touch-icon" href="./icons/apple-touch-icon.png">`).replace('<!-- pages-install-metadata -->',()=>`<link rel="manifest" href="./manifest.webmanifest">
<meta name="theme-color" content="#192228">
<script type="application/json" id="builtInThemes">${JSON.stringify(themePackages).replaceAll('<','\\u003c')}</script>
${releases}`);
await mkdir(join(target,'icons'));
await mkdir(join(target,'maps'));
const exits=JSON.parse(await readFile(join(root,'web/zone-exits.json'),'utf8'));
const available=new Set(records.map(({entry})=>entry.zone));
if (available.size) for (const zone of ['oasis','warslikswood','fearplane']) available.add(zone);
const links=[];
for (const [from,destinations] of Object.entries(exits)) {
  for (const [to,[x,y,z,travel]] of Object.entries(destinations)) {
    if (from===to || ![x,y,z].every(Number.isFinite) || (travel && !['boat','translocator','portal'].includes(travel))) throw Error(`Invalid exit: ${from} → ${to}`);
    if (available.has(from) && available.has(to)) links.push({from,to,x,y,z,travel});
  }
}
await Promise.all([
  writeFile(join(target,'maps/exits.json'),JSON.stringify(links)),
  writeFile(join(target,'index.html'),app),writeFile(join(target,'.nojekyll'),''),
  writeFile(join(target,'maps/catalog.json'),JSON.stringify(records.map(r=>r.entry))),
  copyFile(join(root,'web/sw.js'),join(target,'sw.js')),
  copyFile(join(root,'web/manifest.webmanifest'),join(target,'manifest.webmanifest')),
  copyFile(join(root,'web/favicon.ico'),join(target,'favicon.ico')),
  ...['favicon-16','favicon-32','favicon-48','favicon-64','apple-touch-icon','icon-192','icon-512','maskable-192','maskable-512'].map(name=>copyFile(join(root,`web/icons/${name}.png`),join(target,`icons/${name}.png`))),
  ...records.map(({entry,png})=>copyFile(png,join(target,'maps',entry.file))),
]);
console.log(`Built ${records.length} online color maps and app shell at ${target}`);
if (process.env.GITHUB_OUTPUT) await writeFile(process.env.GITHUB_OUTPUT,`site=${target}\n`,{flag:'a'});
