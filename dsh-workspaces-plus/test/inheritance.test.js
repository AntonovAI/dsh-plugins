import assert from 'node:assert/strict';
import { mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { createSkillInheritance } from '../components/workspace-instructions/skills-inheritance.js';

const skill = (name, description, flags = {}) => ({
  id: `dir/${name}`, name, description, disableModelInvocation: false, userInvocable: true,
  revision: 'ab'.repeat(32), ...flags,
});
const q = (name, items) => items.find((item) => item.name === name);
const candidates = (result) => Array.isArray(result) ? result : result.candidates;

async function fixture(t, { cacheMs = 120_000 } = {}) {
  const parent = await realpath(tmpdir());
  const prefix = join(parent, 'dsh-inheritance-test-');
  const dir = await mkdtemp(prefix);
  t.after(async () => {
    assert.ok(dir.startsWith(prefix) && dirname(dir) === parent && resolve(dir) === dir);
    await rm(dir, { recursive: true, force: true });
  });
  const workspaces = [
    { id: 'leaf', title: 'Leaf', path: join(dir, 'root', 'parent', 'container', 'leaf') },
    { id: 'root', title: 'Root', path: join(dir, 'root') },
    { id: 'sibling', title: 'Sibling', path: join(dir, 'root-other') },
    { id: 'parent', title: 'Parent', path: join(dir, 'root', 'parent') },
  ];
  const paths = Object.fromEntries(workspaces.map((row) => [row.id, row.path]));
  const nested = join(paths.leaf, 'unregistered');
  await Promise.all([...Object.values(paths), nested].map((path) => mkdir(path, { recursive: true })));
  const registry = {
    get(id) { return workspaces.find((row) => row.id === id); },
    list() { return [...workspaces]; },
    async resolveByPath(path) {
      const canonical = await realpath(path);
      return workspaces.find((row) => row.path === canonical);
    },
  };
  const rows = new Map();
  const failures = new Map();
  const reads = [];
  const control = new AbortController();
  let invalidations = 0;
  const inheritance = createSkillInheritance({ registry, read: async (id, operation, args, signal) => {
    signal?.throwIfAborted();
    reads.push({ id, operation });
    const failure = failures.get(id);
    if (failure instanceof Error) throw failure;
    if (operation === 'discover') return { skills: rows.get(id) ?? [], complete: failure !== 'incomplete' };
    assert.equal(operation, 'load');
    const row = rows.get(id)?.find((item) => item.id === args.id && !item.error);
    if (!row) return {};
    const base = join(paths[id], '.agents', 'skills', row.id.slice(4));
    return { skill: row, content: `Body: ${row.description}`, path: join(base, 'SKILL.md'), resourceBase: { kind: 'directory', path: base } };
  }, cacheMs });
  t.after(() => control.abort());
  const provider = inheritance.provider({ signal: control.signal, invalidate() { invalidations++; } });
  const lookup = (id = 'leaf') => ({ cwd: paths[id] });
  return { dir, paths, nested, workspaces, rows, reads, failures, inheritance, provider, lookup,
    invalidations: () => invalidations, dispose: () => control.abort() };
}

test('returns only nearest valid ancestor sources, with local masking and independent flags', async (t) => {
  const f = await fixture(t);
  const upstream = skill('review', 'Parent version', {
    disableModelInvocation: true, userInvocable: false, metadata: { author: 'Source author', version: '2' },
  });
  const farOnly = skill('far-only', 'Root version');
  const direct = skill('local-first', 'Leaf version', { disableModelInvocation: true });
  f.rows.set('root', [farOnly, skill('review', 'Far duplicate'), skill('local-first', 'Far shadowed'),
    skill('ambiguous', 'Far version must never mask a nearer conflict')]);
  f.rows.set('parent', [upstream, { name: 'rejected', id: 'dir/rejected', error: 'invalid-skill' },
    { name: 'ambiguous', id: 'dir/ambiguous', error: 'skill-conflict' },
    { name: 'ambiguous', id: 'file/ambiguous.md', error: 'skill-conflict' }]);
  f.rows.set('leaf', [direct]);
  f.rows.set('sibling', [skill('not-inherited', 'Not an ancestor')]);

  const inherited = await f.inheritance.inherited('leaf', [direct]);
  assert.ok(!inherited.inheritanceIncomplete);
  assert.equal(inherited.inheritedSkills.length, 2);
  assert.deepEqual(q('review', inherited.inheritedSkills), { ...upstream, sourceWorkspaceId: 'parent', sourceTitle: 'Parent' });
  assert.deepEqual(q('far-only', inherited.inheritedSkills), { ...farOnly, sourceWorkspaceId: 'root', sourceTitle: 'Root' });
  assert.deepEqual((await f.inheritance.inherited('sibling', [])).inheritedSkills, []);

  const visible = candidates(await f.provider.list(f.lookup()));
  assert.equal(f.provider.name, 'workspaces-plus-inheritance');
  assert.deepEqual(visible.map(({ name }) => name).sort(), ['far-only', 'local-first', 'review']);
  const inheritedReview = q('review', visible);
  assert.deepEqual(inheritedReview.invocation, { modelInvocable: false, userInvocable: false });
  assert.deepEqual(q('local-first', visible).invocation, { modelInvocable: false, userInvocable: true });
  const loaded = await f.provider.get(inheritedReview, f.lookup());
  assert.equal(loaded.content, 'Body: Parent version');
  assert.equal(loaded.path, join(f.paths.parent, '.agents', 'skills', 'review', 'SKILL.md'));
  assert.deepEqual(loaded.resourceBase, { kind: 'directory', path: dirname(loaded.path) });
});

test('matches canonical registered cwd, never a containing or string-prefix path', async (t) => {
  const f = await fixture(t);
  f.rows.set('root', [skill('root-only', 'Root version')]);
  const alias = join(f.dir, 'alias');
  await symlink(f.paths.leaf, alias);
  const exact = candidates(await f.provider.list(f.lookup()));
  assert.deepEqual(exact.map(({ name }) => name), ['root-only']);
  // Resolve the alias to the registered workspace and use its physical parents.
  assert.deepEqual(candidates(await f.provider.list({ cwd: alias })).map(({ name }) => name), ['root-only']);
  for (const cwd of [undefined, f.nested, f.paths.sibling, join(f.paths.leaf, 'missing')]) {
    assert.deepEqual(candidates(await f.provider.list({ cwd })), [], `unexpected inheritance for ${cwd}`);
  }
  assert.equal(await f.provider.get(exact[0], { cwd: f.paths.sibling }), undefined);
});

test('invalidates cached winners and never loads a retired locator from the old source', async (t) => {
  const f = await fixture(t);
  const root = skill('review', 'Root version');
  const parent = skill('review', 'Parent version');
  f.rows.set('root', [root]);
  f.rows.set('parent', [parent]);
  const previous = q('review', candidates(await f.provider.list(f.lookup())));
  assert.equal(previous.description, parent.description);
  assert.equal(f.reads.some(({ operation }) => operation === 'load'), false);
  const before = f.invalidations();
  f.rows.set('parent', []);
  f.inheritance.invalidate();
  assert.ok(f.invalidations() > before);
  const current = q('review', candidates(await f.provider.list(f.lookup())));
  assert.equal(current.description, root.description);
  assert.equal(await f.provider.get(previous, f.lookup()), undefined);
  assert.equal((await f.provider.get(current, f.lookup())).content, 'Body: Root version');
});

test('arms one cache expiry for multiple reads, stays idle, and does not notify after disposal', async (t) => {
  const f = await fixture(t, { cacheMs: 100 });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  f.rows.set('root', [skill('root-only', 'Root version')]);
  await f.provider.list(f.lookup());
  t.mock.timers.tick(50);
  await f.provider.list(f.lookup('parent'));
  t.mock.timers.tick(49);
  assert.equal(f.invalidations(), 0);
  t.mock.timers.tick(1);
  assert.equal(f.invalidations(), 1);
  t.mock.timers.tick(400);
  assert.equal(f.invalidations(), 1);

  await f.provider.list(f.lookup());
  t.mock.timers.tick(100);
  assert.equal(f.invalidations(), 2);
  await f.provider.list(f.lookup());
  f.dispose();
  t.mock.timers.tick(100);
  assert.equal(f.invalidations(), 2);
});

test('keeps confirmed entries, never falls through an incomplete nearer ancestor, and recovers', async (t) => {
  const f = await fixture(t);
  const root = skill('root-only', 'Root version');
  const parent = skill('parent-only', 'Confirmed parent version');
  f.rows.set('root', [root]);
  f.rows.set('parent', [parent]);
  f.failures.set('parent', 'incomplete');
  const ui = await f.inheritance.inherited('leaf', []);
  assert.equal(ui.inheritanceIncomplete, true);
  assert.deepEqual(ui.inheritedSkills, [{ ...parent, sourceWorkspaceId: 'parent', sourceTitle: 'Parent' }]);
  const partial = await f.provider.list(f.lookup());
  assert.equal(partial.complete, false);
  assert.deepEqual(candidates(partial).map(({ name }) => name), ['parent-only']);
  f.failures.set('parent', new Error('test ancestor unavailable'));
  assert.deepEqual(await f.inheritance.inherited('leaf', []), { inheritanceIncomplete: true, inheritedSkills: [] });
  f.failures.delete('parent');
  const recovered = await f.provider.list(f.lookup());
  assert.ok(Array.isArray(recovered) || recovered.complete);
  assert.deepEqual(candidates(recovered).map(({ name }) => name).sort(), ['parent-only', 'root-only']);
});
