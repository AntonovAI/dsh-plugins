import assert from 'node:assert/strict';
import { link, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { apply, createInstructionOperations, instructionsHttp } from '../components/workspace-instructions/index.js';
import { MAX_JSON_BYTES, MAX_TEXT_BYTES } from '../components/workspace-instructions/limits.js';

const API = '/workspaces-plus/api/instructions';
const id = 'workspace-1';
const getUrl = `${API}?workspaceId=${id}`;
const owner = { peer: { principal: { kind: 'owner' } } };
const sha256 = /^[\da-f]{64}$/;

async function fixture(t) {
  const parent = await realpath(tmpdir());
  const prefix = 'dsh-workspaces-plus-instructions-';
  const root = await mkdtemp(join(parent, prefix));
  const workspace = join(root, 'workspace');
  const file = join(workspace, 'AGENTS.md');
  const records = new Map([[id, { id, path: workspace }]]);
  const registry = { get: (workspaceId) => records.get(workspaceId) };
  const operations = createInstructionOperations({ registry });
  t.after(async () => {
    await operations.close();
    assert.equal(dirname(root), parent);
    assert.ok(basename(root).startsWith(prefix));
    assert.equal(await realpath(root), root);
    await rm(root, { recursive: true });
  });
  await mkdir(workspace);
  return { root, workspace, file, records, registry, operations };
}

function assertSnapshot(snapshot, file, text, exists) {
  assert.deepEqual(snapshot, { path: file, text, exists, revision: snapshot.revision });
  assert.match(snapshot.revision, sha256);
}

function save(operations, snapshot, text) {
  return operations.save({ workspaceId: id, revision: snapshot.revision, text });
}

async function exchange(handler, { method = 'GET', url = getUrl, headers = {}, chunks = [] } = {}) {
  const req = Object.assign(Readable.from(chunks), { method, url, headers });
  const response = {
    writeHead(status, responseHeaders) {
      assert.equal(this.status, undefined);
      this.status = status;
      this.headers = responseHeaders;
    },
    end(body) {
      this.writableEnded = true;
      this.body = JSON.parse(body);
    },
  };
  await handler(req, response);
  assert.ok(response.writableEnded);
  return { status: response.status, headers: response.headers, body: response.body };
}

function put(body, options = {}) {
  return { method: 'PUT', url: API, headers: { 'content-type': 'application/json; charset=utf-8' },
    chunks: [Buffer.from(JSON.stringify(body))], ...options };
}

async function expectHttpError(handler, request, status, code) {
  const response = await exchange(handler, request);
  assert.equal(response.status, status);
  assert.deepEqual(response.body, { error: code });
  return response;
}

test('reads an existing AGENTS.md exactly and distinguishes an empty file from absence', async (t) => {
  const { file, operations } = await fixture(t);
  const missing = await operations.read(id);
  assertSnapshot(missing, file, '', false);
  assert.deepEqual(await operations.read(id), missing);
  await assert.rejects(lstat(file), { code: 'ENOENT' });

  await writeFile(file, '');
  const empty = await operations.read(id);
  assertSnapshot(empty, file, '', true);
  assert.notEqual(empty.revision, missing.revision);

  const text = '\ufeff  # 说明 🧭\r\n\r\n  Café  ';
  await writeFile(file, text);
  const existing = await operations.read(id);
  assertSnapshot(existing, file, text, true);
  assert.notEqual(existing.revision, empty.revision);
  assert.deepEqual(await operations.read(id), existing);
});

test('creates and replaces only AGENTS.md, preserving text exactly', async (t) => {
  const { workspace, file, operations } = await fixture(t);
  const unrelated = join(workspace, 'notes.txt');
  await writeFile(unrelated, 'keep this');
  const absent = await operations.read(id);
  const firstText = '\ufeff  Hello\r\n\r\n世界 🧭  ';
  const first = await save(operations, absent, firstText);
  assertSnapshot(first, file, firstText, true);
  assert.notEqual(first.revision, absent.revision);
  assert.deepEqual(await readFile(file), Buffer.from(firstText));

  const replacement = '\n  short \t\n';
  const second = await save(operations, first, replacement);
  assertSnapshot(second, file, replacement, true);
  assert.notEqual(second.revision, first.revision);
  assert.deepEqual(await operations.read(id), second);
  assert.deepEqual(await readFile(file), Buffer.from(replacement));
  assert.equal(await readFile(unrelated, 'utf8'), 'keep this');
  assert.deepEqual((await readdir(workspace)).sort(), ['AGENTS.md', 'notes.txt']);
});

test('empty and whitespace-only saves delete existing files without creating absent files', async (t) => {
  const { file, operations } = await fixture(t);
  const absent = await operations.read(id);
  assert.deepEqual(await save(operations, absent, '\t \r\n'), absent);
  await assert.rejects(lstat(file), { code: 'ENOENT' });

  for (const text of ['', '\t \n\u2003']) {
    const present = await save(operations, await operations.read(id), 'original');
    const deleted = await save(operations, present, text);
    assertSnapshot(deleted, file, '', false);
    assert.notEqual(deleted.revision, present.revision);
    await assert.rejects(lstat(file), { code: 'ENOENT' });
  }
});

test('rejects invalid UTF-8 bytes and lone surrogates without replacement or deletion', async (t) => {
  const { file, operations } = await fixture(t);
  const good = await save(operations, await operations.read(id), 'valid');
  await assert.rejects(save(operations, good, '\ud800'), { code: 'invalid-encoding' });
  assert.deepEqual(await operations.read(id), good);
  const bytes = Buffer.from([0x61, 0xc3, 0x28]);
  await writeFile(file, bytes);
  await assert.rejects(operations.read(id), { code: 'invalid-encoding' });
  await assert.rejects(save(operations, good, ''), { code: 'invalid-encoding' });
  assert.deepEqual(await readFile(file), bytes);
});

test('enforces the text limit in UTF-8 bytes for reads and saves', async (t) => {
  const { file, operations } = await fixture(t);
  const atLimit = '🧭'.repeat(MAX_TEXT_BYTES / 4);
  const oversized = `${atLimit}é`;
  assert.equal(Buffer.byteLength(atLimit), MAX_TEXT_BYTES);
  assert.ok(oversized.length < MAX_TEXT_BYTES);
  const absent = await operations.read(id);
  await assert.rejects(save(operations, absent, oversized), { code: 'file-too-large' });
  await assert.rejects(lstat(file), { code: 'ENOENT' });

  const exact = await save(operations, absent, atLimit);
  assertSnapshot(exact, file, atLimit, true);
  assert.deepEqual(await operations.read(id), exact);
  await writeFile(file, oversized);
  await assert.rejects(operations.read(id), { code: 'file-too-large' });
  await assert.rejects(save(operations, exact, ''), { code: 'file-too-large' });
  assert.equal((await lstat(file)).size, Buffer.byteLength(oversized));
});

test('two windows cannot both save against the same snapshot', async (t) => {
  const { file, operations } = await fixture(t);
  const [first, second] = await Promise.all([operations.read(id), operations.read(id)]);
  assert.deepEqual(first, second);
  const results = await Promise.allSettled([
    save(operations, first, 'window A'), save(operations, second, 'window B'),
  ]);
  const saved = results.filter(({ status }) => status === 'fulfilled');
  const rejected = results.filter(({ status }) => status === 'rejected');
  assert.equal(saved.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0].reason.code, 'instructions-conflict');
  assert.notEqual(saved[0].value.revision, first.revision);
  assert.equal(await readFile(file, 'utf8'), saved[0].value.text);
});

