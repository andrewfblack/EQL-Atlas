import {mkdir,readFile,readdir,stat,writeFile} from 'node:fs/promises';
import {basename,join,resolve} from 'node:path';
import {MeshBasicMaterial,Vector3} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {contourColor,simplifyLines} from './simplify-lines.mjs';
import {dungeonLayers} from './dungeon-floors.mjs';
import {readZoneExits} from '../web/zone-exits.mjs';

// Lantern puts placed objects in separate meshes. Keep structures and landforms,
// but don't turn every tree canopy, chair and torch into a building outline.
const structure=/house|inn|shak|shack|hut|tent|leanto|outpost|tower|fort|fence|bridge|dock|ruin|gate|mill|barn|stair|hall|dune|mound/i;
const palette={Roads:'255,165,20',Water:'20,130,255',Stairs:'245,65,228',Buildings:'35,225,135'};
const legend='# EQL palette: '+Object.entries(palette).map(([name,rgb])=>`${name}=${rgb}`).join(';');

function feature(material,object) {
  // Some exports prefix the material name with the zone and/or object name.
  const name=material.split('_').at(-1);
  if (/stair|step|ladder/i.test(material) || /stair/i.test(object)) return 'Stairs';
  if (/^(?:s?w\d+|river\d*|ocean\d*|lake\d*)$/i.test(name) || /water/i.test(name) && !/underwater|rainwater|wall/i.test(name)) return 'Water';
  if (/path|road|trail/i.test(name)) return 'Roads';
  if (structure.test(object) && !/dune|mound/i.test(object)) return 'Buildings';
  if (/roof|brick|wal(?:l|\d)/i.test(name) && !/rock|canwall|sand|mtn|mtwall|cave|water/i.test(name)) return 'Buildings';
  return null;
}

function zoneLoader(zone) {
  return new GLTFLoader().register(parser=>({
    name:'ZoneGeometry',
    beforeRoot() {
      const {buffers,meshes,nodes}=parser.json;
      if (buffers?.some(b=>b.uri)) throw Error('External buffers are not supported');
      if (meshes[0]?.name?.toLowerCase()!==zone) return;
      for (const node of nodes) {
        if (node.mesh>0 && !structure.test(meshes[node.mesh].name)) delete node.mesh;
      }
    },
    loadMaterial:async index=>new MeshBasicMaterial({name:parser.json.materials[index].name || ''}),
  }));
}

// Intersect a slope with constant-height planes. Half-open intervals give a
// shared vertex to just one side, including when a whole edge is level.
function contours(triangles,lines) {
  const step=50;
  function intersect(a,b,z) {
    const t=(z-a[2])/(b[2]-a[2]);
    return [0,1].map(i=>Math.round((a[i]+t*(b[i]-a[i]))*100)/100);
  }
  for (const triangle of triangles) {
    const [a,b,c]=triangle.sort((p,q)=>p[2]-q[2]);
    for (let z=Math.ceil(a[2]/step)*step;z<c[2];z+=step) {
      const [x,y]=intersect(a,c,z);
      const [u,v]=z<b[2]?intersect(a,b,z):intersect(b,c,z);
      if (Math.hypot(u-x,v-y)>0.25) lines.push({a:[x,y,z],b:[u,v,z],color:contourColor});
    }
  }
}

