import test from 'node:test';
import assert from 'node:assert/strict';
import { createArchive } from '../js/archive.js';

const cfg = { enabled: true, endpoint: 'https://example.test/exec', eventCode: 'abc' };
const json = (o, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => o });
const photo = (n = 100000) => new Blob([new Uint8Array(n).map((_, i) => i % 256)], { type: 'image/jpeg' });
const pause = async () => {};

test('archivo: sin endpoint o desactivado no envía nada', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return json({ ok: true }); };
  await createArchive({ ...cfg, endpoint: '' }, { fetchImpl }).enqueue(photo(), 'a.jpg');
  await createArchive({ ...cfg, enabled: false }, { fetchImpl }).enqueue(photo(), 'a.jpg');
  assert.equal(calls, 0);
});

test('archivo: la foto llega byte por byte, con nombre único', async () => {
  const bodies = [];
  const a = createArchive(cfg, { pause, fetchImpl: async (_, o) => { bodies.push(JSON.parse(o.body)); return json({ ok: true }); } });
  const p = photo();
  await Promise.all([a.enqueue(p, 'evento-1.jpg'), a.enqueue(p, 'evento-1.jpg')]);
  assert.deepEqual(Buffer.from(bodies[0].data, 'base64'), Buffer.from(await p.arrayBuffer()));
  assert.match(bodies[0].name, /^evento-1-[0-9a-f]{8}\.jpg$/);
  assert.notEqual(bodies[0].name, bodies[1].name);
  assert.equal(bodies[0].code, 'abc');
  assert.deepEqual(a.stats, { sent: 2, rejected: 0, pending: 0 });
});

test('archivo: reintenta red, HTTP 500, respuesta no JSON y Drive caído, con el mismo nombre', async () => {
  const names = [];
  const answers = [
    () => { throw new TypeError('Failed to fetch'); },
    () => json({}, false),
    () => ({ ok: true, json: async () => { throw new SyntaxError('html'); } }),
    () => json({ ok: false, retry: true, error: 'Drive' }),
    () => json({ ok: true }),
  ];
  const a = createArchive(cfg, { pause, fetchImpl: async (_, o) => { names.push(JSON.parse(o.body).name); return answers.shift()(); } });
  await a.enqueue(photo(), 'x.jpg');
  assert.equal(names.length, 5);
  assert.equal(new Set(names).size, 1);
  assert.equal(a.stats.sent, 1);
});

test('archivo: un rechazo definitivo no se reintenta ni detiene a las demás', async () => {
  let n = 0;
  const a = createArchive(cfg, { pause, fetchImpl: async () => json(n++ ? { ok: true } : { ok: false, error: 'no' }) });
  a.enqueue(photo(), 'a.jpg');
  await a.enqueue(photo(), 'b.jpg');
  assert.deepEqual(a.stats, { sent: 1, rejected: 1, pending: 0 });
  await a.enqueue(photo(), 'c.jpg'); // la cola vuelve a arrancar tras vaciarse
  assert.equal(a.stats.sent, 2);
});