test('rejects stale snapshots after external edit, delete, or create', async (t) => {
  const { workspace, file, operations } = await fixture(t);
  await writeFile(file, 'before\n');
  const before = await operations.read(id);
  await writeFile(file, 'edited\n'); // Same byte count, different text.
  await assert.rejects(save(operations, before, ''), { code: 'instructions-conflict' });
  assert.equal(await readFile(file, 'utf8'), 'edited\n');

  const edited = await operations.read(id);
  assert.equal(dirname(file), workspace);
  assert.equal(await realpath(file), file);
  await unlink(file);
  await assert.rejects(save(operations, edited, 'do not recreate'), { code: 'instructions-conflict' });
  await assert.rejects(lstat(file), { code: 'ENOENT' });

  const missing = await operations.read(id);
  await writeFile(file, 'externally created');
  await assert.rejects(save(operations, missing, 'do not replace'), { code: 'instructions-conflict' });
  assert.equal(await readFile(file, 'utf8'), 'externally created');
});

test('does not follow a symlink or change a directory at AGENTS.md', async (t) => {
  const { root, file, operations } = await fixture(t);
  const original = await operations.read(id);
  const other = join(root, 'other.md');
  await writeFile(other, 'outside the registered workspace');
  await symlink(other, file);
  await assert.rejects(operations.read(id), { code: 'unsupported-file' });
  await assert.rejects(save(operations, original, 'do not overwrite'), { code: 'unsupported-file' });
  assert.equal(await readFile(other, 'utf8'), 'outside the registered workspace');
  assert.ok((await lstat(file)).isSymbolicLink());

  // Use a separate fixture directory, so no symlink needs deleting here.
  const directoryWorkspace = join(root, 'directory-workspace');
  await mkdir(directoryWorkspace);
  const directoryFile = join(directoryWorkspace, 'AGENTS.md');
  await mkdir(directoryFile);
  const child = join(directoryFile, 'keep');
  await writeFile(child, 'nested content');
  const directoryOps = createInstructionOperations({ registry: { get: () => ({ id, path: directoryWorkspace }) } });
  t.after(() => directoryOps.close());
  await assert.rejects(directoryOps.read(id), { code: 'unsupported-file' });
  await assert.rejects(save(directoryOps, original, ''), { code: 'unsupported-file' });
  assert.equal(await readFile(child, 'utf8'), 'nested content');
});

