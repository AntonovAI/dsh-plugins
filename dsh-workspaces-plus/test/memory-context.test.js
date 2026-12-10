import assert from 'node:assert/strict';
import test from 'node:test';
import { createMemoryRuntime, memoryTool } from '../components/workspace-memory/runtime.js';
import { MemoryIssue } from '../components/workspace-memory/format.js';
import { DEFAULT_MEMORY_INSTRUCTION } from '../components/workspace-memory/defaults.js';

const workspace = { id: 'memory-a', path: '/first', sessionIds: ['session-a'] };
const agent = { session: { id: 'session-a', header: { cwd: '/first' } } };

function fixture() {
  const pref = { memoryEnabled: true, memoryInstruction: null };
  let index = '';
  let fail = false;
  let reads = 0;
  let version = 0;
  const runtime = createMemoryRuntime({ registry: { list: () => [workspace] }, preferences: { read: () => pref },
    operations: { async run(id, action, _args, { admit }) {
      assert.equal(id, workspace.id);
      assert.equal(action, 'snapshot');
      admit();
      reads++;
      if (fail) throw new Error('inaccessible');
      return { index };
    } }, versionOf: () => version });
  const enter = (turn, step = 1) => runtime.prepare({ agent, turn, step, messages: step === 1 ? [{}] : [],
    signal: new AbortController().signal }, () => runtime.render({ agent }));
  return { runtime, pref, enter, reads: () => reads, edit(text) { index = text; version++; }, fail() { fail = true; version++; } };
}

test('loads at most 100 index lines into context and keeps the remaining lines on demand', async () => {
  const f = fixture();
  f.edit(Array.from({ length: 101 }, (_, ix) => `- [Sample ${ix}](project-sample-${ix}.md) — Fixture`).join('\r\n') + '\r\n');
  const first = await f.enter(1);
  assert.ok(first.startsWith(`Workspace memory instructions:\n${DEFAULT_MEMORY_INSTRUCTION}\n\n`));
  assert.equal(first.match(/^- \[Sample /gm).length, 100);
  assert.match(first, /Sample 99/);
  assert.doesNotMatch(first, /Sample 100/);
  assert.match(first, /Use `workspaces_plus_memory` with `action: list` for the remaining entries/);
  assert.equal(await f.enter(1, 2), first);
  assert.equal(f.reads(), 1);
  f.edit('- [Updated](feedback-update.md) — New description\n');
  assert.match(await f.enter(1, 3), /New description/);
  assert.equal(f.reads(), 2);
});

test('an unreadable or disabled index cannot replay stale preview data', async () => {
  const f = fixture();
  f.pref.memoryInstruction = 'Custom working guidance';
  f.edit('- [Old](user-pref.md) — Old description\n');
  assert.match(await f.enter(1), /Old description/);
  f.fail();
  assert.equal(await f.enter(2), 'Workspace memory instructions:\nCustom working guidance');
  f.pref.memoryEnabled = false;
  assert.equal(await f.enter(3), '');
  assert.equal(f.runtime.when({ agent }), false);
  assert.equal(f.reads(), 2);
});


test('an in-flight mutation fences existing and pending memory previews within one turn', async () => {
  const prior = '- [Paused](project-paused.md) — Old context\n';
  let version = 0;
  let mutating = false;
  let delayed;
  let second;
  const runtime = createMemoryRuntime({ registry: { list: () => [workspace] }, preferences: { read: () => ({ memoryEnabled: true }) },
    isMutating: () => mutating, versionOf: () => version,
    operations: { run: () => delayed ? (second = Promise.withResolvers()).promise : Promise.resolve({ index: version < 2 ? prior : '' }) } });
  const enter = (step) => runtime.prepare({ agent, turn: 1, step, messages: [{}], signal: new AbortController().signal }, () => runtime.render({ agent }));
  assert.match(await enter(1), /Paused/);
  mutating = true;
  assert.doesNotMatch(runtime.render({ agent }), /Paused/);
  mutating = false;
  version++;
  delayed = true;
  const pending = enter(2);
  mutating = true;
  version++;
  second.resolve({ index: prior });
  assert.doesNotMatch(await pending, /Paused/);
  mutating = false;
  version++;
  delayed = false;
  assert.doesNotMatch(await enter(3), /Paused/);
});

test('memory tool exposes only enabled notes and does not request approval to delete hidden ones', async () => {
  const paused = { name: 'project-paused.md', enabled: false };
  const entries = Array.from({ length: 25 }, (_, index) => ({ name: `project-active-${index}.md`, enabled: true }));
  let approval = false;
  const tool = memoryTool({ registry: { list: () => [workspace] }, preferences: { read: () => ({ memoryEnabled: true }) },
    sandboxPolicy: { resolve: () => ({ workspaceRoot: workspace.path, mode: 'workspace-write' }) },
    getApproval: () => ({ request() { approval = true; return 'denied'; } }),
    operations: { async run(_id, action, args) {
      if (action === 'list') return { entries: args.enabledOnly ? entries : [paused, ...entries] };
      if (action === 'read' && args.enabledOnly) return Promise.reject(new MemoryIssue('memory-not-found'));
      return { ...paused, text: 'Not for the agent' };
    } } });
  const run = (args) => tool.execute(args, { agent, signal: new AbortController().signal });
  const first = await run({ action: 'list' });
  assert.deepEqual(first.entries, entries.slice(0, 24));
  assert.equal(first.nextOffset, 24);
  assert.deepEqual((await run({ action: 'list', offset: 24 })).entries, [entries[24]]);
  assert.deepEqual(await run({ action: 'read', name: paused.name }), { error: 'memory-not-found' });
  assert.deepEqual(await run({ action: 'delete', name: paused.name, revision: 'a'.repeat(64) }), { error: 'memory-not-found' });
  assert.equal(approval, false);
  assert.deepEqual(await run({ action: 'set-enabled', name: paused.name, enabled: true }), { error: 'invalid-request' });
});
