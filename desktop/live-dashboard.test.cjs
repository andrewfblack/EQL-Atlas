const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const source = readFileSync(path.join(__dirname, '..', 'EQLogTools.html'), 'utf8');
const functions = ['hudDamageRate', 'campTimerScope', 'mobileDashboard'].map(name => {
  const code = source.match(new RegExp(`function ${name}\\([\\s\\S]*?\\n\\}`))?.[0];
  assert.ok(code, `desktop ${name} function`);
  return code;
});
const deadline = source.match(/^const campDeadline=.*$/m)?.[0];
assert.ok(deadline, 'desktop camp deadline calculation');
const snapshot = runInNewContext(`${deadline}\n${functions.join('\n')}\nmobileDashboard`, {
  hudWindow: 30, campTimerNameKey: name => name.trim().toLowerCase(), zoneName: key => key,
});
const json = value => JSON.parse(JSON.stringify(value));

test('dashboard uses the same rolling DPS window and does not mutate combat data', () => {
  const player = new Map([[70, 99], [71, 60], [100, 30], [101, 900]]);
  const watch = { identity: { name: 'Test' }, hudDamage: player, hudPetDamage: new Map([[100, 45]]),
    session: { hudKills: 5, lootItems: 3, coin: 1221 } };
  assert.deepEqual(json(snapshot(watch, [], [], 100_000).combat), {
    playerDPS: 3, petDPS: 1.5, kills: 5, items: 3, coin: 1221,
  });
  assert.equal(player.size, 4);
  assert.equal(snapshot(watch, [], [], 160_000).combat.playerDPS, 0);
  assert.equal(snapshot(null, [], [], 100_000).combat, null);
});

test('dashboard scopes automatic camps and handles waiting, due, and expired timers', () => {
  const watch = { identity: { key: 'test', name: 'Test' }, zoneLabel: 'South Qeynos' };
  const auto = { owner: 'test', zone: 'south qeynos', label: 'South Qeynos' };
  const rows = [
    { id: 'manual', name: 'Manual', started: 90_000, seconds: 20 },
    { id: 'waiting', name: 'Waiting', ...auto, started: null, seconds: 40 },
    { id: 'due', name: 'Due', ...auto, started: 50_000, seconds: 30 },
    { id: 'wrong-zone', ...auto, zone: 'freeport', started: null, seconds: 40 },
    { id: 'wrong-character', ...auto, owner: 'another', started: null, seconds: 40 },
  ];
  const alerts = new Map([['active', { label: 'Active', due: 107_000 }], ['expired', { label: 'Expired', due: 99_000 }]]);
  const dashboard = json(snapshot(watch, rows, alerts, 100_000));
  assert.deepEqual(dashboard.camp.map(row => [row.id, row.remainingMs]), [['manual', 10_000], ['waiting', null], ['due', 0]]);
  assert.deepEqual(dashboard.countdowns, [{ id: 'active', name: 'Active', remainingMs: 7_000 }]);
  assert.deepEqual(json(snapshot(null, rows, alerts, 100_000)).camp.map(row => row.id), ['manual']);
});
