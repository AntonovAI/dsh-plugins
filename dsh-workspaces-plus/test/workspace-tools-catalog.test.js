import assert from 'node:assert/strict';
import test from 'node:test';
import { createToolsCatalog } from '../components/workspace-tools/catalog.js';

const schema = { type: 'object', properties: { rows: { type: 'array', items: { oneOf: [{ type: 'string' }, { type: 'number' }] } } }, required: ['rows'] };
const tool = (name, description = name) => ({ name, description, parameters: schema, execute() {} });
function fixture() {
  const standard = {}, creator = {}, previous = {};
  const agent = { id: 'a', ctx: {}, session: { id: 'a' } };
  const global = [tool('read')];
  const override = tool('grep', 'Session search');
  const scopes = new Map([[undefined, global], [standard, [...global, tool('grep', 'Standard search')]],
    [creator, [...global, tool('grep', 'Creator search'), tool('archive')]], [previous, [...global, tool('grep', 'Previous search'), tool('hidden')]], [agent, [override]]]);
  let released = 0;
  const spaces = new Map([['A', { sessionIds: ['a'] }], ['B', { sessionIds: [] }]]);
  const create = (extend = {}) => createToolsCatalog({ tools: { definitions: key => scopes.get(key), get(name, key) { return scopes.get(key).find(row => row.name === name); } },
    agents: { get: id => id === 'a' ? agent : undefined }, sessions: { get: () => undefined },
    registry: { get: id => spaces.get(id), archivedSessionIds: [] },
    scopeParentOf: () => previous,
    agentPresets: { async remoteExportList() { return { presets: [{ id: 'standard', isDefault: true }, { id: 'creator' }, { id: 'broken', broken: 'failure' }] }; },
      async acquireScope(id) { return { key: id === 'standard' ? standard : creator, async [Symbol.asyncDispose]() { released++; } }; },
      composedPreset: () => 'standard' }, ...extend });
  return { create, releases: () => released, agent, scopes, previous };
}
const row = (view, name) => view.rows.find(row => row.name === name);

test('reads registered definitions and chooses a schema per selected preset', async () => {
  const { create, releases } = fixture();
  const catalog = create();
  const standard = await catalog.read({ workspaceId: 'A' });
  const creator = await catalog.read({ workspaceId: 'A', presetId: 'creator' });
  assert.equal(standard.selectedPresetId, 'standard');
  assert.equal(row(standard, 'grep').description, 'Standard search');
  assert.equal(row(creator, 'grep').description, 'Creator search');
  assert.equal(row(standard, 'archive').mode, 'outside-preset');
  assert.deepEqual(row(creator, 'grep').parameters, schema);
  assert.equal(Object.hasOwn(row(creator, 'grep'), 'execute'), false);
  assert.equal(releases(), 4);
});

test('uses the active session revision only in its workspace and retains masked rows', async () => {
  const catalog = fixture().create();
  const active = await catalog.read({ workspaceId: 'A', sessionId: 'a' });
  assert.equal(row(active, 'grep').mode, 'session-owned');
  assert.equal(row(active, 'hidden').mode, 'editable');
  assert.deepEqual(active.presets.filter(p => p.isCurrent && p.isDefault).map(p => p.id), ['standard']);
  const foreign = await catalog.read({ workspaceId: 'B', sessionId: 'a' });
  assert.equal(foreign.presets.some(p => p.isCurrent), false);
  assert.equal(row(foreign, 'grep').description, 'Standard search');
});

test('failed preset is not an empty or editable catalog', async () => {
  const view = await fixture().create().read({ workspaceId: 'A', presetId: 'broken' });
  assert.equal(view.presets.find(p => p.id === 'broken').status, 'unavailable');
  assert.equal(row(view, 'grep').mode, 'unavailable');
});

test('abort after acquiring a preset releases its lease', async () => {
  const controller = new AbortController();
  let released = 0;
  const catalog = fixture().create({ agentPresets: {
    async remoteExportList() { return { presets: [{ id: 'standard', isDefault: true }] }; },
    async acquireScope() { controller.abort(); return { key: {}, async [Symbol.asyncDispose]() { released++; } }; },
  } });
  await assert.rejects(catalog.read({ workspaceId: 'A', signal: controller.signal }), { name: 'AbortError' });
  assert.equal(released, 1);
});


test('a registration still visible after a workspace mask is session-owned even when definition identity is shared', async () => {
  const { create, agent, scopes, previous } = fixture();
  const inherited = scopes.get(previous).find(row => row.name === 'grep');
  scopes.set(agent, [inherited]);
  const catalog = create({ isMasked: (candidate, name) => candidate === agent && name === 'grep' });
  const current = await catalog.read({ workspaceId: 'A', sessionId: 'a' });
  assert.equal(row(current, 'grep').mode, 'session-owned');
  const other = await catalog.read({ workspaceId: 'A', sessionId: 'a', presetId: 'creator' });
  assert.equal(row(other, 'grep').mode, 'editable');
});
