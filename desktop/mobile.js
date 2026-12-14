'use strict';
const $ = id => document.getElementById(id);
const node = (tag, text, parent) => {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  parent?.append(el); return el;
};
const status = message => { $('status').textContent = message; };
const pairCode = location.hash.slice(1);
if (/^[a-f0-9]{10}$/i.test(pairCode)) { $('code').value = pairCode; history.replaceState(null, '', location.pathname); }
let current = 'maps', viewVersion = 0;
const selections = new Map();

function showPair(message = '') {
  ++viewVersion; $('view').replaceChildren(); $('pair').hidden = false; $('companion').hidden = true; status(message);
}
async function api(action, data, id) {
  const response = await fetch(`/api/${action}${id ? `?id=${encodeURIComponent(id)}` : ''}`, data === undefined ? {} :
    {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401) showPair(result.error);
    throw Error(result.error || 'Request failed.');
  }
  return result;
}
function errorMessage(error) { return error instanceof TypeError ? 'Could not reach the PC. Check Wi-Fi and that Direct Connect is running.' : error.message; }
function button(parent, label, action) {
  const el = node('button', label, parent); el.type = 'button';
  el.onclick = async () => {el.disabled = true;try {await action();} catch (error) {status(errorMessage(error));} finally {el.disabled = false;}};
  return el;
}
function field(parent, title, choices, picked) {
  const el = node('select', undefined, node('label', title, parent));
  el.add(new Option('Choose…',''));
  for (const [value,label] of choices) el.add(new Option(label,value));
  el.value = [...el.options].some(o=>o.value===picked)?picked:'';
  return el;
}
function rows(parent) { const el = node('ul', undefined, parent); el.className = 'rows'; return el; }
const date = value => new Date(value).toLocaleString();
const duration = ms => `${Math.floor(ms/3600000)}h ${Math.floor(ms/60000)%60}m`;

async function renderMaps(host, version) {
  const maps = await api('maps'); if (version !== viewVersion) return;
  if (!maps.length) {node('p','No color maps imported on the PC. Import PNG/JSON pairs under Settings → Maps.',host);return;}
  const zone = field(host,'Zone',[...new Map(maps.map(r=>[r.zone,r.name]))],selections.get('map-zone'));
  const details = node('div',undefined,host);
  function chooseZone() {
    details.replaceChildren(); const group = maps.filter(r=>r.zone===zone.value);
    selections.set('map-zone',zone.value); if (!group.length) return;
    const pick = field(details,'View',group.map(r=>[r.id,`${r.label} (Z ${r.low} to ${r.high})`]),selections.get('map-floor') || group[0].id);
    if (!pick.value) pick.value=group[0].id;
    const actions=node('div',undefined,details);actions.className='actions';
    const frame=node('div',undefined,details);frame.className='map-frame';
    const image=node('img',undefined,frame), note=node('small','',details);
    let zoom=1;
    button(actions,'Zoom in',()=>{zoom=Math.min(3,zoom+1);image.dataset.zoom=zoom;});
    button(actions,'Zoom out',()=>{zoom=Math.max(1,zoom-1);image.dataset.zoom=zoom;});
    image.onerror=()=>note.textContent='Could not load this map. Refresh or pair again if the connection expired.';
    image.onload=()=>note.textContent='';
    function show() {
      const map=group.find(r=>r.id===pick.value);
      if (!map) {image.removeAttribute('src');image.hidden=true;note.textContent='';return;}
      selections.set('map-floor',map.id);image.hidden=false;image.alt=`${map.name}: ${map.label}`;note.textContent='Loading color map…';
      image.src=`/api/map?id=${encodeURIComponent(map.id)}`;
    }
    pick.onchange=show;show();
  }
  zone.onchange=chooseZone;chooseZone();
}

