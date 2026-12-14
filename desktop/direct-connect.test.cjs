const assert = require('node:assert/strict');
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

  lan.revoke(lan.status().devices[0].id);
  assert.equal((await post('quest-update', edit, { cookie })).status, 401);
  assert.equal((await fetch(`${origin}/api/sessions`, { headers: { cookie } })).status, 401);
  lan.stop();
  assert.equal(lan.status().origin, undefined);
});
