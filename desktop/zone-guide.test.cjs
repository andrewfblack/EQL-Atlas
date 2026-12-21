const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

test('paired zone guide validates zone IDs and returns only public directory fields', async () => {
  const source = readFileSync(path.join(__dirname, '..', 'EQLogTools.html'), 'utf8');
  const code = source.match(/async function mobileZonePlaces\([\s\S]*?\n\}/)?.[0];
  assert.ok(code);
  const lookups = [];
  const places = runInNewContext(`${code}\nmobileZonePlaces`, {
    knownZoneName: key => key === 'qeynos' || key === 'qeynos2', mapPackFor: () => null,
    mobileFailure: error => ({error}), AbortSignal,
    questDirectoryFor: async id => {
      lookups.push(id);
      if (id === 'qeynos2') throw Error('offline');
      return {starts:[{label:'Lost Boots', starters:[{name:'Arin',point:null}]}],
        mobs:{allNpcs:[{label:'Guard',role:'Warrior',points:[{x:10,y:20,z:null}],drops:['not sent']}]}};
    },
  });
  assert.ok((await places('../qeynos')).error);
  assert.ok((await places('notazone')).error);
  assert.deepEqual(lookups, []);
  assert.deepEqual(JSON.parse(JSON.stringify(await places('qeynos'))), {zone:'qeynos',places:[
    {name:'Arin',detail:'Lost Boots',kind:'Quest starter',x:null,y:null,z:null},
    {name:'Guard',detail:'Warrior',kind:'NPC',x:10,y:20,z:null},
  ]});
  assert.match((await places('qeynos2')).error,/could not load/);
});
