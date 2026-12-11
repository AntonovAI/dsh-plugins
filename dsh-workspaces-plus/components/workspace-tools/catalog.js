const byName = (definitions) => new Map(definitions.map((tool) => [tool.name, tool]));
const issue = (code, status) => Object.assign(new Error(code), { code, status });

export function createToolsCatalog({ tools, agentPresets, agents, sessions, registry, scopeParentOf, isMasked = () => false }) {
  return {
    async read({ workspaceId, sessionId, presetId, signal }) {
      signal?.throwIfAborted();
      const workspace = registry.get(workspaceId);
      if (!workspace) throw issue('workspace-not-found', 404);
      const belongs = () => sessionId && workspace.sessionIds.includes(sessionId)
        && !registry.archivedSessionIds.includes(sessionId);
      const { presets: roster } = await agentPresets.remoteExportList();
      const global = byName(tools.definitions());
      const all = new Map(global);
      const views = new Map();
      const presets = [];
      for (const preset of roster) {
        signal?.throwIfAborted();
        let status = 'unavailable';
        if (preset.broken === undefined) {
          try {
            await using lease = await agentPresets.acquireScope(preset.id);
            signal?.throwIfAborted();
            views.set(preset.id, byName(tools.definitions(lease.key)));
          } catch {
            views.delete(preset.id);
            signal?.throwIfAborted();
          }
          if (views.has(preset.id)) {
            status = 'ready';
            for (const [name, tool] of views.get(preset.id)) if (!all.has(name)) all.set(name, tool);
          }
        }
        presets.push({ id: preset.id, label: preset.name ?? preset.id, isDefault: preset.isDefault === true, isCurrent: false, status });
      }
      signal?.throwIfAborted();
      if (registry.get(workspaceId) !== workspace) throw issue('workspace-not-found', 404);
      const active = belongs() ? agents.get(sessionId) : undefined;
      const session = active?.session ?? (belongs() ? sessions.get(sessionId) : undefined);
      const current = (active && agentPresets.composedPreset(active.ctx))
        ?? (session && agentPresets.presetForSession?.(session)) ?? null;
      let inherited;
      let local;
      if (active && current !== null) {
        inherited = byName(tools.definitions(scopeParentOf(active)));
        local = new Map();
        for (const [name, definition] of inherited) if (!all.has(name)) all.set(name, definition);
        for (const definition of tools.definitions(active)) {
          if (!all.has(definition.name)) all.set(definition.name, definition);
          // A definition can be registered by reference at both levels. Once
          // the inherited registration is masked, a survivor belongs to the session.
          if (inherited.get(definition.name) !== definition || isMasked(active, definition.name)) local.set(definition.name, definition);
        }
      }
      if (current !== null && !presets.some(preset => preset.id === current)) {
        presets.push({ id: current, label: current, isDefault: false, isCurrent: true, status: active ? 'ready' : 'unavailable' });
      }
      for (const preset of presets) {
        preset.isCurrent = preset.id === current;
        if (preset.isCurrent && inherited) preset.status = 'ready';
      }
      const selectedPresetId = presetId ?? current ?? presets.find(preset => preset.isDefault)?.id ?? null;
      const selected = presets.find(preset => preset.id === selectedPresetId);
      if (presetId !== undefined && !selected) throw issue('tools-preset-not-found', 404);
      const useActive = Boolean(selected?.isCurrent && inherited);
      const view = useActive ? inherited : selected ? views.get(selected.id) : global;
      const rows = [...all.keys()].sort().map((name) => {
        const own = useActive ? local.get(name) : undefined;
        const definition = own ?? view?.get(name) ?? all.get(name);
        const mode = own ? 'session-owned' : !view ? 'unavailable' : view.has(name) ? 'editable' : 'outside-preset';
        return { name, description: definition.description, parameters: structuredClone(definition.parameters), mode };
      });
      return { presets, selectedPresetId, rows };
    },
  };
}