test('does not read or replace a hard-linked AGENTS.md', async (t) => {
  const { root, file, operations } = await fixture(t);
  const original = await operations.read(id);
  const other = join(root, 'other.md');
  await writeFile(other, 'other directory entry');
  await link(other, file);
  await assert.rejects(operations.read(id), { code: 'unsupported-file' });
  await assert.rejects(save(operations, original, ''), { code: 'unsupported-file' });
  assert.equal(await readFile(other, 'utf8'), 'other directory entry');
  assert.equal((await lstat(file)).nlink, 2);
});

test('cannot save after registration removal', async (t) => {
  const { file, records, operations } = await fixture(t);
  const original = await save(operations, await operations.read(id), 'registered contents');
  records.delete(id);
  await assert.rejects(operations.read(id), { code: 'workspace-not-found' });
  await assert.rejects(save(operations, original, 'not registered'), { code: 'workspace-not-found' });
  assert.equal(await readFile(file, 'utf8'), 'registered contents');
});

test('rejects a stale save when the registered directory has been replaced at the same path', async (t) => {
  const { root, workspace, file, operations } = await fixture(t);
  const original = await operations.read(id);
  const moved = join(root, 'previous-workspace');
  assert.equal(await realpath(workspace), workspace);
  assert.equal(dirname(workspace), root);
  assert.equal(dirname(moved), root);
  await rename(workspace, moved);
  await mkdir(workspace);
  const replacement = await operations.read(id);
  assertSnapshot(replacement, file, '', false);
  assert.notEqual(replacement.revision, original.revision);
  await assert.rejects(save(operations, original, 'do not create'), { code: 'instructions-conflict' });
  await assert.rejects(lstat(file), { code: 'ENOENT' });
  await assert.rejects(lstat(join(moved, 'AGENTS.md')), { code: 'ENOENT' });
});

test('HTTP checks admission before touching operations, on both GET and PUT', async () => {
  const operations = {
    read: () => assert.fail('denied read reached operations'),
    save: () => assert.fail('denied write reached operations'),
  };
  for (const [admission, status] of [
    [{ rejection: 401 }, 401], [{ rejection: 403 }, 403],
    [{ peer: { principal: { kind: 'guest' } } }, 403],
  ]) {
    const handler = instructionsHttp({ admit: () => admission, operations });
    for (const request of [{}, put({ workspaceId: id, text: 'private', revision: '0'.repeat(64) })]) {
      await expectHttpError(handler, request, status, 'access-denied');
    }
  }
});

test('HTTP rejects other paths, unsupported methods and malformed requests before operations', async () => {
  const operations = {
    read: () => assert.fail('invalid read reached operations'),
    save: () => assert.fail('invalid write reached operations'),
  };
  const handler = instructionsHttp({ admit: () => owner, operations });
  for (const url of [`${API}/`, `${API}/other`, '/workspaces-plus/api/settings']) {
    await expectHttpError(handler, { url }, 404, 'invalid-request');
  }
  for (const method of ['POST', 'DELETE', 'HEAD', 'OPTIONS']) {
    const { headers } = await expectHttpError(handler, { method }, 405, 'invalid-request');
    assert.equal(headers.allow, 'GET, PUT');
  }
  for (const url of [API, `${API}?workspaceId=`, `${getUrl}&workspaceId=${id}`, `${getUrl}&path=ignored`,
    `${API}?workspaceId=%00`, `${API}?workspaceId=${'x'.repeat(257)}`]) {
    await expectHttpError(handler, { url }, 400, 'invalid-request');
  }

  const valid = { workspaceId: id, text: 'hello', revision: '0'.repeat(64) };
  for (const body of [null, [], { text: 'missing' }, { ...valid, text: 10 }, { ...valid, workspaceId: '' },
    { ...valid, revision: 'short' }, { ...valid, path: '/caller-supplied' }]) {
    await expectHttpError(handler, put(body), 400, 'invalid-request');
  }
  await expectHttpError(handler, put(valid, { url: getUrl }), 400, 'invalid-request');
  await expectHttpError(handler, put(valid, { chunks: [Buffer.from('{')] }), 400, 'invalid-request');
  const invalidUtf8 = Buffer.concat([Buffer.from('{"workspaceId":"workspace-1","text":"'), Buffer.from([0xff]),
    Buffer.from(`","revision":"${valid.revision}"}`)]);
  await expectHttpError(handler, put(valid, { chunks: [invalidUtf8] }), 400, 'invalid-request');
  await expectHttpError(handler, put({ ...valid, text: '\ud800' }), 422, 'invalid-encoding');
  await expectHttpError(handler, put(valid, { headers: { 'content-type': 'text/plain' } }), 415, 'invalid-request');
  await expectHttpError(handler, put(valid, { headers: { 'content-type': 'application/json',
    'content-length': String(MAX_JSON_BYTES + 1) } }), 413, 'file-too-large');
  await expectHttpError(handler, put(valid, { chunks: [Buffer.alloc(MAX_JSON_BYTES, 0x20), Buffer.from(' ')] }),
    413, 'file-too-large');
  await expectHttpError(handler, put({ ...valid, text: '界'.repeat(Math.floor(MAX_TEXT_BYTES / 3) + 1) }),
    413, 'file-too-large');
});

