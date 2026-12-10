import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import { DEFAULT_MEMORY_INSTRUCTION } from '../components/workspace-memory/defaults.js';
import { openWorkspacePreferences, PREFERENCES_API as API, preferencesHttp } from '../components/workspace-instructions/preferences.js';

const owner = { peer: { principal: { kind: 'owner' } } };
const id = 'workspace-1';
const secondId = 'workspace-2';
const getUrl = `${API}?workspaceId=${id}`;
const defaults = { memoryEnabled: false, memoryInstruction: null, permissionPreset: null, revision: 0 };
const firstSave = { workspaceId: id, memoryEnabled: true, permissionPreset: 'workspace-write', revision: 0 };
const firstSaved = { ...defaults, memoryEnabled: true, permissionPreset: 'workspace-write', revision: 1 };
const publicFields = { memoryDefaultInstruction: DEFAULT_MEMORY_INSTRUCTION, memoryAvailable: true };

async function fixture(t, { onPut = () => {}, onInitialize = () => {}, available = () => true, initialRows = [] } = {}) {
  const records = new Map([[id, { id }], [secondId, { id: secondId }]]);
  const stored = new Map();
  const writes = [];
  let closes = 0;
  const memory = { async run(workspaceId, action) { assert.equal(action, 'initialize'); return onInitialize(workspaceId); } };
  const operations = await openWorkspacePreferences({
    getMemory: () => available() ? memory : undefined,
    registry: { get: (workspaceId) => records.get(workspaceId) },
    storageDomain: { async open(spec) {
      assert.equal(spec.name, 'workspaces_plus_preferences');
      assert.equal(spec.version, 1);
      assert.equal(spec.global, undefined);
      assert.deepEqual(Object.keys(spec.tables), ['preferences']);
      for (const [key, row] of initialRows) stored.set(key, spec.tables.preferences.valueSchema.parse(row));
      return {
        table(name) {
          assert.equal(name, 'preferences');
          return { get: (key) => stored.get(key), async put(key, value) {
            await onPut(key, value);
            writes.push(key);
            stored.set(key, spec.tables.preferences.valueSchema.parse(value));
          } };
        },
        async close() { closes++; },
      };
    } },
  });
  t.after(() => operations.close());
  return { operations, records, stored, writes, closes: () => closes };
}

async function request(handler, { method = 'GET', url = getUrl, headers = {}, chunks = [] } = {}) {
  const req = Object.assign(Readable.from(chunks), { method, url, headers });
  const res = {
    writeHead(status, responseHeaders) {
      this.response = { status, headers: responseHeaders };
    },
    end(bytes) {
      this.response.body = JSON.parse(bytes);
      this.writableEnded = true;
    },
  };
  await handler(req, res);
  assert.ok(res.writableEnded);
  return res.response;
}

function put(data, options = {}) {
  return { method: 'PUT', url: API, headers: { 'content-type': 'application/json; charset=utf-8' },
    chunks: [Buffer.from(JSON.stringify(data))], ...options };
}

async function expectError(handler, input, status, code) {
  const { headers, ...response } = await request(handler, input);
  assert.deepEqual(response, { status, body: { error: code } });
  return headers;
}

test('reads defaults without creating a row and keeps snapshots scoped to registered IDs', async (t) => {
  const { operations, records, stored, writes } = await fixture(t);
  // The registry supplies no path at all: preferences are independent of workspace files.
  const defaultView = operations.read(id);
  assert.deepEqual(defaultView, defaults);
  defaultView.permissionPreset = 'danger-full-access';
  assert.deepEqual(operations.read(id), defaults);
  assert.equal(stored.size, 0);
  const saved = await operations.save(firstSave);
  const expected = firstSaved;
  assert.deepEqual(saved, expected);
  saved.memoryEnabled = false;
  operations.read(id).permissionPreset = 'danger-full-access';
  assert.deepEqual(operations.read(id), expected);
  assert.deepEqual(operations.read(secondId), defaults);
  assert.deepEqual(writes, [id]);

  records.delete(id);
  assert.throws(() => operations.read(id), { code: 'workspace-not-found' });
  await assert.rejects(operations.save({ ...firstSave, revision: 1 }), { code: 'workspace-not-found' });
  assert.deepEqual(writes, [id]);
  assert.deepEqual(stored.get(id), { memoryOptIn: true, memoryInstruction: null, permissionPreset: 'workspace-write', revision: 1 });
});

