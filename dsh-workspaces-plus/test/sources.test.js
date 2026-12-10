import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { link, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { createSourceOperations, SOURCES_API, SOURCES_DOWNLOAD_API, sourcesHttp } from '../components/workspace-instructions/sources-api.js';
import { MAX_SOURCE_BYTES, MAX_SOURCE_ENTRIES, SOURCES_RELATIVE_DIR } from '../components/workspace-instructions/sources-format.js';

const workspaceId = 'sources-workspace';
const owner = { peer: { principal: { kind: 'owner' } } };
const urlFor = (path, params) => `${path}?${new URLSearchParams(params)}`;
const listURL = urlFor(SOURCES_API, { workspaceId });
const downloadURL = (name) => urlFor(SOURCES_DOWNLOAD_API, { workspaceId, name });
const binaryHeaders = { 'content-type': 'application/octet-stream' };

async function directory(registry, id) {
  const root = registry.get(id)?.path;
  if (!root) throw Object.assign(new Error('missing fixture'), { code: 'workspace-not-found' });
  const stat = await lstat(root, { bigint: true });
  if (!stat.isDirectory() || await realpath(root) !== root) throw Object.assign(new Error('changed fixture'), { code: 'directory-changed' });
  return { root, rootId: `${stat.dev}:${stat.ino}` };
}

async function fixture(t) {
  const parent = await realpath(tmpdir());
  const prefix = 'dsh-wpi-sources-';
  const base = await mkdtemp(join(parent, prefix));
  const workspace = join(base, 'workspace');
  const outside = join(base, 'outside');
  const sources = join(workspace, SOURCES_RELATIVE_DIR);
  await Promise.all([mkdir(workspace), mkdir(outside)]);
  const rows = new Map([[workspaceId, { path: workspace }]]);
  const registry = { get: (id) => rows.get(id) };
  const operations = createSourceOperations({ registry, directory });
  const handler = sourcesHttp({ operations, admit: () => owner, warn: (warning) => assert.fail(warning) });
  t.after(async () => {
    await operations.close();
    const resolved = await realpath(base);
    assert.equal(resolved, base);
    assert.equal(dirname(resolved), parent);
    assert.ok(basename(resolved).startsWith(prefix));
    await rm(resolved, { recursive: true });
  });
  return { workspace, outside, sources, rows, registry, operations, handler };
}

async function exchange(handler, { method = 'GET', url = listURL, headers = {}, chunks = [] } = {}) {
  const req = Object.assign(Readable.from(chunks), { method, url, headers });
  const response = Object.assign(new EventEmitter(), {
    writeHead(status, responseHeaders) {
      assert.equal(this.status, undefined);
      this.status = status;
      this.headers = responseHeaders;
    },
    end(body) { this.body = body; this.writableEnded = true; },
  });
  await handler(req, response);
  assert.ok(response.writableEnded);
  const body = response.headers['content-type'].startsWith('application/json') ? JSON.parse(response.body) : response.body;
  return { status: response.status, headers: response.headers, body };
}

const send = (name, body, headers = binaryHeaders) => ({ method: 'POST', url: urlFor(SOURCES_API, { workspaceId, name }),
  chunks: [body], headers });
const del = (name, revision) => ({ method: 'DELETE', url: SOURCES_API, headers: { 'content-type': 'application/json' },
  chunks: [Buffer.from(JSON.stringify({ workspaceId, name, revision }))] });
async function denied(handler, request, status, error) {
  const result = await exchange(handler, request);
  assert.equal(result.status, status);
  assert.deepEqual(result.body, { error });
  return result;
}

const isMissing = (path) => assert.rejects(lstat(path), { code: 'ENOENT' });

test('creates only the fixed folder on first upload, lists and downloads binary bytes, and deletes the reviewed revision', async (t) => {
  const { handler, workspace, sources } = await fixture(t);
  assert.deepEqual((await exchange(handler)).body, { sources: [] });
  await isMissing(join(workspace, 'sources'));
  const name = "Заметки №1 (финал)'\".html";
  const content = Buffer.from([255, 0, 60, 16, 62]);
  const upload = await exchange(handler, send(name, content));
  assert.equal(upload.status, 201);
  const { source } = upload.body;
  assert.deepEqual(source, { name, bytes: content.length, relativePath: `sources/${name}`, revision: source.revision });
  assert.match(source.revision, /^[a-f0-9]{64}$/);
  assert.deepEqual(await readdir(workspace), ['sources']);
  assert.deepEqual(await readFile(join(sources, name)), content);
  assert.deepEqual((await exchange(handler)).body, { sources: [source] });
  const download = await exchange(handler, { url: downloadURL(name) });
  assert.equal(download.status, 200);
  assert.deepEqual(download.body, content);
  assert.equal(download.headers['content-type'], 'application/octet-stream');
  assert.equal(download.headers['content-length'], content.length);
  assert.equal(download.headers['cache-control'], 'no-store');
  assert.equal(download.headers['x-content-type-options'], 'nosniff');
  assert.equal(download.headers['content-security-policy'], "sandbox; default-src 'none'");
  assert.match(download.headers['content-disposition'], /^attachment; filename="[\x20-\x21\x23-\x7e]*"; filename\*=UTF-8''/);
  assert.equal(decodeURIComponent(download.headers['content-disposition'].split("UTF-8''")[1]), name);
  assert.deepEqual((await exchange(handler, del(name, source.revision))).body, { deleted: true });
  assert.deepEqual(await readdir(sources), []);
  await denied(handler, { url: downloadURL(name) }, 404, 'source-not-found');
});

test('owner-only admission precedes all parsing, discovery, downloads and mutations', async () => {
  const noAccess = { access() { assert.fail('denied peers must not enter operations'); } };
  const requests = [{}, { url: downloadURL('file') }, send('file', Buffer.from('hi')), del('file', 'a'.repeat(64))];
  for (const request of requests) {
    for (const [admission, status] of [[{ rejection: 401 }, 401], [{ rejection: 403 }, 403],
      [{ peer: { principal: { kind: 'guest' } } }, 403]]) {
      await denied(sourcesHttp({ admit: () => admission, operations: noAccess }), request, status, 'access-denied');
    }
  }
});

test('rejects invalid names, ambiguous queries, unsupported methods and body formats', async (t) => {
  const { handler, workspace } = await fixture(t);
  for (const name of ['', '.', '..', '../out', '/tmp/file', 'a\\b', 'a\r\nb', 'a\0b', '.WpI-SoUrCe-other', '\ufffd', 'я'.repeat(128)]) {
    await denied(handler, send(name, Buffer.from('data')), 400, 'invalid-request');
    await denied(handler, { url: downloadURL(name) }, 400, 'invalid-request');
  }
  for (const url of [SOURCES_API, `${listURL}&workspaceId=other`, `${listURL}&name=x`, `${downloadURL('file')}&name=other`]) {
    await denied(handler, { url }, 400, 'invalid-request');
  }
  await denied(handler, { url: `${SOURCES_API}/other` }, 404, 'invalid-request');
  const methods = await denied(handler, { method: 'PATCH' }, 405, 'invalid-request');
  assert.equal(methods.headers.allow, 'GET, POST, DELETE');
  await denied(handler, send('file', Buffer.from('data'), { 'content-type': 'text/plain' }), 415, 'invalid-request');
  await denied(handler, send('file', Buffer.from('data'), { ...binaryHeaders, 'content-encoding': 'gzip' }), 415, 'invalid-request');
  await denied(handler, del('file', 'bogus'), 400, 'invalid-request');
  await isMissing(join(workspace, 'sources'));
});

test('does not overwrite sources and rejects stale revisions after external edit or replacement', async (t) => {
  const { handler, sources } = await fixture(t);
  const name = 'report.txt';
  const original = (await exchange(handler, send(name, Buffer.from('first')))).body.source;
  await denied(handler, send(name, Buffer.from('clobber')), 409, 'source-exists');
  assert.equal(await readFile(join(sources, name), 'utf8'), 'first');
  await writeFile(join(sources, name), 'second');
  await denied(handler, del(name, original.revision), 409, 'source-conflict');
  const current = (await exchange(handler)).body.sources[0];
  await rename(join(sources, name), join(sources, 'old'));
  await writeFile(join(sources, name), 'second');
  await denied(handler, del(name, current.revision), 409, 'source-conflict');
  assert.equal(await readFile(join(sources, name), 'utf8'), 'second');
  assert.equal(await readFile(join(sources, 'old'), 'utf8'), 'second');
});

test('supports exactly 16 MiB and enforces the limit on declared, streamed, and on-disk bytes', async (t) => {
  const { handler, workspace, sources } = await fixture(t);
  await denied(handler, send('declared', Buffer.alloc(0), { ...binaryHeaders, 'content-length': String(MAX_SOURCE_BYTES + 1) }),
    413, 'source-too-large');
  const tooLarge = { ...send('overflow'), chunks: [Buffer.alloc(MAX_SOURCE_BYTES), Buffer.from([1])] };
  await denied(handler, tooLarge, 413, 'source-too-large');
  await isMissing(join(workspace, 'sources'));
  const bytes = Buffer.alloc(MAX_SOURCE_BYTES, 0x7d);
  const stored = await exchange(handler, send('at-limit', bytes));
  assert.equal(stored.status, 201);
  assert.equal(stored.body.source.bytes, MAX_SOURCE_BYTES);
  assert.deepEqual((await exchange(handler, { url: downloadURL('at-limit') })).body, bytes);
  await writeFile(join(sources, 'external'), Buffer.alloc(MAX_SOURCE_BYTES + 1));
  await denied(handler, { url: downloadURL('external') }, 413, 'source-too-large');
  assert.deepEqual((await exchange(handler)).body.sources, [stored.body.source]);
});

test('a full source directory rejects a new upload without hiding its existing cards', async (t) => {
  const { handler, sources } = await fixture(t);
  await mkdir(sources, { recursive: true });
  for (let i = 0; i < MAX_SOURCE_ENTRIES; i += 32) {
    await Promise.all(Array.from({ length: 32 }, (_, offset) => writeFile(join(sources, `note-${i + offset}`), '')));
  }
  await denied(handler, send('extra', Buffer.from('new')), 422, 'too-many-sources');
  const listed = await exchange(handler);
  assert.equal(listed.status, 200);
  assert.equal(listed.body.sources.length, MAX_SOURCE_ENTRIES);
  const { name, revision } = listed.body.sources[0];
  assert.equal((await exchange(handler, del(name, revision))).status, 200);
  assert.equal((await exchange(handler, send('extra', Buffer.from('new')))).status, 201);
});

test('reuses sources at the workspace root without reading or changing the old directory', async (t) => {
  const { handler, workspace } = await fixture(t);
  const dir = join(workspace, 'sources');
  const old = join(workspace, '.dsh', 'workspaces-plus', 'sources');
  await mkdir(dir);
  await mkdir(old, { recursive: true });
  await writeFile(join(dir, 'manual.md'), 'manual');
  await writeFile(join(old, 'legacy.txt'), 'old');
  assert.deepEqual((await exchange(handler)).body.sources.map(row => row.name), ['manual.md']);
  await denied(handler, send('manual.md', Buffer.from('new')), 409, 'source-exists');
  assert.equal((await exchange(handler, send('new.md', Buffer.from('new')))).status, 201);
  assert.equal(await readFile(join(dir, 'manual.md'), 'utf8'), 'manual');
  assert.equal(await readFile(join(dir, 'new.md'), 'utf8'), 'new');
  assert.deepEqual(await readdir(old), ['legacy.txt']);
  assert.equal(await readFile(join(old, 'legacy.txt'), 'utf8'), 'old');
});

test('does not follow a link in place of sources', async (t) => {
  const { handler, workspace, outside } = await fixture(t);
  await writeFile(join(outside, 'secret'), 'outside');
  const linked = join(workspace, 'sources');
  await symlink(outside, linked);
  await denied(handler, {}, 422, 'unsupported-file');
  await denied(handler, send('added', Buffer.from('in')), 422, 'unsupported-file');
  await denied(handler, { url: downloadURL('secret') }, 422, 'unsupported-file');
  await denied(handler, del('secret', 'a'.repeat(64)), 422, 'unsupported-file');
  assert.deepEqual(await readdir(outside), ['secret']);
  assert.equal(await realpath(linked), outside);
});

test('does not replace a regular file in place of sources', async (t) => {
  const { handler, workspace } = await fixture(t);
  const file = join(workspace, 'sources');
  await writeFile(file, 'original');
  await denied(handler, {}, 422, 'unsupported-file');
  await denied(handler, send('added', Buffer.from('in')), 422, 'unsupported-file');
  assert.equal(await readFile(file, 'utf8'), 'original');
});

test('ignores directories, temporary names, symlinks and hardlinks and cannot download or delete through them', async (t) => {
  const { handler, sources, outside } = await fixture(t);
  const name = 'file';
  const { revision } = (await exchange(handler, send(name, Buffer.from('local')))).body.source;
  await rename(join(sources, name), join(sources, 'saved'));
  await writeFile(join(outside, 'outside-file'), 'outside');
  await symlink(join(outside, 'outside-file'), join(sources, name));
  await link(join(outside, 'outside-file'), join(sources, 'hard'));
  await mkdir(join(sources, 'nested'));
  await writeFile(join(sources, '.wpi-source-recovery'), 'staged');
  assert.deepEqual((await exchange(handler)).body.sources.map((row) => row.name), ['saved']);
  for (const target of [name, 'hard', 'nested']) {
    await denied(handler, { url: downloadURL(target) }, 422, 'unsupported-file');
    await denied(handler, del(target, revision), 409, 'source-conflict');
    await denied(handler, send(target, Buffer.from('clobber')), 409, 'source-exists');
  }
  assert.equal(await readFile(join(outside, 'outside-file'), 'utf8'), 'outside');
  assert.equal((await lstat(join(sources, name))).isSymbolicLink(), true);
});

test('preserves a concurrent replacement swapped in as the reviewed file is quarantined', async (t) => {
  const { handler, registry, workspace, sources } = await fixture(t);
  const name = 'report';
  const { revision } = (await exchange(handler, send(name, Buffer.from('before')))).body.source;
  const worker = new URL('../components/workspace-instructions/sources-worker.js', import.meta.url).href;
  const input = { ...await directory(registry, workspaceId), workspaceId, operation: 'delete', name, revision };
  const script = `import {renameSync,writeFileSync} from 'node:fs'; import {runSourceOperation} from ${JSON.stringify(worker)};
    const result = runSourceOperation(JSON.parse(process.argv[1]),undefined,{rename(name, retired) {
      renameSync(name,'kept-original'); writeFileSync(name,'replacement'); renameSync(name,retired);
    }}); console.log(JSON.stringify(result));`;
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', script, JSON.stringify(input)], {
    cwd: workspace, env: process.versions.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {}, encoding: 'utf8', timeout: 5000,
  });
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout), { error: 'source-conflict' });
  assert.equal(await readFile(join(sources, 'kept-original'), 'utf8'), 'before');
  assert.equal(await readFile(join(sources, name), 'utf8'), 'replacement');
  assert.deepEqual((await readdir(sources)).sort(), ['kept-original', name]);
});

test('rejects unknown workspace and discarded worker results; closing fences later operations', async (t) => {
  const { handler, rows, registry } = await fixture(t);
  await denied(handler, { url: urlFor(SOURCES_API, { workspaceId: 'missing' }) }, 404, 'workspace-not-found');
  const operations = createSourceOperations({ registry, directory, worker: async () => {
    rows.delete(workspaceId);
    return { sources: [] };
  } });
  await assert.rejects(operations.run(workspaceId, 'list'), { sourceCode: 'directory-changed' });
  await operations.close();
  assert.throws(() => operations.run(workspaceId, 'list'), { sourceCode: 'unavailable' });
});
