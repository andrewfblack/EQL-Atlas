const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const source = readFileSync(path.join(__dirname, '..', 'EQLogTools.html'), 'utf8');
const snapshot = source.match(/function mobileLocation\([\s\S]*?\n\}/)?.[0];
assert.ok(snapshot, 'desktop location snapshot function');
const zoneName = zone => ({qeynos:'South Qeynos',freporte:'East Freeport'})[zone];
const location = runInNewContext(`${snapshot}\nmobileLocation`, { zoneName });
const json = value => JSON.parse(JSON.stringify(value));

test('live location is limited to the active character and its current zone', () => {
  const watch = {identity:{name:'Player',server:'Test',key:'eqlog_player_test.txt'},zone:'qeynos',zoneLabel:'South Qeynos'};
  const position = {zone:'qeynos',north:12.5,west:-8,z:3,at:5_000,bearing:1};
  assert.deepEqual(json(location(watch, position, 7_900)), {
    character:'Player',server:'Test',zone:'qeynos',zoneName:'South Qeynos',logReadable:true,
    position:{north:12.5,west:-8,z:3,ageSeconds:2},
  });
  const zoned = location({...watch,zone:'freporte',zoneLabel:'East Freeport'}, position, 9_000);
  assert.equal(zoned.zone, 'freporte');
  assert.equal(zoned.position, null);
  const stopped = location(null, position, 9_000);
  assert.equal(stopped.character, null);
  assert.equal(stopped.position, null);
});

test('manual map selection waits for a matching /loc, and read failures are flagged', () => {
  const watch = {identity:{name:'Player'},zone:'freporte',zoneLabel:'South Qeynos',manual:true};
  assert.equal(location(watch, null).zone, null);
  assert.equal(location(watch, null).zoneName, null);
  const fix = {zone:'freporte',north:2,west:3,z:4,at:7_000};
  const failure = location({...watch,error:'Could not read log'}, fix, 6_000);
  assert.equal(failure.logReadable, false);
  assert.equal(failure.zoneName, 'East Freeport');
  assert.equal(failure.position.ageSeconds, 0);
  assert.equal(location(watch, {...fix,north:Infinity}, 7_000).position, null);
});
