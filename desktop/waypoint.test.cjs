const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

function readFunction(file, name) {
  const text = readFileSync(join(__dirname, file), 'utf8');
  return runInNewContext(`${text.match(new RegExp(`function ${name}\\([^]*?\\n\\}`))[0]}\n${name}`);
}

const format = readFunction('../EQLogTools.html', 'waypointCommand');
const valid = readFunction('main.cjs', 'isWaypointCommand');

test('waypoint uses north, west, optional elevation and plain decimals', () => {
  const cases = [
    [{x: 216, y: 34, z: 8.25}, '/waypoint -34, -216, 8.25'],
    [{x: -12.123456, y: 1.02, z: null}, '/waypoint -1.02, 12.1235'],
    [{x: 0.000001, y: -0, z: 0}, '/waypoint 0, 0, 0'],
  ];
  for (const [point, expected] of cases) {
    assert.equal(format(point), expected);
    assert.ok(valid(expected));
  }
  for (const point of [null, {x: Infinity, y: 1}, {x: '1', y: 0}, {x: 1, y: NaN}]) assert.equal(format(point), '');
});

test('desktop clipboard only accepts a single waypoint command', () => {
  for (const input of ['/say hi', '/waypoint 1', '/waypoint 1, 2\n', '/waypoint 1, 2\n/say hi', '/waypoint 1e-4, 2', '/waypoint 1, 2, 3, 4']) {
    assert.equal(valid(input), false);
  }
});
