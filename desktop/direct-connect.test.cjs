const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createDirectConnect } = require('./direct-connect.cjs');

test('Direct Connect requires approval and revokes access without restarting', async t => {
  const actions = [];
  const lan = createDirectConnect({
    approve: async ({ label }) => label === 'Approved phone',
    request: async (action, args) => { actions.push({ action, args }); return { ok: true }; },
  });
  t.after(() => lan.stop());
  const address = lan.status().interfaces[0]?.address;
  if (!address) { t.skip('No private IPv4 interface'); return; }
  const { origin, pairingUrl, qr } = await lan.start(address);
  assert.match(qr, /^data:image\/gif/);
  assert.equal((await fetch(`${origin}/`)).status, 200);
  assert.equal((await fetch(`${origin}/api/sessions`)).status, 401);
  assert.deepEqual(actions, []);

  const code = new URL(pairingUrl).hash.slice(1);
  const post = (action, data, headers = {}) => fetch(`${origin}/api/${action}`, {
    method: 'POST', headers: { origin, 'content-type': 'application/json', ...headers }, body: JSON.stringify(data),
  });
  assert.equal((await post('pair', { code, label: 'Denied phone' })).status, 403);
  const paired = await post('pair', { code, label: 'Approved phone' });
  assert.equal(paired.status, 200);
  assert.equal(lan.status().pairingUrl, '');
  const setCookie = paired.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly; SameSite=Strict/);
  const cookie = setCookie.split(';')[0];
  assert.equal((await fetch(`${origin}/api/sessions`, { headers: { cookie } })).status, 200);
  assert.equal((await post('route-save', { start: 'kurn', end: 'fieldofbone' }, { cookie })).status, 200);
  assert.deepEqual(actions.map(row => row.action), ['sessions', 'route-save']);
  const character = 'eqlog_test_server.txt';
  const edit = { character, id: 'belts', change: 'step', index: 1, value: true, revision: 'sample' };
  assert.equal((await fetch(`${origin}/api/quests`)).status, 401);
  assert.equal((await fetch(`${origin}/api/quests?id=${character}`, { headers: { cookie } })).status, 200);
  assert.equal((await fetch(`${origin}/api/quest-update`, { headers: { cookie } })).status, 404);
  assert.equal((await post('quest-update', edit, { cookie })).status, 200);
  assert.deepEqual(actions.slice(-2), [{ action: 'quests', args: { id: character } }, { action: 'quest-update', args: edit }]);

  assert.equal((await fetch(`${origin}/api/location`)).status, 401);
  assert.equal((await post('location', {}, { cookie })).status, 404);
  assert.equal((await fetch(`${origin}/api/location`, { headers: { cookie } })).status, 200);
  assert.deepEqual(actions.at(-1), { action: 'location', args: { id: '' } });
  assert.equal((await fetch(`${origin}/api/dashboard`)).status, 401);
  assert.equal((await post('dashboard', {}, { cookie })).status, 404);
  assert.equal((await fetch(`${origin}/api/dashboard`, { headers: { cookie } })).status, 200);
  assert.deepEqual(actions.at(-1), { action: 'dashboard', args: { id: '' } });
  assert.equal((await fetch(`${origin}/api/wishlist`)).status, 401);
  assert.equal((await fetch(`${origin}/api/wishlist-drops?id=ring%2B`)).status, 401);
  assert.equal((await fetch(`${origin}/api/wishlist-drops?id=ring%2B`, { headers: { cookie } })).status, 200);
  assert.deepEqual(actions.at(-1), { action: 'wishlist-drops', args: { id: 'ring+' } });
  assert.equal((await fetch(`${origin}/api/wishlist-add`, { headers: { cookie } })).status, 404);
  assert.equal((await post('wishlist-add', { name: 'Ring+' }, { cookie })).status, 200);
  assert.deepEqual(actions.at(-1), { action: 'wishlist-add', args: { name: 'Ring+' } });
  for (const endpoint of ['camp-timers', 'alerts']) {
    assert.equal((await fetch(`${origin}/api/${endpoint}`)).status, 401);
    assert.equal((await fetch(`${origin}/api/${endpoint}`, { headers: { cookie } })).status, 200);
  }
  assert.equal((await fetch(`${origin}/api/camp-timer-update`, { headers: { cookie } })).status, 404);
  const timerEdit = {change: 'add', name: 'Test', seconds: 60, automatic: false};
  assert.equal((await post('camp-timer-update', timerEdit, { cookie })).status, 200);
  assert.deepEqual(actions.at(-1), { action: 'camp-timer-update', args: timerEdit });

  assert.equal((await fetch(`${origin}/api/factions`)).status, 401);
  assert.equal((await post('factions', { id: character }, { cookie })).status, 404);
  assert.equal((await fetch(`${origin}/api/factions?id=${character}`, { headers: { cookie } })).status, 200);
  assert.deepEqual(actions.at(-1), { action: 'factions', args: { id: character } });
  assert.equal((await fetch(`${origin}/api/zone-guide?id=qeynos`)).status, 401);
  assert.equal((await post('zone-guide', { id: 'qeynos' }, { cookie })).status, 404);
  assert.equal((await fetch(`${origin}/api/zone-guide?id=qeynos`, { headers: { cookie } })).status, 200);
  assert.deepEqual(actions.at(-1), { action: 'zone-guide', args: { id: 'qeynos' } });

  lan.revoke(lan.status().devices[0].id);
  assert.equal((await fetch(`${origin}/api/location`, { headers: { cookie } })).status, 401);
  assert.equal((await fetch(`${origin}/api/dashboard`, { headers: { cookie } })).status, 401);
  assert.equal((await post('wishlist-remove', { id: 'ring+' }, { cookie })).status, 401);
  assert.equal((await post('camp-timer-update', timerEdit, { cookie })).status, 401);
  assert.equal((await fetch(`${origin}/api/alerts`, { headers: { cookie } })).status, 401);
  assert.equal((await fetch(`${origin}/api/factions`, { headers: { cookie } })).status, 401);
  assert.equal((await post('quest-update', edit, { cookie })).status, 401);
  assert.equal((await fetch(`${origin}/api/sessions`, { headers: { cookie } })).status, 401);
  lan.stop();
  assert.equal(lan.status().origin, undefined);
});

