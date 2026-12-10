import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { chmod, link, lstat, mkdir, mkdtemp, readFile, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { HOOKS_API, hooksHttp } from '../components/workspace-hooks/api.js';
import { EVENTS, HooksIssue } from '../components/workspace-hooks/format.js';
import { openHooksStorage } from '../components/workspace-hooks/storage.js';

const EVENT = 'turn-completed';
const MAX_BYTES = 256 * 1024;
const script = Buffer.from('#!/bin/sh\r\nprintf "привет\\n"\r\n');
const code = (code) => ({ code });
const config = (...names) => JSON.stringify({ version: 1, hooks: names.map((script) => ({ script, event: EVENT })) });
const change = (list, name, event = EVENT) => ({ name, revision: list.revision,
  scriptRevision: list.scripts.find((script) => script.name === name).revision, event });

async function fixture(t) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'workspaces-plus-hooks-')));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const root = join(dir, 'workspace');
  await mkdir(root);
  const hooks = join(root, '.dsh', 'workspaces-plus', 'hooks');
  const scripts = join(hooks, 'scripts');
  const filename = (name) => join(scripts, name);
  const manifest = join(hooks, 'hooks.json');
  const rows = new Map([['w', { id: 'w', path: root }]]);
  const privateRows = new Map();
  const fault = { write: false, read: false, beforePut: null };
  let closed = 0;
  const storageDomain = { async open(spec) {
    assert.equal(spec.name, 'workspaces_plus_hooks');
    return { table(name) {
      assert.equal(name, 'approvals');
      return {
        get(id) {
          if (fault.read) throw Error('private data unavailable');
          return privateRows.get(id);
        },
        async put(id, value) {
          assert.ok(spec.tables.approvals.valueSchema.safeParse(value).success);
          await fault.beforePut?.();
          if (fault.write) throw Error('private data unavailable');
          privateRows.set(id, structuredClone(value));
        },
        async delete(id) {
          if (fault.write) throw Error('private data unavailable');
          return privateRows.delete(id);
        },
      };
    }, async close() { ++closed; } };
  } };
  const registry = { get(id) { return rows.get(id); } };
  const open = async (guardRoot) => {
    const storage = await openHooksStorage({ registry, storageDomain, guardRoot });
    t.after(() => storage.close());
    return storage;
  };
  const storage = await open();
  return { dir, root, hooks, scripts, filename, manifest, rows, privateRows, fault, open, storage,
    get closed() { return closed; } };
}

test('uploads inert exact bytes and authorizes only a reviewed workspace/script/event', async (t) => {
  const f = await fixture(t);
  const { storage } = f;
  assert.deepEqual(await storage.runnable('w'), []);
  const empty = await storage.list('w');
  assert.deepEqual(empty.scripts, []);
  assert.deepEqual(empty.events, EVENTS);
  assert.equal(empty.events.length, 17);
  assert.match(empty.revision, /^[a-f0-9]{64}$/);
  await assert.rejects(lstat(f.hooks), code('ENOENT'));
  const uploaded = await storage.upload('w', 'one.sh', script);
  assert.equal(uploaded.revision, empty.revision);
  assert.equal(uploaded.scripts[0].status, 'unbound');
  assert.equal(uploaded.scripts[0].event, null);
  assert.deepEqual(await readFile(f.filename('one.sh')), script);
  assert.equal((await lstat(f.filename('one.sh'))).mode & 0o777, 0o600);
  assert.equal(f.privateRows.size, 0);
  assert.deepEqual(await storage.runnable('w'), []);

  const bound = await storage.setBinding('w', change(uploaded, 'one.sh'));
  assert.notEqual(bound.revision, empty.revision);
  assert.equal(bound.scripts[0].status, 'enabled');
  assert.deepEqual(JSON.parse(await readFile(f.manifest, 'utf8')), JSON.parse(config('one.sh')));
  assert.deepEqual(Object.keys(f.privateRows.get('w')).sort(), ['configRevision', 'scripts']);
  assert.deepEqual(f.privateRows.get('w').scripts, [{ name: 'one.sh', event: EVENT,
    hash: createHash('sha256').update(script).digest('hex'), scriptRevision: bound.scripts[0].revision }]);
  assert.deepEqual(await storage.runnable('w'), [{ name: 'one.sh', event: EVENT, bytes: script }]);
  assert.deepEqual(await storage.runnable('w', 'one.sh'), [{ name: 'one.sh', event: EVENT, bytes: script }]);
  assert.deepEqual(await storage.runnable('w', 'wrong.sh'), []);
  f.rows.set('alias', { id: 'alias', path: f.root });
  assert.deepEqual(await storage.runnable('alias'), []);
  assert.equal((await storage.list('alias')).scripts[0].status, 'needs-confirmation');

  await storage.close();
  await storage.close();
  assert.equal(f.closed, 1);
  assert.deepEqual(await storage.runnable('w'), []);
  await assert.rejects(storage.list('w'), code('unavailable'));
  const reopened = await f.open();
  assert.deepEqual(await reopened.runnable('w'), [{ name: 'one.sh', event: EVENT, bytes: script }]);
});

