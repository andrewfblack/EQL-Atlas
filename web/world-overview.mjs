// Relative positions follow the supplied Norrath reference. These are display
// coordinates only: every landmass shares a scale, but ocean distances are schematic.
const placement=[
  ['Antonica','Antonica',278,96,414,310,485,76],
  ['Odus','Odus',122,284,165,140,205,272],
  ['Faydwer','Faydwer',889,116,190,145,984,109],
  ['Kunark','Kunark',645,486,449,306,870,475],
  ['erudsxing','Erud’s Crossing',255,321,73,68,292,415],
  ['oot','Ocean of Tears',698,213,190,90,793,325],
  ['timorous','Timorous Deep',920,248,137,192,989,456]
];

const escapeHTML=text=>text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function worldOverview(images,revision,names=new Map()) {
  const entries=placement.flatMap(([key,label,x,y,w,h,tx,ty])=>{
    const map=images.find(r=>r.continent===key||r.zones.length===1&&r.zones[0]===key);
    return map?[{key,label,map,x,y,w,h,tx,ty}]:[];
  });
  // Island exports include large swaths of open water; don't let those frames
  // shrink every continent to fit a small offshore label slot.
  const continents=entries.filter(({map})=>map.continent!=='Islands');
  const unitsPerPixel=Math.max(1,...(continents.length?continents:entries).map(({map,w,h})=>Math.max(map.width/w,map.height/h)/(map.scale||1)));
  const slots=entries.map(({key,label,map,x,y,w,h,tx,ty})=>{
    const island=map.continent==='Islands';
    const ratio=1/(unitsPerPixel*(map.scale||1));
    const width=map.width*ratio,height=map.height*ratio;
    const left=x+(w-width)/2,top=y+(h-height)/2;
    const tiles=[...(map.positions||[]),...(map.insets||[]).map(p=>({...p,...p.box,dungeon:true}))];
    return `<a href="${island?`#region-${key}`:`#${key.toLowerCase()}`}" data-world-land="${key.toLowerCase()}" data-world-box="${[left,top,width,height].join(',')}" data-world-key="${key.toLowerCase()}" aria-label="Open ${label} map" class="world-land ${island?'world-island':''}">
      <rect x="${left}" y="${top}" width="${width}" height="${height}" rx="8"/>
      <image${island?' class="world-island-mosaic"':''} href="${map.file}?v=${revision}" x="${left}" y="${top}" width="${width}" height="${height}"/>
      ${tiles.filter(p=>p.detail).map(p=>`<image class="world-zone${p.dungeon?' dungeon-overlay':''}" data-source="${p.detail}?v=${revision}" data-zone="${p.zone}" x="${left+p.x*ratio}" y="${top+p.y*ratio}" width="${p.width*ratio}" height="${p.height*ratio}" preserveAspectRatio="none"><title>${escapeHTML(names.get(p.zone)||p.zone)}</title></image>`).join('')}
      <text x="${tx}" y="${ty}">${label}</text>
      ${tiles.filter(p=>p.detail).map(p=>`<text class="world-zone-title" data-overlay-zone="${p.zone}" x="${left+(p.x+p.width/2)*ratio}" y="${top+(p.y+p.height/2)*ratio}">${escapeHTML(names.get(p.zone)||p.zone)}</text>`).join('')}
    </a>`;
  }).join('');
  return `<section id="world" aria-label="World of Norrath">
    <div class="world-overlays" role="group" aria-label="World map overlays">
      <label><input type="checkbox" data-world-overlay="labels" checked> Landmass labels</label>
      <label><input type="checkbox" data-world-overlay="dungeons"> Dungeon maps</label>
      <label><input type="checkbox" data-world-overlay="names"> Zone names</label>
      <label><input type="checkbox" data-world-overlay="full"> Full-resolution maps</label>
    </div>
    <div class="world-controls" aria-label="World map zoom">
      <button type="button" data-world-zoom="out" aria-label="Zoom out">−</button>
      <button type="button" data-world-zoom="in" aria-label="Zoom in">+</button>
      <button type="button" data-world-zoom="fit">Fit</button>
      <label for="world-zoom-level">Zoom level</label><input id="world-zoom-level" type="range" min="0" max="25" value="0">
    </div>
    <div class="world-viewport" tabindex="0" aria-label="Scrollable world map">
      <svg class="world-overview" viewBox="0 0 1120 820" data-units-per-pixel="${unitsPerPixel}" role="group" aria-label="Norrath continents and islands">
        <g transform="translate(95 128)" class="world-compass"><path d="M0 -29 6 -6 25 0 6 6 0 29 -6 6 -25 0 -6 -6Z"/><text y="-38">N</text></g>
        ${slots}
      </svg>
    </div>
  </section>`;
}
