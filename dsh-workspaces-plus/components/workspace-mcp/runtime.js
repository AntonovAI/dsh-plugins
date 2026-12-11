const resourceTools = new Set(['read_mcp_resource', 'list_mcp_resources', 'list_mcp_resource_templates']);
const denial = 'This MCP server is disabled in this workspace.';

export function workspaceIdForAgent({ registry, rootOf }, agent) {
  let session = agent?.session;
  if (session?.header?.origin === 'subagent') {
    session = rootOf?.(agent)?.session;
    if (session?.header?.origin === 'subagent') return;
  }
  if (!session?.header?.cwd || registry.archivedSessionIds?.includes(session.id)) return;
  return registry.list().find(row => row.path === session.header.cwd && row.sessionIds?.includes(session.id))?.id;
}

function serverNames(name, args, names) {
  if (resourceTools.has(name)) return names.has(args?.server) ? [args.server] : [];
  if (!name.startsWith('mcp__')) return [];
  return [...names].filter(server => name.startsWith(`mcp__${server}__`));
}

function permitted(deps, agent) {
  try {
    const id = workspaceIdForAgent(deps, agent);
    if (id !== undefined) return new Set(deps.grants.read(id).names);
  } catch { /* Without a confirmed grant the workspace cannot use the server. */ }
  return new Set();
}

export function deniedMcpCall(deps, exec) {
  if (!exec.agent) return false;
  const targets = serverNames(exec.name, exec.arguments, deps.getManagedNames());
  if (!targets.length) return false;
  const allowed = permitted(deps, exec.agent);
  return targets.some(name => !allowed.has(name));
}

export function installMcpRuntime(ctx, deps) {
  const states = new Map(), unlisten = [];
  let closing, refreshing = false;
  function clear(state) {
    const effects = state.effects.splice(0);
    return Promise.all(effects.map(dispose => dispose()));
  }
  function refreshOne(agent, names, globalNames) {
    const scoped = agent.ctx;
    if (!scoped) return;
    let state = states.get(agent);
    if (!state) states.set(agent, state = { key: undefined, effects: [] });
    const allowed = permitted(deps, agent);
    const deniedServers = [...names].filter(name => !allowed.has(name)).sort();
    const deniedTools = globalNames.filter(name => serverNames(name, undefined, names).some(server => !allowed.has(server))).sort();
    const key = JSON.stringify([deniedServers, deniedTools]);
    if (key === state.key) return;
    state.key = key;
    void clear(state).catch(() => ctx.logger.warn('Workspaces Plus: MCP restriction cleanup failed'));
    try {
      if (deniedTools.length) state.effects.push(scoped.tools.restrict({ deny: deniedTools }));
      for (const name of deniedServers) {
        state.effects.push(scoped.systemPrompt.section({ name: `mcp:${name}`,
          order: scoped.systemPrompt.getSectionOrder('MCP_SERVERS'), text: '', interpolate: false }));
      }
    } catch (error) {
      state.key = undefined;
      throw error;
    }
  }
  function refresh() {
    if (closing || refreshing) return;
    refreshing = true;
    try {
      const agents = new Set(ctx.agents.list()), names = deps.getManagedNames();
      const globalNames = ctx.tools.definitions().map(tool => tool.name);
      for (const [agent, state] of states) if (!agents.has(agent)) {
        states.delete(agent);
        void clear(state).catch(() => ctx.logger.warn('Workspaces Plus: MCP restriction cleanup failed'));
      }
      for (const agent of agents) {
        try { refreshOne(agent, names, globalNames); }
        catch { ctx.logger.warn('Workspaces Plus: could not update MCP visibility for an agent'); }
      }
    } finally { refreshing = false; }
  }
  function close() {
    return closing ??= Promise.resolve().then(async () => {
      for (const dispose of unlisten.splice(0).reverse()) await dispose();
      await Promise.all([...states.values()].map(clear));
      states.clear();
    });
  }
  try {
    unlisten.push(ctx.tools.guard(exec => deniedMcpCall(deps, exec) ? denial : undefined));
    unlisten.push(ctx.on('tools/execute', (exec, next) => {
      if (deniedMcpCall(deps, exec)) throw new Error(denial);
      return next();
    }));
    for (const event of ['tools/change', 'mcp-manager/status', 'agent/created', 'agent/disposed']) {
      unlisten.push(ctx.on(event, () => { refresh(); }));
    }
    unlisten.push(ctx.on('agent/pre-step', (_step, next) => { refresh(); return next(); }));
    refresh();
  } catch (error) { void close(); throw error; }
  return { refresh, close };
}
