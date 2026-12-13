const { execFile } = require('node:child_process');
const {gameMapInstaller}=require('./install-game-maps.cjs');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');
const run = promisify(execFile);

const slug = /^[a-z][a-z0-9]*$/;
const rendererFiles = new Map([
  ['/map-renderer.html','map-renderer.html'], ['/map-renderer.js','map-renderer.js'],
  ...['build/three.module.js','build/three.core.js','examples/jsm/loaders/GLTFLoader.js','examples/jsm/utils/BufferGeometryUtils.js','examples/jsm/utils/SkeletonUtils.js'].map(file=>[`/three/${file}`,`../node_modules/three/${file}`]),
]);

function installMapGeneration({ win, ipcMain, dialog, BrowserWindow, protocol, data, resources, valid }) {
  const origin='eql-map-render://local';
  const output=path.join(data,'generated-maps');
  const filename=zone=>path.join(output,`${zone}-generated-overview`);
  const bundled=resources?path.join(resources,'lantern',process.platform==='win32'?'LanternExtractor.exe':'LanternExtractor'):null;
  const hasBundled=()=>bundled?fs.access(bundled).then(()=>true,()=>false):Promise.resolve(false);
  let job, converter;
  protocol.handle('eql-map-render',async request=>{
    const url=new URL(request.url), relative=url.hostname==='local' && rendererFiles.get(url.pathname);
    if (!relative || request.method!=='GET') return new Response(null,{status:404});
    return new Response(await fs.readFile(path.join(__dirname,relative)),{headers:{'Content-Type':relative.endsWith('.html')?'text/html':'text/javascript'}});
  });
  async function list() {
    const files=await fs.readdir(output).catch(()=>[]), rows=[];
    for (const file of files) {
      const zone=/^([a-z][a-z0-9]*)-generated-overview\.json$/.exec(file)?.[1];if (!zone) continue;
      try {
        const d=JSON.parse(await fs.readFile(filename(zone)+'.json','utf8'));
        if (d.zone===zone && (await fs.stat(filename(zone)+'.png')).isFile()) rows.push(d);
      } catch {}
    }
    return rows;
  }
  async function generate(keepModels=false) {
    if (job) throw Error('Map generation is already running.');
    const signal=(job=new AbortController()).signal;
    let renderer, scratch;
    try {
      const folder=await dialog.showOpenDialog(win,{title:'Choose the EverQuest Legends game folder',properties:['openDirectory']});
      if (folder.canceled || signal.aborted) return {canceled:true};
      const root=folder.filePaths[0];
      if (/[\r\n]/.test(root)) throw Error('Invalid game folder path.');
      const mapNames=await fs.readdir(path.join(root,'maps')).catch(()=>null);
      if (!mapNames) throw Error('Choose a game folder with a maps subfolder.');
      const files=new Map((await fs.readdir(root)).map(name=>[name.toLowerCase(),name]));
      const zones=[...new Set(mapNames.map(name=>name.toLowerCase().replace(/(?:_\d+)?\.txt$/,'')).filter(name=>slug.test(name)))].sort();
      const done=new Set((await list()).map(d=>d.zone));
      const modelFolder=keepModels===true?path.join(output,'models'):null;
      const saved=new Set(modelFolder?await fs.readdir(modelFolder).catch(()=>[]):[]);
      const needsModel=zone=>modelFolder && !saved.has(`${zone}.glb`);
      const work=[], unsupported=[], failed=[];
      for (const zone of zones) {
        if (done.has(zone) && !needsModel(zone)) continue;
        (files.has(`${zone}.s3d`)?work:unsupported).push(zone);
      }
      const summary={generated:0,modelsSaved:0,modelFolder,unsupported,failed,existing:done.size};
      if (!work.length) return summary;
      const packaged=await hasBundled();
      let env=process.env;
      if (packaged && process.platform==='linux') {
        const native=path.join(path.dirname(bundled),'native');
        if (await fs.access(path.join(native,'libgdiplus.so')).then(()=>true,()=>false)) {
          env={...process.env,LD_LIBRARY_PATH:[native,process.env.LD_LIBRARY_PATH].filter(Boolean).join(path.delimiter)};
        }
      }
      if (!packaged && !converter) {
        const pick=await dialog.showOpenDialog(win,{title:'Choose your trusted LanternExtractor executable',properties:['openFile']});
        if (pick.canceled || signal.aborted) return {canceled:true};
        converter=pick.filePaths[0];
      }
      scratch=await fs.mkdtemp(path.join(tmpdir(),'eql-map-tools-'));
      await fs.mkdir(output,{recursive:true});
      if (work.some(needsModel)) await fs.mkdir(modelFolder,{recursive:true});
      if (packaged) await fs.cp(path.join(path.dirname(bundled),'ClientData'),path.join(scratch,'ClientData'),{recursive:true});
      await fs.writeFile(path.join(scratch,'settings.txt'),`EverQuestDirectory = ${root}${path.sep}\nModelExportFormat = 2\nExportGltfInGlbFormat = true\nExportZoneWithObjects = false\nCopyMusic = false\nLoggerVerbosity = 2\n`);
      for (const [i,zone] of work.entries()) {
        if (signal.aborted) break;
        if (!win.isDestroyed()) win.webContents.send('maps:progress',{zone,index:i+1,total:work.length});
        const exportDir=path.join(scratch,'Exports',zone), model=path.join(exportDir,'Zone',`${zone}.glb`);
        try {
          await run(packaged?bundled:converter,[files.get(`${zone}.s3d`)],{cwd:scratch,env,timeout:75000,signal,windowsHide:true});
          const size=(await fs.stat(model)).size;
          if (size<20 || size>96*1024*1024) throw Error('Unsupported model size.');
          if (needsModel(zone)) {
            await fs.copyFile(model,path.join(modelFolder,`${zone}.glb`),fs.constants.COPYFILE_EXCL);
            summary.modelsSaved++;
          }
          if (done.has(zone)) continue;
          if (!renderer) {
            renderer=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
            renderer.webContents.setWindowOpenHandler(()=>({action:'deny'}));
            renderer.webContents.on('will-navigate',event=>event.preventDefault());
          }
          const glb=await fs.readFile(model);
          await renderer.loadURL(`${origin}/map-renderer.html`);
          // Reuse the hidden window, but start each zone with a fresh WebGL context.
          const result=await renderer.webContents.executeJavaScript(`window.renderZoneMap(${JSON.stringify(glb.toString('base64'))},${JSON.stringify(zone)})`);
          if (signal.aborted) break;
          const png=Buffer.from(result.png,'base64');
          if (png.length>32*1024*1024 || png.subarray(0,8).toString('hex')!=='89504e470d0a1a0a') throw Error('Invalid image.');
          await fs.writeFile(filename(zone)+'.png',png);
          await fs.writeFile(filename(zone)+'.json',JSON.stringify(result.metadata,null,2)+'\n');
          summary.generated++;
        } catch {if (!signal.aborted) failed.push(zone);}
        finally {await fs.rm(exportDir,{recursive:true,force:true});}
      }
      return {...summary,canceled:signal.aborted};
    } finally {
      if (renderer && !renderer.isDestroyed()) renderer.destroy();
      if (scratch) await fs.rm(scratch,{recursive:true,force:true}).catch(()=>{});
      job=null;
    }
  }
  const handlers={install:gameMapInstaller(win,dialog),generate,list,hasBundled,cancel:()=>job?.abort(),resetConverter:()=>{if (!job) converter=null;},png:async zone=>{
    if (typeof zone!=='string' || !slug.test(zone)) return null;
    const file=filename(zone)+'.png';
    if ((await fs.stat(file).catch(()=>null))?.size>32*1024*1024) return null;
    return fs.readFile(file).catch(()=>null);
  }};
  for (const [name,handler] of Object.entries(handlers)) ipcMain.handle(`maps:${name}`,(event,arg)=>{
    if (!valid(event)) throw Error('Invalid map request.');return handler(arg);
  });
  win.on('closed',()=>{
    job?.abort(); protocol.unhandle('eql-map-render');
    for (const name of Object.keys(handlers)) ipcMain.removeHandler(`maps:${name}`);
  });
}
module.exports={installMapGeneration};
