import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,unlink,rmdir} from 'node:fs/promises';
import {join} from 'node:path';
import {promisify} from 'node:util';
import {outdoorSeam,outdoorTrimRect,oppositeSeamSide} from './outdoor-seams.mjs';
import {worldOverview} from './world-overview.mjs';

const run=promisify(execFile);
const convert=(...args)=>run(process.env.IMAGEMAGICK || 'convert',['-limit','thread','1',...args]);

async function readZoneNames() {
  const app=await readFile(new URL('../EQLogTools.html',import.meta.url),'utf8');
  const names=new Map();
  // Reuse the app's static labels without executing the app script.
  for (const table of ['zoneDisplayNames','names']) {
    const body=app.match(new RegExp(`^const ${table} = \\{([\\s\\S]*?)^\\};`,'m'))?.[1] || '';
    for (const [,key,,label] of body.matchAll(/\b([a-z][a-z0-9]*):(['"])(.*?)\2/g)) names.set(key,label);
  }
  return names;
}

const dungeonConnectors=new Set(['blackburrow']);
// Only these approved dungeon overviews are shown outside the terrain mosaic.
// Insets that would otherwise sit on a neighbour's art get nudged [dx,dy].
const dungeonPlacement=new Map(Object.entries({hole:[-520,0]}));
const dungeonParents=new Map(Object.entries({
  befallen:'commons', charasis:'overthere', chardok:'burningwood', crushbone:'gfaydark', droga:'frontiermtns',
  guktop:'innothule', gukbottom:'guktop', highkeep:'highpass', hole:'paineel', kaesora:'fieldofbone',
  kedge:'cauldron', karnor:'dreadlands', kurn:'fieldofbone', najena:'lavastorm', nurga:'frontiermtns', paw:'southkarana',
  permafrost:'everfrost', qcat:'qeynos2', runnyeye:'beholder', sebilis:'trakanon', soldunga:'lavastorm',
  soldungb:'lavastorm', soltemple:'lavastorm', veksar:'lakeofillomen', warrens:'paineel'
}));

export function outdoorDungeonInsets(zones,overviews,exits) {
  const included=new Set(zones), insets=[];
  let added;
  do {
    added=false;
    for (const [zone,parent] of dungeonParents) {
      if (included.has(zone) || !included.has(parent) || !overviews.has(zone)) continue;
      const outgoing=(exits.get(parent)||[]).filter(e=>e.to===zone && !e.travel);
      const incoming=(exits.get(zone)||[]).filter(e=>e.to===parent && !e.travel);
      if (!outgoing.length || !incoming.length) continue;
      included.add(zone);added=true;
      insets.push({zone,parent,number:insets.length+1,entrance:outgoing[0]});
    }
  } while (added);
  return insets;
}

export function placeDungeonInset(anchor,width,height,occupied) {
  const gap=12, centerX=Math.max(0,Math.round(anchor.x-width/2)), centerY=Math.max(0,Math.round(anchor.y-height/2));
  const xs=new Set([0,centerX]), ys=new Set([0,centerY]);
  for (const b of occupied) {
    xs.add(Math.max(0,b.x-width-gap));xs.add(b.x+b.width+gap);
    ys.add(Math.max(0,b.y-height-gap));ys.add(b.y+b.height+gap);
  }
  let best, score=Infinity;
  for (const x of xs) for (const y of ys) {
    const distance=(x-centerX)**2+(y-centerY)**2;
    if (distance>=score || occupied.some(b=>x<b.x+b.width+gap && x+width+gap>b.x && y<b.y+b.height+gap && y+height+gap>b.y)) continue;
    best={x,y,width,height};score=distance;
  }
  return best;
}

// Outdoor terrain, above-ground towns and selected connecting dungeons. List anchors before neighbors.
const groups={
  Antonica:'commons ecommons freportw freporte freportn qeynos2 qeynos qeytoqrg blackburrow qey2hh1 qrg northkarana southkarana eastkarana highpass kithicor rivervale misty beholder nektulos lavastorm nro oasis sro ro lakerathe arena rathemtn feerrott cazicthule oggok innothule grobb everfrost halas',
  Faydwer:'gfaydark lfaydark butcher cauldron steamfont unrest akanon felwithea felwitheb mistmoore',
  Odus:'tox erudnext paineel kerraridge stonebrunt',
  Kunark:'dreadlands burningwood frontiermtns skyfire lakeofillomen overthere firiona fieldofbone warslikswood cabeast cabwest emeraldjungle citymist trakanon swampofnohope',
  Islands:'erudsxing oot timorous'
};

// Matched visually against the two north-up exports. Keep route data unchanged.
const preferredLandExits=new Map([
  ['freportw:freportn',[127,-215,-15]],
  ['freportn:freportw',[-490,404,-15]],
  ['qeynos2:qeynos',[4,147,-2]],
  ['qeynos:qeynos2',[441,-455,-2]]
]);

function atlasLandExit(exits,from,to) {
  const candidates=(exits.get(from)||[]).filter(e=>e.to===to && !e.travel);
  const point=preferredLandExits.get(`${from}:${to}`);
  if (point) return candidates.find(e=>e.x===point[0] && e.y===point[1] && e.z===point[2]);
  return candidates.length===1?candidates[0]:null;
}

// Display-only shifts: leave room around Blackburrow, and keep the Rathe branch together.
export function outdoorDisplayOffsets(seams) {
  const branch=new Set(['rathemtn']);
  const children=new Map();
  for (const {from,to} of seams) {
    if (!children.has(from)) children.set(from,[]);
    children.get(from).push(to);
  }
  for (const zone of branch) for (const next of children.get(zone)||[]) branch.add(next);
  const offsets=new Map([...branch].map(zone=>[zone,{x:3400,y:0}]));
  if (children.get('qeytoqrg')?.includes('blackburrow') && children.get('blackburrow')?.includes('everfrost')) {
    offsets.set('blackburrow',{x:1200,y:-2400});
    offsets.set('everfrost',{x:0,y:-3500});
    offsets.set('halas',{x:0,y:-3500});
  }
  return offsets;
}

export function placeOutdoorRegions(overviews,exits) {
  const regions=[];
  for (const [continent,list] of Object.entries(groups)) {
    const remaining=new Set(list.split(' ').filter(zone=>overviews.has(zone)));
    while (remaining.size) {
      const first=remaining.values().next().value;
      const placed=new Map([[first,{zone:first,x:0,y:0}]]), seams=[];
      remaining.delete(first);
      for (const {zone,x,y} of placed.values()) {
        for (const next of remaining) {
          const a=atlasLandExit(exits,zone,next), b=atlasLandExit(exits,next,zone);
          if (!a || !b) continue;
          const sx=x+a.x, sy=y+a.y;
          const fit=outdoorSeam(zone,next);
          placed.set(next,{zone:next,x:sx-b.x+(fit?.dx||0),y:sy-b.y+(fit?.dy||0)});
          seams.push({from:zone,to:next,x:sx,y:sy});
          remaining.delete(next);
        }
      }
      regions.push({continent,placed:[...placed.values()],seams});
    }
  }
  return regions;
}

// These are atlas-only directions, not exit matches. Preserve each group's internal seams.
export function joinApproximateRegions(regions,overviews) {
  const layout=[['stonebrunt','paineel','west',700],['fieldofbone','dreadlands','east',6500],
    ['cabeast','fieldofbone','west',700]];
  const bounds=({zone,x,y})=>{
    const {minX,minY,maxX,maxY}=overviews.get(zone).entry;
    return {left:x+minX,right:x+maxX,top:y+minY,bottom:y+maxY};
  };
  for (const [zone,anchor,direction,gap] of layout) {
    const source=regions.find(r=>r.placed.some(p=>p.zone===zone));
    const target=regions.find(r=>r.placed.some(p=>p.zone===anchor));
    if (!source || !target || source===target) continue;
    const a=bounds(target.placed.find(p=>p.zone===anchor)), b=bounds(source.placed.find(p=>p.zone===zone));
    const moving=source.placed.map(bounds), fixed=target.placed.map(bounds);
    let dx=(a.left+a.right-b.left-b.right)/2, dy=(a.top+a.bottom-b.top-b.bottom)/2;
    if (direction==='west') dx=a.left-gap-Math.max(...moving.map(r=>r.right));
    if (direction==='east') dx=a.right+gap-Math.min(...moving.map(r=>r.left));
    if (direction==='south') dy=a.bottom+gap-Math.min(...moving.map(r=>r.top));
    for (;;) {
      const collisions=moving.flatMap(p=>fixed.filter(q=>p.left+dx<q.right+200&&p.right+dx>q.left-200&&p.top+dy<q.bottom+200&&p.bottom+dy>q.top-200).map(q=>[p,q]));
      if (!collisions.length) break;
      if (direction==='west') dx=Math.min(...collisions.map(([p,q])=>q.left-201-p.right));
      if (direction==='east') dx=Math.max(...collisions.map(([p,q])=>q.right+201-p.left));
      if (direction==='south') dy=Math.max(...collisions.map(([p,q])=>q.bottom+201-p.top));
    }
    target.placed.push(...source.placed.map(p=>({...p,x:p.x+dx,y:p.y+dy,approximate:true})));
    target.seams.push(...source.seams.map(s=>({...s,x:s.x+dx,y:s.y+dy})));
    regions.splice(regions.indexOf(source),1);
  }
  return regions;
}

export const layoutRegions=(overviews,exits)=>joinApproximateRegions(placeOutdoorRegions(overviews,exits),overviews);

export async function buildOutdoorAtlas(target,overviews,exits) {
  const regions=layoutRegions(overviews,exits);
  if (!regions.length) return;
  const names=await readZoneNames();
  const dir=join(target,'maps','outdoors');await mkdir(dir);
  const layerDir=join(dir,'layers');await mkdir(layerDir);
  const detailDir=join(dir,'detail');await mkdir(detailDir);
  const sourceDir=join(dir,'.atlas-source');await mkdir(sourceDir);
  const images=[];
  for (const {continent,placed,seams} of regions) {
    const displayOffsets=outdoorDisplayOffsets(seams);
    const layers=placed.map(({zone,x,y,approximate})=>{
      const {png,entry}=overviews.get(zone);
      const {minX,minY,maxX,maxY}=entry, offset=displayOffsets.get(zone);
      return {zone,png,w:maxX-minX,h:maxY-minY,x:x+minX+(offset?.x||0),y:y+minY+(offset?.y||0),localBounds:{minX,minY,maxX,maxY},approximate};
    });
    const left=Math.min(...layers.map(p=>p.x)), top=Math.min(...layers.map(p=>p.y));
    const w=Math.max(...layers.map(p=>p.x+p.w))-left, h=Math.max(...layers.map(p=>p.y+p.h))-top;
    const scale=Math.min(.4,3000/Math.max(w,h));
    let width=Math.ceil(w*scale)+2, height=Math.ceil(h*scale)+2;
    const pixelX=x=>1+Math.round((x-left)*scale), pixelY=y=>1+Math.round((y-top)*scale);
    const file=`${placed[0].zone}.webp`;
    const args=['-size',`${width}x${height}`,'xc:none'];
    const positions=[], base=new Map(), trims=new Map();
    for (const p of layers) {
      const pw=Math.max(1,Math.round(p.w*scale)), ph=Math.max(1,Math.round(p.h*scale));
      const imageArgs=[p.png,'-transparent','#10141b','-resize',`${pw}x${ph}!`];
      const x=pixelX(p.x), y=pixelY(p.y);
      const name=`${p.zone}.webp`;
      positions.push({zone:p.zone,file:`layers/${name}`,x,y,width:pw,height:ph,localBounds:p.localBounds,...(dungeonConnectors.has(p.zone)?{dungeon:true}:{}),...(p.approximate?{approximate:true}:{})});
      const path=join(sourceDir,`${p.zone}.png`);
      await convert(...imageArgs,'+repage',`PNG32:${path}`);
      base.set(p.zone,path);
    }
    const byZone=new Map(positions.map(p=>[p.zone,p]));
    const correctedSeams=seams.map(seam=>{
      const from=displayOffsets.get(seam.from)||{x:0,y:0}, to=displayOffsets.get(seam.to)||{x:0,y:0};
      const deferred=from.x!==to.x || from.y!==to.y;
      const fit=deferred?null:outdoorSeam(seam.from,seam.to);
      const x=pixelX(seam.x+from.x), y=pixelY(seam.y+from.y);
      let trimmed=false;
      if (fit) {
        const a=byZone.get(seam.from), b=byZone.get(seam.to);
        for (const [tile,other,keep] of [[a,b,fit.keep],[b,a,oppositeSeamSide(fit.keep)]]) {
          const rect=outdoorTrimRect(tile,other,keep,x,y,Math.ceil(fit.radius*scale));
          if (!rect) continue;
          if (!trims.has(tile.zone)) trims.set(tile.zone,[]);
          trims.get(tile.zone).push({other,rect});trimmed=true;
        }
      }
      const dungeonLink=deferred && (dungeonConnectors.has(seam.from)||dungeonConnectors.has(seam.to));
      return {...seam,x,y,trimmed,adjusted:Boolean(fit?.dx||fit?.dy),deferred,
        ...(dungeonLink?{dungeonLink,endX:pixelX(seam.x+to.x),endY:pixelY(seam.y+to.y)}:{})};
    });
    for (const p of positions) {
      let path=base.get(p.zone);
      const native=overviews.get(p.zone);
      const detail=[native.png,'-transparent','#10141b','+repage'];
      const nativeX=x=>Math.round(x*native.width/p.width), nativeY=y=>Math.round(y*native.height/p.height);
      for (const {other,rect:{left,top,width,height}} of trims.get(p.zone)||[]) {
        const x=left-p.x,y=top-p.y;
        const dw=nativeX(x+width)-nativeX(x),dh=nativeY(y+height)-nativeY(y);
        if (dw<=0||dh<=0) continue;
        detail.push('(',base.get(other.zone),'-crop',`${width}x${height}+${left-other.x}+${top-other.y}`,'+repage','-resize',`${dw}x${dh}!`,')',
          '-geometry',`+${nativeX(x)}+${nativeY(y)}`,'-compose','DstOut','-composite');
      }
      p.detail=`detail/${p.zone}.webp`;
      await convert(...detail,'-strip','-define','webp:lossless=true','-define','webp:method=2',join(dir,p.detail));
      if (layers.length>1) {
        const commands=[path];
        for (const {other,rect:{left,top,width,height}} of trims.get(p.zone)||[]) {
          commands.push('(',base.get(other.zone),'-crop',`${width}x${height}+${left-other.x}+${top-other.y}`,'+repage',')',
            '-geometry',`+${left-p.x}+${top-p.y}`,'-compose','DstOut','-composite');
        }
        path=join(dir,p.file);
        await convert(...commands,'-strip','-quality','87',path);
      }
      args.push(path,'-geometry',`+${p.x}+${p.y}`,'-compose','over','-composite');
    }
    const zones=placed.map(p=>p.zone);
    const occupied=[...positions];
    const insets=outdoorDungeonInsets(zones,overviews,exits).map(({zone,parent,number,entrance})=>{
      const p=byZone.get(parent), b=p?.localBounds;
      const inside=entrance && b && entrance.x>=b.minX && entrance.x<=b.maxX && entrance.y>=b.minY && entrance.y<=b.maxY;
      const marker=inside?{x:p.x+(entrance.x-b.minX)*p.width/(b.maxX-b.minX),y:p.y+(entrance.y-b.minY)*p.height/(b.maxY-b.minY)}:null;
      const {entry:localBounds,png}=overviews.get(zone);
      const dw=Math.max(1,Math.round((localBounds.maxX-localBounds.minX)*scale));
      const dh=Math.max(1,Math.round((localBounds.maxY-localBounds.minY)*scale));
      const [dx=0,dy=0]=dungeonPlacement.get(zone)||[];
      const anchor=marker||{x:p.x+p.width/2,y:p.y+p.height/2};
      const box=placeDungeonInset({x:anchor.x+dx,y:anchor.y+dy},dw,dh,occupied);
      occupied.push(box);
      byZone.set(zone,{...box,localBounds});
      width=Math.max(width,box.x+box.width+2);height=Math.max(height,box.y+box.height+2);
      args.push('(',png,'-transparent','#10141b','-resize',`${dw}x${dh}!`,')',
        '-geometry',`+${box.x}+${box.y}`,'-compose','over','-composite');
      return {zone,parent,number,marker,box,localBounds:{minX:localBounds.minX,minY:localBounds.minY,maxX:localBounds.maxX,maxY:localBounds.maxY},overview:localBounds.file,detail:`detail/${zone}.webp`};
    });
    for (const {zone,detail} of insets) await convert(overviews.get(zone).png,'-transparent','#10141b','-strip',
      '-define','webp:lossless=true','-define','webp:method=2',join(dir,detail));
    args[1]=`${width}x${height}`;
    await convert(...args,'-strip','-quality','87',join(dir,file));
    await Promise.all([...base.values()].map(path=>unlink(path)));
    images.push({continent,file,width,height,scale,positions,layers:layers.length>1?positions:[],zones,seams:correctedSeams,insets});
  }
  await rmdir(sourceDir);
  await writeFile(join(dir,'catalog.json'),JSON.stringify({regions:images}));
  const revision=createHash('sha256').update(JSON.stringify(images)).digest('hex').slice(0,12);
  const template=await readFile(new URL('./outdoors.html',import.meta.url),'utf8');
  await writeFile(join(dir,'index.html'),template.replace('<!-- outdoor-regions -->',()=>worldOverview(images,revision,names)));
  console.log(`Built ${images.filter(r=>r.seams.length).length} stitched outdoor regions and ${images.filter(r=>!r.seams.length).length} separate outdoor maps`);
}