test('HTTP returns uncached snapshots and maps expected operational errors', async (t) => {
  const { file, operations } = await fixture(t);
  const handler = instructionsHttp({ admit: () => owner, operations, warn: assert.fail });
  const absent = await exchange(handler);
  assert.equal(absent.status, 200);
  assert.equal(absent.headers['cache-control'], 'no-store');
  assert.match(absent.headers['content-type'], /^application\/json\b/);
  assertSnapshot(absent.body, file, '', false);

  const data = { workspaceId: id, text: '  owner text\r\n', revision: absent.body.revision };
  const saved = await exchange(handler, put(data));
  assert.equal(saved.status, 200);
  assertSnapshot(saved.body, file, data.text, true);
  assert.deepEqual((await exchange(handler)).body, saved.body);
  await expectHttpError(handler, put({ ...data, text: 'stale' }), 409, 'instructions-conflict');
  await expectHttpError(handler, { url: `${API}?workspaceId=unknown` }, 404, 'workspace-not-found');
  await expectHttpError(handler, put({ ...data, workspaceId: 'unknown' }), 404, 'workspace-not-found');

  const removed = await exchange(handler, put({ ...data, revision: saved.body.revision, text: '' }));
  assert.equal(removed.status, 200);
  assertSnapshot(removed.body, file, '', false);
  await mkdir(file);
  await expectHttpError(handler, {}, 422, 'unsupported-file');
});

test('apply owns disposable exact routes and shuts its operations down', async (t) => {
  const { file, registry } = await fixture(t);
  const skillApi = '/workspaces-plus/api/skills';
  const sourceApi = '/workspaces-plus/api/sources';
  const expectedRoutes = [API, skillApi, `${skillApi}/import`, `${skillApi}/replace`, `${skillApi}/tree`, sourceApi, `${sourceApi}/download`];
  const routes = new Map();
  const cleanups = [];
  apply({
    workspaceRegistry: { ...registry, list: () => [] },
    inject() { /* No skill registry in this HTTP-only fixture. */ },
    get() { return undefined; },
    connection: { admit: () => owner },
    logger: { warn: assert.fail },
    webServer: { register(route) {
      assert.equal(route.kind, 'exact');
      assert.ok(expectedRoutes.includes(route.path));
      assert.equal(routes.has(route.path), false);
      routes.set(route.path, route);
      return () => { routes.delete(route.path); };
    } },
    effect(setup) { cleanups.push(setup()); },
  });
  assert.equal(cleanups.length, 3);
  assert.deepEqual([...routes.keys()], expectedRoutes);
  const { handler } = routes.get(API);
  const { handler: skillsHandler } = routes.get(skillApi);
  const { handler: sourcesHandler } = routes.get(sourceApi);
  assertSnapshot((await exchange(handler)).body, file, '', false);
  assert.deepEqual((await exchange(skillsHandler, { url: `${skillApi}?workspaceId=${id}` })).body, { catalog: { status: 'unavailable' } });
  assert.deepEqual((await exchange(sourcesHandler, { url: `${sourceApi}?workspaceId=${id}` })).body, { sources: [] });
  await Promise.all(cleanups.map((cleanup) => cleanup()));
  assert.equal(routes.size, 0);
  await expectHttpError(handler, {}, 503, 'unavailable');
  await expectHttpError(skillsHandler, { url: `${skillApi}?workspaceId=${id}` }, 503, 'unavailable');
  await expectHttpError(sourcesHandler, { url: `${sourceApi}?workspaceId=${id}` }, 503, 'unavailable');
});