test('Direct Connect keeps pairs until revoked and survives a restart', async t => {
  const store = path.join(os.tmpdir(), `eql-pairs-${process.pid}-${Date.now()}.json`);
  t.after(() => fs.rmSync(store, { force: true }));
  const actions = [];
  const request = async (action, args) => { actions.push(action); return { ok: true, args }; };
  const approve = async ({ label }) => label === 'EQL Atlas';
  const first = createDirectConnect({ approve, request, store });
  const address = first.status().interfaces[0]?.address;
  if (!address) { t.skip('No private IPv4 interface'); return; }
  const { origin, pairingUrl } = await first.start(address);
  const code = new URL(pairingUrl).hash.slice(1);
  const paired = await fetch(`${origin}/api/pair`, {
    method: 'POST', headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ code, label: 'EQL Atlas' }),
  });
  assert.equal(paired.status, 200);
  const { token, device } = await paired.json();
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.equal(device.label, 'EQL Atlas');
  assert.match(device.id, /^[a-f0-9]{24}$/);

  // The web cookie and a native client's bearer token are the same credential.
  const bearer = { authorization: `Bearer ${token}` };
  assert.equal((await fetch(`${origin}/api/home`, { headers: bearer })).status, 200);
  const cookie = paired.headers.get('set-cookie').split(';')[0];
  assert.equal((await fetch(`${origin}/api/home`, { headers: { cookie } })).status, 200);

  // Pairs expire only when revoked, never after a number of hours.
  const saved = JSON.parse(fs.readFileSync(store, 'utf8'));
  assert.deepEqual(Object.keys(saved[0]).sort(), ['address', 'id', 'label', 'token']);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].token, token);

  // A stop/start on the same PC keeps the device paired from the persisted store.
  first.stop();
  assert.equal(first.status().origin, undefined);
  const second = createDirectConnect({ approve, request, store });
  t.after(() => second.stop());
  const again = await second.start(address);
  assert.equal(again.devices.length, 1);
  assert.equal(again.devices[0].id, device.id);
  assert.equal((await fetch(`${again.origin}/api/home`, { headers: bearer })).status, 200);
  assert.equal(actions.filter(action => action === 'home').length, 3);

  second.revoke(device.id);
  assert.equal((await fetch(`${again.origin}/api/home`, { headers: bearer })).status, 401);
  assert.equal(JSON.parse(fs.readFileSync(store, 'utf8')).length, 0);
});
