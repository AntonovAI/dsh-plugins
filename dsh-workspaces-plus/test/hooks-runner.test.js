import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import test from 'node:test';
import { createHookRunner } from '../components/workspace-hooks/runner.js';
import { registerHookEvents } from '../components/workspace-hooks/index.js';
import { OBSERVED_EVENTS } from '../components/workspace-hooks/format.js';

const path = '/fixture/project';
const A = () => ({ name: 'a.sh', event: 'turn-completed', bytes: Buffer.from('echo old\n') });
const B = () => ({ name: 'b.sh', event: 'turn-completed', bytes: Buffer.from('echo approved\n') });
const pending = () => Promise.withResolvers();
function fixture(options = {}) {
  const { setup, ...runnerOptions } = options;
  const session = { id: 's1', header: { cwd: path } };
  const workspace = { id: 'w1', path, sessionIds: [session.id] };
  const workspaces = [workspace];
  const live = new Map([[session.id, { session }]]);
  const registry = { list: () => workspaces, get: (id) => workspaces.find((item) => item.id === id), archivedSessionIds: [] };
  const state = { scripts: [B(), A()], mode: 'danger-full-access', requests: [], launches: [], policies: [], warnings: [], cleaned: 0 };
  const sessions = new Map([[session.id, session]]);
  const dependencies = { registry, agents: { get: (id) => live.get(id) }, sessions, storage: {
    hasGrant: (id, event) => id === workspace.id && state.scripts.some((entry) => entry.event === event),
    async runnable(id, name, event) {
      state.requests.push([id, name, event]);
      return id === workspace.id ? state.scripts.filter((entry) => (name === undefined || entry.name === name) && entry.event === event) : [];
    },
  }, sandboxPolicy: { resolve: ({ session: caller }) => ({ mode: state.mode, workspaceRoot: caller.header.cwd, additionalWritableRoots: ['/not-granted'] }) },
  sandbox: { async confine(argv, policy) {
    state.policies.push(policy);
    return { argv: ['fixture-sandbox', ...argv], enforcement: 'full' };
  } }, subprocess: { spawn(spec) {
    state.launches.push(spec);
    return { done: Promise.resolve({ exitCode: 0 }), terminate() {}, async waitForExit() { state.cleaned++; return true; } };
  } }, warn: (line) => state.warnings.push(line), ...runnerOptions };
  setup?.({ state, dependencies });
  const runner = createHookRunner(dependencies);
  const step = (s = session, turn = 1) => runner.onEvent(s, { type: 'step/start', data: { turn, step: 1 } });
  const end = (reason = 'completed', s = session, turn = 1) => runner.onEvent(s, { type: 'turn/end', data: { turn, reason: { kind: reason } } });
  return { runner, state, registry, session, workspace, workspaces, live, step, end };
}

test('observes one fresh successful entered turn, executes verified bytes by filename order, and caps file authority', async () => {
  const f = fixture({ setup({ state, dependencies }) {
    const confine = dependencies.sandbox.confine;
    dependencies.sandbox.confine = async (...args) => {
      const entry = state.scripts.find(({ name }) => name === 'a.sh');
      entry.bytes = Buffer.from('echo newly verified\n');
      return confine(...args);
    };
  } });
  f.end(); // opening old history or a wake without a step
  f.step(); f.end(); f.end();
  await tick();
  assert.deepEqual(f.state.launches.map(({ stdio }) => stdio.stdin.data), ['echo newly verified\n', 'echo approved\n']);
  assert.deepEqual(f.state.launches.map(({ cwd }) => cwd), [path, path]);
  assert.deepEqual(f.state.launches[0].argv, ['fixture-sandbox', '/bin/bash', '--noprofile', '--norc', '-p', '-s']);
  assert.ok(f.state.policies.every((p) => p.mode === 'workspace-write' && p.sessionId === 's1' && !Object.hasOwn(p, 'additionalWritableRoots')));
  assert.equal(f.state.cleaned, 2);
  await f.runner.close();
});

