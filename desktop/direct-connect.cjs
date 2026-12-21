const http = require('node:http');
const { networkInterfaces } = require('node:os');
const { randomBytes, timingSafeEqual } = require('node:crypto');
const { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const qrcode = require('qrcode-generator');

const privateIp = ip => /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(ip || '');
const ipNumber = ip => ip.split('.').reduce((n, part) => (n << 8) | Number(part), 0);
function lanInterfaces() {
  return Object.entries(networkInterfaces()).flatMap(([name, entries]) => (entries || [])
    .filter(entry => entry.family === 'IPv4' && !entry.internal && privateIp(entry.address))
    .map(({ address, netmask }) => ({ name, address, netmask })));
}

function fail(status, message) { return Object.assign(new Error(message), { status }); }
async function jsonBody(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw fail(415, 'Expected JSON.');
  const chunks = []; let length = 0;
  for await (const part of req.iterator({ destroyOnReturn: false })) {
    length += part.length;
    if (length > 8192) { req.resume(); throw fail(413, 'Request is too large.'); }
    chunks.push(part);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString());
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {}
  throw fail(400, 'Invalid request.');
}

// Paired devices stay paired until the PC revokes them. When `store` is set they
// survive a restart of the desktop app as well; without it they live in memory.
function readPairs(store) {
  if (!store || !existsSync(store)) return [];
  try {
    const rows = JSON.parse(readFileSync(store, 'utf8'));
    if (!Array.isArray(rows)) return [];
    return rows.filter(row => row && typeof row.token === 'string' && /^[a-f0-9]{64}$/.test(row.token) &&
      typeof row.id === 'string' && typeof row.label === 'string' && typeof row.address === 'string').slice(0, 8);
  } catch { return []; }
}
function writePairs(store, devices) {
  if (!store) return;
  const rows = [...devices.entries()].map(([token, { id, label, address }]) => ({ token, id, label, address }));
  try {
    mkdirSync(path.dirname(store), { recursive: true });
    const temp = `${store}.tmp`;
    writeFileSync(temp, JSON.stringify(rows), { mode: 0o600 });
    renameSync(temp, store);
  } catch { /* A read-only profile must not break Direct Connect. */ }
}

function createDirectConnect({ request, approve, interfaces = lanInterfaces, store = '' }) {
  const files = new Map([
    ['/', ['mobile.html', 'text/html; charset=utf-8']],
    ['/favicon.ico', ['../web/favicon.ico', 'image/x-icon']],
    ['/apple-touch-icon.png', ['../web/icons/apple-touch-icon.png', 'image/png']],
    ['/mobile.css', ['mobile.css', 'text/css; charset=utf-8']],
    ['/mobile.js', ['mobile.js', 'text/javascript; charset=utf-8']],
  ].map(([url, [file, type]]) => [url, { bytes: readFileSync(path.join(__dirname, file)), type }]));
  const reads = new Set(['home','exports','export','sessions','maps','map','routes','shopping','quests','location','dashboard','wishlist','wishlist-drops','camp-timers','alerts','factions','zone-guide']);
  const writes = new Set(['route-preview','route-save','route-remove','shopping-add','shopping-check','shopping-remove','quest-update','wishlist-add','wishlist-remove','camp-timer-update']);
  const devices = new Map(), sockets = new Set();
  let server, origin, code, pairUntil = 0, attemptTimes = [], pending;
  function loadPairs() {
    devices.clear();
    for (const row of readPairs(store)) devices.set(row.token, { id: row.id, label: row.label, address: row.address });
  }
  function remember() { writePairs(store, devices); }
  function newCode() { code = randomBytes(5).toString('hex'); pairUntil = Date.now() + 10 * 60_000; attemptTimes = []; }
  function status() {
    const pairingUrl = origin && pairUntil > Date.now() ? `${origin}/#${code}` : '';
    let qr = '';
    if (pairingUrl) { const image = qrcode(0, 'M'); image.addData(pairingUrl); image.make(); qr = image.createDataURL(5, 20); }
    return { interfaces: interfaces().map(({ name, address }) => ({ name, address })), origin, pairingUrl, qr,
      devices: [...devices.values()].map(({ id, label, address }) => ({ id, label, address })) };
  }
  function stop() {
    const old = server; server = undefined; origin = undefined; pairUntil = 0; code = undefined;
    pending?.abort(); pending = undefined; devices.clear();
    old?.close(); for (const socket of sockets) socket.destroy(); sockets.clear();
  }
  loadPairs();
  async function start(address) {
    if (server) throw Error('Direct Connect is already running.');
    const selected = interfaces().find(entry => entry.address === address);
    if (!selected || !privateIp(address)) throw Error('Choose a private IPv4 network address.');
    const mask = ipNumber(selected.netmask), network = ipNumber(address) & mask;
    if (!mask) throw Error('That network has no usable subnet mask.');
    const current = http.createServer({ requestTimeout: 15_000, headersTimeout: 8_000, keepAliveTimeout: 3000, maxHeaderSize: 8192 }, (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
      const send = (statusCode, data) => { res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(data)); };
      void (async () => {
        const peer = req.socket.remoteAddress;
        if (server !== current || !origin || !privateIp(peer) || (ipNumber(peer) & mask) !== network ||
            req.headers.host !== new URL(origin).host || !req.url?.startsWith('/') || req.url.startsWith('//')) throw fail(403, 'Local network access only.');
        const url = new URL(req.url, origin);
        if (url.origin !== origin || !['GET','POST'].includes(req.method)) throw fail(405, 'Not supported.');
        if ((req.headers['sec-fetch-site'] && !['same-origin','none'].includes(req.headers['sec-fetch-site']) && url.pathname.startsWith('/api/')) ||
            (req.method === 'POST' && req.headers.origin !== origin)) throw fail(403, 'Open the companion from its pairing link.');
        if (req.method === 'GET' && files.has(url.pathname)) {
          const { bytes, type } = files.get(url.pathname); res.writeHead(200, { 'Content-Type': type }); res.end(bytes); return;
        }
        if (url.pathname === '/api/pair' && req.method === 'POST') {
          const now = Date.now();
          attemptTimes = attemptTimes.filter(time => now - time < 60_000);
          if (attemptTimes.length >= 12 || pending) throw fail(429, 'Pairing is busy. Try again in a minute.');
          attemptTimes.push(now);
          const body = await jsonBody(req);
          if (pending) throw fail(429, 'Another device is waiting for approval.');
          if (server !== current || Date.now() >= pairUntil || typeof body.code !== 'string' || !/^[0-9a-f]{10}$/.test(body.code) ||
              !timingSafeEqual(Buffer.from(code), Buffer.from(body.code))) throw fail(403, 'Pairing code is missing, incorrect, or expired. Show a new code on the PC.');
          if (devices.size >= 8) throw fail(409, 'Revoke a device on the PC before pairing another.');
          const label = typeof body.label === 'string' ? body.label.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 50) || 'Mobile browser' : 'Mobile browser';
          const approval = new AbortController(); pending = approval;
          const timer = setTimeout(() => approval.abort(), 45_000);
          let allowed;
          try { allowed = await approve({ label, address: peer, signal: approval.signal }); }
          finally { clearTimeout(timer); if (pending === approval) pending = undefined; }
          if (server !== current || approval.signal.aborted || !allowed || res.destroyed) throw fail(403, 'Pairing was not approved.');
          const token = randomBytes(32).toString('hex');
          const device = { id: randomBytes(12).toString('hex'), label, address: peer };
          devices.set(token, device);
          remember();
          pairUntil = 0;
          res.setHeader('Set-Cookie', `eql_lan=${token}; Path=/; HttpOnly; SameSite=Strict`);
          send(200, { ok: true, token, device: { id: device.id, label: device.label } }); return;
        }
        const token = /^(?:Bearer\s+)?([a-f0-9]{64})$/i.exec(req.headers.authorization || '')?.[1] ||
          /(?:^|;\s*)eql_lan=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
        const device = devices.get(token?.toLowerCase());
        if (!device || device.address !== peer) throw fail(401, 'Pair this browser with EQL Map Tools.');
        const action = /^\/api\/([a-z-]+)$/.exec(url.pathname)?.[1];
        if (action === 'disconnect' && req.method === 'POST') {
          devices.delete(token.toLowerCase()); remember();
          res.setHeader('Set-Cookie', 'eql_lan=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict'); send(200, { ok: true }); return;
        }
        if (!(req.method === 'GET' ? reads : writes).has(action)) throw fail(404, 'Not found.');
        const args = req.method === 'GET' ? { id: (url.searchParams.get('id') || '').slice(0, 256) } : await jsonBody(req);
        if (server !== current || devices.get(token.toLowerCase()) !== device) throw fail(401, 'This device is no longer paired.');
        const result = await request(action, args);
        if (server !== current || devices.get(token.toLowerCase()) !== device) throw fail(401, 'This device is no longer paired.');
        if (result?.error) throw fail(400, result.error);
        if (action === 'map') {
          if (!(result instanceof Uint8Array) || result.byteLength > 32 * 1024 * 1024) throw fail(404, 'Map image not available.');
          res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': result.byteLength }); res.end(result);
        } else send(200, result);
      })().catch(error => {
        if (!res.headersSent && !res.destroyed) send(error.status || 503, { error: error.status ? error.message : 'The desktop could not complete the request.' });
      });
    });
    server = current;
    loadPairs();
    current.maxConnections = 24;
    current.on('connection', socket => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); });
    try {
      await new Promise((resolve, reject) => { current.once('error', reject); current.listen(0, address, resolve); });
      if (server !== current) throw Error('Direct Connect was stopped.');
      current.on('error', () => { if (server === current) stop(); });
      origin = `http://${address}:${current.address().port}`;
      newCode(); return status();
    } catch (error) { if (server === current) stop(); throw error; }
  }
  return { status, start, stop, rotate() { if (origin && !pending) newCode(); return status(); }, revoke(id) {
    for (const [token, device] of devices) if (device.id === id) devices.delete(token);
    remember();
    return status();
  } };
}

module.exports = { createDirectConnect };
