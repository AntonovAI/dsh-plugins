import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { apply, inject } from '../index.js';
import { registerEnvRoutes } from '../host/connection.js';
import { createEnvStore } from '../host/env-store.js';
import { ENV_ENDPOINTS } from '../shared/contract.js';

const methods = {
  list: 'dsh-env-setup/list', reveal: 'dsh-env-setup/reveal', save: 'dsh-env-setup/save',
};
const rpcId = 'synthetic-request-1';
const envelope = (action, payload) => ({ type: 'client-request', method: methods[action], rpcId, payload });

function carrier() {
  const routes = new Map();
  const ctx = { connection: { fetch: { register(route) {
    assert(!routes.has(route.path));
    routes.set(route.path, route);
    return async () => { routes.delete(route.path); };
  } } } };
  function request(action, body, options = {}) {
    const path = `/api/${methods[action]}`;
    const req = new Request(`http://stock-carrier.invalid${path}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body,
      duplex: 'half', ...options,
    });
    return { req, response: routes.get(path).fetch(req) };
  }
  return { ctx, routes, request,
    send: (action, payload, options) => request(action, JSON.stringify(envelope(action, payload)), options).response };
}

async function result(response) {
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body, { type: 'server-response', rpcId, result: { ok: true, value: body.result.value } });
  return body.result.value;
}

async function status(response, expected) {
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.status, expected);
  assert.equal(await response.text(), '');
}

async function makeHome(t, contents) {
  const home = await mkdtemp(join(tmpdir(), 'dsh-env-connection-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  await writeFile(join(home, '.env'), contents);
  return home;
}

test('registers exact POSTs and validates their envelopes', async () => {
  const c = carrier();
  const calls = [];
  const dispose = registerEnvRoutes(c.ctx, { list(...args) {
    calls.push(args);
    return { revision: 'r', rows: [] };
  } });
  assert.deepEqual(ENV_ENDPOINTS, methods);
  assert.deepEqual([...c.routes.keys()].sort(), Object.values(methods).map(name => `/api/${name}`).sort());
  for (const { methods: verbs, requestBody } of c.routes.values()) {
    assert.deepEqual(verbs, ['POST']);
    assert.equal(requestBody, 'streaming');
  }
  for (const body of [
    { ...envelope('list', {}), method: methods.save },
    { ...envelope('list', {}), path: '/private' },
    envelope('list', { path: '/private' }), envelope('list', []),
  ]) assert.deepEqual(await result(await c.request('list', JSON.stringify(body)).response), { ok: false, error: { code: 'invalid-request' } });
  for (const [action, payload] of [
    ['reveal', { key: 3, revision: 'r' }], ['reveal', { key: 'A', revision: 3 }],
    ['reveal', { key: 'A', revision: 'r', path: '../private' }],
    ['save', { revision: 'r', changes: [{ key: 'A', value: 'x', path: 'bad' }] }],
    ['save', { revision: 'r', changes: [{ key: 'A', value: 3 }] }],
    ['save', { revision: 'r', changes: {} }],
  ]) assert.deepEqual(await result(await c.send(action, payload)), { ok: false, error: { code: 'invalid-request' } });
  for (const badId of [1, '', 'x'.repeat(129)]) {
    await status(await c.request('list', JSON.stringify({ ...envelope('list', {}), rpcId: badId })).response, 400);
  }
  await status(await c.send('list', {}, { headers: { 'content-type': 'text/plain' } }), 415);
  await status(await c.request('list', '{').response, 400);
  await status(await c.send('list', {}, { headers: { 'content-type': 'application/json', 'content-length': '1048577' } }), 413);
  const oversized = new ReadableStream({ start(controller) {
    controller.enqueue(new Uint8Array(1024 * 1024));
    controller.enqueue(new Uint8Array(1));
  } });
  await status(await c.request('list', oversized).response, 413);
  assert.equal(calls.length, 0);
  assert.deepEqual(await result(await c.send('list', {})), { ok: true, value: { revision: 'r', rows: [] } });
  assert.equal(calls.length, 1);
  await dispose();
  assert.equal(c.routes.size, 0);
});

test('secret is returned only by explicit reveal', async t => {
  const marker = 'NEVER_LOG_42';
  const home = await makeHome(t, `TOKEN=${marker}\nodd-name=${marker}\n`);
  const store = createEnvStore({ home });
  const c = carrier();
  const logs = ['log', 'info', 'debug', 'warn', 'error'].map(name => t.mock.method(console, name, () => {}));
  t.after(registerEnvRoutes(c.ctx, { ...store, reveal(payload) {
    if (payload.key === 'CRASH') throw Object.assign(new Error(marker), { code: 'EIO', key: marker });
    return store.reveal(payload);
  } }));
  const listed = await result(await c.send('list', {}));
  assert.equal(listed.ok, true);
  assert(listed.value.rows.some(row => row.key === 'odd-name'));
  const revision = listed.value.revision;
  for (const key of ['TOKEN', 'odd-name']) {
    assert.deepEqual(await result(await c.send('reveal', { key, revision })), { ok: true, value: { value: marker } });
  }
  const notFound = await result(await c.send('reveal', { key: marker, revision }));
  assert.deepEqual(notFound, { ok: false, error: { code: 'not-found' } });
  const crashed = await result(await c.send('reveal', { key: 'CRASH', revision }));
  assert.deepEqual(crashed, { ok: false, error: { code: 'unreadable' } });
  const duplicate = await result(await c.send('save', { revision, changes: [
    { key: 'TOKEN', value: marker }, { key: 'TOKEN', value: marker },
  ] }));
  assert.deepEqual(duplicate, { ok: false, error: { code: 'duplicate-key', key: 'TOKEN' } });
  const saved = await result(await c.send('save', { revision, changes: [{ key: 'TOKEN', value: marker + '_new' }] }));
  assert.equal(saved.value.changed, true);
  assert(!JSON.stringify([listed, notFound, crashed, duplicate, saved]).includes(marker));
  for (const log of logs) assert.equal(log.mock.callCount(), 0);
});

test('reveal treats path-shaped dotenv keys as literals, not filenames', async t => {
  const keys = ['./literal', 'dir\\literal', '.', '..'];
  const home = await makeHome(t, keys.map((key, i) => `${key}=literal_${i}\n`).join(''));
  await writeFile(join(home, 'unlisted'), 'FILE_VALUE=not_a_dotenv_key\n');
  const c = carrier();
  t.after(registerEnvRoutes(c.ctx, createEnvStore({ home })));
  const { value: { revision, rows } } = await result(await c.send('list', {}));
  assert.deepEqual(rows.map(row => row.key).sort(), [...keys].sort());
  for (const [i, key] of keys.entries()) {
    assert.deepEqual(await result(await c.send('reveal', { revision, key })), {
      ok: true, value: { value: `literal_${i}` },
    });
  }
  assert.deepEqual(await result(await c.send('reveal', { revision, key: './unlisted' })), {
    ok: false, error: { code: 'not-found' },
  });
});

test('aborting a pending read releases its lock without cancelling the stream', { timeout: 1000 }, async () => {
  const c = carrier();
  const dispose = registerEnvRoutes(c.ctx, {});
  const abort = new AbortController();
  for (const interrupt of [() => abort.abort(), dispose]) {
    let cancelled = false;
    const body = new ReadableStream({ cancel() { cancelled = true; } });
    const { req, response } = c.request('list', body, interrupt === dispose ? {} : { signal: abort.signal });
    assert(req.body.locked);
    await interrupt();
    await status(await response, 408);
    assert.equal(req.body.locked, false);
    assert.equal(cancelled, false);
  }
});

test('disconnect after dispatch never retries a write or confirms its outcome', async () => {
  const c = carrier();
  const pending = Promise.withResolvers();
  const abort = new AbortController();
  let calls = 0;
  const started = Promise.withResolvers();
  const dispose = registerEnvRoutes(c.ctx, { save(payload) {
    assert.deepEqual(payload, { revision: 'r', changes: [] });
    calls++;
    started.resolve();
    return pending.promise;
  } });
  const response = c.send('save', { revision: 'r', changes: [] }, { signal: abort.signal });
  await started.promise;
  abort.abort();
  pending.resolve({ revision: 'r', rows: [], changed: true });
  await status(await response, 408);
  assert.equal(calls, 1);
  await dispose();
});

test('Host uses resolved profile home and unloads all routes', async t => {
  const home = await makeHome(t, 'FROM_PROFILE=synthetic\n');
  const c = carrier();
  assert.deepEqual(inject, ['connection', 'profileContext']);
  c.ctx.profileContext = { home };
  let dispose;
  c.ctx.effect = setup => { dispose = setup(); };
  apply(c.ctx);
  assert.deepEqual((await result(await c.send('list', {}))).value.rows, [
    { key: 'FROM_PROFILE', updatedAt: null, editable: true },
  ]);
  await dispose();
  assert.equal(c.routes.size, 0);
});


test('save removes a key atomically with edits and rejects stale or malformed removals', async t => {
  const home = await makeHome(t, 'A=one\nB=two\n');
  const c = carrier();
  const store = createEnvStore({ home });
  t.after(registerEnvRoutes(c.ctx, store));
  const {revision} = (await result(await c.send('list', {}))).value;
  for (const change of [{key:'A',remove:false},{key:'A',remove:true,value:''},{key:'A',remove:true,path:'.env'}]) {
    assert.deepEqual(await result(await c.send('save', {revision,changes:[change]})), {ok:false,error:{code:'invalid-request'}});
  }
  assert.deepEqual((await store.list()).rows.map(row => row.key), ['A', 'B']);
  const saved = await result(await c.send('save', {revision,changes:[{key:'A',remove:true},{key:'B',value:'new'}]}));
  assert.equal(saved.ok, true);
  assert.deepEqual(saved.value.rows.map(row => row.key), ['B']);
  assert.deepEqual(await store.reveal({key:'B',revision:saved.value.revision}), {value:'new'});
  assert.deepEqual(await result(await c.send('save', {revision,changes:[{key:'B',remove:true}]})), {ok:false,error:{code:'conflict'}});
  assert.deepEqual((await store.list()).rows.map(row => row.key), ['B']);
});
