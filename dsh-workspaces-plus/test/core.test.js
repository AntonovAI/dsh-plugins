import assert from 'node:assert/strict';
import { lstat, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import { createWorkspaceOperations, WorkspaceIssue } from '../workspaces.js';

async function fixture(t) {
  const parent = await realpath(tmpdir());
  const prefix = 'dsh-workspaces-plus-core-';
  const root = await mkdtemp(join(parent, prefix));
  const defaultDirectory = join(root, 'workspaces');
  const records = new Map();
  let value = { directory: defaultDirectory, revision: 0 };
  let failNext = false;
  const registry = {
    get: (id) => records.get(id),
    resolveByPath: (path) => [...records.values()].find((workspace) => workspace.path === path),
    async create(path, title) {
      if (failNext) {
        failNext = false;
        throw new Error('test registration failure');
      }
      const existing = registry.resolveByPath(path);
      if (existing) return existing;
      const id = `workspace-${records.size + 1}`;
      const created = { id, path, title };
      records.set(id, created);
      return created;
    },
  };
  const settings = { get: () => value, async set(next) { value = next; } };
  const operations = createWorkspaceOperations({ registry, settings, defaultDirectory });
  t.after(async () => {
    await operations.drain();
    assert.equal(dirname(root), parent);
    assert.ok(basename(root).startsWith(prefix));
    assert.equal(await realpath(root), root);
    await rm(root, { recursive: true });
  });
  return { root, defaultDirectory, registry, operations, failNextRegistration: () => { failNext = true; } };
}

test('creates the common directory lazily and registers named and nested workspaces', async (t) => {
  const { defaultDirectory, registry, operations } = await fixture(t);
  await assert.rejects(lstat(defaultDirectory), { code: 'ENOENT' });
  const top = await operations.create({ title: '  My Project  ' });
  assert.deepEqual(top, { workspaceId: 'workspace-1', title: 'My Project', path: join(defaultDirectory, 'my-project') });
  assert.ok((await lstat(top.path)).isDirectory());
  assert.deepEqual(registry.get(top.workspaceId), { id: top.workspaceId, title: top.title, path: top.path });

  const duplicate = await operations.create({ title: 'MY PROJECT' });
  assert.deepEqual(duplicate, top, 'reuse the registration without changing its title');
  const child = await operations.create({ title: 'Second Area', parentWorkspaceId: top.workspaceId });
  assert.deepEqual(child, { workspaceId: 'workspace-2', title: 'Second Area', path: join(top.path, 'second-area') });
  assert.ok((await lstat(child.path)).isDirectory());
  await assert.rejects(operations.create({ title: 'Unregistered parent', parentWorkspaceId: 'missing' }), { code: 'parent-not-found' });
});

test('denying the selected root prevents lazy filesystem writes', async (t) => {
  const { defaultDirectory, operations } = await fixture(t);
  await assert.rejects(operations.create({ title: 'Denied' }, { permit(path) {
    assert.equal(path, defaultDirectory);
    throw new WorkspaceIssue('access-denied');
  } }), { code: 'access-denied' });
  await assert.rejects(lstat(defaultDirectory), { code: 'ENOENT' });
});

test('a registration failure leaves the directory intact for an idempotent retry', async (t) => {
  const { defaultDirectory, registry, operations, failNextRegistration } = await fixture(t);
  failNextRegistration();
  const expectedPath = join(defaultDirectory, 'retry-project');
  let ticket;
  await assert.rejects(operations.create({ title: 'Retry Project' }), (error) => {
    assert.equal(error.code, 'registration-failed');
    assert.equal(error.details.path, expectedPath);
    assert.equal(typeof error.details.ticket, 'string');
    assert.notEqual(error.details.ticket, '');
    ticket = error.details.ticket;
    return true;
  });
  assert.ok((await lstat(expectedPath)).isDirectory());
  assert.equal(registry.resolveByPath(expectedPath), undefined);
  const existingFile = join(expectedPath, 'keep.txt');
  await writeFile(existingFile, 'keep on recovery');
  const permit = (path) => assert.equal(path, defaultDirectory);
  const recovered = await operations.recover({ ticket }, { permit });
  assert.deepEqual(recovered, { workspaceId: 'workspace-1', title: 'Retry Project', path: expectedPath });
  assert.equal(await readFile(existingFile, 'utf8'), 'keep on recovery');
  assert.deepEqual(await operations.recover({ ticket }, { permit }), recovered);
});

test('pre-existing folders require explicit human recovery and occupied files are not changed', async (t) => {
  const { defaultDirectory, registry, operations } = await fixture(t);
  const path = join(defaultDirectory, 'existing');
  await mkdir(defaultDirectory);
  await mkdir(path);
  const marker = join(path, 'keep.txt');
  await writeFile(marker, 'pre-existing contents');
  let ticket;
  await assert.rejects(operations.create({ title: 'Existing' }), (error) => {
    assert.equal(error.code, 'directory-exists');
    assert.equal(error.details.path, path);
    assert.equal(typeof error.details.ticket, 'string');
    ticket = error.details.ticket;
    return true;
  });
  await assert.rejects(operations.recover({ ticket }, { permit: () => {} }), { code: 'access-denied' });
  assert.equal(registry.resolveByPath(path), undefined);
  assert.deepEqual(await operations.recover({ ticket }), { workspaceId: 'workspace-1', title: 'Existing', path });
  assert.equal(await readFile(marker, 'utf8'), 'pre-existing contents');

  const occupied = join(defaultDirectory, 'occupied');
  await writeFile(occupied, 'leave unchanged');
  await assert.rejects(operations.create({ title: 'Occupied' }), { code: 'path-occupied' });
  assert.equal(await readFile(occupied, 'utf8'), 'leave unchanged');
});

test('settings use canonical paths and one update wins per revision', async (t) => {
  const { root, defaultDirectory, operations } = await fixture(t);
  assert.deepEqual(operations.getSettings(), { directory: defaultDirectory, revision: 0 });
  const directory = join(root, 'chosen');
  const alias = join(root, 'alias');
  const competitor = join(root, 'competitor');
  await mkdir(directory);
  await mkdir(competitor);
  await symlink(directory, alias);
  const [first, second] = await Promise.allSettled([
    operations.saveSettings({ directory: alias, revision: 0 }),
    operations.saveSettings({ directory: competitor, revision: 0 }),
  ]);
  assert.equal(first.status, 'fulfilled');
  assert.deepEqual(first.value, { directory, revision: 1 });
  assert.equal(second.status, 'rejected');
  assert.equal(second.reason.code, 'settings-conflict');
  await assert.rejects(operations.saveSettings({ directory: join(root, 'missing'), revision: 1 }), { code: 'directory-unavailable' });
  assert.deepEqual(operations.getSettings(), first.value);
  assert.equal((await operations.create({ title: 'New home' })).path, join(directory, 'new-home'));
  await assert.rejects(lstat(defaultDirectory), { code: 'ENOENT' });
});
