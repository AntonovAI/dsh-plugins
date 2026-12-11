import { scanProjectStructure } from './project-structure.js';

const PROJECT_STRUCTURE_CONTEXT = 'workspaces-plus:project-structure';

export function createProjectStructureRuntime({ registry, preferences, scan = scanProjectStructure, warn }) {
  function enabled(session) {
    try {
      const header = session?.header;
      if (!header?.cwd || header.origin || header.isSeeded || header.parentSession
        || registry.archivedSessionIds?.includes(session.id)) return;
      const workspace = registry.list().find(row => row.path === header.cwd && row.sessionIds?.includes(session.id));
      if (workspace && preferences.read(workspace.id).projectStructureEnabled) return workspace;
    } catch { /* No confirmed opt-in. */ }
  }

  async function prepare(_assembly, { agent, signal }, next) {
    const assembly = await next();
    const session = agent?.session;
    if (!signal) return assembly;
    signal.throwIfAborted();
    const workspace = enabled(session);
    if (!workspace) return assembly;
    let text;
    try {
      text = await scan(workspace.path, signal);
    } catch {
      signal.throwIfAborted();
      warn('Workspaces Plus: project structure could not be collected');
      return assembly;
    }
    signal.throwIfAborted();
    const current = enabled(session);
    if (current?.id !== workspace.id || current.path !== workspace.path) return assembly;
    return { ...assembly, contexts: [...assembly.contexts, { name: PROJECT_STRUCTURE_CONTEXT, text, interpolate: false }] };
  }

  return { prepare };
}
