import * as THREE from 'three';
import { GLTFLoader } from './three/examples/jsm/loaders/GLTFLoader.js';

window.renderZoneMap = async (encoded, zone) => {
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  const {scene:model}=await new GLTFLoader().parseAsync(bytes.buffer,'');
  model.updateMatrixWorld(true);
  const bounds=new THREE.Box3(), a=new THREE.Vector3(), b=a.clone(), c=a.clone(), normal=a.clone(), delta=a.clone();
  model.traverse(mesh=>{
    if (!mesh.isMesh) return;
    const {position}=mesh.geometry.attributes, source=mesh.geometry.index, indices=[];
    const sign=Math.sign(mesh.matrixWorld.determinant());
    for (let i=0;i<(source?.count ?? position.count);i+=3) {
      const ia=source?.getX(i) ?? i, ib=source?.getX(i+1) ?? i+1, ic=source?.getX(i+2) ?? i+2;
      a.fromBufferAttribute(position,ia).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(position,ib).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(position,ic).applyMatrix4(mesh.matrixWorld);
      if (normal.subVectors(b,a).cross(delta.subVectors(c,a)).normalize().y*sign < -.22) continue;
      indices.push(ia,ib,ic);for (const p of [a,b,c]) bounds.expandByPoint(p);
    }
    mesh.geometry.setIndex(indices);mesh.frustumCulled=false;
    if (mesh.material.map && mesh.material.emissive) {
      mesh.material.emissive.set(0xffffff);mesh.material.emissiveMap=mesh.material.map;mesh.material.emissiveIntensity=2.6;
    }
  });
  if (bounds.isEmpty()) throw Error('No visible geometry.');
  const scene=new THREE.Scene();
  const sun=new THREE.DirectionalLight(0xffe2b7,1.75);sun.position.set(-60,90,35);
  scene.add(model,sun,new THREE.HemisphereLight(0xfff2dc,0x858eac,2.1),new THREE.AmbientLight(0xffffff,.55));
  const cx=(bounds.min.z+bounds.max.z)/2, cy=(bounds.min.x+bounds.max.x)/2;
  const spanX=(bounds.max.z-bounds.min.z)*1.07, spanY=(bounds.max.x-bounds.min.x)*1.07;
  if (!Number.isFinite(spanX+spanY) || Math.min(spanX,spanY)<=0) throw Error('Invalid map bounds.');
  const pixels=2048/Math.max(spanX,spanY), width=Math.round(spanX*pixels), height=Math.round(spanY*pixels);
  if (!width || !height) throw Error('Invalid image size.');
  const hw=width/pixels/2, hh=height/pixels/2;
  const camera=new THREE.OrthographicCamera(-hw,hw,hh,-hh,.1,bounds.max.y-bounds.min.y+200);
  camera.position.set(cy,bounds.max.y+100,cx);camera.up.set(-1,0,0);camera.lookAt(cy,bounds.min.y,cx);
  const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,alpha:true});
  try {
    renderer.setClearColor(0x000000,0);
    renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.38;
    renderer.setSize(width,height);renderer.render(scene,camera);
    const sample=document.createElement('canvas');sample.width=sample.height=64;
    const ctx=sample.getContext('2d');ctx.drawImage(renderer.domElement,0,0,64,64);
    const pixels32=ctx.getImageData(0,0,64,64).data;
    if (!pixels32.some((value,i)=>i%4===3 && value>8)) throw Error('Render is blank.');
    const pixelsPerGameUnit=pixels/10, xMin=(-cx-hw)*10, yMin=(cy-hh)*10;
    return {png:renderer.domElement.toDataURL('image/png').split(',')[1], metadata:{zone,projection:'orthographic',orientation:'north-up', width,height,pixelsPerGameUnit,
      elevationBand:{min:Math.floor(bounds.min.y*10),max:Math.ceil(bounds.max.y*10)},
      mapCoordinates:{xMin,yMin,xMax:xMin+width/pixelsPerGameUnit,yMax:yMin+height/pixelsPerGameUnit}}};
  } finally {
    renderer.dispose();renderer.forceContextLoss();
  }
};