test('keeps existing consent and isolates approvals for each newly supported event', async (t) => {
  const { storage } = await fixture(t);
  let view = await storage.upload('w', 'one.sh', script);
  view = await storage.setBinding('w', change(view, 'one.sh'));
  view = await storage.upload('w', 'two.sh', script);
  view = await storage.setBinding('w', change(view, 'two.sh', 'file-tool-succeeded'));
  assert.equal(view.scripts.every(({ status }) => status === 'enabled'), true);
  assert.equal(storage.hasGrant('w', EVENT), true);
  assert.equal(storage.hasGrant('w', 'turn-failed'), false);
  assert.deepEqual((await storage.runnable('w', undefined, EVENT)).map(({ name }) => name), ['one.sh']);
  assert.deepEqual(await storage.runnable('w', 'two.sh', EVENT), []);
  view = await storage.setBinding('w', change(view, 'two.sh', 'turn-failed'));
  assert.equal(storage.hasGrant('w', 'file-tool-succeeded'), false);
  assert.deepEqual((await storage.runnable('w', undefined, 'turn-failed')).map(({ name }) => name), ['two.sh']);
  assert.equal(view.scripts.every(({ status }) => status === 'enabled'), true);
});

test('external config is inert, and script changes invalidate reviewed revisions and old grants', async (t) => {
  const f = await fixture(t);
  const { storage } = f;
  await storage.upload('w', 'one.sh', script);
  await writeFile(f.manifest, config('one.sh'));
  const external = await storage.list('w');
  assert.equal(external.scripts[0].status, 'needs-confirmation');
  assert.deepEqual(await storage.runnable('w'), []);
  await writeFile(f.filename('one.sh'), 'changed');
  await assert.rejects(storage.setBinding('w', change(external, 'one.sh')), code('hooks-conflict'));
  const reviewed = await storage.list('w');
  const enabled = await storage.setBinding('w', change(reviewed, 'one.sh'));
  assert.equal(enabled.scripts[0].status, 'enabled');
  await chmod(f.filename('one.sh'), 0o700);
  assert.deepEqual(await storage.runnable('w'), []);
  assert.equal((await storage.list('w')).scripts[0].status, 'needs-confirmation');
  const active = await storage.setBinding('w', change(await storage.list('w'), 'one.sh'));
  await writeFile(f.manifest, `${config('one.sh')}\n`);
  assert.deepEqual(await storage.runnable('w'), []);
  await assert.rejects(storage.setBinding('w', change(active, 'one.sh', null)), code('hooks-conflict'));
  await rename(f.root, join(f.dir, 'old'));
  await mkdir(f.scripts, { recursive: true });
  await writeFile(f.filename('one.sh'), 'changed');
  await writeFile(f.manifest, config('one.sh'));
  assert.deepEqual(await storage.runnable('w'), []);
  assert.equal((await storage.list('w')).scripts[0].status, 'needs-confirmation');
});

test('authenticated changes preserve untouched grants while unbind and remove revoke selections', async (t) => {
  const { storage, manifest, filename } = await fixture(t);
  await storage.upload('w', 'one.sh', script);
  const both = await storage.upload('w', 'two.sh', Buffer.from('second'));
  const first = await storage.setBinding('w', change(both, 'one.sh'));
  const second = await storage.setBinding('w', change(first, 'two.sh'));
  assert.deepEqual(second.scripts.map((row) => row.status), ['enabled', 'enabled']);
  assert.deepEqual((await storage.runnable('w')).map(({ name }) => name), ['one.sh', 'two.sh']);
  const [unbound, stale] = await Promise.allSettled([
    storage.setBinding('w', change(second, 'one.sh', null)),
    storage.remove('w', change(second, 'two.sh')),
  ]);
  assert.equal(unbound.status, 'fulfilled');
  assert.deepEqual(unbound.value.scripts.map((row) => row.status), ['unbound', 'enabled']);
  assert.equal(stale.reason.code, 'hooks-conflict');
  assert.deepEqual(await storage.runnable('w', 'one.sh'), []);
  const removed = await storage.remove('w', change(unbound.value, 'two.sh'));
  assert.deepEqual(removed.scripts.map((row) => row.name), ['one.sh']);
  assert.deepEqual(await storage.runnable('w'), []);
  assert.deepEqual(JSON.parse(await readFile(manifest, 'utf8')), JSON.parse(config()));
  await assert.rejects(lstat(filename('two.sh')), code('ENOENT'));
});

