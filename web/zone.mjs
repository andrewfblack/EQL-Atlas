const $ = id => document.getElementById(id);
const zoneSelect = $('zone'), styleSelect = $('style'), map = $('map'), status = $('status');
let zoom = 1, request;
const json = async (url, signal) => {
  const response = await fetch(url, {signal});
  if (!response.ok) throw Error(`Map data unavailable: ${response.status}`);
  return response.json();
};

function setZoom(value) {
  zoom = Math.max(1, Math.min(8, value));
  if (map.firstElementChild) map.firstElementChild.style.width = `${100 * zoom}%`;
  $('minus').disabled = zoom === 1;
  $('plus').disabled = zoom === 8;
}
for (const [id, fn] of [['minus', () => setZoom(zoom / 1.5)], ['fit', () => setZoom(1)], ['plus', () => setZoom(zoom * 1.5)]]) $(id).onclick = fn;

function lineMap(text, name) {
  const paths = new Map();
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const row of text.split('\n')) {
    if (!row.startsWith('L ')) continue;
    const [x,y,z,u,v,w,r,g,b] = row.slice(2).split(',').map(Number);
    if (![x,y,z,u,v,w,r,g,b].every(Number.isFinite)) continue;
    minX = Math.min(minX, x, u); minY = Math.min(minY, y, v);
    maxX = Math.max(maxX, x, u); maxY = Math.max(maxY, y, v);
    const color = r + g + b > 110 ? `rgb(${r},${g},${b})` : '#abc0cd';
    if (!paths.has(color)) paths.set(color, []);
    paths.get(color).push(`M${x} ${y}L${u} ${v}`);
  }
  if (!paths.size) throw Error('No map lines');
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  const width = Math.max(1, maxX - minX), height = Math.max(1, maxY - minY), margin = Math.max(width,height) * .03;
  svg.setAttribute('viewBox', `${minX-margin} ${minY-margin} ${width+2*margin} ${height+2*margin}`);
  svg.setAttribute('role','img'); svg.setAttribute('aria-label',`${name} line map`);
  for (const [color, commands] of paths) {
    const path = document.createElementNS(ns,'path');
    path.setAttribute('d',commands.join('')); path.setAttribute('fill','none');
    path.setAttribute('stroke',color); path.setAttribute('vector-effect','non-scaling-stroke');
    svg.append(path);
  }
  return svg;
}

try {
  const [zoneNames, colors, lines, exits] = await Promise.all([
    json('./maps/zone-names.json'), json('./maps/catalog.json'), json('./maps/line-zones.json'), json('./maps/world/zone-exits.json'),
  ]);
  const zones = new Set([...lines, ...colors.map(row => row.zone)]);
  const name = id => zoneNames[id] || id;
  for (const id of [...zones].sort((a,b) => name(a).localeCompare(name(b)))) zoneSelect.add(new Option(name(id),id));
  zoneSelect.disabled = false;

  async function draw() {
    request?.abort(); request = new AbortController();
    const {signal} = request, id = zoneSelect.value, selected = styleSelect.value;
    map.replaceChildren(); status.textContent = 'Loading map…';
    try {
      if (selected.startsWith('line:')) {
        const layers = await json(`./maps/lines/${id}.json`, signal);
        if (signal.aborted) return;
        const layer = Number(selected.slice(5));
        map.append(lineMap(layer < 0 ? layers.join('\n') : layers[layer],name(id)));
      } else {
        const image = new Image();
        image.alt = `${name(id)} color map`;
        image.src = './maps/' + encodeURIComponent(selected);
        await image.decode();
        if (signal.aborted) return;
        map.append(image);
      }
      status.textContent = '';
      setZoom(1);
    } catch { if (!signal.aborted) status.textContent = 'Could not load this map. Try another layer.'; }
  }

  async function selectZone() {
    const id = zoneSelect.value;
    const title = name(id);
    $('heading').textContent = title; document.title = `${title} · EQL Atlas`;
    history.replaceState(null,'',`?zone=${encodeURIComponent(id)}`);
    const connected = Object.keys(exits[id] || {}).filter(to => zones.has(to));
    $('exits').replaceChildren(...connected.map(to => {
      const li = document.createElement('li'), link = document.createElement('a');
      link.textContent = name(to); link.href = `?zone=${encodeURIComponent(to)}`; li.append(link); return li;
    }));
    $('connections').hidden = !connected.length;
    const choices = colors.filter(row => row.zone === id).sort((a,b) => Number(b.file.endsWith('-overview.png')) - Number(a.file.endsWith('-overview.png')));
    styleSelect.replaceChildren(...choices.map(row => new Option(`Color · ${row.file.replace(/\.png$/, '').replaceAll('-', ' ')}`,row.file)));
    if (lines.includes(id)) styleSelect.add(new Option('Line map · all layers','line:-1'));
    styleSelect.disabled = false;
    await draw();
    if (zoneSelect.value !== id || !lines.includes(id)) return;
    const active = request;
    try {
      const layers = await json(`./maps/lines/${id}.json`, active.signal);
      if (request !== active) return;
      if (layers.length > 1) layers.forEach((_,i) => styleSelect.add(new Option(`Line map · layer ${i+1}`,`line:${i}`)));
    } catch { /* the default all-layers map is still selectable */ }
  }

  const wanted = new URLSearchParams(location.search).get('zone');
  if (zones.has(wanted)) zoneSelect.value = wanted;
  zoneSelect.onchange = selectZone; styleSelect.onchange = draw;
  await selectZone();
  if (wanted && !zones.has(wanted)) status.textContent = `No hosted map for ${wanted}. Select another zone.`;
} catch { status.textContent = 'The map directory could not be loaded. Refresh to retry.'; }
