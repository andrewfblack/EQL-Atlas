const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const source = readFileSync(path.join(__dirname, '..', 'EQLogTools.html'), 'utf8');
const functions = ['persistWishlist', 'orderedWishlistDrops', 'collectWishlistDrops', 'mobileWishlistEntries', 'mobileWishlist'].map(name => {
  const code = source.match(new RegExp(`(?:async )?function ${name}\\([\\s\\S]*?\\n\\}`))?.[0];
  assert.ok(code, `desktop ${name} function`);
  return code;
});
const helpers = ['inventoryItemName', 'itemTierSuffix', 'lootWishKey'].map(name => {
  const code = source.match(new RegExp(`^const ${name}=.*$`, 'm'))?.[0];
  assert.ok(code, `desktop ${name} const`);
  return code;
});

function setup({ fail = false, sessions = [] } = {}) {
  let stored;
  const api = runInNewContext(`${helpers.join('\n')}\nlet wishlist=new Map();\n${functions.join('\n')}\nmobileWishlist`, {
    wishlistKey: 'wishlist',
    localStorage: { setItem: (_, payload) => { if (fail) throw Error('no storage'); stored = JSON.parse(payload); } },
    $: () => ({open: false}), openSessionDb: async () => ({}),
    sessionHistory: async () => sessions.map((_, id) => ({ id })),
    categoryEvents: async (_, id) => sessions[id],
    farmingZoneLabel: label => label,
    mobileFailure: error => ({error}),
  });
  return { call: async (action, args = {}) => JSON.parse(JSON.stringify(await api(action, args))), saved: () => stored };
}

test('wishlist edits normalize duplicate item tiers and only change memory after saving', async () => {
  const { call, saved } = setup();
  assert.deepEqual(await call('wishlist'), []);
  assert.deepEqual(await call('wishlist-add', {name: '  Cloth Cap +2  '}), [{id:'cloth cap',name:'Cloth Cap +2'}]);
  assert.deepEqual(await call('wishlist-add', {name: 'cloth cap'}), [{id:'cloth cap',name:'Cloth Cap +2'}]);
  assert.deepEqual(saved(), ['Cloth Cap +2']);
  assert.ok((await call('wishlist-add', {name: 'bad\ninput'})).error);
  assert.deepEqual(await call('wishlist-remove', {id:'cloth cap'}), []);
  assert.deepEqual(saved(), []);

  const failed = setup({fail: true});
  assert.ok((await failed.call('wishlist-add', {name:'Cloth Cap'})).error);
  assert.deepEqual(await failed.call('wishlist'), []);
});

test('wishlist history groups only matching recorded loot by zone across sessions', async () => {
  const { call } = setup({ sessions: [
    [{name:'Cloth Cap +2',quantity:3,zone:'South Qeynos'}, {name:'Fine Robe',quantity:20,zone:'South Qeynos'}],
    [{name:'cloth cap',quantity:2,zone:'south qeynos'}, {name:'Cloth Cap +1',quantity:1,zone:'East Freeport'}],
  ] });
  assert.ok((await call('wishlist-drops', {id:'cloth cap'})).error);
  await call('wishlist-add', {name:'Cloth Cap'});
  assert.deepEqual(await call('wishlist-drops', {id:'cloth cap'}), {
    id:'cloth cap', drops:[{label:'South Qeynos',count:5},{label:'East Freeport',count:1}],
  });
});
