import {copyFile,cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {layoutRegions,outdoorDungeonInsets} from './outdoor-atlas.mjs';

const PNG_W=1398, PNG_H=1125;

// Continent anchors on the painted artwork.
const continents={
  Antonica:{label:[578,88]}, Odus:{label:[232,352]},
  Faydwer:{label:[1085,262]}, Kunark:{label:[985,640]}
};
// Each continent's extent on "The World of Norrath" reference (0..1 of that
// image) and the matching extent on our painted artwork, in pixels.
const land={
  Antonica:{ref:[.275,.100,.600,.580],paint:[345,70,825,675]},
  Odus:{ref:[.055,.250,.235,.550],paint:[135,335,345,665]},
  Faydwer:{ref:[.575,.220,.950,.500],paint:[835,245,1355,540]},
  Kunark:{ref:[.525,.645,.900,.950],paint:[675,650,1330,1035]}
};
// zone id -> [continent, rx, ry, tier]  (rx/ry normalised on the world map)
const world={
  // --- Antonica ---
  halas:['Antonica',.380,.115,1], everfrost:['Antonica',.300,.175,1],
  lavastorm:['Antonica',.500,.185,1], neriaka:['Antonica',.545,.210,1],
  nektulos:['Antonica',.470,.265,1], misty:['Antonica',.365,.245,1],
  beholder:['Antonica',.335,.255,1], blackburrow:['Antonica',.335,.285,2],
  rivervale:['Antonica',.360,.280,1], kithicor:['Antonica',.435,.290,1],
  qeynos:['Antonica',.310,.300,1], qeytoqrg:['Antonica',.335,.315,1],
  qrg:['Antonica',.295,.315,1], commons:['Antonica',.480,.330,1],
  freportw:['Antonica',.545,.325,1], qey2hh1:['Antonica',.350,.335,1],
  northkarana:['Antonica',.395,.345,1], eastkarana:['Antonica',.445,.365,1],
  southkarana:['Antonica',.415,.375,1], nro:['Antonica',.520,.400,1],
  arena:['Antonica',.440,.405,1], rathemtn:['Antonica',.405,.415,1],
  lakerathe:['Antonica',.390,.435,1], sro:['Antonica',.520,.435,1],
  oggok:['Antonica',.480,.440,1], feerrott:['Antonica',.370,.465,1],
  innothule:['Antonica',.480,.515,1], grobb:['Antonica',.545,.535,1],
  // --- Odus ---
  erudnext:['Odus',.210,.330,1], tox:['Odus',.145,.385,1],
  kerraridge:['Odus',.075,.435,1], stonebrunt:['Odus',.155,.420,1],
  paineel:['Odus',.130,.465,1], hole:['Odus',.110,.495,2],
  // --- Faydwer ---
  felwithea:['Faydwer',.920,.250,1], gfaydark:['Faydwer',.820,.245,1],
  butcher:['Faydwer',.620,.285,1], lfaydark:['Faydwer',.710,.315,1],
  kaladima:['Faydwer',.600,.330,1], steamfont:['Faydwer',.900,.365,1],
  cauldron:['Faydwer',.620,.400,1], akanon:['Faydwer',.930,.400,2],
  // --- Kunark ---
  overthere:['Kunark',.630,.685,1], warslikswood:['Kunark',.685,.680,1],
  fieldofbone:['Kunark',.750,.700,1], lakeofillomen:['Kunark',.845,.700,1],
  cabeast:['Kunark',.800,.730,1], frontiermtns:['Kunark',.640,.730,1],
  burningwood:['Kunark',.565,.755,1], swampofnohope:['Kunark',.755,.800,1],
  dreadlands:['Kunark',.650,.835,1], emeraldjungle:['Kunark',.820,.890,1],
  firiona:['Kunark',.720,.930,1],
  // --- open water, placed on the painted seas ---
  erudsxing:[null,300,730,1], oot:[null,835,430,1], timorous:[null,1005,570,1]
};
// Regional reference maps fill the gaps the world map leaves out.
// [slice, nx, ny, tier] with nx/ny normalised on that regional map.
const slices={
  qeynos:[352,82,632,352], freeport:[432,175,828,505], ro:[398,378,802,678],
  karana:[438,278,782,582], faydwer:[835,245,1355,540], kunark:[672,612,1332,1038],
  odus:[132,332,348,668]
};
const regions={
  permafrost:['qeynos',.34,.155,1], qcat:['qeynos',.46,.835,2],
  runnyeye:['freeport',.13,.53,2], highpass:['freeport',.22,.66,1], highkeep:['freeport',.24,.63,2],
  befallen:['freeport',.53,.93,2], najena:['freeport',.68,.44,2], soltemple:['freeport',.80,.37,2],
  soldunga:['freeport',.78,.22,2], soldungb:['freeport',.58,.20,2],
  guktop:['ro',.75,.58,2], gukbottom:['ro',.85,.65,2], paw:['karana',.75,.13,2],
  cazicthule:['karana',.78,.72,2],
  crushbone:['faydwer',.30,.28,2], mistmoore:['faydwer',.55,.17,2],
  unrest:['faydwer',.38,.63,2], kedge:['faydwer',.15,.82,2],
  charasis:['kunark',.32,.30,2], dalnir:['kunark',.47,.28,2], kurn:['kunark',.70,.28,2],
  kaesora:['kunark',.85,.33,2], veeshan:['kunark',.13,.38,2], chardok:['kunark',.05,.50,2],
  droga:['kunark',.33,.50,2], nurga:['kunark',.43,.50,2], karnor:['kunark',.45,.62,2],
  veksar:['kunark',.52,.53,2], citymist:['kunark',.90,.44,1], trakanon:['kunark',.88,.72,1],
  sebilis:['kunark',.85,.80,2], skyfire:['kunark',.18,.44,1], warrens:['odus',.32,.42,2]
};
// Merged city labels pinned onto the painted artwork's actual city features.
const cityPoints={Qeynos:[420,383], Felwithe:[1218,305]};
// Cities split across zones collapse to one label, anchored on the first listed.
const cities=[
  ['Qeynos',['qeynos','qeynos2']], ['Freeport',['freportw','freportn','freporte']],
  ['Neriak',['neriaka','neriakb','neriakc']], ['Felwithe',['felwithea','felwitheb']],
  ['Kaladim',['kaladima','kaladimb']], ['Cabilis',['cabeast','cabwest']],
  ['Erudin',['erudnext','erudnint']], ['Guk',['guktop','gukbottom']]
];

export async function readZoneNames() {
  const app=await readFile(new URL('../EQLogTools.html',import.meta.url),'utf8');
  const names=new Map();
  for (const table of ['names','zoneDisplayNames']) {
    const body=app.match(new RegExp(`^const ${table} = \\{([\\s\\S]*?)^\\};`,'m'))?.[1] || '';
    for (const [,key,,label] of body.matchAll(/\b([a-z][a-z0-9]*):(['"])(.*?)\2/g)) names.set(key,label);
  }
  return names;
}

function anchorPoint(zone) {
  const w=world[zone];
  if (w) {
    const [continent,rx,ry,tier]=w;
    if (!continent) return {x:rx,y:ry,tier};                 // absolute painted pixels
    const {ref,paint}=land[continent], [x0,y0,x1,y1]=paint, [r0,c0,r1,c1]=ref;
    return {x:Math.round(x0+(rx-r0)/(r1-r0)*(x1-x0)), y:Math.round(y0+(ry-c0)/(c1-c0)*(y1-y0)), tier};
  }
  const a=regions[zone];
  if (!a) return null;
  const [slice,nx,ny,tier]=a, [x0,y0,x1,y1]=slices[slice];
  return {x:Math.round(x0+nx*(x1-x0)), y:Math.round(y0+ny*(y1-y0)), tier};
}

// Tier 0 = continents (always on). Tier 1 = regions and towns. Tier 2 = dungeons.
export function atlasLabels(overviews,exits,regions_) {
  const labels=[];
  for (const [continent,{label:[x,y]}] of Object.entries(continents))
    labels.push({id:`c-${continent}`,name:continent,x,y,tier:0});

  const point=new Map();
  for (const zone of Object.keys({...world,...regions})) {
    const at=anchorPoint(zone);
    if (at) point.set(zone,at);
  }
  // Collapse split cities to a single label on the primary zone.
  const consumed=new Set();
  for (const [city,zones] of cities) {
    const primary=zones.find(z=>point.has(z));
    if (!primary) continue;
    const at=point.get(primary), pin=cityPoints[city];
    labels.push({id:`city-${city}`,name:city,x:pin?pin[0]:at.x,y:pin?pin[1]:at.y,tier:1});
    for (const z of zones) { point.delete(z); consumed.add(z); }
  }
  for (const [zone,at] of point) labels.push({id:zone,name:zone,...at});

  // Anything the reference maps don't show keeps its exit-derived position.
  for (const group of regions_) {
    const pts=[];
    for (const p of group.placed) {
      const e=overviews.get(p.zone)?.entry;
      if (e) pts.push({zone:p.zone,x:p.x+(e.minX+e.maxX)/2, y:p.y+(e.minY+e.maxY)/2});
    }
    const missing=pts.filter(p=>!labels.some(l=>l.id===p.zone)&&!consumed.has(p.zone));
    const all=pts.length?pts:missing;
    const minX=Math.min(...all.map(p=>p.x)), maxX=Math.max(...all.map(p=>p.x));
    const minY=Math.min(...all.map(p=>p.y)), maxY=Math.max(...all.map(p=>p.y));
    const box=slices[group.continent==='Antonica'?'karana':group.continent.toLowerCase()];
    if (!box) continue;
    const [x0,y0,x1,y1]=box;
    for (const p of missing) {
      labels.push({id:p.zone,name:p.zone,tier:1,
        x:Math.round(x0+(p.x-minX)/(maxX-minX||1)*(x1-x0)),
        y:Math.round(y0+(p.y-minY)/(maxY-minY||1)*(y1-y0))});
    }
    for (const inset of outdoorDungeonInsets(pts.map(p=>p.zone),overviews,exits)) {
      if (labels.some(l=>l.id===inset.zone)||consumed.has(inset.zone)) continue;
      const parent=pts.find(p=>p.zone===inset.parent);
      if (!parent) continue;
      labels.push({id:inset.zone,name:inset.zone,tier:2,
        x:Math.round(x0+(parent.x-minX)/(maxX-minX||1)*(x1-x0)),
        y:Math.round(y0+(parent.y-minY)/(maxY-minY||1)*(y1-y0))});
    }
  }
  return labels;
}

export async function buildPaintedAtlas(target,overviews,exits) {
  const dir=join(target,'maps','world');
  await mkdir(dir,{recursive:true});
  await copyFile(new URL('./norrath-atlas.png',import.meta.url),join(dir,'norrath.png'));
  const names=await readZoneNames();
  const labels=atlasLabels(overviews,exits,layoutRegions(overviews,exits))
    .map(l=>({...l,name:l.name.includes(' ')?l.name:(names.get(l.id)||l.name)}));
  const template=await readFile(new URL('./atlas.html',import.meta.url),'utf8');
  const data=JSON.stringify({width:PNG_W,height:PNG_H,labels}).replaceAll('<','\\u003c');
  await writeFile(join(dir,'classic.html'),template.replace('/* atlas-data */',()=>`window.ATLAS=${data};`));

  await Promise.all([
    ...['norrath-atlas-32k.dzi','norrath-atlas-labels.json','zone-exits.json']
      .map(file=>copyFile(new URL(file,import.meta.url),join(dir,file))),
    readFile(new URL('./norrath-atlas.html',import.meta.url),'utf8').then(source=>writeFile(join(dir,'norrath-atlas.html'),source.replace('</head>',
      '<link rel="manifest" href="../../manifest.webmanifest">\n<link rel="icon" href="../../favicon.ico">\n</head>'))),
    cp(new URL('./norrath-atlas-32k_files/',import.meta.url),join(dir,'norrath-atlas-32k_files'),{recursive:true}),
    cp(new URL('./vendor/openseadragon/',import.meta.url),join(dir,'vendor','openseadragon'),{recursive:true}),
    writeFile(join(dir,'index.html'),'<!doctype html><meta http-equiv="refresh" content="0; url=norrath-atlas.html"><a href="norrath-atlas.html">Norrath Atlas</a>'),
  ]);
}