test('publishes only committed writes and rejects racing first saves at the same revision', async (t) => {
  const committed = Promise.withResolvers();
  const begun = Promise.withResolvers();
  const { operations, writes } = await fixture(t, { onPut: () => { begun.resolve(); return committed.promise; } });
  const first = operations.save(firstSave);
  const race = assert.rejects(operations.save({ ...firstSave, permissionPreset: 'danger-full-access' }), { code: 'preferences-conflict' });
  await begun.promise;
  assert.deepEqual(operations.read(id), defaults);
  committed.resolve();
  assert.deepEqual(await first, firstSaved);
  await race;
  assert.deepEqual(writes, [id]);
  const reset = await operations.save({ workspaceId: id, memoryEnabled: false, permissionPreset: null, revision: 1 });
  assert.deepEqual(reset, { ...defaults, revision: 2 });
  await assert.rejects(operations.save(firstSave), { code: 'preferences-conflict' });
});

test('a rejected write does not advance the revision or poison the write queue', async (t) => {
  let attempts = 0;
  const { operations } = await fixture(t, { onPut: () => { if (!attempts++) throw new Error('test write failure'); } });
  await assert.rejects(operations.save(firstSave), /test write failure/);
  assert.deepEqual(operations.read(id), defaults);
  assert.deepEqual(await operations.save(firstSave), firstSaved);
});

test('closing rejects new calls, drains accepted writes, and closes the host domain once', async (t) => {
  const committed = Promise.withResolvers();
  const { operations, closes, writes } = await fixture(t, { onPut: () => committed.promise });
  const write = operations.save(firstSave);
  const closing = operations.close();
  assert.equal(operations.close(), closing);
  assert.throws(() => operations.read(id), { code: 'unavailable' });
  await assert.rejects(operations.save(firstSave), { code: 'unavailable' });
  assert.equal(closes(), 0);
  committed.resolve();
  await Promise.all([write, closing]);
  assert.deepEqual(writes, [id]);
  assert.equal(closes(), 1);
});

test('HTTP honors existing admission before reading preferences or parsing JSON, and requires owner', async () => {
  for (const [admission, status] of [[{ rejection: 401 }, 401], [{ rejection: 403 }, 403],
    [{ peer: { principal: { kind: 'external' } } }, 403]]) {
    const handler = preferencesHttp({ admit: () => admission, operations: { read: assert.fail, save: assert.fail }, warn: assert.fail });
    await expectError(handler, undefined, status, 'access-denied');
    await expectError(handler, put({}, { chunks: [Buffer.from('not JSON')] }), status, 'access-denied');
  }
});

test('HTTP accepts exact preference payloads and returns only the documented snapshot fields', async (t) => {
  const { operations } = await fixture(t);
  const handler = preferencesHttp({ admit: () => owner, operations, warn: assert.fail });
  const initial = await request(handler);
  assert.equal(initial.status, 200);
  assert.equal(initial.headers['cache-control'], 'no-store');
  assert.equal(initial.headers['x-content-type-options'], 'nosniff');
  assert.deepEqual(initial.body, { ...defaults, ...publicFields });
  for (const [i, permissionPreset] of ['workspace-write', 'read-only', 'danger-full-access', null].entries()) {
    const saved = await request(handler, put({ ...firstSave, permissionPreset, revision: i }));
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body, { ...firstSaved, permissionPreset, revision: i + 1 });
    assert.deepEqual((await request(handler)).body, { ...saved.body, ...publicFields });
  }
  await expectError(handler, put(firstSave), 409, 'preferences-conflict');
  await expectError(handler, { url: `${API}?workspaceId=unknown` }, 404, 'workspace-not-found');
  await expectError(handler, put({ ...firstSave, workspaceId: 'unknown' }), 404, 'workspace-not-found');
});

