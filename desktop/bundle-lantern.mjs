import { spawn } from 'node:child_process';
import { chmod, cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const commit='bb4cdba64c1f0453568f3a11f158a38ee1659d0c';
const upstream='https://github.com/LanternEQ/LanternExtractor';
const dotnet=process.env.DOTNET || 'dotnet';

function run(command,args,cwd) {
  return new Promise((resolve,reject)=>{
    const child=spawn(command,args,{cwd,stdio:'inherit',env:{...process.env,DOTNET_CLI_TELEMETRY_OPTOUT:'1'}});
    child.on('error',error=>reject(new Error(`Could not launch ${command}. Install Git and the .NET SDK, or set DOTNET to the SDK executable.`,{cause:error})));
    child.on('exit',code=>code===0?resolve():reject(Error(`${command} failed (${code}).`)));
  });
}

export async function bundleLantern(platform,arch,stage,destination) {
  if (arch!=='x64') return;
  const rid=`${platform==='win32'?'win':'linux'}-x64`;
  const checkout=join(stage,'lantern-source'), publish=join(stage,'lantern-publish');
  await mkdir(checkout);
  await run('git',['init','-q'],checkout);
  await run('git',['fetch','--quiet','--depth=1',upstream+'.git',commit],checkout);
  await run('git',['checkout','--quiet','--detach','FETCH_HEAD'],checkout);
  const source=join(checkout,'LanternExtractor');
  const project=join(source,'LanternExtractor.csproj');
  const archive=join(source,'EQ','Archive','PfsArchive.cs');
  const csproj=await readFile(project,'utf8'), original=await readFile(archive,'utf8');
  // This is the only use of DotNetZip in the pinned source. Use built-in zlib instead.
  const begin=original.indexOf('            var output = new byte[inflatedSize];');
  const finish=original.indexOf('                return true;',begin);
  const end=finish<0?-1:original.indexOf('            }',finish+'                return true;'.length);
  if (begin<0 || end<0 || !original.includes('using Ionic.Zlib;') || !csproj.includes('<PackageReference Include="DotNetZip" Version="1.16.0" />')) throw Error('LanternExtractor source changed; review the packaging patch.');
  await writeFile(archive,original.slice(0,begin).replace('using Ionic.Zlib;','using System.IO.Compression;')+`            inflatedBytes = null;
            if (inflatedSize <= 0 || inflatedSize > 16 * 1024 * 1024) return false;
            try
            {
                var result = new byte[inflatedSize];
                using (var input = new MemoryStream(deflatedBytes))
                using (var zlib = new ZLibStream(input, CompressionMode.Decompress))
                {
                    int offset = 0;
                    while (offset < result.Length)
                    {
                        int read = zlib.Read(result, offset, result.Length - offset);
                        if (read == 0) return false;
                        offset += read;
                    }
                    if (zlib.ReadByte() != -1) return false;
                }
                inflatedBytes = result;
                return true;
            }
            catch (IOException e)
            {
                logger.LogError("PfsArchive: Could not inflate block: " + e.Message);
                return false;
            }
            catch (InvalidDataException e)
            {
                logger.LogError("PfsArchive: Invalid compressed block: " + e.Message);
                return false;
            }`+original.slice(end+'            }'.length));
  await writeFile(project,csproj.replace(/^[ \t]*<PackageReference Include="DotNetZip" Version="1\.16\.0" \/>\r?\n/m,''));
  await run(dotnet,['publish',project,'-c','Release','-r',rid,'-o',publish,'-p:UseCurrentRuntimeIdentifier=false','-p:NuGetAudit=true','-warnaserror:NU1903,NU1904'],checkout);
  await mkdir(destination,{recursive:true});
  const exe=`LanternExtractor${platform==='win32'?'.exe':''}`;
  await cp(join(publish,exe),join(destination,exe),{preserveTimestamps:true});
  await cp(join(checkout,'LICENSE'),join(destination,'LICENSE-LanternExtractor.txt'));
  await cp(join(publish,'ClientData'),join(destination,'ClientData'),{recursive:true});

  const assets=JSON.parse(await readFile(join(source,'obj','project.assets.json'),'utf8'));
  const notices=join(destination,'third-party-notices');
  await mkdir(notices);
  const packageFolders=Object.keys(assets.packageFolders);
  const target=Object.entries(assets.targets).find(([key])=>key.endsWith(`/${rid}`))?.[1];
  if (!target) throw Error(`Missing .NET dependency manifest for ${rid}.`);
  const packages=new Set(Object.keys(target).filter(key=>assets.libraries[key]?.type==='package'));
  for (const {name,version} of assets.project.frameworks['net6.0'].downloadDependencies || []) packages.add(`${name.toLowerCase()}/${version.replace(/^\[|\]$/g,'')}`);
  for (const key of packages) {
    const path=assets.libraries[key]?.path || key, name=key.replace('/','-');
    for (const folder of packageFolders) {
      const dir=join(folder,path), files=await readdir(dir).catch(()=>null);
      if (!files) continue;
      for (const file of files.filter(f=>/^(license|licence|copying|notice|thirdpartynotices)([._-]|$)|\.nuspec$/i.test(f))) {
        const notice=join(notices,`${name}-${file}`);
        await cp(join(dir,file),notice);
        await chmod(notice,0o644);
      }
      break;
    }
  }
  await writeFile(join(destination,'SOURCE.txt'),`LanternExtractor\n${upstream}/tree/${commit}\nBuilt from the MIT-licensed source revision above. EQL Map Tools replaces DotNetZip with .NET ZLibStream for PFS decompression. See LICENSE-LanternExtractor.txt and third-party-notices/. No EverQuest assets are bundled.\n`);
}
