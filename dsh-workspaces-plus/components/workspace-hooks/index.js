import { realpath } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';
import { HOOKS_API, hooksHttp } from './api.js';
import { HooksIssue } from './format.js';
import { createHookRunner } from './runner.js';
import { openHooksStorage } from './storage.js';

export const name = 'workspaces-plus-hooks';
export const inject = ['connection', 'webServer', 'workspaceRegistry', 'storageDomain', 'agents', 'sessions', 'sandboxPolicy', 'sandbox', 'subprocess', 'profileContext'];

// Cordis awaits the native waterfall/serial callbacks. The observer only
// admits detached work and never substitutes its output for the next decision.
export function registerHookEvents(on, runner) {
  const disposers = [];
  try {
    const listen = (event, callback) => disposers.push(on(event, callback));
    listen('session/event', runner.onEvent);
    listen('session/created', (session) => { runner.observe(session, 'session/created'); });
    listen('tools/result', (exec, result) => { runner.onToolResult(exec, result); });
    for (const event of ['agent/inbox/inserted', 'agent/assistant-stream', 'agent/turn-stopping']) {
      listen(event, ({ agent }) => { runner.observe(agent?.session, event); });
    }
    for (const event of ['subagent/start', 'subagent/end']) {
      listen(event, (info) => { runner.observeSubagent(info, event); });
    }
    for (const event of ['agent/pre-step', 'tools/pre-execute', 'tools/execute']) {
      listen(event, ({ agent }, next) => {
        runner.observe(agent?.session, event);
        return next();
      });
    }
    listen('tools/post-execute', ({ agent }, _result, next) => {
      runner.observe(agent?.session, 'tools/post-execute');
      return next();
    });
  } catch (error) {
    disposers.reverse().forEach((dispose) => dispose());
    throw error;
  }
  return () => disposers.reverse().forEach((dispose) => dispose());
}

const contains = (parent, child) => {
  const path = relative(parent, child);
  return path === '' || (!isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`));
};

// Stock Desktop puts protected state under these directories. Reject roots
// containing or inside either of them, but allow sibling workspaces in DSH_HOME.
function profileGuard({ home, dir }) {
  const reserved = [join(home, 'storages'), dir];
  return async (workspaceRoot) => {
    for (const root of reserved) {
      const physical = await realpath(root).catch(() => null);
      if (!physical || contains(workspaceRoot, physical) || contains(physical, workspaceRoot)
        || contains(workspaceRoot, root) || contains(root, workspaceRoot)) throw new HooksIssue('directory-unavailable');
    }
  };
}

export async function apply(ctx) {
  const registry = ctx.workspaceRegistry;
  const warn = (message) => ctx.logger.warn(message);
  const storage = await openHooksStorage({ registry, storageDomain: ctx.storageDomain, guardRoot: profileGuard(ctx.profileContext) });
  const runner = createHookRunner({ registry, storage, agents: ctx.agents, sessions: ctx.sessions, sandboxPolicy: ctx.sandboxPolicy,
    sandbox: ctx.sandbox, subprocess: ctx.subprocess, warn });
  const handler = hooksHttp({ storage, admit: (req) => ctx.connection.admit(req), warn });
  let unroute;
  let unlisten;
  try {
    ctx.effect(() => {
      unroute = ctx.webServer.register({ kind: 'exact', path: HOOKS_API, handler });
      unlisten = registerHookEvents((event, callback) => ctx.on(event, callback), runner);
      return async () => {
        unroute();
        unlisten();
        await runner.close();
        await storage.close();
      };
    }, 'workspaces-plus-hooks: API and live dispatch');
  } catch (error) {
    unroute?.();
    unlisten?.();
    await runner.close();
    await storage.close();
    throw error;
  }
}
