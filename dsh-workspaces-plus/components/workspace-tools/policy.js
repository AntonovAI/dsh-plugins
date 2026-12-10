import { z } from 'zod';

export const workspaceIdSchema = z.string().min(1).max(256).refine(s => s.isWellFormed() && !/[\x00-\x1f\x7f]/.test(s));
export const toolNameSchema = workspaceIdSchema.refine(s => s !== 'run_code');
const revision = z.number().int().nonnegative();
const record = z.strictObject({ revision, disabled: z.array(toolNameSchema) });
export const toggleSchema = z.strictObject({ workspaceId: workspaceIdSchema, name: toolNameSchema, enabled: z.boolean(), revision });
const issue = (code, status) => Object.assign(new Error(code), { code, status });

export async function openWorkspaceToolPolicy({ storageDomain, registry }) {
  const domain = await storageDomain.open({ name: 'workspaces_plus_tools', version: 1, tables: { policies: { valueSchema: record } } });
  let table;
  try { table = domain.table('policies'); }
  catch (error) { await domain.close(); throw error; }
  const tails = new Map();
  let closing;
  function read(workspaceId) {
    if (!registry.get(workspaceId)) throw issue('workspace-not-found', 404);
    const value = table.get(workspaceId);
    return value ? { revision: value.revision, disabled: [...value.disabled] } : { revision: 0, disabled: [] };
  }
  return {
    read,
    async readSettled(workspaceId) {
      let pending;
      while ((pending = tails.get(workspaceId)) !== undefined) await pending;
      return read(workspaceId);
    },
    async set(input, validate) {
      if (closing) throw issue('unavailable', 503);
      const parsed = toggleSchema.safeParse(input);
      if (!parsed.success) throw issue('invalid-request', 400);
      const { workspaceId, name, enabled, revision } = parsed.data;
      const write = (tails.get(workspaceId) ?? Promise.resolve()).then(async () => {
        const workspace = registry.get(workspaceId);
        const prior = read(workspaceId);
        if (revision !== prior.revision) throw issue('tools-conflict', 409);
        await validate?.();
        if (registry.get(workspaceId) !== workspace) throw issue('workspace-not-found', 404);
        const disabled = new Set(prior.disabled);
        if (disabled.has(name) === !enabled) return prior;
        if (revision === Number.MAX_SAFE_INTEGER) throw issue('unavailable', 503);
        if (enabled) disabled.delete(name); else disabled.add(name);
        const next = { revision: revision + 1, disabled: [...disabled].sort() };
        await table.put(workspaceId, next);
        return { ...next, disabled: [...next.disabled] };
      });
      const tail = write.catch(() => {});
      tails.set(workspaceId, tail);
      try { return await write; } finally { if (tails.get(workspaceId) === tail) tails.delete(workspaceId); }
    },
    close() { return closing ??= Promise.all(tails.values()).then(() => domain.close()); },
  };
}

export function createWorkspaceToolEnforcer({ registry, agents, subagents, getSubagents = () => subagents, tools, policy, scopeParentOf, warn = () => {} }) {
  const masks = new Map();
  let closed = false;
  const clear = (agent) => {
    const current = masks.get(agent);
    masks.delete(agent);
    current?.dispose();
  };
  function workspaceFor(agent) {
    if (agents.get(agent.id) !== agent) return undefined;
    let root = agent;
    const subagentService = getSubagents();
    if (subagentService) {
      try { root = subagentService.rootOf(agent); }
      catch { return undefined; }
    } else if (agent.session.header.origin === 'subagent') return undefined;
    if (agents.get(root.id) !== root || registry.archivedSessionIds.includes(root.id) || registry.archivedSessionIds.includes(agent.id)) return undefined;
    return registry.list().find(workspace => workspace.sessionIds.includes(root.id));
  }
  function sync(agent) {
    if (closed) return true;
    try {
      const workspace = workspaceFor(agent);
      const disabled = workspace ? policy.read(workspace.id).disabled : [];
      const names = disabled.length ? new Set(tools.definitions(scopeParentOf(agent)).map(tool => tool.name)) : null;
      const deny = disabled.filter(name => name !== 'run_code' && names.has(name)).sort();
      const key = JSON.stringify(deny);
      const current = masks.get(agent);
      if (current?.key === key) return true;
      if (!deny.length) clear(agent);
      else {
        const dispose = agent.ctx.tools.restrict({ deny });
        masks.set(agent, { key, dispose, deny: new Set(deny) });
        current?.dispose();
      }
      return true;
    } catch (error) {
      warn('Workspaces Plus Tools: could not refresh workspace tool restrictions', error);
      return false;
    }
  }
  return {
    sync,
    isMasked: (agent, name) => masks.get(agent)?.deny.has(name) === true,
    syncAll() {
      if (closed) return true;
      const live = new Set(agents.list());
      for (const agent of masks.keys()) if (!live.has(agent)) clear(agent);
      let ok = true;
      for (const agent of live) if (!sync(agent)) ok = false;
      return ok;
    },
    close() { closed = true; for (const agent of masks.keys()) clear(agent); },
  };
}
