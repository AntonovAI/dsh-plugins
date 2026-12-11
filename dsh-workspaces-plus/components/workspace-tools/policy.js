import { z } from 'zod';

export const workspaceIdSchema = z.string().min(1).max(256).refine(s => s.isWellFormed() && !/[\x00-\x1f\x7f]/.test(s));
export const toolNameSchema = workspaceIdSchema.refine(s => s !== 'run_code');
const revision = z.number().int().nonnegative();
const record = z.strictObject({ revision, disabled: z.array(toolNameSchema) });
const stored = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('uninitialized') }),
  z.strictObject({ kind: z.literal('saved'), revision, disabledByWorkspaceId: z.record(workspaceIdSchema, z.array(toolNameSchema)) }),
]);
export const toggleSchema = z.strictObject({ workspaceId: workspaceIdSchema, name: toolNameSchema, enabled: z.boolean(), revision, scope: z.enum(['local', 'all']) });
const issue = (code, status) => Object.assign(new Error(code), { code, status });

export async function openWorkspaceToolPolicy({ storageDomain, registry }) {
  const domain = await storageDomain.open({ name: 'workspaces_plus_tools', version: 2, compatibleVersions: [1],
    tables: { policies: { valueSchema: record } }, global: { schema: stored, initial: { kind: 'uninitialized' } } });
  const save = value => domain.global.set(stored.parse(value));
  try {
    if (domain.global.get().kind === 'uninitialized') {
      const disabledByWorkspaceId = Object.fromEntries([...domain.table('policies').entries()]
        .filter(([, row]) => row.disabled.length).map(([id, row]) => [id, [...new Set(row.disabled)].sort()]));
      await save({ kind: 'saved', revision: 0, disabledByWorkspaceId });
    }
  } catch (error) { await domain.close(); throw error; }
  let tail = Promise.resolve(), closing;
  const disabledFor = (snapshot, id) => Object.hasOwn(snapshot.disabledByWorkspaceId, id) ? snapshot.disabledByWorkspaceId[id] : [];
  function view(snapshot = domain.global.get()) {
    return { revision: snapshot.revision, workspaces: registry.list().map(({ id, title }) => ({ id, title: title ?? id, disabled: [...disabledFor(snapshot, id)] })) };
  }
  function requireWorkspace(id) {
    const workspace = registry.get(id);
    if (!workspace) throw issue('workspace-not-found', 404);
    return workspace;
  }
  return {
    read(workspaceId) {
      requireWorkspace(workspaceId);
      return { disabled: [...disabledFor(domain.global.get(), workspaceId)] };
    },
    async readSettled(workspaceId) {
      await tail;
      requireWorkspace(workspaceId);
      return view();
    },
    async set(input, validate) {
      if (closing) throw issue('unavailable', 503);
      const parsed = toggleSchema.safeParse(input);
      if (!parsed.success) throw issue('invalid-request', 400);
      const { workspaceId, name, enabled, revision, scope } = parsed.data;
      const write = tail.then(async () => {
        const workspace = requireWorkspace(workspaceId);
        const prior = domain.global.get();
        if (revision !== prior.revision) throw issue('tools-conflict', 409);
        await validate?.();
        if (registry.get(workspaceId) !== workspace) throw issue('workspace-not-found', 404);
        const ids = scope === 'all' ? registry.list().map(row => row.id) : [workspaceId];
        const next = new Map(Object.entries(prior.disabledByWorkspaceId));
        let changed = false;
        for (const id of ids) {
          const disabled = new Set(disabledFor(prior, id));
          if (disabled.has(name) === !enabled) continue;
          changed = true;
          if (enabled) disabled.delete(name); else disabled.add(name);
          if (disabled.size) next.set(id, [...disabled].sort()); else next.delete(id);
        }
        if (changed) {
          if (revision === Number.MAX_SAFE_INTEGER) throw issue('unavailable', 503);
          await save({ kind: 'saved', revision: revision + 1, disabledByWorkspaceId: Object.fromEntries(next) });
        }
        return view();
      });
      tail = write.catch(() => {});
      return write;
    },
    close() { return closing ??= tail.then(() => domain.close()); },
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
