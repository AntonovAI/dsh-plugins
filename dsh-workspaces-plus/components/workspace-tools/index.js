import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { createToolsCatalog } from './catalog.js';
import { createWorkspaceToolEnforcer, openWorkspaceToolPolicy, toggleSchema, workspaceIdSchema } from './policy.js';

export const name = 'workspaces-plus-tools';
export const inject = ['connection', 'webServer', 'workspaceRegistry', 'storageDomain', 'tools', 'agentPresets', 'agents', 'sessions', 'profileContext'];
export const TOOLS_API = '/workspaces-plus/api/tools';
const limit = 16 * 1024;
const viewFields = { workspaceId: workspaceIdSchema, sessionId: workspaceIdSchema.optional(), presetId: workspaceIdSchema.optional() };
const viewSchema = z.strictObject(viewFields);
const putSchema = toggleSchema.extend({ ...viewFields, presetId: workspaceIdSchema });
const issue = (code, status) => Object.assign(new Error(code), { code, status });
const errors = new Set(['workspace-not-found', 'invalid-request', 'tools-conflict', 'tools-readonly', 'tools-preset-not-found', 'unavailable']);

function reply(res, status, value) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(JSON.stringify(value));
}

async function json(req) {
  if (!/^application\/json(?:\s*;|\s*$)/i.test(req.headers['content-type'] ?? '')) throw issue('invalid-request', 415);
  if (Number(req.headers['content-length']) > limit) throw issue('invalid-request', 413);
  let length = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.from(chunk);
    length += bytes.length;
    if (length > limit) throw issue('invalid-request', 413);
    chunks.push(bytes);
  }
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))); }
  catch { throw issue('invalid-request', 400); }
}

export function workspaceToolsHttp({ admit, catalog, policy, enforcer, warn = () => {} }) {
  return async (req, res) => {
    const cancellation = new AbortController();
    const abort = () => cancellation.abort();
    const { signal } = cancellation;
    try {
      const admission = admit(req);
      if ('rejection' in admission || admission.peer.principal.kind !== 'owner') {
        return reply(res, admission.rejection ?? 403, { error: 'access-denied' });
      }
      res.once('close', abort);
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname !== TOOLS_API) throw issue('invalid-request', 404);
      if (req.method === 'GET') {
        const query = Object.fromEntries(url.searchParams);
        const parsed = viewSchema.safeParse(query);
        if (!parsed.success || Object.keys(query).length !== url.searchParams.size) throw issue('invalid-request', 400);
        const view = await catalog.read({ ...parsed.data, signal });
        return reply(res, 200, { ...view, policy: await policy.readSettled(parsed.data.workspaceId) });
      }
      if (req.method !== 'PUT') throw issue('invalid-request', 405);
      if (url.searchParams.size) throw issue('invalid-request', 400);
      const parsed = putSchema.safeParse(await json(req));
      if (!parsed.success) throw issue('invalid-request', 400);
      const { workspaceId, sessionId, presetId, name, enabled, revision, scope } = parsed.data;
      const saved = await policy.set({ workspaceId, name, enabled, revision, scope }, async () => {
        const view = await catalog.read({ workspaceId, sessionId, presetId, signal });
        if (!view.rows.some(row => row.name === name && row.mode === 'editable')) throw issue('tools-readonly', 409);
        signal.throwIfAborted();
      });
      if (!enforcer.syncAll()) return reply(res, 503, { error: 'tools-apply-pending', policy: saved });
      let sessionOwned = false;
      if (sessionId && !enabled && !signal.aborted) {
        try {
          const view = await catalog.read({ workspaceId, sessionId, presetId, signal });
          sessionOwned = view.presets.some(preset => preset.id === presetId && preset.isCurrent)
            && view.rows.some(row => row.name === name && row.mode === 'session-owned');
        } catch { /* The durable result remains valid if the view changed. */ }
      }
      return reply(res, 200, { policy: saved, ...(sessionOwned ? { sessionOwned: true } : {}) });
    } catch (error) {
      if (signal.aborted) return;
      if (errors.has(error?.code)) return reply(res, error.status, { error: error.code });
      warn('Workspaces Plus Tools: request failed', error);
      return reply(res, 503, { error: 'unavailable' });
    } finally {
      req.resume();
      res.off('close', abort);
    }
  };
}

export function registerToolPolicyEvents({ on, agents, enforcer }) {
  let pending;
  let syncing = false, closed = false;
  const disposers = [];
  const run = (fn) => {
    if (closed || syncing) return true;
    syncing = true;
    try { return fn(); }
    finally { syncing = false; }
  };
  const syncAll = () => run(() => enforcer.syncAll());
  const sync = (agent) => run(() => enforcer.sync(agent));
  const schedule = () => {
    if (closed || syncing || pending !== undefined) return;
    pending = setImmediate(() => { pending = undefined; syncAll(); });
  };
  function close() {
    closed = true;
    clearImmediate(pending);
    for (const dispose of disposers.splice(0).reverse()) dispose();
  }
  const listen = (event, fn) => disposers.push(on(event, fn));
  try {
    listen('agent/created', ({ agent }) => { sync(agent); });
    listen('subagent/start', ({ id, local }) => {
      const agent = local ? agents.get(id) : undefined;
      if (agent) sync(agent);
    });
    listen('session/event', (session, event) => {
      if (event.type !== 'turn/start') return;
      const agent = agents.get(session.id);
      if (agent?.session === session) sync(agent);
    });
    // Registry changes affect later steps of already-running turns too.
    listen('tools/change', syncAll);
    listen('domain/changed', ({ domain }) => { if (domain === 'workspace') schedule(); });
  } catch (error) { close(); throw error; }
  return { syncAll, close };
}

export async function apply(ctx) {
  const hostRequire = createRequire(ctx.profileContext.installAnchor);
  const toolsRequire = createRequire(hostRequire.resolve('@deepseek-ai/dsh-tools'));
  const { scopeParentOf } = await import(pathToFileURL(toolsRequire.resolve('@deepseek-ai/dsh-scope')).href);
  const registry = ctx.workspaceRegistry;
  const warn = (message) => ctx.logger.warn(message);
  const policy = await openWorkspaceToolPolicy({ storageDomain: ctx.storageDomain, registry });
  const dependencies = { registry, agents: ctx.agents, tools: ctx.tools, scopeParentOf };
  const enforcer = createWorkspaceToolEnforcer({ ...dependencies, policy, getSubagents: () => ctx.get('subagents'), warn });
  const catalog = createToolsCatalog({ ...dependencies, agentPresets: ctx.agentPresets, sessions: ctx.sessions, isMasked: enforcer.isMasked });
  let events, unroute;
  async function close() {
    unroute?.();
    events?.close();
    enforcer.close();
    await policy.close();
  }
  try {
    events = registerToolPolicyEvents({ on: (event, fn) => ctx.on(event, fn), agents: ctx.agents, enforcer });
    events.syncAll();
    unroute = ctx.webServer.register({ kind: 'exact', path: TOOLS_API, handler: workspaceToolsHttp({
      admit: (req) => ctx.connection.admit(req), catalog, policy, enforcer: events, warn,
    }) });
    ctx.effect(() => close, 'workspaces-plus-tools: API and workspace restrictions');
  } catch (error) { await close(); throw error; }
}
