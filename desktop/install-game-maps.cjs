const {createHash,randomUUID}=require('node:crypto');
const fs=require('node:fs/promises');
const path=require('node:path');
const {fromBufferPromise}=require('yauzl');

const repo='andrewfblack/EQL-Map-Tools',pack='EQL-InGame-POI',MiB=1024*1024;

// The renderer supplies neither URLs nor paths. Use the main process's Node
// fetch so the browser session remains restricted to the wiki.
async function download(url,limit,timeout) {
  const response=await fetch(url,{signal:AbortSignal.timeout(timeout),headers:{'User-Agent':'EQL-Map-Tools'}});
  if (!response.ok) throw Error(`GitHub download failed (HTTP ${response.status}). Try again later.`);
  const chunks=[];let size=0;
  for await (const chunk of response.body) {
    size+=chunk.length;
    if (size>limit) throw Error('GitHub response exceeds the size limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks,size);
}

async function latestPack() {
  const release=JSON.parse(await download(`https://api.github.com/repos/${repo}/releases/latest`,MiB,15000));
  const tag=release.tag_name,asset=release.assets?.find(a=>a.name===`${pack}.zip`);
  if (!/^v?\d+\.\d+\.\d+$/.test(tag) || !/^sha256:[a-f0-9]{64}$/.test(asset?.digest) || !(asset.size>0 && asset.size<=32*MiB)) {
    throw Error('The latest GitHub release has no verifiable EQL-InGame-POI.zip.');
  }
  return {tag,size:asset.size,digest:asset.digest,url:`https://github.com/${repo}/releases/download/${tag}/${pack}.zip`};
}

async function extract(bytes,stage) {
  const zip=await fromBufferPromise(bytes,{strictFileNames:true});
  const zones=new Set(),bases=new Set();let total=0;
  try {
    if (zip.entryCount>4096) throw Error('Too many files in the map pack.');
    for await (const entry of zip.eachEntry()) {
      if (entry.fileName===`${pack}/`) continue;
      const match=/^EQL-InGame-POI\/(([a-z][a-z0-9]*)(_[123])?\.txt)$/.exec(entry.fileName);
      total+=entry.uncompressedSize;
      if (!match || entry.isEncrypted() || entry.uncompressedSize>8*MiB || total>128*MiB) throw Error('Unexpected file or size in the map pack.');
      const [,name,zone,layer]=match;
      const stream=await zip.openReadStreamPromise(entry),chunks=[];
      for await (const chunk of stream) chunks.push(chunk);
      const content=Buffer.concat(chunks);
      if (!content.length || content.includes(0) || !/^[LP] /.test(content.toString('ascii',0,2))) throw Error(`Invalid map: ${name}`);
      await fs.writeFile(path.join(stage,name),content,{flag:'wx'});
      zones.add(zone);if (!layer) bases.add(zone);
    }
    if (!zones.size || bases.size!==zones.size) throw Error('Missing base maps in the download.');
    return zones.size;
  } finally {zip.close();}
}

async function targetDirectory(root) {
  const files=await fs.readdir(root);
  const maps=files.find(name=>name.toLowerCase()==='maps');
  if (!maps || !files.some(name=>/^(?:eqgame\.exe|.+\.(?:s3d|eqg))$/i.test(name)) || !(await fs.lstat(path.join(root,maps))).isDirectory()) {
    throw Error('Choose the EverQuest Legends game folder containing the maps directory and game files.');
  }
  const target=path.join(root,maps,pack);
  const current=await fs.lstat(target).catch(error=>{if (error.code!=='ENOENT') throw error;});
  if (current && !current.isDirectory()) throw Error(`${target} must be a regular directory.`);
  return {target,exists:Boolean(current)};
}

async function install(root,release,confirm,progress) {
  const {target,exists}=await targetDirectory(root);
  const backup=exists?path.join(root,`${pack}-backup-${randomUUID()}`):null;
  if (!await confirm({target,backup,...release})) return {canceled:true};
  progress('Downloading and verifying the map pack…');
  const bytes=await download(release.url,release.size,90000);
  if (bytes.length!==release.size || `sha256:${createHash('sha256').update(bytes).digest('hex')}`!==release.digest) throw Error('Map pack checksum mismatch. Try downloading again.');
  progress('Preparing the in-game maps…');
  const stage=await fs.mkdtemp(path.join(root,'.eql-install-'));
  try {
    const zones=await extract(bytes,stage);
    const check=await targetDirectory(root);
    if (check.target!==target || check.exists!==exists) throw Error('The destination changed. Please try again.');
    if (backup) await fs.rename(target,backup);
    try {await fs.rename(stage,target);}
    catch (error) {
      if (backup) await fs.rename(backup,target).catch(()=>{throw Error(`Update failed. Your old maps are at ${backup}`);});
      throw error;
    }
    return {target,backup,zones,tag:release.tag};
  } finally {await fs.rm(stage,{recursive:true,force:true}).catch(()=>{});}
}

function gameMapInstaller(win,dialog) {
  let busy=false;
  return async()=>{
    if (busy) return {error:'An installation is already running.'};
    busy=true;
    const progress=text=>{if (!win.isDestroyed()) win.webContents.send('maps:installStatus',text);};
    try {
      const pick=await dialog.showOpenDialog(win,{title:'Select the EverQuest Legends game folder',properties:['openDirectory']});
      if (pick.canceled) return {canceled:true};
      progress('Checking the latest GitHub release…');
      const release=await latestPack();
      return await install(pick.filePaths[0],release,async({target,backup,tag,size})=>{
        const action=backup?'Update':'Install';
        const result=await dialog.showMessageBox(win,{type:'question',buttons:['Cancel',action],cancelId:0,defaultId:1,
          message:`${action} ${pack} from GitHub ${tag} (${(size/MiB).toFixed(1)} MB)?`,
          detail:`Destination: ${target}`+(backup?`\n\nYour existing pack, including edits, will be moved to:\n${backup}`:'')});
        return result.response===1;
      },progress);
    } catch (error) {return {error:error.message};}
    finally {busy=false;}
  };
}
module.exports={gameMapInstaller,install};
