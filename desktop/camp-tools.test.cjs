const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const source = readFileSync(path.join(__dirname, '..', 'EQLogTools.html'), 'utf8');
function extract(pattern) {
  const text = source.match(pattern)?.[0];
  assert.ok(text, String(pattern));
  return text;
}
const functions = ['campTimerScope', 'saveCampTimers', 'mobileCampTimers', 'mobileCampUpdate', 'recordMobileAlert']
  .map(name => extract(new RegExp(`function ${name}\\([\\s\\S]*?\\n\\}`)));
const constants = ['campDeadline', 'mobileCampScopeID', 'mobileCampRevision', 'mobileAlertCategories', 'mobileAlerts']
  .map(name => extract(new RegExp(`^const ${name}=.*$`, 'm')));

function setup({ failSave = false } = {}) {
  let seq = 0;
  return runInNewContext(`${constants.join('\n')}\n${functions.join('\n')}
    let logWatch={identity:{key:'test',name:'Test'},zoneLabel:'Qeynos',lastCampKill:{name:'a rat',zone:'qeynos',started:97000}};
    let campTimers=[],campAlerted=new Map(),campTimerEdit=null,campTimerSaveFailed=false;
    const update=(args, now=100000)=>mobileCampUpdate(args,now);
    ({list:()=>mobileCampTimers(100000),update,zone:label=>{logWatch.zoneLabel=label},recordMobileAlert,mobileAlerts});`, {
    campTimerKey: 'camp', campTimerNameKey: value => value.trim().toLowerCase(), zoneName: key => key,
    crypto: { randomUUID: () => String(++seq) }, $: () => ({open:false}), updateCampTimerDisplay: () => {},
    localStorage: { setItem: () => { if (failSave) throw Error('Storage failure'); } }, mobileFailure: error => ({error}),
  });
}

test('camp controls seed automatic timers, keep their scope when editing, and reject stale edits', () => {
  const pc = setup(), scopeID = pc.list().scope.id;
  assert.equal(pc.list().scope.lastKill, 'a rat');
  const create = {change:'add',name:' a rat ',seconds:30,automatic:true,scopeID};
  const timer = pc.update(create).timers[0];
  assert.equal(timer.remainingMs, 27000);
  pc.zone('Freeport');
  assert.ok(pc.update(create).error);
  const edit = {...create,change:'edit',id:timer.id,revision:timer.revision,seconds:60};
  const edited = pc.update(edit).timers[0];
  assert.equal(edited.zone, 'Qeynos');
  assert.equal(edited.remainingMs, 57000);
  assert.ok(pc.update(edit).error);
});

test('camp controls persist manual timers, start/clear/drop them, and leave state unchanged on failed saves', () => {
  const pc = setup(), manual = {change:'add',name:'Rat camp',seconds:60,automatic:false};
  assert.ok(pc.update({...manual,seconds:86401}).error);
  const timer = pc.update(manual).timers[0];
  const request = change => pc.update({change,id:timer.id,revision:timer.revision});
  assert.equal(timer.remainingMs, 60000);
  assert.equal(request('clear').timers[0].remainingMs, null);
  assert.equal(request('start').timers[0].remainingMs, 60000);
  assert.equal(request('remove').timers.length, 0);
  const broken = setup({failSave:true});
  assert.ok(broken.update(manual).error);
  assert.equal(broken.list().timers.length, 0);
});

test('alert inbox keeps the latest 100 gameplay alerts and excludes chat', () => {
  const pc = setup();
  pc.recordMobileAlert('Loot','Do not share','Test',false,0);
  pc.recordMobileAlert('Private tell','Private message','Test',true,0);
  assert.equal(pc.mobileAlerts.length, 0);
  for (let i=1;i<=105;i++) pc.recordMobileAlert('Camp timer',`Alert ${i}`,'Test',true,i);
  assert.equal(pc.mobileAlerts.length,100);
  assert.equal(pc.mobileAlerts[0].message,'Alert 105');
  assert.equal(pc.mobileAlerts.at(-1).at,6);
});
