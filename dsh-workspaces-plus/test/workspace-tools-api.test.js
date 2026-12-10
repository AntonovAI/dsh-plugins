import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import { TOOLS_API, workspaceToolsHttp, registerToolPolicyEvents } from '../components/workspace-tools/index.js';

const input = { workspaceId: 'A', presetId: 'standard', name: 'grep', enabled: false, revision: 0 };
async function request(handler, { method = 'GET', url = `${TOOLS_API}?workspaceId=A`, data } = {}) {
  const req = Object.assign(Readable.from(data === undefined ? [] : [Buffer.from(JSON.stringify(data))]), {
    url, method, headers: { 'content-type': 'application/json' },
  });
  const reply = {};
  const res = Object.assign(new EventTarget(), { once() {}, off() {}, writeHead(status, headers) { Object.assign(reply, { status, headers }); },
    end(body) { reply.body = JSON.parse(body); this.writableEnded = true; } });
  await handler(req, res);
  return reply;
}
function fixture({ mode = 'editable', owner = true, applies = true, becomesSessionOwned = false } = {}) {
  let reads = 0, writes = 0, refreshes = 0;
  const saved = { revision: 1, disabled: ['grep'] };
  const handler = workspaceToolsHttp({ admit: () => ({ peer: { principal: { kind: owner ? 'owner' : 'guest' } } }),
    catalog: { async read() { reads++; return { selectedPresetId: 'standard', presets: [{ id: 'standard', isCurrent: becomesSessionOwned }], rows: [{ name: 'grep', mode: becomesSessionOwned && refreshes ? 'session-owned' : mode }] }; } },
    policy: { async readSettled() { return { revision: 0, disabled: [] }; }, async set(data, validate) {
      assert.deepEqual(data, { workspaceId: 'A', name: 'grep', enabled: false, revision: 0 });
      await validate(); writes++; return saved;
    } }, enforcer: { syncAll() { refreshes++; return applies; } } });
  return { handler, counts: () => [reads, writes, refreshes] };
}
const put = data => ({ method: 'PUT', url: TOOLS_API, data });

test('requires owner and rejects ambiguous or invalid requests without consulting catalog', async () => {
  const { handler, counts } = fixture({ owner: false });
  assert.equal((await request(handler, put(input))).status, 403);
  assert.deepEqual(counts(), [0, 0, 0]);
  const allowed = fixture();
  assert.equal((await request(allowed.handler, { url: `${TOOLS_API}?workspaceId=A&workspaceId=B` })).status, 400);
  assert.equal((await request(allowed.handler, put({ ...input, junk: true }))).status, 400);
  assert.equal((await request(allowed.handler, put({ ...input, revision: -1 }))).status, 400);
  assert.deepEqual(allowed.counts(), [0, 0, 0]);
});

test('reads the catalog and only saves a Host-validated editable tool', async () => {
  const { handler, counts } = fixture();
  const read = await request(handler);
  assert.equal(read.status, 200);
  assert.equal(read.headers['cache-control'], 'no-store');
  assert.deepEqual(read.body.policy, { revision: 0, disabled: [] });
  assert.deepEqual((await request(handler, put(input))).body, { policy: { revision: 1, disabled: ['grep'] } });
  assert.deepEqual(counts(), [2, 1, 1]);
  for (const mode of ['outside-preset', 'session-owned', 'unavailable']) {
    const readonly = fixture({ mode });
    const reply = await request(readonly.handler, put(input));
    assert.equal(reply.status, 409);
    assert.deepEqual(readonly.counts(), [1, 0, 0]);
  }
});

test('a durable write whose application failed is not reported as rolled back', async () => {
  const { handler } = fixture({ applies: false });
  const reply = await request(handler, put(input));
  assert.equal(reply.status, 503);
  assert.deepEqual(reply.body, { error: 'tools-apply-pending', policy: { revision: 1, disabled: ['grep'] } });
});

test('refreshes agent masks before a turn and coalesces registry notifications without self recursion', async () => {
  const listeners = new Map(), calls = [];
  const agent = { id: 'a', session: { id: 'a' } };
  const setup = registerToolPolicyEvents({ on: (name, fn) => { listeners.set(name, fn); return () => listeners.delete(name); },
    agents: { get: () => agent }, enforcer: { sync(value) { calls.push(value.id); listeners.get('tools/change')?.(); },
      syncAll() { calls.push('all'); listeners.get('tools/change')?.(); return true; } } });
  listeners.get('agent/created')({ agent });
  listeners.get('session/event')(agent.session, { type: 'turn/start' });
  listeners.get('subagent/start')({ id: 'a', local: false });
  listeners.get('subagent/start')({ id: 'a', local: true });
  assert.deepEqual(calls, ['a', 'a', 'a']);
  listeners.get('tools/change')();
  listeners.get('domain/changed')({ domain: 'workspace' });
  await new Promise(setImmediate);
  assert.deepEqual(calls, ['a', 'a', 'a', 'all', 'all']);
  listeners.get('domain/changed')({ domain: 'workspace' });
  setup.close();
  await new Promise(setImmediate);
  assert.equal(listeners.size, 0);
  assert.deepEqual(calls, ['a', 'a', 'a', 'all', 'all']);
});


test('reports a session override discovered after masking without rolling back workspace policy', async () => {
  const { handler } = fixture({ becomesSessionOwned: true });
  const reply = await request(handler, put({ ...input, sessionId: 'live' }));
  assert.equal(reply.status, 200);
  assert.deepEqual(reply.body, { policy: { revision: 1, disabled: ['grep'] }, sessionOwned: true });
});