async function renderRoutes(host, version) {
  const {zones,saved}=await api('routes'); if (version!==viewVersion) return;
  if (!zones.length) node('p','Load map files on the PC first.',host);
  const choices=zones.map(z=>[z.key,z.name]), start=field(host,'Start',choices,selections.get('start')), end=field(host,'Destination',choices,selections.get('end'));
  const actions=node('div',undefined,host);actions.className='actions'; const result=node('div',undefined,host);
  const preview = async save => {
    const pair={start:start.value,end:end.value}; selections.set('start',pair.start);selections.set('end',pair.end);
    const route=await api(save?'route-save':'route-preview',pair);if (version!==viewVersion) return;
    if (save) {await openView('routes',false);status('Route saved on the PC.');return;}
    result.replaceChildren();node('p',`Fewest linked exits, not walking directions.${route.warning}`,result);
    const steps=node('ol',undefined,result);
    for (const step of route.steps) {const li=node('li',`${step.from} → ${step.to}`,steps);node('small',`${step.label} · /loc ${step.loc.join(', ')}`,li);}
  };
  button(actions,'Preview',()=>preview(false));button(actions,'Save route',()=>preview(true));
  node('h3','Saved routes',host);
  if (!saved.length) node('p','No routes saved.',host);
  const list=rows(host);
  for (const route of saved) {
    const li=node('li',undefined,list);
    button(li,route.label,()=>{start.value=route.start;end.value=route.end;return preview(false);});
    button(li,'Remove',async()=>{await api('route-remove',{start:route.start,end:route.end});if (version===viewVersion) await openView('routes');});
  }
}

async function renderExports(host, version) {
  const list=await api('exports');if (version!==viewVersion) return;
  if (!list.length) {node('p','Select the game folder on the PC and create inventory, spellbook, or missing-spells exports in game.',host);return;}
  const labels={inventory:'Inventory',spellbook:'Known spells',missingspells:'Missing spells'};
  const pick=field(host,'Character export',list.map(r=>[r.id,`${r.label} · ${labels[r.kind]}`]),selections.get('export'));
  const detail=node('div',undefined,host);let load=0;
  async function show() {
    const request=++load, id=pick.value;selections.set('export',id);detail.replaceChildren();if (!id) return;
    const wait=node('p','Reading latest export…',detail);
    try {
      const data=await api('export',undefined,id);if (request!==load || version!==viewVersion) return;
      wait.remove();node('small',`Exported ${date(data.modified)}`,detail);
      const search=node('input',undefined,node('label','Filter by name',detail));search.type='search';
      const gear=data.kind==='inventory'?field(detail,'Location',[['worn','Equipped'],['bags','Bags'],['bank','Bank'],['shared','Shared bank'],['other','Other']],'worn'):null;
      if (gear) gear.options[0].text='All locations';
      const summary=node('p','',detail), result=rows(detail), owner=list.find(r=>r.id===id)?.owner;
      function filter() {
        result.replaceChildren();
        const query=search.value.trim().toLowerCase(), matches=data.rows.filter(r=>(!gear?.value || gear.value===r.location) && r.name.toLowerCase().includes(query));
        summary.textContent=matches.length>200?`Showing 200 of ${matches.length}; narrow your filter.`:`${matches.length} entries`;
        for (const row of matches.slice(0,200)) {
          const li=node('li',undefined,result);node('strong',row.name,li);
          node('small',gear?`${row.slot} · ×${row.count}${row.exaltations?.length?` · ${row.exaltations.map(e=>e.source?`${e.type}: ${e.source}`:e.type).join(', ')}`:''}`:`Level ${row.level}`,li);
          if (data.kind==='missingspells' && owner) button(li,'Add to checklist',async()=>{await api('shopping-add',{id,character:owner,spell:row.name});status(`${row.name} added to the checklist.`);});
        }
        if (data.kind==='missingspells' && !owner) summary.textContent+=' · Select this character’s log on the PC to enable its checklist.';
      }
      search.oninput=filter;if (gear) gear.onchange=filter;filter();
    } catch(error) {if (request===load && version===viewVersion) wait.textContent=errorMessage(error);}
  }
  pick.onchange=show;void show();
}

