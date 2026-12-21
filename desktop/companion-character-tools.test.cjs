const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const source = readFileSync(path.join(__dirname, '..', 'EQLogTools.html'), 'utf8');
const functions = ['profileIdentity', 'exportCharacterIdentity', 'scanFactionExports', 'spellbookExportIdentity',
  'spellbookCharacterKey', 'inventoryCharacterLabel', 'displayServerName',
  'matchCharacterExports', 'mobileShoppingIdentity', 'mobileExportCatalog', 'parseFactionExport', 'factionChange',
  'addFactionChanges', 'mobileFactions'].map(name => {
  const code = source.match(new RegExp(`(?:async )?function ${name}\\([\\s\\S]*?\\n\\}`))?.[0];
  assert.ok(code, name);
  return code;
});

function fixture({ logs = [], files = [], sessions = [], noHistory = false } = {}) {
  const entries = files.map(([name, lastModified, text]) => ({kind:'file', name,
    getFile: async () => ({name, lastModified, size:text.length, arrayBuffer:async () => text})}));
  const code = [...functions, '({ mobileExportCatalog, mobileFactions, profileIdentity })'].join('\n');
  const api = runInNewContext(code, {
    characterLogs: new Map(logs.map(name => [name, {}])), logWatch: null,
    gameRoot: { queryPermission: async () => 'granted', values: () => entries.values() },
    factionExportSuffix: /-factions?\.txt$/i, decodeGameExport: text => text,
    openSessionDb: async () => { if (noHistory) throw Error('unavailable'); return {}; },
    sessionHistory: async () => sessions, mobileFailure: error => ({error}),
    categoryEvents: async (_, id) => sessions.find(session => session.id === id).events,
  });
  return {...api, plain: value => JSON.parse(JSON.stringify(value))};
}

test('inventory identity extends catalog without changing the spell checklist owner', () => {
  const { mobileExportCatalog, profileIdentity, plain } = fixture();
  const infos = [
    {id:'Arin-inventory.txt', kind:'inventory', character:'Arin'},
    {id:'Arin_Test-inventory.txt', kind:'inventory', character:'Arin_Test'},
    {id:'Arin-missingspells.txt', kind:'missingspells', character:'Arin'},
  ];
  const single = plain(mobileExportCatalog(infos, []));
  assert.equal(single[0].inventoryServer, 'Test');
  assert.equal(single[0].inventoryName, 'Arin');
  assert.equal(single[2].owner, null);
  assert.equal(single[2].inventoryServer, undefined);
  const ambiguous = plain(mobileExportCatalog(infos, [profileIdentity('eqlog_Arin_Other.txt')]));
  assert.equal(ambiguous[0].inventoryServer, null);
  assert.equal(ambiguous[1].inventoryServer, 'Test');
  assert.equal(ambiguous[2].owner, 'eqlog_arin_other.txt');
});

test('factions separate newest export, saved changes, and same-name characters', async () => {
  const sample = standing => `Name\tStanding Value\tPoints to Max\nGuards\t${standing}\t900`;
  const testKey = 'eqlog_arin_test.txt', otherKey = 'eqlog_arin_other.txt';
  const { mobileFactions, plain } = fixture({
    logs: ['eqlog_Arin_Test.txt', 'eqlog_Arin_Other.txt', 'eqlog_Sam_Test.txt'],
    files: [['Arin_Test-faction.txt',100,sample(50)], ['Arin_Test-factions.txt',200,sample(100)],
      ['Arin-faction.txt',300,sample(400)], ['Sam-faction.txt',400,sample(500)]],
    sessions: [{id:1,key:testKey,name:'Arin',server:'Test',events:[
      {text:'Your faction standing with Guards has been adjusted by 10.'},
      {text:'You lose faction with guards by 4.'},
      {text:'Your faction standing with Guards could not change.'},
    ]}, {id:2,key:otherKey,name:'Arin',server:'Other',events:[{text:'You gain faction with Guards by 99.'}]}],
  });
  assert.deepEqual(plain(await mobileFactions('')).characters.map(row=>row.server), [null,'Other','Test','Test']);
  assert.deepEqual(plain(await mobileFactions(testKey)), {id:testKey,
    snapshot:{modified:200,rows:[{name:'Guards',standing:100,pointsToMax:900}]}, snapshotIssue:null,
    changes:[{name:'Guards',gain:10,loss:4,unknown:1}]});
  const other = plain(await mobileFactions(otherKey));
  assert.equal(other.snapshot, null);
  assert.equal(other.changes[0].gain,99);
  assert.equal((await mobileFactions('eqlog_sam_test.txt')).snapshot.modified,400);
  assert.ok((await mobileFactions('unknown')).error);
});

test('factions preserve separate unavailable and empty states', async () => {
  const key = 'eqlog_arin_test.txt';
  const { mobileFactions, plain } = fixture({ logs:[key], files:[['Arin_Test-faction.txt',200,'bad header']], noHistory:true });
  const report = plain(await mobileFactions(key));
  assert.equal(report.snapshot,null);
  assert.match(report.snapshotIssue,/not a recognized/);
  assert.equal(report.changes,null);
  const empty = fixture({logs:[key]});
  assert.deepEqual(empty.plain(await empty.mobileFactions(key)).changes, []);
});
