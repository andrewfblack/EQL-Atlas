import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';

// This module is only used by the in-game text map exporter.
const styles={
  bank:['Bank','255,210,0'],trainer:['Trainer','140,200,255'],craft:['Craft','220,120,255'],
  travel:['Travel','80,215,245'],vendor:['Vendor','45,210,100'],quest:['Quest','255,165,45'],
  named:['Named','255,90,90'],npc:['NPC','200,200,200'],
};
const key=name=>name.toLowerCase().replace(/\s*\(.*/,'').replace(/[^a-z0-9]/g,'');
function classify(label,rgb) {
  if (/^to |\b(?:roam\w*|wander\w*|legend|original map|revised map|zone in|succor)\b|https?:|www\./i.test(label)) return;
  if (/\b(?:bank|banker)\b/i.test(label)) return 'bank';
  if (/\b(?:gm|guildmaster|trainer)\b/i.test(label)) return 'trainer';
  if (/\b(?:loom|forge|kiln|oven|pottery wheel|brew barrel|brewing barrel|sewing kit|jewelcrafting table|mixing bowl)\b/i.test(label)) return 'craft';
  if (/\b(?:docks?|pier|translocator|portal|teleporter?|teleport)\b/i.test(label)) return 'travel';
  if (/\b(?:quests?|quest giver|task master|tasks?)\b/i.test(label)) return 'quest';
  if (/\b(?:hunter|raid|rare spawn|named)\b/i.test(label) || /^(127|128),64,0$/.test(rgb)) return 'named';
  if (/\b(?:merchant|vendor)\b/i.test(label) || /^0,(127|128),0$/.test(rgb)) return 'vendor';
  if (/\b(?:soulbinder|soul binder|priest of discord)\b/i.test(label)) return 'npc';
}

export async function gameLandmarks(folder,snapshot) {
  const files=await readdir(folder);
  const wiki=snapshot?JSON.parse(await readFile(snapshot,'utf8')):{};
  return async (zone,bounds)=>{
    const markers=[],locations=[];
    function inside({x,y,z}) {
      return Number.isFinite(x) && Number.isFinite(y) && x>=bounds.minX && x<=bounds.maxX && y>=bounds.minY && y<=bounds.maxY &&
        (z===null || (Number.isFinite(z) && z>=bounds.minZ-10 && z<=bounds.maxZ+10));
    }
    function add(point) {
      if (!inside(point) || point.z===null || !Object.hasOwn(styles,point.type)) return;
      const name=key(point.label);
      if (!name || markers.some(m=>m.type===point.type && m.name===name && Math.hypot(m.x-point.x,m.y-point.y,m.z-point.z)<6)) return;
      markers.push({...point,name});
    }
    const pattern=new RegExp(`^${zone}(_\\d+)?\\.txt$`,'i');
    for (const file of files.filter(f=>pattern.test(f)).sort()) {
      const text=await readFile(join(folder,file),'utf8');
      for (const row of text.split(/\r?\n/)) {
        if (!/^P\s+/i.test(row)) continue;
        const fields=row.slice(2).split(',').map(v=>v.trim());
        const [x,y,z]=fields.slice(0,3).map(Number);
        const label=fields.slice(7).join(' ').replaceAll('_',' ').trim();
        if (inside({x,y,z}) && !/\b(?:roam\w*|wander\w*)\b/i.test(label)) locations.push({name:key(label),x,y,z});
        const type=classify(label,fields.slice(3,6).join(','));
        if (type) add({type,label,x,y,z});
      }
    }
    for (const p of wiki[zone] || []) {
      if (!inside(p) || !p.label) continue;
      const matches=markers.filter(m=>m.name===key(p.label) && Math.hypot(p.x-m.x,p.y-m.y)<45);
      // An overlay may know an NPC's role but lack a height. Use a unique
      // local match, never assume Z=0 in a multi-floor zone.
      if (matches.length===1 && p.type==='quest') matches[0].quest=true;
      else if (!matches.length) {
        const nearby=locations.filter(m=>m.name===key(p.label) && Math.hypot(p.x-m.x,p.y-m.y)<45);
        if (p.z===null && nearby.length===1) add({...p,...nearby[0]});
        else add(p);
      }
    }
    return markers.map(({x,y,z,type,label,quest})=>{
      const [role,rgb]=styles[type];
      const text=label.replace(/[‘’`]/g,"'").replace(/[^\x20-\x7e]|,/g,' ').replace(/\s*\((?:Bank|Banker|Merchant|Vendor|Hunter|Raid|Named|Quest)\)$/i,'').trim().replace(/\s+/g,'_');
      const tag=quest && type!=='quest'?`${role}+Quest`:role;
      return `P ${x}, ${y}, ${z}, ${rgb.replaceAll(',',', ')}, 2, [${tag}]_${text}`;
    });
  };
}