async function renderShopping(host,version) {
  const people=await api('shopping');if (version!==viewVersion) return;
  if (!people.length) {node('p','Open a character log or export spells on the PC.',host);return;}
  const pick=field(host,'Character',people.map(r=>[r.key,r.label]),selections.get('shopping') || people[0].key), list=rows(host);
  function render() {
    list.replaceChildren();const person=people.find(p=>p.key===pick.value);if (!person) return;
    selections.set('shopping',person.key);
    if (!person.entries.length) node('li','Add items from a missing-spells export in Gear & spells.',list);
    for (const item of person.entries) {
      const li=node('li',undefined,list), label=node('label',undefined,li), check=node('input',undefined,label);
      check.type='checkbox';check.checked=item.bought;label.append(item.label);
      check.onchange=async()=>{check.disabled=true;try {await api('shopping-check',{id:item.id,character:person.key,bought:check.checked});item.bought=check.checked;}catch(error){check.checked=item.bought;status(errorMessage(error));}finally{check.disabled=false;}};
      button(li,'Remove',async()=>{await api('shopping-remove',{id:item.id,character:person.key});person.entries=person.entries.filter(r=>r.id!==item.id);render();});
    }
  }
  pick.onchange=render;render();
}

async function renderSessions(host,version) {
  const sessions=await api('sessions');if (version!==viewVersion) return;
  if (!sessions.length) {node('p','No sessions saved on the PC.',host);return;}
  const pick=field(host,'Character',[...new Set(sessions.map(s=>[s.name,s.server].filter(Boolean).join(' · ')))].map(name=>[name,name]),selections.get('sessions'));
  pick.options[0].text='All characters';const list=rows(host);
  function render() {
    selections.set('sessions',pick.value);list.replaceChildren();
    for (const s of sessions) {
      const name=[s.name,s.server].filter(Boolean).join(' · ');if (pick.value && pick.value!==name) continue;
      const li=node('li',undefined,list), detail=node('details',undefined,li);
      node('summary',`${name} — ${date(s.start)}`,detail);
      node('small',`${duration(s.last-s.start)} · ${s.kills} kills · ${s.items||0} loot items · ${Math.floor((s.coin||0)/1000)} pp (${s.coin||0} cp total)`,detail);
      for (const zone of s.zones) node('small',`${zone.name} · ${duration(zone.ms)}`,detail);
    }
  }
  pick.onchange=render;render();
}