test('storage errors and file changes during native commit fail closed', async (t) => {
  const f = await fixture(t);
  const { storage, fault } = f;
  const uploaded = await storage.upload('w', 'one.sh', script);
  fault.write = true;
  await assert.rejects(storage.setBinding('w', change(uploaded, 'one.sh')), code('unavailable'));
  assert.deepEqual(JSON.parse(await readFile(f.manifest, 'utf8')), JSON.parse(config('one.sh')));
  assert.deepEqual(await storage.runnable('w'), []);
  assert.equal((await storage.list('w')).scripts[0].status, 'needs-confirmation');
  fault.write = false;
  fault.beforePut = () => writeFile(f.filename('one.sh'), 'replacement');
  const racy = await storage.setBinding('w', change(await storage.list('w'), 'one.sh'));
  assert.equal(racy.scripts[0].status, 'needs-confirmation');
  assert.deepEqual(await storage.runnable('w'), []);
  fault.beforePut = null;
  const enabled = await storage.setBinding('w', change(racy, 'one.sh'));
  fault.read = true;
  assert.deepEqual(await storage.runnable('w'), []);
  fault.read = false;
  fault.write = true;
  await assert.rejects(storage.setBinding('w', change(enabled, 'one.sh', null)), code('unavailable'));
  assert.deepEqual(await storage.runnable('w'), []);
  assert.equal((await storage.list('w')).scripts[0].status, 'unbound');
});

test('invalid config is not repaired, and links or unsafe paths are not followed', async (t) => {
  const f = await fixture(t);
  const { storage } = f;
  const uploaded = await storage.upload('w', 'one.sh', script);
  for (const invalid of ['{', '{"version":2,"hooks":[]}', config('one.sh', 'one.sh'), config('../one.sh'),
    '{"version":1,"hooks":[],"approved":true}']) {
    await writeFile(f.manifest, invalid);
    await assert.rejects(storage.list('w'), code('invalid-config'));
    await assert.rejects(storage.upload('w', 'two.sh', script), code('invalid-config'));
    await assert.rejects(storage.setBinding('w', change(uploaded, 'one.sh')), code('invalid-config'));
    await assert.rejects(storage.remove('w', change(uploaded, 'one.sh')), code('invalid-config'));
    assert.equal(await readFile(f.manifest, 'utf8'), invalid);
    assert.deepEqual(await storage.runnable('w'), []);
  }
  await rm(f.manifest);
  const outside = join(f.dir, 'outside');
  await writeFile(outside, 'untouched');
  await symlink(outside, f.filename('symlink.sh'));
  await link(outside, f.filename('hardlink.sh'));
  const safe = await storage.list('w');
  assert.deepEqual(safe.scripts.map((row) => row.name), ['one.sh']);
  await assert.rejects(storage.upload('w', 'symlink.sh', script), code('script-exists'));
  await assert.rejects(storage.upload('w', 'hardlink.sh', script), code('script-exists'));
  await assert.rejects(storage.upload('w', '../escape.sh', script), code('invalid-request'));
  await assert.rejects(storage.upload('w', 'a\\b.sh', script), code('invalid-request'));
  await symlink(outside, f.manifest);
  await assert.rejects(storage.list('w'), code('invalid-config'));
  await rm(f.manifest);
  await link(outside, f.manifest);
  await assert.rejects(storage.list('w'), code('invalid-config'));
  assert.equal(await readFile(outside, 'utf8'), 'untouched');
  await rename(join(f.root, '.dsh'), join(f.dir, 'relocated'));
  await symlink(join(f.dir, 'relocated'), join(f.root, '.dsh'));
  await assert.rejects(storage.upload('w', 'other.sh', script), code('unsupported-file'));
  await symlink(f.root, join(f.dir, 'alias'));
  f.rows.set('alias', { id: 'alias', path: join(f.dir, 'alias') });
  await assert.rejects(storage.list('alias'), code('directory-changed'));
});