test('never runs on interruption, wrong turn, subagent, unregistered or archived sessions', async () => {
  const f = fixture();
  for (const reason of ['interrupted', 'forked', 'aborted', 'blocked', 'max-tokens']) {
    f.step(); f.end(reason); f.end();
  }
  f.step(f.session, 2); f.end('completed', f.session, 1);
  const others = [
    { id: 'sub', header: { cwd: path, origin: 'subagent' } },
    { id: 'neighbour', header: { cwd: `${path}/child` } },
    { id: 'unattached', header: { cwd: path } },
    { id: 'archived', header: { cwd: path } },
  ];
  f.workspace.sessionIds.push('sub', 'archived');
  f.registry.archivedSessionIds.push('archived');
  for (const session of others) {
    f.live.set(session.id, { session }); f.step(session); f.end('completed', session);
  }
  f.live.delete(f.session.id); f.step(); f.end();
  await tick();
  assert.deepEqual(f.state.requests, []);
  await f.runner.close();
});

test('dispatches only failure bindings for live turn errors, not completion or cancellation', async () => {
  const f = fixture();
  f.state.scripts.push({ ...B(), name: 'failure.sh', event: 'turn-failed' });
  f.end('error');
  f.step(); f.end('error');
  await tick();
  assert.deepEqual(f.state.requests, [['w1', undefined, 'turn-failed'], ['w1', 'failure.sh', 'turn-failed']]);
  assert.equal(f.state.launches.length, 1);
  await f.runner.close();
});

test('dispatches only successful native file mutations in a live turn', async () => {
  const f = fixture();
  f.state.scripts.push({ ...B(), name: 'files.sh', event: 'file-tool-succeeded' });
  const emit = (name, args, result = { isError: false }) => f.runner.onToolResult({ name, arguments: args, agent: { session: f.session } }, result);
  emit('write'); // outside a live step
  f.step();
  emit('read'); emit('bash'); emit('str_replace_editor', { command: 'view' });
  emit('edit', undefined, { isError: true });
  const patch = (status, cancelled = false) => ({ isError: false, value: { phase: 'commit', cancelled, operations: [{ status }] } });
  emit('apply_patch', {}, patch('failed'));
  emit('apply_patch', {}, patch('completed', true));
  await tick();
  assert.deepEqual(f.state.requests, []);
  for (const [name, args, result] of [['write'], ['edit'], ['str_replace_editor', { command: 'insert' }], ['apply_patch', {}, patch('completed')]]) {
    emit(name, args, result);
    await tick();
  }
  assert.equal(f.state.launches.length, 4);
  assert.ok(f.state.requests.every(([, , event]) => event === 'file-tool-succeeded'));
  await f.runner.close();
});

test('connects each explicit native event and leaves all four waterfall decisions untouched', async () => {
  const f = fixture();
  const listeners = new Map();
  const stop = registerHookEvents((name, callback) => {
    assert.ok(!listeners.has(name));
    listeners.set(name, callback);
    return () => listeners.delete(name);
  }, f.runner);
  const caller = f.live.get(f.session.id);
  const result = { isError: true };
  const decision = Promise.resolve({ kind: 'original' });
  const journalEvents = new Set(['turn/start', 'turn/end', 'assistant/message']);
  let turn = 10;
  for (const event of OBSERVED_EVENTS) {
    const script = { ...A(), event };
    f.state.scripts = [script];
    ++turn;
    if (journalEvents.has(event)) {
      if (event === 'turn/end') listeners.get('session/event')(f.session, { type: 'turn/start', data: { turn } });
      if (event === 'assistant/message') f.step(f.session, turn);
      listeners.get('session/event')(f.session, { type: event, data: { turn, reason: { kind: 'aborted' } } });
    } else if (event === 'session/created') {
      f.live.delete(f.session.id);
      listeners.get(event)(f.session);
    } else if (event === 'tools/result') {
      listeners.get(event)({ agent: caller, name: 'read' }, result);
    } else if (event.startsWith('subagent/')) {
      listeners.get(event)({ parentSessionId: f.session.id, id: 'outside-child' });
    } else {
      let delegated = 0;
      const next = () => { delegated++; return decision; };
      const args = event === 'tools/post-execute' ? [result, next] : [next];
      const value = listeners.get(event)({ agent: caller, frame: { type: 'chunk' } }, ...args);
      if (['agent/pre-step', 'tools/pre-execute', 'tools/execute', 'tools/post-execute'].includes(event)) {
        assert.equal(value, decision, event);
        assert.equal(delegated, 1, event);
      } else {
        assert.equal(value, undefined, event);
        assert.equal(delegated, 0, event);
      }
    }
    await tick();
    if (event === 'session/created') {
      assert.equal(f.state.policies.at(-1)?.mode, 'read-only');
      f.live.set(f.session.id, caller);
    }
    assert.deepEqual(f.state.requests.slice(-2), [['w1', undefined, event], ['w1', 'a.sh', event]]);
  }
  assert.equal(f.state.launches.length, OBSERVED_EVENTS.length);
  stop();
  assert.equal(listeners.size, 0);
  await f.runner.close();
});