async function renderQuests(host,version) {
  let data=await api('quests',undefined,selections.get('quests'));
  if (version!==viewVersion) return;
  if (!data.people.length) {node('p','Open a character log on the PC to start a journal.',host);return;}
  const wrapper=node('div',undefined,host);wrapper.className='journal';
  const pick=field(wrapper,'Character',data.people,data.character);
  pick.options[0].disabled=true;
  const info=node('small','',wrapper), controls=node('fieldset',undefined,wrapper);
  const expanded=new Set(), drafts=new Map();
  let filter='active',busy=false,serial=0;
  const isCurrent=()=>version===viewVersion && wrapper.isConnected;
  const editing=()=>drafts.size || controls.querySelector('textarea:focus,input[type=text]:focus') || controls.querySelector('input[type=text]')?.value;
  function details(parent,title,key) {
    const el=node('details',undefined,parent);node('summary',title,el);el.open=expanded.has(key);
    el.ontoggle=()=>{if (el.isConnected) el.open?expanded.add(key):expanded.delete(key);};return el;
  }
  async function change(q,kind,value,index) {
    if (busy || !isCurrent()) return;
    if (drafts.size && kind!=='notes') {status('Save or discard your note changes first.');render();return;}
    busy=true;++serial;pick.disabled=controls.disabled=true;
    try {
      const updated=await api('quest-update',{character:data.character,id:q?.id,revision:q?.revision,change:kind,value,index});
      if (!isCurrent()) return;
      if (kind==='notes') drafts.delete(q.id);
      data=updated;status('Saved on the PC.');
    } catch(error) {if (isCurrent()) status(errorMessage(error));}
    finally {busy=false;pick.disabled=controls.disabled=false;if (isCurrent()) render();}
  }
  function renderEntry(q) {
    const card=node('article',undefined,controls);
    node('h3',q.label,card);
    const state=node('strong',q.progress || q.state,card);
    if (q.progress==='Ready to turn in') state.className='ready';
    node('small',[q.zone,q.npc,q.loc,q.count?`${q.count} turn-ins`:''].filter(Boolean).join(' · '),card);
    for (const item of q.items) {
      const label=node('label',`${item.name} · ${item.held}/${item.count}${item.bank?` · ${item.bank} bank`:''}`,card);
      const bar=node('progress',undefined,label);bar.max=item.count;bar.value=item.held;
    }
    const body=details(card,'Quest details & notes',`quest:${q.id}`);
    if (q.page) {
      const link=node('a','Open EQL Wiki guide',body);link.href=`https://eqlwiki.com/index.php?title=${encodeURIComponent(q.page)}`;
      link.target='_blank';link.rel='noopener noreferrer';
    }
    if (q.reward) node('p',`Reward: ${q.reward}`,body);
    if (data.live) {
      const actions=node('div',undefined,body);actions.className='actions';
      if (q.state==='Completed') button(actions,'Track again',()=>change(q,'state','Tracked'));
      else {
        const select=field(actions,'Progress',data.states.filter(s=>s!=='Completed').map(s=>[s,s]),q.state);
        select.options[0].disabled=true;select.onchange=()=>change(q,'state',select.value);
        const turnIn=keep=>{if (confirm(`Record a turn-in for ${q.label}${keep?' and keep tracking':''}?`)) return change(q,'turn-in',keep);};
        button(actions,'Complete',()=>turnIn(false));button(actions,'Turn in & repeat',()=>turnIn(true));
      }
      const note=node('textarea',undefined,node('label','Notes',body));note.rows=3;note.maxLength=4000;
      note.value=drafts.get(q.id) ?? q.notes;
      note.oninput=()=>{if (note.value===q.notes) drafts.delete(q.id);else drafts.set(q.id,note.value);};
      const edits=node('div',undefined,body);edits.className='actions';
      button(edits,'Save notes',()=>change(q,'notes',note.value));
      button(edits,'Discard edits',()=>{drafts.delete(q.id);note.value=q.notes;});
    } else if (q.notes) node('p',q.notes,body).className='quest-notes';
    if (q.walk?.length) {
      const walk=details(card,`Walkthrough · ${q.checked.length}/${q.walk.filter(s=>!s.heading).length}`,`walk:${q.id}`);
      q.walk.forEach((step,i)=>{
        if (step.heading) {node('h3',step.text,walk);return;}
        const label=node('label',undefined,walk),check=node('input',undefined,label);check.type='checkbox';check.checked=q.checked.includes(i);
        node('span',step.text,label);check.onchange=()=>change(q,'step',check.checked,i);
      });
    }
    if (q.history?.length) {
      const history=details(card,'Recent turn-ins',`history:${q.id}`);
      for (const entry of q.history) {
        node('small',[date(entry.at),entry.npc,entry.zone].filter(Boolean).join(' · '),history);
        if (entry.evidence?.length) node('p',entry.evidence.join(' · '),history);
      }
    }
  }
  function render() {
    controls.replaceChildren();
    info.textContent=data.live?['Live · refreshes every 8 seconds',data.zone,data.inventory].filter(Boolean).join(' · '):'Read-only · select this character’s log on the PC to edit.';
    const tabs=node('div',undefined,controls);tabs.className='actions';
    for (const [key,title] of [['active','Active'],['done','Completed'],['items','Shopping list']]) {
      const tab=button(tabs,title,()=>{filter=key;render();});tab.setAttribute('aria-pressed',String(filter===key));
    }
    if (filter==='items') {
      if (!data.shopping.length) node('p',data.live?'No tracked item requirements yet.':'Shopping totals require an active log on the PC.',controls);
      for (const item of data.shopping) {
        const card=node('article',undefined,controls);node('strong',item.name,card);
        const missing=Math.max(0,item.count-item.held),withdraw=Math.min(missing,item.bank);
        node('p',`${item.held}/${item.count} carried · Withdraw ${withdraw} · Find ${missing-withdraw}`,card);
        node('small',item.quests.join(' · '),card);
      }
      return;
    }
    if (filter==='active' && data.live) {
      const form=node('form',undefined,controls);form.className='actions';
      const input=node('input',undefined,form);input.type='text';input.required=true;input.maxLength=150;input.placeholder='Quest name';input.setAttribute('aria-label','Quest name');
      node('button','Track quest',form);form.onsubmit=e=>{e.preventDefault();void change(null,'add',input.value);};
    }
    const entries=data.entries.filter(q=>(q.state==='Completed')===(filter==='done'));
    if (!entries.length) node('p',filter==='done'?'No completed quests.':'No active quests.',controls);
    for (const q of entries) renderEntry(q);
  }
  pick.onchange=()=>{
    if (editing() && !confirm('Discard unsaved changes and switch characters?')) {pick.value=data.character;return;}
    selections.set('quests',pick.value);void openView('quests');
  };
  render();
  async function poll() {
    if (!isCurrent()) return;
    if (!document.hidden && !busy && !editing()) {
      const ticket=++serial;
      try {
        const next=await api('quests',undefined,selections.get('quests'));
        if (isCurrent() && ticket===serial && !editing() && JSON.stringify(next)!==JSON.stringify(data)) {
          data=next;pick.replaceChildren(...data.people.map(([id,label])=>new Option(label,id)));pick.value=data.character;render();
        }
      } catch(error) {if (isCurrent()) status(errorMessage(error));}
    }
    if (isCurrent()) setTimeout(poll,8000);
  }
  setTimeout(poll,8000);
}