test('rejects invalid UTF-8, oversize, overwrite, and the 33rd entry', async (t) => {
  const f = await fixture(t);
  const { storage } = f;
  await assert.rejects(storage.upload('w', 'broken.sh', Buffer.from([0xc3, 0x28])), code('invalid-encoding'));
  await assert.rejects(storage.upload('w', 'large.sh', Buffer.alloc(MAX_BYTES + 1)), code('script-too-large'));
  const limit = Buffer.alloc(MAX_BYTES, 'a');
  const uploaded = await storage.upload('w', 'limit.sh', limit);
  assert.equal(uploaded.scripts.length, 1);
  await assert.rejects(storage.upload('w', 'limit.sh', script), code('script-exists'));
  assert.deepEqual(await readFile(f.filename('limit.sh')), limit);
  await Promise.all(Array.from({ length: 31 }, (_, i) => writeFile(f.filename(`${i}.sh`), 'test')));
  assert.equal((await storage.list('w')).scripts.length, 32);
  await assert.rejects(storage.upload('w', 'overflow.sh', script), code('too-many-scripts'));
  await writeFile(f.filename('overflow.sh'), 'test');
  await assert.rejects(storage.list('w'), code('too-many-scripts'));
  assert.deepEqual(await storage.runnable('w'), []);
});

test('root guard rejects disallowed roots before I/O and closes runtime on a changed decision', async (t) => {
  const f = await fixture(t);
  const uploaded = await f.storage.upload('w', 'one.sh', script);
  await f.storage.setBinding('w', change(uploaded, 'one.sh'));
  let calls = 0;
  const guarded = await f.open(async (root) => {
    assert.equal(root, f.root);
    if (++calls > 1) throw new HooksIssue('access-denied');
  });
  assert.deepEqual(await guarded.runnable('w'), []);
  assert.equal(calls, 2);
  await assert.rejects(guarded.upload('w', 'denied.sh', script), code('access-denied'));
  await assert.rejects(lstat(f.filename('denied.sh')), code('ENOENT'));

  calls = 0;
  const replaced = await f.open(async () => {
    if (++calls === 2) {
      await rename(f.root, join(f.dir, 'old'));
      await mkdir(f.root);
    }
  });
  assert.deepEqual(await replaced.runnable('w'), []);
  assert.equal(calls, 2);
});

test('HTTP applies owner admission before any access and validates method, JSON and raw body', async (t) => {
  const { storage, privateRows } = await fixture(t);
  const server = createServer(hooksHttp({ storage, admit: (req) => req.headers['x-role'] === 'none'
    ? { rejection: 401 } : { peer: { principal: { kind: req.headers['x-role'] ?? 'owner' } } } }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}${HOOKS_API}`;
  const send = async (path, method, body, type, role) => {
    const response = await fetch(`${base}${path}`, { method, body, headers: {
      ...(type ? { 'content-type': type } : {}), ...(role ? { 'x-role': role } : {}),
    } });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return { status: response.status, json: await response.json() };
  };
  assert.deepEqual(await send('?workspaceId=w', 'GET', null, null, 'none'), { status: 401, json: { error: 'access-denied' } });
  assert.deepEqual(await send('?workspaceId=w&name=one.sh', 'POST', script, 'application/octet-stream', 'guest'),
    { status: 403, json: { error: 'access-denied' } });
  assert.deepEqual(await send('?workspaceId=w&workspaceId=w', 'GET'), { status: 400, json: { error: 'invalid-request' } });
  assert.deepEqual(await send('?workspaceId=missing', 'GET'), { status: 404, json: { error: 'workspace-not-found' } });
  assert.deepEqual(await send('', 'PATCH'), { status: 405, json: { error: 'invalid-request' } });
  assert.deepEqual(await send('?workspaceId=w&name=one.sh', 'POST', script, 'text/plain'),
    { status: 415, json: { error: 'invalid-request' } });
  assert.deepEqual(await send('?workspaceId=w&name=one.sh', 'POST', Buffer.alloc(MAX_BYTES + 1), 'application/octet-stream'),
    { status: 413, json: { error: 'script-too-large' } });
  const result = await send('?workspaceId=w&name=one.sh', 'POST', script, 'application/octet-stream');
  assert.equal(result.status, 201);
  const reviewed = { workspaceId: 'w', ...change(result.json, 'one.sh') };
  const body = JSON.stringify(reviewed);
  assert.deepEqual(await send('', 'PUT', body, 'application/json', 'guest'), { status: 403, json: { error: 'access-denied' } });
  assert.equal(privateRows.size, 0);
  assert.deepEqual(await send('', 'DELETE', body, 'application/json'), { status: 400, json: { error: 'invalid-request' } });
  const bound = await send('', 'PUT', body, 'application/json');
  assert.equal(bound.status, 200);
  assert.equal(bound.json.scripts[0].status, 'enabled');
  const { event, ...remove } = { workspaceId: 'w', ...change(bound.json, 'one.sh') };
  const removed = await send('', 'DELETE', JSON.stringify(remove), 'application/json');
  assert.equal(removed.status, 200);
  assert.deepEqual(removed.json.scripts, []);
});