async function lineMap(file,zone) {
  const bytes=await readFile(file);
  if (bytes.toString('ascii',0,4)!=='glTF') throw Error('Expected a binary glTF file');
  const {scene,parser}=await zoneLoader(zone).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  scene.updateMatrixWorld(true);
  const vertices=new Map(), edges=new Map(),walls=new Map(),terrain=[];
  let terrainArea=0;
  const normal=new Vector3(),delta=new Vector3();
  // Record which side of a wall edge has geometry. The base has wall above
  // but none below; diagonals and horizontal seams have wall on both sides.
  function wallEdge(a,b,third,surface) {
    if (a.id>b.id) [a,b]=[b,a];
    const [x,y,z]=a.xyz,dx=b.xyz[0]-x,dy=b.xyz[1]-y,dz=b.xyz[2]-z;
    const length2=dx*dx+dy*dy;
    if (length2<1 || dz*dz>length2*0.5) return;
    const t=((third.xyz[0]-x)*dx+(third.xyz[1]-y)*dy)/length2;
    const height=third.xyz[2]-z-t*dz;
    const id=`${a.id}:${b.id}`;
    if (!walls.has(id)) walls.set(id,{a,b,above:0,below:false});
    const wall=walls.get(id);
    if (height>0 && surface) wall.surface=surface;
    wall.above=Math.max(wall.above,height);
    if (height < -0.05) wall.below=true;
  }
  function edge(a,b,surface) {
    if (a.id>b.id) [a,b]=[b,a];
    const id=`${a.id}:${b.id}`;
    const prev=edges.get(id);
    if (!prev) edges.set(id,{a,b,normal:normal.clone(),boundary:true,crease:false,surface});
    else {
      prev.boundary=false;
      if (prev.surface!==surface) {
        // Mark transitions without drawing every building texture seam.
        prev.border=['Stairs','Water','Roads'].find(kind=>kind===prev.surface || kind===surface);
      }
      // Keep sharp changes of slope, discard interior triangulation and texture seams.
      if (prev.normal.dot(normal)<0.72) prev.crease=true;
    }
  }
  scene.traverse(mesh=>{
    if (!mesh.isMesh) return;
    const indexInFile=parser.associations.get(mesh)?.meshes;
    const object=indexInFile?parser.json.meshes[indexInFile].name || '':'';
    const surface=feature(mesh.material.name,object);
    const {index,attributes:{position}}=mesh.geometry;
    const sign=Math.sign(mesh.matrixWorld.determinant());
    const points=[];
    for (let i=0;i<position.count;i++) {
      const p=new Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
      // Match the north-up orthographic projection in map-renderer.js, in game units.
      const xyz=[-p.z,p.x,p.y].map(n=>Math.round(n*1000)/100);
      if (!xyz.every(Number.isFinite)) throw Error('Non-finite position');
      const key=xyz.join(',');
      if (!vertices.has(key)) vertices.set(key,{id:vertices.size,xyz,p});
      points.push(vertices.get(key));
    }
    const vertex=i=>points[index?index.getX(i):i];
    for (let i=0;i<(index?.count ?? position.count);i+=3) {
      const a=vertex(i),b=vertex(i+1),c=vertex(i+2);
      normal.subVectors(b.p,a.p).cross(delta.subVectors(c.p,a.p));
      const projectedArea=Math.abs(normal.y)*50; // half the cross product, in square game units
      if (!normal.lengthSq()) continue;
      normal.normalize().multiplyScalar(sign);
      if (Math.abs(normal.y)<0.18) {
        wallEdge(a,b,c,surface);wallEdge(b,c,a,surface);wallEdge(c,a,b,surface);
      }
      // Large ground facets distinguish outdoor terrain from stacked dungeon floors.
      if (surface!=='Water' && projectedArea>=100 && normal.y>=0.35) {
        terrainArea+=projectedArea;
        if (normal.y<1) terrain.push([a.xyz,b.xyz,c.xyz]);
      }
      if (normal.y<0.64) continue;
      edge(a,b,surface);edge(b,c,surface);edge(c,a,surface);
    }
  });
  const lines=[];
  if (terrainArea>=3000000) contours(terrain,lines);
  for (const [id,{a,b,boundary,crease,surface,border}] of edges) {
    if (!boundary && !crease && !border) continue;
    const wall=walls.get(id);
    walls.delete(id);
    if (Math.hypot(a.xyz[0]-b.xyz[0],a.xyz[1]-b.xyz[1])<0.25) continue;
    const kind=border || surface || wall?.surface;
    const color=palette[kind] || (boundary?'190,210,230':'90,140,170');
    lines.push({a:a.xyz,b:b.xyz,color});
  }
  for (const {a,b,above,below,surface} of walls.values()) {
    if (!below && above>=2) lines.push({a:a.xyz,b:b.xyz,color:palette[surface] || '190,210,230'});
  }
  if (!lines.length) throw Error('No map outlines found');
  return simplifyLines(lines);
}

const [output,...inputs]=process.argv.slice(2);
if (!inputs.length) throw Error('Usage: node desktop/generate-line-maps.mjs OUTPUT_FOLDER MODEL_FOLDER_OR_GLB [...]');
const models=new Map();
for (const input of inputs) {
  const files=(await stat(input)).isDirectory()?(await readdir(input,{recursive:true})).filter(f=>/\.glb$/i.test(f)).map(f=>join(input,f)):[input];
  for (const file of files) {
    const zone=/^([a-z][a-z0-9]*)\.glb$/i.exec(basename(file))?.[1].toLowerCase();
    if (!zone) continue;
    if (models.has(zone)) throw Error(`Duplicate zone: ${zone}`);
    models.set(zone,file);
  }
}
if (!models.size) throw Error('No zone GLBs found');
const exits=await readZoneExits();
await mkdir(output,{recursive:true});
let count=0,total=0,markers=0,split=0,floors=0;
for (const [zone,file] of models) {
  try {
    const lines=await lineMap(file,zone);
    const points=[];
    for (const {to,x,y,z,travel} of exits.get(zone) || []) {
      if (!models.has(to)) continue;
      points.push({z,row:`P ${x},${y},${z},60,160,255,2,to_${to}${travel?`_(${travel.replaceAll(' ','_')})`:''}`});
    }
    const layers=dungeonLayers(zone,lines,points);
    layers[0].splice(layers.length>1?1:0,0,legend);
    for (const [i,rows] of layers.entries()) {
      await writeFile(join(output,`${zone}${i?'_'+i:''}.txt`),rows.join('\r\n')+'\r\n',{flag:'wx'});
      total+=rows.filter(row=>row.startsWith('L ')).length;
    }
    if (layers.length>1) {split++;floors+=layers.length;}
    count++;markers+=points.length;
  } catch (error) {
    console.error(`${zone}: ${error.message}`);process.exitCode=1;
  }
}
console.log(`${count}/${models.size} maps, ${total} lines, ${markers} exit markers in ${resolve(output)}`);
console.log(`${split} zones split into ${floors} floors`);
