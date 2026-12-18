import assert from 'node:assert/strict';
import test from 'node:test';
import {placeOutdoorRegions,outdoorDisplayOffsets,outdoorDungeonInsets,placeDungeonInset,joinApproximateRegions} from './outdoor-atlas.mjs';
import {outdoorSeam,outdoorTrimRect} from './outdoor-seams.mjs';
import {readZoneExits} from './zone-exits.mjs';
import {worldOverview} from './world-overview.mjs';

test('world view keeps islands separate from mainland mosaics and links to regional detail',()=>{
  const svg=worldOverview([
    {continent:'Odus',zones:['tox','paineel'],file:'tox.webp'},
    {continent:'Islands',zones:['erudsxing'],file:'erudsxing.webp'}
  ],'test');
  assert.match(svg,/href="#odus"/);
  assert.match(svg,/href="#region-erudsxing"/);
  assert.match(svg,/href="erudsxing.webp\?v=test"/);
  assert.doesNotMatch(svg,/world-terrain|norrath-waves|atlas-sea/);
  assert.match(svg,/id="world-zoom-level" type="range" min="0" max="25"/);
  assert.doesNotMatch(svg,/Velious/);
});

test('outdoor placements align reciprocal land exits without crossing transports or ambiguous exits',()=>{
  const overviews=new Map(['commons','ecommons','freportw','freportn','butcher','befallen'].map(zone=>[zone,{}]));
  const exits=new Map();
  const add=(from,to,x,y,travel)=>exits.set(from,[...(exits.get(from)||[]),{to,x,y,travel}]);
  add('commons','ecommons',45,5);add('ecommons','commons',-15,8);
  add('ecommons','freportw',35,20);add('freportw','ecommons',-5,2);
  add('freportw','freportn',12,14);add('freportw','freportn',20,14);add('freportn','freportw',4,5);
  add('freportw','butcher',8,9,'boat');add('butcher','freportw',0,1,'boat');
  add('commons','befallen',1,2);add('befallen','commons',0,0);
  const regions=placeOutdoorRegions(overviews,exits);
  assert.deepEqual(regions.map(r=>r.placed.map(p=>p.zone)),[['commons','ecommons','freportw'],['freportn'],['butcher']]);
  assert.deepEqual(regions[0].placed[2],{zone:'freportw',x:100,y:-15});
  assert.deepEqual(regions[0].seams[1],{from:'ecommons',to:'freportw',x:95,y:-13});
});

test('a reviewed seam trims opposite halves of the shared area only',()=>{
  const a={x:0,y:0,width:120,height:100}, b={x:80,y:10,width:120,height:100};
  assert.deepEqual(outdoorSeam('ecommons','commons'),{keep:'right',radius:1400,dx:-0,dy:30});
  assert.deepEqual(outdoorTrimRect(a,b,'left',100,50,15),{left:100,top:35,width:15,height:30});
  assert.deepEqual(outdoorTrimRect(b,a,'right',100,50,15),{left:85,top:35,width:15,height:30});
  assert.equal(outdoorTrimRect(a,{...b,x:150},'left',100,50,30),null);
});

test('display offset moves the Rathe branch east without moving its lake connection',()=>{
  const offsets=outdoorDisplayOffsets([
    {from:'lakerathe',to:'rathemtn'},{from:'feerrott',to:'innothule'},
    {from:'rathemtn',to:'feerrott'},{from:'lakerathe',to:'arena'}
  ]);
  assert.deepEqual([...offsets.keys()],['rathemtn','feerrott','innothule']);
  for (const offset of offsets.values()) assert.deepEqual(offset,{x:3400,y:0});
});

test('North Freeport uses the chosen zigzag crossing despite alternate exits',async()=>{
  const overviews=new Map([['freportw',{}],['freportn',{}]]);
  const regions=placeOutdoorRegions(overviews,await readZoneExits());
  assert.equal(regions.length,1);
  assert.deepEqual(regions[0].placed[1],{zone:'freportn',x:617,y:-619});
  assert.deepEqual(regions[0].seams,[{from:'freportw',to:'freportn',x:127,y:-215}]);
});

test('South Qeynos attaches to North Qeynos at the inland crossing',async()=>{
  const overviews=new Map([['qeynos2',{}],['qeynos',{}]]);
  const regions=placeOutdoorRegions(overviews,await readZoneExits());
  assert.equal(regions.length,1);
  assert.deepEqual(regions[0].placed[1],{zone:'qeynos',x:-437,y:602});
  assert.deepEqual(regions[0].seams,[{from:'qeynos2',to:'qeynos',x:4,y:147}]);
});

test('Blackburrow joins the Qeynos Hills and Everfrost regions without reversing an exit',async()=>{
  const overviews=new Map(['qeytoqrg','blackburrow','everfrost','halas'].map(zone=>[zone,{}]));
  const regions=placeOutdoorRegions(overviews,await readZoneExits());
  assert.equal(regions.length,1);
  assert.deepEqual(regions[0].seams.map(({from,to})=>[from,to]),[
    ['qeytoqrg','blackburrow'],['blackburrow','everfrost'],['everfrost','halas']
  ]);
  assert.deepEqual(regions[0].placed[2],{zone:'everfrost',x:1014,y:-6694});
});

test('dungeon insets follow recorded land links without adding dungeon geometry to the mosaic',async()=>{
  const overviews=new Map(['innothule','guktop','gukbottom','befallen'].map(zone=>[zone,{}]));
  const exits=await readZoneExits();
  const [region]=placeOutdoorRegions(overviews,exits);
  const zones=region.placed.map(p=>p.zone);
  assert.deepEqual(zones,['innothule']);
  const insets=outdoorDungeonInsets(zones,overviews,exits);
  assert.deepEqual(insets.map(d=>[d.zone,d.parent]),[['guktop','innothule'],['gukbottom','guktop']]);
  assert.equal(insets[0].entrance.to,'guktop');
  assert.equal(insets[1].entrance.to,'gukbottom');
});

test('a dungeon inset goes in the nearest open space rather than over terrain or another inset',()=>{
  const terrain={x:0,y:0,width:100,height:100};
  const anchor={x:96,y:50};
  const first=placeDungeonInset(anchor,40,40,[terrain]);
  assert.deepEqual(first,{x:112,y:30,width:40,height:40});
  const second=placeDungeonInset(anchor,40,40,[terrain,first]);
  assert(second.x>=164 || second.y>=82 || second.y+40+12<=30);
});

test('approximate placement keeps Cabilis together without adding a fictional seam',async()=>{
  const overviews=new Map(['dreadlands','fieldofbone','cabeast','cabwest'].map(zone=>[zone,{entry:{minX:-400,maxX:400,minY:-300,maxY:300}}]));
  const parts=placeOutdoorRegions(overviews,await readZoneExits());
  const [region]=joinApproximateRegions(parts,overviews);
  assert.equal(parts.length,1);
  const [dreadlands,fieldofbone,east,west]=region.placed;
  assert(dreadlands.x<east.x && east.x<fieldofbone.x && west.x<fieldofbone.x);
  assert(east.approximate&&west.approximate&&fieldofbone.approximate);
  assert.equal(region.seams.length,1);
  assert.equal(region.seams[0].from,'cabeast');
});