test('specific and generic bindings both run for the same native event', async () => {
  const f = fixture();
  f.state.scripts = [A(), { ...B(), event: 'turn/end' }];
  f.step(); f.end();
  await tick();
  assert.deepEqual(f.state.launches.map(({ stdio }) => stdio.stdin.data), ['echo old\n', 'echo approved\n']);
  f.state.scripts = [{ ...A(), event: 'file-tool-succeeded' }, { ...B(), event: 'tools/result' }];
  f.step(f.session, 2);
  f.runner.onToolResult({ agent: f.live.get(f.session.id), name: 'write' }, { isError: false });
  await tick();
  assert.deepEqual(f.state.launches.slice(2).map(({ stdio }) => stdio.stdin.data), ['echo old\n', 'echo approved\n']);
  await f.runner.close();
});

test('forward permissions are read-only when the session is read-only and partial or unavailable confinement never spawns', async () => {
  let enforcement = 'partial';
  const f = fixture({ setup({ state, dependencies }) {
    state.mode = 'read-only';
    dependencies.sandbox.confine = async (argv, policy) => {
      state.policies.push(policy);
      if (enforcement === 'missing') throw new Error('missing');
      return { argv, enforcement };
    };
  } });
  f.step(); f.end(); await tick();
  enforcement = 'missing';
  f.step(f.session, 2); f.end('completed', f.session, 2); await tick();
  assert.equal(f.state.launches.length, 0);
  assert.ok(f.state.policies.every(({ mode }) => mode === 'read-only'));
  assert.equal(f.state.warnings.length, 4);
  await f.runner.close();
});

test('drops busy sets, rechecks revoked scripts, and stops on unload', async () => {
  const first = pending();
  const f = fixture({ setup({ state, dependencies }) {
    dependencies.subprocess.spawn = (spec) => {
      state.launches.push(spec);
      const cancel = () => first.resolve({ exitCode: null });
      spec.signal.addEventListener('abort', cancel, { once: true });
      return { done: first.promise, terminate() {}, waitForExit: async () => true };
    };
  } });
  f.step(); f.end(); await tick();
  f.step(f.session, 2); f.end('completed', f.session, 2);
  f.state.scripts = [A()];
  first.resolve({ exitCode: 0 }); await tick();
  assert.equal(f.state.launches.length, 1);
  assert.deepEqual(f.state.requests, [['w1', undefined, 'turn-completed'], ['w1', 'a.sh', 'turn-completed'], ['w1', 'b.sh', 'turn-completed']]);
  await f.runner.close();
  f.step(f.session, 3); f.end('completed', f.session, 3);
  assert.equal(f.state.launches.length, 1);
});

test('timeouts cancel managed commands, a failed command does not prevent a later turn', async () => {
  const f = fixture({ runMs: 8, setup({ state, dependencies }) {
    state.scripts = [A()];
    dependencies.subprocess.spawn = (spec) => {
      state.launches.push(spec);
      return { done: state.launches.length > 1 ? Promise.resolve({ exitCode: 1 }) : new Promise((resolve) => {
        spec.signal.addEventListener('abort', () => resolve({ exitCode: null }), { once: true });
      }), terminate() {}, waitForExit: async () => true };
    };
  } });
  f.step(); f.end();
  await new Promise((resolve) => setTimeout(resolve, 25));
  f.step(f.session, 2); f.end('completed', f.session, 2); await tick();
  assert.equal(f.state.launches.length, 2);
  assert.match(f.state.warnings[0], /timed out/);
  assert.match(f.state.warnings[1], /unsuccessful/);
  await f.runner.close();
});
