import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const atlas=read('./norrath-atlas.html');
const labels=JSON.parse(read('./norrath-atlas-labels.json')).labels;
const exits=JSON.parse(read('./zone-exits.json'));
// Exercise the standalone atlas's inline naming and search functions without the viewer.
const naming=atlas.slice(atlas.indexOf('    var ROUTE_CITY ='),atlas.indexOf('    function routeLabel('));
const format=atlas.slice(atlas.indexOf('    function prettyZone('),atlas.indexOf('    function publishRouteZones('));
const {prettyZone,findAtlasLabels}=runInNewContext(`${naming}\n${format}\n({prettyZone,findAtlasLabels})`,{
  zoneNames:Object.fromEntries(labels.map(({id,name})=>[id,name])),
});

test('every Atlas route zone has a unique readable name',()=>{
  const ids=new Set(Object.entries(exits).flatMap(([from,to])=>[from,...Object.keys(to)]));
  const names=[...ids].map(id=>{
    const name=prettyZone(id);
    assert.notEqual(name,'Unknown zone',id);
    assert.notEqual(name,id,id);
    return name;
  });
  assert.equal(new Set(names).size,ids.size);
  assert.equal(prettyZone('freporte'),'East Freeport');
  assert.equal(prettyZone('freportw'),'West Freeport');
  assert.equal(prettyZone('qeynos'),'South Qeynos');
});

test('Find on Atlas accepts both split-zone names and short IDs',()=>{
  for (const query of ['East Freeport','freporte','North Freeport']) {
    assert.equal(findAtlasLabels(labels,query)[0]?.id,'city-Freeport');
  }
  assert.equal(findAtlasLabels(labels,'Abysmal Sea')[0]?.id,'feature-abysmal-sea');
});

const travel=atlas.slice(atlas.indexOf('    var ROUTE_STYLE ='),atlas.indexOf('    function buildZoneNames('));
const {classifyAtlasTravel,atlasRouteSegments,atlasSailingWaypoints,ROUTE_STYLE}=runInNewContext(`${travel}\n({classifyAtlasTravel,atlasRouteSegments,atlasSailingWaypoints,ROUTE_STYLE})`);
const travelFor=(from,to)=>{
  const exit=exits[from][to];
  return classifyAtlasTravel((Array.isArray(exit[0])?exit:[exit]).map(row=>row[3]));
};

test('boat, translocator and portal legs have non-land strokes',()=>{
  assert.equal(travelFor('freportw','freporte').style,'land');
  assert.equal(travelFor('freporte','qeynos').style,'boat');
  assert.equal(travelFor('butcher','timorous').style,'teleport');
  assert.equal(travelFor('oasis','hateplane').style,'teleport');
  assert.equal(travelFor('erudnext','erudsxing').style,'mixed');
  assert.notEqual(ROUTE_STYLE.boat.color,ROUTE_STYLE.teleport.color);
  assert.equal(ROUTE_STYLE.land.dash,undefined);
  assert.ok(ROUTE_STYLE.boat.dash && ROUTE_STYLE.teleport.dash);
});

test('merged city pins retain the next boat leg and unlocated boat spans are not guessed',()=>{
  const points={freportw:{x:1,y:1},freporte:{x:1,y:1},qeynos:{x:20,y:2}};
  const path=['freportw','freporte','qeynos'];
  const full=atlasRouteSegments(path,id=>points[id],travelFor);
  assert.equal(full.length,1);
  assert.equal(full[0].style,'boat');
  assert.ok(full[0].waypoints.length>2);
  const hidden=atlasRouteSegments(path,id=>id==='freporte'?null:points[id],travelFor);
  assert.equal(hidden.length,0);
});

test('every Atlas boat departure has a sailing corridor in the correct direction',()=>{
  for (const [from,dests] of Object.entries(exits)) for (const to of Object.keys(dests)) {
    const {stop}=travelFor(from,to);
    if (!stop.startsWith('Boat')) continue;
    const corridor=atlasSailingWaypoints(from,to);
    assert.ok(corridor?.length>=2,`${from} → ${to}`);
    const backwards=atlasSailingWaypoints(to,from);
    assert.deepEqual(backwards,corridor.slice().reverse());
  }
});
