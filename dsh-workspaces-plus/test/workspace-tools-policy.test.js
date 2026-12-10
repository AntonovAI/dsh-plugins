import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorkspaceToolPolicy, createWorkspaceToolEnforcer } from '../components/workspace-tools/policy.js';

const tick = () => Promise.withResolvers();
function fixture() {
  const spaces = new Map([['A', { id: 'A', sessionIds: ['a'] }], ['B', { id: 'B', sessionIds: ['b'] }]]);
  const registry = { get: id => spaces.get(id), list: () => [...spaces.values()], archivedSessionIds: [] };
  const rows = new Map();
  let reject = false;
  const storageDomain = { async open(spec) {
    assert.equal(spec.name, 'workspaces_plus_tools');
    const schema = spec.tables.policies.valueSchema;
    return { table: () => ({ get: id => rows.get(id), async put(id, value) {
      if (reject) throw Error('disk');
      rows.set(id, schema.parse(value));
    } }), async close() {} };
  } };
  return { spaces, registry, rows, open: () => openWorkspaceToolPolicy({ storageDomain, registry }), fail: () => { reject = true; } };
}
const toggle = (workspaceId, revision, enabled = false) => ({ workspaceId, name: 'grep', enabled, revision });

test('rules persist by workspace identity, not by preset or path', async () => {
  const f = fixture();
  const policy = await f.open();
  assert.deepEqual(policy.read('A'), { revision: 0, disabled: [] });
  assert.equal(f.rows.size, 0);
  assert.deepEqual(await policy.set(toggle('A', 0)), { revision: 1, disabled: ['grep'] });
  assert.deepEqual(policy.read('B'), { revision: 0, disabled: [] });
  await policy.close();
  const reopened = await f.open();
  assert.deepEqual(reopened.read('A'), { revision: 1, disabled: ['grep'] });
  f.spaces.delete('A');
  assert.throws(() => reopened.read('A'), { code: 'workspace-not-found' });
  await reopened.close();
});

test('serializes competing writes and a disk failure does not change policy', async () => {
  const f = fixture();
  const policy = await f.open();
  const gate = tick();
  const first = policy.set(toggle('A', 0), () => gate.promise);
  const second = policy.set(toggle('A', 0, true));
  gate.resolve();
  assert.deepEqual(await first, { revision: 1, disabled: ['grep'] });
  await assert.rejects(second, { code: 'tools-conflict' });
  f.fail();
  await assert.rejects(policy.set(toggle('A', 1, true)), /disk/);
  assert.deepEqual(policy.read('A'), { revision: 1, disabled: ['grep'] });
  await policy.close();
});

test('masks inherited tools only within the owning live tree and reapplies on registration', async () => {
  const f = fixture();
  const policy = await f.open();
  await policy.set(toggle('A', 0));
  let installed = true;
  const makeAgent = (id, origin, parentSession) => {
    const masks = new Set([new Set(['existing'])]);
    const agent = { id, session: { id, header: { origin, parentSession } }, masks, own: new Set(), ctx: { tools: { restrict({ deny }) {
      assert.equal(installed, true);
      const filter = new Set(deny);
      masks.add(filter);
      return () => masks.delete(filter);
    } } } };
    return agent;
  };
  const a = makeAgent('a'), b = makeAgent('b'), child = makeAgent('child', 'subagent', 'a'), fork = makeAgent('fork', undefined, 'a');
  const live = new Map([a, b, child, fork].map(x => [x.id, x]));
  const tools = { definitions: () => [{ name: 'existing' }, ...(installed ? [{ name: 'grep' }] : [])] };
  const canCall = (agent, name) => agent.own.has(name) || tools.definitions().some(t => t.name === name) && ![...agent.masks].some(mask => mask.has(name));
  const enforcer = createWorkspaceToolEnforcer({ registry: f.registry, policy, tools,
    agents: { get: id => live.get(id), list: () => [...live.values()] },
    subagents: { rootOf: candidate => candidate === child ? a : candidate }, scopeParentOf: () => undefined, warn: assert.fail });
  enforcer.syncAll();
  assert.equal(canCall(a, 'grep'), false);
  assert.equal(canCall(b, 'grep'), true);
  assert.equal(canCall(child, 'grep'), false);
  assert.equal(canCall(fork, 'grep'), true);
  child.own.add('grep');
  assert.equal(canCall(child, 'grep'), true);
  installed = false;
  enforcer.syncAll();
  assert.equal(a.masks.size, 1);
  installed = true;
  enforcer.syncAll();
  assert.equal(canCall(a, 'grep'), false);
  f.spaces.get('A').sessionIds = [];
  enforcer.syncAll();
  assert.equal(canCall(a, 'grep'), true);
  f.spaces.get('A').sessionIds = ['a'];
  enforcer.syncAll();
  enforcer.close();
  assert.equal(canCall(a, 'grep'), true);
  assert.equal(canCall(a, 'existing'), false);
  await policy.close();
});


test('an authoritative policy read waits for a previously accepted workspace write', async () => {
  const policy = await fixture().open();
  const gate = tick();
  const put = policy.set(toggle('A', 0), () => gate.promise);
  let settled = false;
  const read = policy.readSettled('A').then(value => { settled = true; return value; });
  assert.deepEqual(await policy.readSettled('B'), { revision: 0, disabled: [] });
  assert.equal(settled, false);
  gate.resolve();
  await put;
  assert.deepEqual(await read, { revision: 1, disabled: ['grep'] });
  await policy.close();
});
