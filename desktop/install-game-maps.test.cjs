const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const archiver=require('archiver');
const {install}=require('./install-game-maps.cjs');

async function pack(name) {
  const zip=archiver('zip'),parts=[];
  zip.on('data',part=>parts.push(part));
  zip.append('L 0, 0, 0, 1, 1, 1, 0, 0, 0\r\n',{name});
  await zip.finalize();
  return Buffer.concat(parts);
}

test('map installation protects current edits and other packs on failure and update',async t=>{
  const root=await fs.mkdtemp(join(tmpdir(),'eql-maps-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const maps=join(root,'Maps'),target=join(maps,'EQL-InGame-POI');
  await fs.mkdir(target,{recursive:true});
  await fs.writeFile(join(root,'zone.s3d'),'');
  await fs.writeFile(join(maps,'zone.txt'),'default');
  await fs.writeFile(join(target,'zone.txt'),'personal edits');
  let bytes=await pack('OtherPack/zone.txt');
  t.mock.method(globalThis,'fetch',async()=>new Response(bytes));
  const run=(digest=createHash('sha256').update(bytes).digest('hex'),confirm=true)=>
    install(root,{size:bytes.length,digest:'sha256:'+digest},()=>confirm,()=>{});
  assert.deepEqual(await run(undefined,false),{canceled:true});
  assert.equal(fetch.mock.callCount(),0);
  await assert.rejects(run('wrong'),/checksum/);
  await assert.rejects(run(),/Unexpected file/);
  assert.equal(await fs.readFile(join(target,'zone.txt'),'utf8'),'personal edits');
  bytes=await pack('EQL-InGame-POI/zone.txt');
  const result=await run();
  assert.equal(result.zones,1);
  assert.equal(await fs.readFile(join(result.backup,'zone.txt'),'utf8'),'personal edits');
  assert.match(await fs.readFile(join(target,'zone.txt'),'utf8'),/^L /);
  assert.equal(await fs.readFile(join(maps,'zone.txt'),'utf8'),'default');
});