test('HTTP rejects malformed routes, parameters, payloads, and oversized JSON', async (t) => {
  const { operations, writes } = await fixture(t);
  const handler = preferencesHttp({ admit: () => owner, operations, warn: assert.fail });
  await expectError(handler, { url: `${API}/?workspaceId=${id}` }, 404, 'invalid-request');
  const headers = await expectError(handler, { method: 'PATCH' }, 405, 'invalid-request');
  assert.equal(headers.allow, 'GET, PUT');
  for (const url of [API, `${API}?id=${id}`, `${getUrl}&workspaceId=${id}`, `${getUrl}&extra=1`, `${API}?workspaceId=%00`]) {
    await expectError(handler, { url }, 400, 'invalid-request');
  }
  await expectError(handler, put(firstSave, { url: getUrl }), 400, 'invalid-request');
  for (const data of [null, [], { ...firstSave, extra: true }, { ...firstSave, confirmMemory: true }, { ...firstSave, permissionPreset: undefined },
    { ...firstSave, permissionPreset: 'full-access' }, { ...firstSave, memoryEnabled: 1 }, { ...firstSave, revision: -1 },
    { ...firstSave, revision: 0.1 }, { ...firstSave, revision: '0' }, { ...firstSave, revision: Number.MAX_SAFE_INTEGER + 1 },
    { ...firstSave, workspaceId: 'x'.repeat(257) }, { ...firstSave, workspaceId: '\ud800' }]) {
    await expectError(handler, put(data), 400, 'invalid-request');
  }
  await expectError(handler, put(firstSave, { headers: {} }), 415, 'invalid-request');
  await expectError(handler, put(firstSave, { chunks: [Buffer.from([0xc3, 0x28])] }), 400, 'invalid-request');
  await expectError(handler, put(firstSave, { chunks: [Buffer.alloc(32 * 1024)] }), 413, 'file-too-large');
  assert.deepEqual(writes, []);
});

test('old memory settings do not opt in or reset other preferences', async (t) => {
  const old = { memoryEnabled: true, memoryInstruction: 'Моя инструкция', permissionPreset: 'read-only', revision: 3 };
  for (const flags of [{}, { memoryConfirmed: false }, { memoryConfirmed: true }]) {
    const initialized = [];
    const { operations, stored, writes } = await fixture(t, {
      initialRows: [[id, { ...old, ...flags }]], onInitialize: (key) => { initialized.push(key); },
    });
    assert.deepEqual(operations.read(id), {
      memoryEnabled: false, memoryInstruction: old.memoryInstruction, permissionPreset: 'read-only', revision: 3,
    });
    assert.deepEqual(writes, []);
    const saved = await operations.save({ workspaceId: id, memoryEnabled: true, permissionPreset: 'read-only', revision: 3 });
    assert.deepEqual(saved, { memoryEnabled: true, memoryInstruction: old.memoryInstruction, permissionPreset: 'read-only', revision: 4 });
    assert.deepEqual(stored.get(id), { memoryOptIn: true, memoryInstruction: old.memoryInstruction, permissionPreset: 'read-only', revision: 4 });
    assert.deepEqual(initialized, [id]);
  }
});

test('does not publish enable on file failure and preserves other preferences with the component disabled', async (t) => {
  let available = true;
  const { operations, stored } = await fixture(t, { available: () => available,
    onInitialize: () => { throw Object.assign(new Error('index conflict'), { name: 'MemoryIssue', code: 'index-conflict', status: 409 }); } });
  await assert.rejects(operations.save(firstSave), { code: 'index-conflict', status: 409 });
  assert.deepEqual(operations.read(id), defaults);
  assert.equal(stored.size, 0);
  available = false;
  await assert.rejects(operations.save(firstSave), { code: 'memory-unavailable' });
  const remaining = await operations.save({ workspaceId: id, memoryEnabled: false, permissionPreset: 'read-only', revision: 0 });
  assert.equal(remaining.permissionPreset, 'read-only');
  assert.equal(operations.publicView(id).memoryAvailable, false);
});

