import { FILE_TOOL_SUCCEEDED, TURN_COMPLETED, TURN_FAILED } from './format.js';
const MAX_SETS = 2;
const RUN_MS = 10_000;
const GRACE_MS = 250;
const DRAIN_MS = 3_000;
const compareName = (a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0;

function successfulFileTool(exec, result) {
  if (result.isError !== false || exec.signal?.aborted) return false;
  if (exec.name === 'write' || exec.name === 'edit') return true;
  if (exec.name === 'str_replace_editor') return ['create', 'str_replace', 'insert'].includes(exec.arguments?.command);
  if (exec.name !== 'apply_patch') return false;
  const patch = result.value;
  return patch?.phase === 'commit' && patch.cancelled === false && Array.isArray(patch.operations)
    && patch.operations.length > 0 && patch.operations.every((op) => op?.status === 'completed');
}

// Translate live agent activity, not restoration of the log.
export function createHookRunner({ registry, agents, sessions, storage, sandboxPolicy, sandbox, subprocess,
  warn = () => {}, runMs = RUN_MS, drainMs = DRAIN_MS }) {
  const openTurns = new WeakMap();
  const enteredTurns = new WeakMap();
  const active = new Map();
  const shutdown = new AbortController();
  let unsafe = false;

  function belongs(session, workspace, initial) {
    // SessionStore announces before AgentRegistry entry and, for new chats,
    // potentially before workspace attachment. This one event uses an exact
    // registered cwd and the live SessionStore identity, and runs read-only.
    const live = initial ? sessions?.get(session.id) === session
      : agents.get(session.id)?.session === session && workspace.sessionIds.includes(session.id);
    return live && registry.get(workspace.id) === workspace && workspace.path === session.header.cwd
      && !registry.archivedSessionIds.includes(session.id);
  }

  function policyFor(session, workspace, initial) {
    if (initial) return { mode: 'read-only', workspaceRoot: workspace.path, sessionId: session.id };
    const policy = sandboxPolicy.resolve({ session });
    if (policy.workspaceRoot !== workspace.path || !['read-only', 'workspace-write', 'danger-full-access'].includes(policy.mode)) return null;
    return { mode: policy.mode === 'read-only' ? 'read-only' : 'workspace-write',
      workspaceRoot: workspace.path, sessionId: session.id };
  }

  async function runScript(session, workspace, name, event, initial) {
    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(), runMs);
    const signal = AbortSignal.any([shutdown.signal, timeout.signal]);
    let handle;
    try {
      if (unsafe || signal.aborted || !belongs(session, workspace, initial)) return;
      const policy = policyFor(session, workspace, initial);
      if (!policy) return;
      // Privileged shell *mode* here disables Bash's startup hooks and imported
      // functions. It grants no OS authority; the DSH sandbox wraps this argv.
      const confined = await sandbox.confine(['/bin/bash', '--noprofile', '--norc', '-p', '-s'], policy, signal);
      if (signal.aborted) return;
      if (confined.enforcement !== 'full') {
        warn('Workspaces Plus Hooks: full file confinement is unavailable; script not started');
        return;
      }
      // Authorization may have changed during sandbox preparation or another
      // script in this set. Execute the verified byte snapshot, not its path.
      const [script] = await storage.runnable(workspace.id, name, event);
      if (!script || script.event !== event || script.name !== name || signal.aborted || unsafe || !belongs(session, workspace, initial)) return;
      if (policyFor(session, workspace, initial)?.mode !== policy.mode) return;
      handle = subprocess.spawn({ argv: confined.argv, cwd: workspace.path, signal, graceMs: GRACE_MS,
        stdio: { stdin: { data: script.bytes.toString('utf8') }, stdout: { maxBytes: 4096 }, stderr: { maxBytes: 4096 } } });
      const result = await handle.done;
      if (timeout.signal.aborted) warn('Workspaces Plus Hooks: script timed out');
      else if (!shutdown.signal.aborted && result.exitCode !== 0) warn('Workspaces Plus Hooks: script returned an unsuccessful status');
    } catch {
      if (timeout.signal.aborted) warn('Workspaces Plus Hooks: script timed out');
      else if (!shutdown.signal.aborted) warn('Workspaces Plus Hooks: script could not run');
    } finally {
      clearTimeout(timer);
      if (handle) {
        try {
          handle.terminate();
          if (!await handle.waitForExit(AbortSignal.timeout(drainMs))) throw new Error('managed process range did not exit');
        } catch {
          unsafe = true;
          warn('Workspaces Plus Hooks: could not confirm process cleanup; further launches are suspended until reload');
        }
      }
    }
  }

  async function runSet(session, workspace, triggers, initial) {
    for (const trigger of triggers) {
      if (unsafe || shutdown.signal.aborted || !belongs(session, workspace, initial)) break;
      const scripts = await storage.runnable(workspace.id, undefined, trigger);
      for (const { name, event } of scripts.sort(compareName)) {
        if (unsafe || shutdown.signal.aborted || !belongs(session, workspace, initial)) break;
        if (event === trigger) await runScript(session, workspace, name, trigger, initial);
      }
    }
  }

  function dispatch(session, ...triggers) {
    const initial = triggers[0] === 'session/created';
    if (unsafe || shutdown.signal.aborted || active.size >= MAX_SETS || !session?.header.cwd || session.header.origin === 'subagent') return;
    // Require canonical spelling and registered membership, not only a path
    // match (and never inherit settings from an ancestor directory).
    try {
      const workspace = registry.list().find(({ path }) => path === session.header.cwd);
      if (!workspace || active.has(workspace.id) || !belongs(session, workspace, initial)) return;
      const granted = triggers.filter((trigger) => storage.hasGrant(workspace.id, trigger));
      if (!granted.length) return;
      const task = Promise.resolve().then(() => runSet(session, workspace, granted, initial))
        .catch(() => { if (!shutdown.signal.aborted) warn('Workspaces Plus Hooks: could not read runnable scripts'); })
        .finally(() => active.delete(workspace.id));
      active.set(workspace.id, task);
    } catch {
      warn('Workspaces Plus Hooks: no current workspace could be verified');
    }
  }

  function onEvent(session, event) {
    if (unsafe || shutdown.signal.aborted || !session.header.cwd || session.header.origin === 'subagent') return;
    if (agents.get(session.id)?.session !== session) return;
    const { type, data } = event;
    if (type === 'turn/start') {
      openTurns.set(session, data.turn);
      dispatch(session, type);
    } else if (type === 'step/start') {
      enteredTurns.set(session, data.turn);
    } else if (type === 'assistant/message' && enteredTurns.get(session) === data.turn) {
      dispatch(session, type);
    } else if (type === 'turn/end') {
      const entered = enteredTurns.get(session) === data.turn;
      const open = openTurns.get(session) === data.turn;
      if (entered) enteredTurns.delete(session);
      if (open) openTurns.delete(session);
      if (data.reason.kind === 'interrupted' || data.reason.kind === 'forked') return;
      const triggers = [];
      if (entered && data.reason.kind === 'completed') triggers.push(TURN_COMPLETED);
      if (entered && data.reason.kind === 'error') triggers.push(TURN_FAILED);
      if (open || entered) triggers.push(type);
      if (triggers.length) dispatch(session, ...triggers);
    }
  }

  function onToolResult(exec, result) {
    const session = exec.agent?.session;
    if (!session) return;
    if (enteredTurns.has(session) && successfulFileTool(exec, result)) dispatch(session, FILE_TOOL_SUCCEEDED, 'tools/result');
    else dispatch(session, 'tools/result');
  }

  function observeSubagent(info, trigger) {
    try {
      // Attribute notifications to the direct creator, not the child's cwd.
      dispatch(agents.get(info.parentSessionId)?.session, trigger);
    } catch { warn('Workspaces Plus Hooks: could not resolve the parent session'); }
  }

  return { onEvent, onToolResult, observe: dispatch, observeSubagent, async close() {
    shutdown.abort();
    await Promise.allSettled(active.values());
  } };
}
