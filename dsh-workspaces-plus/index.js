import { homedir } from 'node:os';
import { realpath } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';
import { z } from 'zod';
import { absoluteDirectory, createWorkspaceOperations, WorkspaceIssue } from './workspaces.js';

export const name = 'workspaces-plus';
export const inject = ['connection', 'webServer', 'workspaceRegistry', 'storageDomain'];
const API = '/workspaces-plus/api';
const MAX_BYTES = 16 * 1024;
const createInput = z.strictObject({ title: z.string().max(512), parentWorkspaceId: z.string().min(1).max(256).optional() });
const settingsInput = z.strictObject({ directory: z.string(), revision: z.number().int().nonnegative() });
const storedSettings = settingsInput.refine((value) => absoluteDirectory(value.directory));
const recoverInput = z.strictObject({ ticket: z.uuid() });
const statuses = {
  'invalid-title': 400, 'invalid-directory': 400, 'invalid-request': 400,
  'access-denied': 403, 'parent-not-found': 404, 'recovery-expired': 410,
  'directory-exists': 409, 'path-occupied': 409, 'directory-changed': 409,
  'settings-conflict': 409, 'directory-unavailable': 422, 'registration-failed': 502,
};

function send(res, status, value) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(JSON.stringify(value));
}

async function json(req) {
  if (!/^application\/json(?:\s*;|\s*$)/i.test(req.headers['content-type'] ?? '')) {
    throw Object.assign(new WorkspaceIssue('invalid-request'), { status: 415 });
  }
  if (Number(req.headers['content-length']) > MAX_BYTES) {
    throw Object.assign(new WorkspaceIssue('invalid-request'), { status: 413 });
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.from(chunk);
    length += bytes.length;
    if (length > MAX_BYTES) throw Object.assign(new WorkspaceIssue('invalid-request'), { status: 413 });
    chunks.push(bytes);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new WorkspaceIssue('invalid-request'); }
}

function decode(schema, data) {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new WorkspaceIssue('invalid-request');
  return parsed.data;
}

export function workspaceHttp({ admit, operations, warn }) {
  return async (req, res) => {
    try {
      const admission = admit(req);
      if ('rejection' in admission || admission.peer.principal.kind !== 'owner') {
        req.resume();
        return send(res, admission.rejection ?? 403, { error: 'access-denied' });
      }
      const path = new URL(req.url, 'http://localhost').pathname;
      if (req.method === 'GET' && path === `${API}/settings`) return send(res, 200, operations.getSettings());
      if (req.method === 'PUT' && path === `${API}/settings`) {
        return send(res, 200, await operations.saveSettings(decode(settingsInput, await json(req))));
      }
      if (req.method === 'POST' && path === `${API}/create`) {
        return send(res, 200, await operations.create(decode(createInput, await json(req))));
      }
      if (req.method === 'POST' && path === `${API}/recover`) {
        return send(res, 200, await operations.recover(decode(recoverInput, await json(req))));
      }
      req.resume();
      return send(res, 404, { error: 'invalid-request' });
    } catch (error) {
      req.resume();
      if (res.destroyed || res.writableEnded) return;
      if (error instanceof WorkspaceIssue) {
        return send(res, error.status ?? statuses[error.code] ?? 500, { error: error.code, ...error.details });
      }
      warn('Workspaces Plus: request could not be completed');
      return send(res, 500, { error: 'unavailable' });
    }
  };
}

export function workspaceTool(operations, sandbox) {
  return {
    name: 'workspaces_plus_create',
    description: 'Create a named DSH workspace or retry its failed registration. Respects the current session’s write boundary. Changing the common directory or adopting an unregistered folder after a conflict is user-only.',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: {
        title: { type: 'string', description: 'Display title for a new workspace.' },
        parentWorkspaceId: { type: 'string', description: 'Optional registered parent ID; otherwise uses the common directory.' },
        ticket: { type: 'string', description: 'Use alone to retry registration, or to adopt a conflicting directory after the user confirms.' },
      },
    },
    output: {
      schema: { type: 'object', properties: {
        workspaceId: { type: 'string' }, path: { type: 'string' }, title: { type: 'string' },
        error: { type: 'string' }, ticket: { type: 'string' },
      } },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    async execute(args, execution) {
      const permit = async (target) => {
        execution.signal.throwIfAborted();
        if (!execution.agent?.session) throw new WorkspaceIssue('access-denied');
        const policy = sandbox.resolve({ session: execution.agent.session });
        if (policy.mode === 'read-only') throw new WorkspaceIssue('access-denied');
        if (policy.mode === 'danger-full-access') return;
        // Do not honor other grants here: a tool cannot use this plugin to
        // write or register a directory outside this session's own workspace.
        try {
          const root = await realpath(policy.workspaceRoot);
          const base = await realpath(target);
          const rel = relative(root, base);
          if (base === target && (rel === '' || !isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${sep}`))) return;
        } catch { /* missing, unreadable, or changed path */ }
        throw new WorkspaceIssue('access-denied');
      };
      try {
        if (args && Object.hasOwn(args, 'ticket')) return await operations.recover(decode(recoverInput, args), { permit });
        return await operations.create(decode(createInput, args), { permit });
      } catch (error) {
        if (!(error instanceof WorkspaceIssue)) throw error;
        // Tickets that would adopt a pre-existing, unregistered directory
        // remain user-only. The agent may retry its own failed registration.
        const { ticket, ...details } = error.details;
        return { error: error.code, ...details, ...(error.code === 'registration-failed' && ticket ? { ticket } : {}) };
      }
    },
  };
}

export async function apply(ctx) {
  const dataHome = process.env.DSH_HOME || join(homedir(), '.dsh');
  // The host creates DSH_HOME before loading bundles. Do not write to the
  // installation or alter the profile configuration directly.
  const defaultDirectory = join(await realpath(dataHome), 'workspaces');
  const domain = await ctx.storageDomain.open({
    name: 'workspaces_plus_settings', version: 1,
    global: { schema: storedSettings, initial: { directory: defaultDirectory, revision: 0 } },
    tables: {},
  });
  const operations = createWorkspaceOperations({ settings: domain.global, registry: ctx.workspaceRegistry, defaultDirectory });
  try {
    const unroute = ctx.webServer.register({ kind: 'prefix', path: API, handler: workspaceHttp({
      admit: (req) => ctx.connection.admit(req), operations, warn: (message) => ctx.logger.warn(message),
    }) });
    ctx.effect(() => async () => {
      unroute();
      await operations.drain();
      await domain.close();
    }, 'workspaces-plus: host');
  } catch (error) {
    await domain.close();
    throw error;
  }
  ctx.inject(['tools', 'sandboxPolicy'], (scope) => {
    scope.effect(() => scope.tools.register(workspaceTool(operations, scope.sandboxPolicy)), 'workspaces-plus: tool');
  });
}
