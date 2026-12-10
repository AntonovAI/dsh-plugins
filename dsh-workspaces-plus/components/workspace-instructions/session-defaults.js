const sandboxModes = ['read-only', 'workspace-write', 'danger-full-access'];
const permissionEvents = new Set(['permission/preset', 'sandbox/mode', 'approval/policy']);

// rc.5 has no per-workspace default resolver. On fresh ordinary sessions only,
// run after the stock prepended permission listener and narrow its pinned mode.
// A direct new session with the same exact cwd belongs to the same workspace;
// do not extend preferences to unregistered descendants or follow symlinks.
export function applyWorkspaceSessionDefault({ agent, source, signal }, { registry, preferences, permissionPresets }) {
  const session = agent.session;
  const header = session?.header;
  if (source !== 'startup' || signal?.aborted || !header?.cwd || header.isSeeded || header.origin || header.parentSession) return;
  const workspace = registry.list().find(({ path }) => path === header.cwd);
  if (!workspace) return;
  const requested = sandboxModes.indexOf(preferences.read(workspace.id).permissionPreset);
  if (requested < 0) return;

  const ownEvents = session.ownEvents();
  if (ownEvents.some(({ type }) => type === 'turn/start' || type === 'session/end-seed')) return;
  const facts = ownEvents.filter(({ type }) => permissionEvents.has(type));
  const { defaultPreset } = permissionPresets.catalog();
  const { sandbox, approval } = permissionPresets.resolve(defaultPreset);
  // Leave explicit permission choices and non-stock initialization alone.
  if (facts.length !== 3 || facts[0].type !== 'permission/preset' || facts[0].data.preset !== defaultPreset
    || facts[1].type !== 'sandbox/mode' || facts[1].data.mode !== sandbox
    || facts[2].type !== 'approval/policy' || facts[2].data.policy !== approval) return;
  const baseline = sandboxModes.indexOf(sandbox);
  if (baseline <= requested) return;
  // Same single log event written by rc.5 setSandboxMode; do not switch presets
  // as those can change the approval policy independently of the sandbox.
  session.append('sandbox/mode', { mode: sandboxModes[requested] });
}
