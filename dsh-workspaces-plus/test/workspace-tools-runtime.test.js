import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { createWorkspaceToolEnforcer } from '../components/workspace-tools/policy.js';

// Run with the installed Desktop execution runtime, without launching or
// modifying a DSH profile. The ordinary Node suite does not load ASAR files.
test('native DSH hides inherited tools and denies new calls only in the selected workspace', {
  skip: !process.versions.electron || !process.env.DSH_INSTALL_DIR,
}, async (t) => {
  const require = createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'));
  const load = name => import(pathToFileURL(require.resolve(`@deepseek-ai/${name}`)).href);
  const [{ Context }, prompt, toolsModule, { createScope, scopeParentOf }, native] = await Promise.all([
    load('cordis'), load('dsh-system-prompt'), load('dsh-tools'), load('dsh-scope'), load('dsh-tool-executor-native'),
  ]);
  const ctx = new Context();
  const mounted = [];
  t.after(async () => { for (const fiber of mounted.reverse()) await fiber.dispose(); });
  for (const plugin of [prompt.default, toolsModule.default, native]) {
    const fiber = ctx.plugin(plugin);
    mounted.push(fiber);
    await fiber.await();
  }
  let owner;
  const consumer = ctx.inject(['tools'], scoped => { owner = scoped; });
  mounted.push(consumer);
  await consumer.await();
  const spaces = [{ id: 'A', sessionIds: ['a'] }, { id: 'B', sessionIds: ['b'] }];
  const make = (id, parent) => {
    const agent = { id, session: { header: {} } };
    const scope = createScope(owner, agent, { parent });
    agent.ctx = scope.ctx; t.after(() => scope.dispose());
    return agent;
  };
  const preset = {};
  const presetScope = createScope(owner, preset);
  t.after(() => presetScope.dispose());
  const a = make('a', preset), b = make('b', preset), child = make('child', preset);
  let hits = 0;
  const definition = toolsModule.defineTool({ name: 'workspace_fixture', description: 'Harmless counter', parameters: {},
    output: { schema: { type: 'number' }, render: (_args, result) => [{ type: 'text', text: String(result) }] },
    async execute() { return ++hits; } });
  presetScope.ctx.tools.register(definition);
  const live = [a, b, child];
  const enforcer = createWorkspaceToolEnforcer({ registry: { archivedSessionIds: [], list: () => spaces },
    agents: { list: () => live, get: id => live.find(agent => agent.id === id) },
    subagents: { rootOf: agent => agent === child ? a : agent }, scopeParentOf, tools: owner.tools,
    policy: { read: id => ({ disabled: id === 'A' ? ['workspace_fixture'] : [] }) }, warn: assert.fail });
  t.after(() => enforcer.close());
  assert.equal(enforcer.syncAll(), true);
  for (const agent of [a, child]) {
    assert.deepEqual(owner.tools.schemas(agent), []);
    await owner.tools.execute({ agent, calls: [{ id: 'call', type: 'tool-call', name: definition.name, arguments: '{}' }], signal: new AbortController().signal });
  }
  assert.equal(hits, 0);
  assert.deepEqual(owner.tools.schemas(b).map(tool => tool.name), ['workspace_fixture']);
  await owner.tools.execute({ agent: b, calls: [{ id: 'call', type: 'tool-call', name: definition.name, arguments: '{}' }], signal: new AbortController().signal });
  assert.equal(hits, 1);
  a.ctx.tools.register(definition);
  assert.equal(owner.tools.get(definition.name, a), definition);
  assert.equal(enforcer.isMasked(a, definition.name), true);
});
