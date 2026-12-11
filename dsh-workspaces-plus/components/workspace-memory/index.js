import { realpath } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';
import { MEMORY_API, memoryHttp } from './api.js';
import { createMemoryOperations } from './storage.js';
import { createMemoryRuntime, MEMORY_CONTEXT, memoryTool } from './runtime.js';

export const name = 'workspaces-plus-memory';
export const inject = ['connection', 'webServer', 'workspaceRegistry', 'profileContext'];
const mutations = new Set(['initialize', 'create', 'delete', 'rebuild', 'set-enabled']);
const inside = (parent, child) => {
  const rel = relative(parent, child);
  return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${sep}`));
};

export function protectProfile({ home, dir }) {
  const reserved = [join(home, 'storages'), dir];
  return async ({ root }, signal) => {
    for (const target of reserved) {
      signal?.throwIfAborted();
      const physical = await realpath(target).catch((error) => {
        if (error?.code === 'ENOENT') return target;
        throw error;
      });
      if ([target, physical].some((path) => inside(root, path) || inside(path, root))) return false;
    }
    return true;
  };
}

export function apply(ctx) {
  const registry = ctx.workspaceRegistry;
  const warn = (message) => ctx.logger.warn(message);
  const store = createMemoryOperations({ registry, guardRoot: protectProfile(ctx.profileContext) });
  const versions = new WeakMap();
  const pending = new WeakMap();
  const isMutating = workspace => (pending.get(workspace) ?? 0) > 0;
  const versionOf = (workspace) => versions.get(workspace) ?? 0;
  const operations = {
    async run(workspaceId, action, ...args) {
      const workspace = registry.get(workspaceId);
      const mutation = workspace && mutations.has(action);
      if (mutation) {
        pending.set(workspace, (pending.get(workspace) ?? 0) + 1);
        versions.set(workspace, versionOf(workspace) + 1);
      }
      try { return await store.run(workspaceId, action, ...args); }
      finally {
        if (mutation) {
          pending.set(workspace, pending.get(workspace) - 1);
          versions.set(workspace, versionOf(workspace) + 1);
        }
      }
    },
  };
  ctx.effect(() => () => store.close(), 'workspaces-plus-memory: storage');
  ctx.provide('workspacesPlusMemory', operations);
  const handler = memoryHttp({ operations, admit: (req) => ctx.connection.admit(req), warn });
  ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: MEMORY_API, handler }), 'workspaces-plus-memory: routes');

  // The dialog and its preference domain remain usable on compositions with
  // no model loop or when this optional component is switched off.
  ctx.inject(['workspacesPlusPreferences', 'systemPrompt', 'agents'], (scope) => {
    const deps = { registry, preferences: scope.workspacesPlusPreferences, operations, versionOf, isMutating, warn };
    const runtime = createMemoryRuntime(deps);
    scope.systemPrompt.context({ name: MEMORY_CONTEXT, order: 20_000, text: runtime.render, interpolate: false });
    scope.on('agent/pre-step', runtime.prepare);
    scope.inject(['tools', 'sandboxPolicy'], (toolScope) => {
      const tool = memoryTool({ ...deps, sandboxPolicy: toolScope.sandboxPolicy,
        getPlanMode: (agent) => agent.ctx?.get('planMode') ?? toolScope.get('planMode'),
        getApproval: (agent) => agent.ctx?.get('approval') ?? toolScope.get('approval') });
      toolScope.effect(() => toolScope.tools.register(tool, { when: runtime.when }), 'workspaces-plus-memory: tool');
    });
  });
}
