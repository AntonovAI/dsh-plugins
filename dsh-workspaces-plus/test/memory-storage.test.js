import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { memoryHttp, MEMORY_API } from '../components/workspace-memory/api.js';
import { readFileSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, symlink, link, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import test from 'node:test';
import { createMemoryOperations, MemoryIssue } from '../components/workspace-memory/storage.js';
import { MAX_NOTE_BYTES, renderNote } from '../components/workspace-memory/format.js';
import { runMemoryOperation } from '../components/workspace-memory/worker.js';

const args = (name = 'project-alpha.md', text = 'Body\n') => ({ name, title: 'Коротко', description: 'One line', type: 'project', text });
const hasCode = (code) => (error) => error instanceof MemoryIssue && error.code === code;

async function setup(t, options) {
  const base = await realpath(await mkdtemp(join(tmpdir(), 'workspaces-plus-memory-')));
  const root = join(base, 'workspace');
  await mkdir(root);
  const records = new Map([['a', { path: root }]]);
  const operations = createMemoryOperations({ registry: records, ...options });
  t.after(async () => {
    await operations.close();
    const confirmed = await realpath(base);
    assert.equal(confirmed, base);
    assert.equal(dirname(confirmed), await realpath(tmpdir()));
    assert.match(relative(dirname(confirmed), confirmed), /^workspaces-plus-memory-[^/]+$/);
    await rm(confirmed, { recursive: true, force: true });
  });
  return { base, root, records, operations, indexPath: join(root, 'memory', 'MEMORY.md'), notes: join(root, 'memory'),
    run: (...values) => operations.run('a', ...values) };
}

test('initialization, CRUD, revision guards, and snapshots use the real isolated worker', async (t) => {
  const { root, run, indexPath, notes } = await setup(t);
  assert.deepEqual(await run('list'), { entries: [], indexExists: false, indexStale: true, indexManaged: false });
  assert.deepEqual(await run('snapshot'), { index: '' });
  assert.deepEqual(await readdir(root), []);
  assert.deepEqual(await run('initialize'), { index: '', indexExists: true, indexUpdated: true });
  const initialStat = await lstat(indexPath, { bigint: true });
  await run('initialize');
  assert.equal((await lstat(indexPath, { bigint: true })).ino, initialStat.ino);

  const first = await run('create', args('project-история.md'));
  assert.equal(first.indexUpdated, true);
  assert.equal(first.index, '- [Коротко](project-история.md) — One line\n');
  assert.equal(first.entry.relativePath, 'memory/project-история.md');
  assert.equal(first.entry.type, 'project');
  assert.ok(first.entry.revision);
  const { text, ...row } = await run('read', { name: first.entry.name });
  assert.equal(text, 'Body\n');
  assert.deepEqual(row, first.entry);
  assert.deepEqual(await run('list'), { entries: [row], indexExists: true, indexStale: false, indexManaged: true });
  assert.equal(await readFile(join(notes, first.entry.name), 'utf8'), renderNote(args()).toString('utf8'));
  await assert.rejects(run('create', args(row.name)), hasCode('memory-exists'));

  const manual = { ...args(row.name, 'new'), description: '<updated> *text*' };
  await writeFile(join(notes, row.name), renderNote(manual));
  await assert.rejects(run('delete', { name: row.name, revision: row.revision }), hasCode('memory-conflict'));
  const rebuilt = await run('rebuild');
  assert.ok(rebuilt.index.includes('&lt;updated&gt;'));
  const { revision } = await run('read', { name: row.name });
  assert.notEqual(revision, row.revision);
  assert.equal((await run('snapshot')).index, rebuilt.index);
  const deleted = await run('delete', { name: row.name, revision });
  assert.deepEqual(deleted, { deleted: true, committed: true, index: '', indexUpdated: true });
  await assert.rejects(run('read', { name: row.name }), hasCode('memory-not-found'));
  assert.deepEqual(await readdir(notes), ['MEMORY.md']);
  assert.deepEqual(await readdir(root), ['memory']);
});

async function addOldMemory(root) {
  const old = join(root, 'memories');
  const oldNote = join(old, 'old.md');
  const oldIndex = join(root, 'MEMORY.md');
  const oldBody = '# Old\n\nDescription\n\nBody';
  await mkdir(old);
  await writeFile(oldNote, oldBody);
  await writeFile(oldIndex, '# Old index\n');
  return { oldNote, oldIndex, oldBody };
}

test('legacy files do not affect current memory actions', async (t) => {
  const { root, run, indexPath } = await setup(t);
  const { oldNote, oldIndex, oldBody } = await addOldMemory(root);
  assert.deepEqual(await run('list'), { entries: [], indexExists: false, indexStale: true, indexManaged: false });
  assert.deepEqual(await run('snapshot'), { index: '' });
  const { entry } = await run('create', args('project-current.md'));
  assert.equal(entry.name, 'project-current.md');
  assert.deepEqual(await run('rebuild'), { index: '- [Коротко](project-current.md) — One line\n', indexExists: true, indexUpdated: true });
  assert.deepEqual((await run('list')).entries, [entry]);
  assert.match(await readFile(indexPath, 'utf8'), /project-current\.md/);
  assert.equal(await readFile(oldNote, 'utf8'), oldBody);
  assert.equal(await readFile(oldIndex, 'utf8'), '# Old index\n');
});

test('rebuild reads only current typed notes', async (t) => {
  const { root, run, notes } = await setup(t);
  await addOldMemory(root);
  await mkdir(notes);
  const current = args('project-existing.md', 'Current file');
  await writeFile(join(notes, current.name), renderNote(current));
  for (const action of ['initialize', 'rebuild']) {
    assert.deepEqual(await run(action), { index: '- [Коротко](project-existing.md) — One line\n', indexExists: true, indexUpdated: true });
    assert.deepEqual((await run('list')).entries.map(({ name }) => name), [current.name]);
    assert.equal((await run('read', { name: current.name })).text, 'Current file');
  }
});

test('preserves unmanaged target index and snapshots only safe on-disk links', async (t) => {
  const { run, indexPath, notes } = await setup(t);
  await mkdir(notes);
  for (const invalid of ['# unrelated prose', '- [attack](../outside.md) — prose\n',
    '- [Name](project-alpha.md) — <script>\n', '- [Title](project-alpha.md) — ' + 'x'.repeat(4096)]) {
    await writeFile(indexPath, invalid);
    for (const [action, fields] of [['initialize'], ['rebuild'], ['snapshot'], ['create', args()]]) {
      await assert.rejects(run(action, fields), hasCode('index-unmanaged'));
    }
    assert.deepEqual(await run('list'), { entries: [], indexExists: true, indexStale: true, indexManaged: false });
    assert.equal(await readFile(indexPath, 'utf8'), invalid);
  }
  const safe = '- [Заголовок](project-заметка.md) — описание\r\n';
  await writeFile(indexPath, safe);
  assert.equal((await run('snapshot')).index, '');
  assert.equal((await run('list')).indexStale, true);
  assert.equal((await run('rebuild')).index, '');
});

test('renders typed YAML frontmatter and orders only valid notes by type and title', async (t) => {
  const { run, indexPath, notes } = await setup(t);
  await run('initialize');
  const cases = [
    ['reference', 'a', 'Reference'], ['project', 'a', 'Alpha'], ['feedback', 'z', 'Beta'],
    ['user', 'a', 'User'], ['feedback', 'x', 'Alpha [cross]'],
  ];
  for (const [type, slug, title] of cases) {
    const name = `${type}-${slug}.md`;
    await run('create', { ...args(name), title, type });
  }
  assert.equal(await readFile(indexPath, 'utf8'), [
    '- [User](user-a.md) — One line', '- [Alpha \\[cross\\]](feedback-x.md) — One line',
    '- [Beta](feedback-z.md) — One line', '- [Alpha](project-a.md) — One line', '- [Reference](reference-a.md) — One line', '',
  ].join('\n'));
  await writeFile(join(notes, 'user-handmade.md'), `---\r\nname: 'May: #3'\r\ndescription: "Has : and #"\r\ntype: user\r\n---\r\nBody`);
  await writeFile(join(notes, 'user-wrong.md'), '---\nname: Wrong\ndescription: Test\ntype: project\n---\nShould not be read');
  await writeFile(join(notes, 'user-duplicate.md'), '---\nname: One\nname: Two\ndescription: Test\ntype: user\n---\nBody');
  await writeFile(join(notes, 'untyped.md'), '# Ignored');
  await assert.rejects(run('create', { ...args('user-c.md'), type: 'project' }), hasCode('invalid-request'));
  await assert.rejects(run('read', { name: 'user-wrong.md' }), hasCode('invalid-note'));
  await assert.rejects(run('read', { name: 'user-duplicate.md' }), hasCode('invalid-note'));
  const view = await run('list');
  assert.equal(view.indexStale, true);
  assert.equal(view.entries.length, 6);
  const note = await run('read', { name: 'user-handmade.md' });
  assert.equal(note.title, 'May: #3');
  assert.equal(note.text, 'Body');
  assert.doesNotMatch((await run('snapshot')).index, /May: #3/);
  const rebuilt = await run('rebuild');
  assert.match(rebuilt.index, /May: #3/);
  assert.equal((await run('snapshot')).index, rebuilt.index);
});

test('respects input limits and never follows external links', async (t) => {
  const { run, base, indexPath, notes } = await setup(t);
  for (const name of ['../leak.md', 'nested/leak.md', '.hidden.md', '/tmp/external.md', 'a\\b.md', 'a.md\n', 'a.MD']) {
    await assert.rejects(run('create', args(name)), hasCode('invalid-request'));
  }
  await assert.rejects(run('create', args('project-big.md', 'x'.repeat(MAX_NOTE_BYTES + 1))), hasCode('memory-too-large'));
  await assert.rejects(run('create', { ...args(), description: 'unsafe\nline' }), hasCode('invalid-request'));
  const outside = join(base, 'outside');
  await mkdir(outside);
  const secret = join(outside, 'secret.md');
  await writeFile(secret, 'Private');
  await symlink(outside, notes);
  await assert.rejects(run('initialize'), hasCode('unsupported-file'));
  await assert.rejects(run('read', { name: 'project-secret.md' }), hasCode('unsupported-file'));
  await rename(notes, join(base, 'displaced-notes'));
  await mkdir(notes);
  await symlink(secret, join(notes, 'project-symbolic.md'));
  await link(secret, join(notes, 'project-hard.md'));
  await symlink(secret, indexPath);
  await assert.rejects(run('read', { name: 'project-symbolic.md' }), hasCode('unsupported-file'));
  await assert.rejects(run('read', { name: 'project-hard.md' }), hasCode('unsupported-file'));
  await assert.rejects(run('initialize'), hasCode('unsupported-file'));
  assert.deepEqual((await run('list')).entries, []);
  assert.equal(await readFile(secret, 'utf8'), 'Private');
});

test('revalidates workspace admission after guards and before each queued worker', async (t) => {
  let release;
  let entered;
  const seen = new Promise((resolve) => { entered = resolve; });
  const gate = new Promise((resolve) => { release = resolve; });
  const calls = [];
  const { run, root } = await setup(t, {
    guardRoot(target) { assert.equal(target.workspaceId, 'a'); calls.push('guard'); },
    async worker({ action, root: scopedRoot }) {
      assert.equal(scopedRoot, root);
      calls.push(action);
      if (action === 'list') { entered(); await gate; }
      return { index: '' };
    },
  });
  const first = run('list', {}, { admit: () => { calls.push('first-admit'); } });
  await seen;
  const delayed = run('snapshot', {}, { admit() { throw new MemoryIssue('access-denied'); } });
  const handled = assert.rejects(delayed, hasCode('access-denied'));
  const controller = new AbortController();
  const cancelled = assert.rejects(run('snapshot', {}, { signal: controller.signal, admit() { calls.push('should not admit'); } }), hasCode('unavailable'));
  controller.abort();
  release();
  await Promise.all([first, handled, cancelled]);
  assert.deepEqual(calls, ['guard', 'first-admit', 'list', 'guard']);
});

test('worker rejects a root swapped after host validation', async (t) => {
  const { run, base, root } = await setup(t);
  const moved = join(base, 'moved');
  const outside = join(base, 'outside');
  await mkdir(outside);
  await assert.rejects(run('initialize', {}, { admit() {
    // Use synchronous operations so the swap happens exactly before spawn.
    renameSync(root, moved);
    symlinkSync(outside, root);
  } }), hasCode('directory-changed'));
  assert.deepEqual(await readdir(outside), []);
});

test('preserves the old index until the replacement rename', async (t) => {
  const { root, run, indexPath } = await setup(t);
  await run('create', args());
  const rootStat = await lstat(root, { bigint: true });
  const oldIndex = await readFile(indexPath, 'utf8');
  const previous = process.cwd();
  const targets = [];
  try {
    process.chdir(root);
    const updated = runMemoryOperation({ workspaceId: 'a', root, rootId: `${rootStat.dev}:${rootStat.ino}`,
      action: 'create', ...args('project-beta.md', 'New Body'), description: '<!-- workspaces-plus:memory:end -->' }, {
      rename(source, destination) {
        targets.push(destination);
        assert.match(source, /^\.wpm-.*\.tmp$/);
        assert.equal(readFileSync(destination, 'utf8'), oldIndex);
        renameSync(source, destination);
      },
    });
    assert.equal(updated.indexUpdated, true);
    assert.deepEqual(targets, ['MEMORY.md']);
    assert.doesNotMatch(updated.index, /<!--/);
  } finally { process.chdir(previous); }
  assert.equal((await run('list')).indexStale, false);
});

// This deliberately exercises the worker's progress seam between persisted
// note and index. Corrupting the index externally must not pretend the note
// failed or overwrite the racing writer.
test('reports a known note commit when the index becomes conflicted', async (t) => {
  const { root, run, indexPath, notes } = await setup(t);
  await run('initialize');
  const stat = await lstat(root, { bigint: true });
  const previous = process.cwd();
  try {
    process.chdir(root);
    const partial = runMemoryOperation({ workspaceId: 'a', root, rootId: `${stat.dev}:${stat.ino}`,
      action: 'create', ...args() }, { progress(value) {
      assert.equal(value.committed, true);
      writeFileSync(indexPath, '# concurrent edit');
    } });
    assert.equal(partial.entry.name, 'project-alpha.md');
    assert.equal(partial.indexUpdated, false);
    assert.equal(partial.indexError, 'index-conflict');
    assert.equal(partial.committed, true);
    assert.equal(readFileSync(indexPath, 'utf8'), '# concurrent edit');
  } finally { process.chdir(previous); }
  assert.deepEqual((await readdir(notes)).sort(), ['MEMORY.md', 'project-alpha.md']);
  assert.equal((await run('read', { name: 'project-alpha.md' })).text, 'Body\n');
});


test('removes update from the worker without changing the note or its index', async (t) => {
  const { run, notes, indexPath } = await setup(t);
  const created = await run('create', args());
  const name = created.entry.name;
  const prior = await readFile(join(notes, name));
  const index = await readFile(indexPath);
  await assert.rejects(run('update', { ...args(name, 'edited'), revision: created.entry.revision }), hasCode('invalid-request'));
  assert.deepEqual(await readFile(join(notes, name)), prior);
  assert.deepEqual(await readFile(indexPath), index);
});

test('rejects both obsolete editor HTTP operations before accessing memory storage', async () => {
  const calls = [];
  const handler = memoryHttp({ admit: () => ({ peer: { principal: { kind: 'owner' } } }), operations: {
    async run(...args) { calls.push(args); return {}; },
  } });
  const note = { workspaceId: 'a', action: 'update', ...args(), revision: 'a'.repeat(64) };
  for (const [method, url, body] of [['GET', `${MEMORY_API}?workspaceId=a&name=project-alpha.md`], ['POST', MEMORY_API, note]]) {
    const req = Object.assign(Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []), { method, url, headers: body ? { 'content-type': 'application/json' } : {} });
    const res = Object.assign(new EventEmitter(), { writeHead(status) { this.status = status; }, end(text) { this.body = JSON.parse(text); } });
    await handler(req, res);
    assert.deepEqual([res.status, res.body], [400, { error: 'invalid-request' }]);
  }
  assert.deepEqual(calls, []);
});


test('set-enabled preserves note body and changes index membership and revision', async t => {
  const { run, indexPath, notes } = await setup(t);
  await run('initialize');
  const name = 'project-paused.md';
  const body = 'Пример\r\n\r\nBody\r\n';
  const path = join(notes, name);
  await writeFile(path, `---\r\nname: Pause\r\ndescription: Paused fixture\r\ntype: project\r\n---\r\n${body}`);
  await run('create', args());
  const first = await run('read', { name });
  assert.equal(first.enabled, true);
  const next = await run('set-enabled', { name, enabled: false, revision: first.revision });
  assert.equal(next.entry.enabled, false);
  assert.notEqual(next.entry.revision, first.revision);
  assert.equal(next.indexUpdated, true);
  assert.equal(await readFile(path, 'utf8'), `---\r\nname: Pause\r\ndescription: Paused fixture\r\ntype: project\r\nenabled: false\r\n---\r\n${body}`);
  assert.equal((await run('list')).entries.find(row => row.name === name).enabled, false);
  await assert.rejects(run('set-enabled', { name, enabled: true, revision: first.revision }), hasCode('memory-conflict'));
  const other = await run('create', args('project-other.md'));
  await run('delete', { name: other.entry.name, revision: other.entry.revision });
  for (const action of ['initialize', 'rebuild']) {
    await run(action);
    assert.doesNotMatch(await readFile(indexPath, 'utf8'), /project-paused/);
  }
  await writeFile(indexPath, '# concurrent manual index\n');
  await assert.rejects(run('set-enabled', { name, enabled: true, revision: next.entry.revision }), hasCode('index-unmanaged'));
  assert.equal((await run('read', { name })).enabled, false);
  await writeFile(indexPath, '');
  const same = await run('set-enabled', { name, enabled: false, revision: next.entry.revision });
  assert.equal(same.entry.revision, next.entry.revision);
  assert.match(await readFile(indexPath, 'utf8'), /project-alpha/);
  const restored = await run('set-enabled', { name, enabled: true, revision: same.entry.revision });
  assert.equal(restored.entry.enabled, true);
  assert.equal((await readFile(indexPath, 'utf8')).match(/project-paused\.md/g).length, 1);
  assert.equal((await run('read', { name })).text, body);
});

test('only owners can set a typed enabled flag and a partial commit stays visible', async t => {
  const { root, run, indexPath, notes } = await setup(t);
  const { entry } = await run('create', args());
  const change = { workspaceId: 'a', action: 'set-enabled', name: entry.name, enabled: false, revision: entry.revision };
  const stat = await lstat(root, { bigint: true });
  let owner = false;
  const handler = memoryHttp({ admit: () => ({ peer: { principal: { kind: owner ? 'owner' : 'guest' } } }), operations: {
    async run(id, action, fields) {
      if (action !== 'set-enabled') return run(action, fields);
      const previous = process.cwd();
      try {
        process.chdir(root);
        const result = runMemoryOperation({ workspaceId: id, root, rootId: `${stat.dev}:${stat.ino}`, action, ...fields }, {
          progress() { writeFileSync(indexPath, '# external change'); },
        });
        if (result.error) throw new MemoryIssue(result.error);
        return result;
      } finally { process.chdir(previous); }
    },
  } });
  async function send(body) {
    const req = Object.assign(Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []), { method: body ? 'POST' : 'GET',
      url: body ? MEMORY_API : `${MEMORY_API}?workspaceId=a`, headers: { 'content-type': 'application/json' } });
    const res = Object.assign(new EventEmitter(), { writeHead(status) { this.status = status; }, end(text) { this.body = JSON.parse(text); } });
    await handler(req, res);
    return res;
  }
  assert.equal((await send(change)).status, 403);
  owner = true;
  for (const variation of [{ enabled: 'false' }, { text: 'No' }, { revision: 'invalid' }, { name: '../out.md' }]) {
    assert.equal((await send({ ...change, ...variation })).status, 400);
  }
  const partial = await send(change);
  assert.deepEqual([partial.status, partial.body], [409, { error: 'index-conflict', partial: true }]);
  assert.equal(await readFile(indexPath, 'utf8'), '# external change');
  const listed = (await send()).body;
  assert.equal(listed.entries[0].enabled, false);
  assert.equal(listed.indexManaged, false);
  assert.equal(listed.indexStale, true);
  assert.ok(!Object.hasOwn(listed.entries[0], 'text'));
  assert.match(await readFile(join(notes, entry.name), 'utf8'), /enabled: false/);
});

test('note enabled metadata is an optional strict boolean', async t => {
  const { run, notes } = await setup(t);
  await run('initialize');
  const name = 'project-manual.md';
  for (const [field, expected] of [['enabled: true', true], ['enabled: false', false], ["enabled: 'false'", null], ['enabled: true\nenabled: false', null]]) {
    await writeFile(join(notes, name), `---\nname: Example\ndescription: Fixture\ntype: project\n${field}\n---\nBody`);
    if (expected === null) await assert.rejects(run('read', { name }), hasCode('invalid-note'));
    else assert.equal((await run('read', { name })).enabled, expected);
  }
});


test('snapshot does not replay paused, missing, or invalid targets from a managed index', async t => {
  const { run, indexPath, notes } = await setup(t);
  await run('initialize');
  const shown = await run('create', args('project-active.md'));
  const paused = await run('create', args('project-paused.md'));
  const stale = `${paused.index}- [Missing](project-missing.md) — Old\n- [Invalid](project-invalid.md) — Old\n`;
  await run('set-enabled', { name: paused.entry.name, enabled: false, revision: paused.entry.revision });
  await writeFile(join(notes, 'project-invalid.md'), '# unrelated');
  await writeFile(indexPath, stale);
  assert.equal((await run('snapshot')).index, shown.index);
  assert.equal(await readFile(indexPath, 'utf8'), stale);
});


test('toggling preserves unrelated YAML spacing, comments and flow style', async t => {
  const { run, notes } = await setup(t);
  await run('initialize');
  const name = 'project-format.md';
  for (const [before, after] of [
    ['name :   "Demo"   # keep\r\ndescription:  Desc\r\ntype: project', 'name :   "Demo"   # keep\r\ndescription:  Desc\r\ntype: project\r\nenabled: false'],
    ['{name: Demo, description:  Desc, type: project, } # keep', '{name: Demo, description:  Desc, type: project, enabled: false, } # keep'],
  ]) {
    const eol = before.includes('\r') ? '\r\n' : '\n';
    const file = header => `---${eol}${header}${eol}---${eol}Body${eol}`;
    await writeFile(join(notes, name), file(before));
    const row = await run('read', { name });
    const off = await run('set-enabled', { name, enabled: false, revision: row.revision });
    assert.equal(await readFile(join(notes, name), 'utf8'), file(after));
    await run('set-enabled', { name, enabled: true, revision: off.entry.revision });
    assert.equal(await readFile(join(notes, name), 'utf8'), file(after.replace('enabled: false', 'enabled: true')));
  }
});

test('set-enabled preserves an outside save arriving at note or index publication', async t => {
  const { root, run, indexPath, notes } = await setup(t);
  const { entry } = await run('create', args());
  const stat = await lstat(root, { bigint: true });
  const cwd = process.cwd();
  const edit = (name, revision, content) => {
    process.chdir(root);
    let raced = false;
    const result = runMemoryOperation({ workspaceId: 'a', root, rootId: `${stat.dev}:${stat.ino}`, action: 'set-enabled', name: entry.name, enabled: false, revision }, {
      rename(source, destination) {
        if (!raced && (source === name || destination === name)) {
          raced = true;
          writeFileSync('.external-note', content);
          renameSync('.external-note', name);
        }
        renameSync(source, destination);
      },
    });
    assert.equal(raced, true, JSON.stringify(result));
    assert.equal(readFileSync(name, 'utf8'), content);
    return result;
  };
  try {
    process.chdir(root);
    const body = '---\nname: Changed\ndescription: Changed externally\ntype: project\n---\nNew body\n';
    assert.equal(edit(entry.name, entry.revision, body).error, 'memory-conflict');
    process.chdir(root);
    const current = runMemoryOperation({ workspaceId: 'a', root, rootId: `${stat.dev}:${stat.ino}`, action: 'read', name: entry.name });
    assert.match(current.revision, /^[a-f0-9]{64}$/);
    const result = edit('MEMORY.md', current.revision, '# Externally edited index\n');
    assert.equal(result.entry.enabled, false);
    assert.equal(result.indexError, 'index-conflict');
  } finally { process.chdir(cwd); }
  assert.equal(await readFile(indexPath, 'utf8'), '# Externally edited index\n');
  assert.equal((await run('read', { name: entry.name })).text, 'New body\n');
  assert.deepEqual((await readdir(notes)).sort(), ['MEMORY.md', entry.name]);
});