const views={maps:['Color maps',renderMaps],routes:['Zone routes',renderRoutes],exports:['Gear & spells',renderExports],shopping:['Spell checklist',renderShopping],quests:['Quest Journal',renderQuests],sessions:['Recent session summaries',renderSessions]};
async function openView(key, clear=true) {
  current=key;const version=++viewVersion, host=$('view'), [title,render]=views[key];
  if (clear) status('');
  for (const el of $('tabs').querySelectorAll('button')) el.setAttribute('aria-pressed',String(el.dataset.view===key));
  host.replaceChildren();node('h2',title,host);const loading=node('p','Loading…',host);
  try {await render(host,version);} catch(error){if (version===viewVersion) status(errorMessage(error));}
  finally {loading.remove();}
}
function showCompanion() {$('pair').hidden=true;$('companion').hidden=false;return openView(current);}
$('pair').onsubmit=async event=>{
  event.preventDefault();const submit=$('pair').querySelector('button');submit.disabled=true;status('Approve the pairing on your PC…');
  try {await api('pair',{code:$('code').value.trim().toLowerCase(),label:$('device').value});$('code').value='';await showCompanion();}
  catch(error) {status(errorMessage(error));}finally {submit.disabled=false;}
};
for (const el of $('tabs').querySelectorAll('button')) el.onclick=()=>openView(el.dataset.view);
$('refresh').onclick=()=>openView(current);
$('disconnect').onclick=async()=>{try {await api('disconnect',{});showPair('Device unpaired.');} catch(error){status(errorMessage(error));}};
void api('home').then(showCompanion).catch(error=>showPair($('code').value?'Approve the connection on your PC after tapping Pair device.':errorMessage(error)));
