import { spawn } from 'node:child_process';
import { lstat, realpath } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAX_JSON_BYTES, MAX_TEXT_BYTES } from './limits.js';
import { openWorkspacePreferences, PREFERENCES_API, preferencesHttp } from './preferences.js';
import { createSkillOperations, SKILLS_API, skillsHttp } from './skills-api.js';
import { createSkillInheritance } from './skills-inheritance.js';
import { createWorkspaceSkillCatalog } from './skill-catalog.js';
import { applyWorkspaceSessionDefault } from './session-defaults.js';
import { createProjectStructureRuntime } from './project-structure-runtime.js';
import { createSourceOperations, SOURCES_API, SOURCES_DOWNLOAD_API, sourcesHttp } from './sources-api.js';

export const name = 'workspaces-plus-instructions';
export const inject = ['connection', 'webServer', 'workspaceRegistry'];
export const API = '/workspaces-plus/api/instructions';
const WORKER = fileURLToPath(new URL('./worker-entry.js', import.meta.url));
const WORKER_TIMEOUT_MS = 10_000;
const REVISION = /^[0-9a-f]{64}$/;
const statuses = new Map([
  ['invalid-request', 400], ['access-denied', 403], ['workspace-not-found', 404],
  ['directory-changed', 409], ['instructions-conflict', 409], ['file-too-large', 413],
  ['unsupported-file', 422], ['invalid-encoding', 422], ['directory-unavailable', 422],
  ['unavailable', 503],
]);

function issue(code, status) {
  return Object.assign(new Error(code), { code, status });
}

const isId = (id) => typeof id === 'string' && id.length > 0 && id.length <= 256 && !/[\x00-\x1f\x7f]/.test(id);
function validatedSave(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length !== 3
    || !isId(data.workspaceId) || typeof data.text !== 'string' || typeof data.revision !== 'string'
    || !REVISION.test(data.revision)) throw issue('invalid-request');
  if (Buffer.byteLength(data.text) > MAX_TEXT_BYTES) throw issue('file-too-large');
  if (!data.text.isWellFormed()) throw issue('invalid-encoding');
  return { workspaceId: data.workspaceId, text: data.text, revision: data.revision };
}

async function directory(registry, workspaceId) {
  const workspace = registry.get(workspaceId);
  if (!workspace) throw issue('workspace-not-found');
  const root = workspace.path;
  if (typeof root !== 'string' || !isAbsolute(root) || root.includes('\0')) throw issue('directory-unavailable');
  const probed = await lstat(root, { bigint: true }).catch(() => { throw issue('directory-unavailable'); });
  if (!probed.isDirectory() || await realpath(root).catch(() => null) !== root) throw issue('directory-changed');
  const current = registry.get(workspaceId);
  if (!current) throw issue('workspace-not-found');
  if (current.path !== root) throw issue('directory-changed');
  return { root, rootId: `${probed.dev}:${probed.ino}` };
}

function runWorker(input) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [WORKER], {
      cwd: input.root,
      env: process.versions.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {},
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const chunks = [];
    let size = 0;
    let failure;
    const timer = setTimeout(() => {
      failure = issue('unavailable');
      child.kill('SIGKILL');
    }, WORKER_TIMEOUT_MS);
    child.once('error', (error) => {
      failure = issue(['ENOENT', 'ENOTDIR'].includes(error.code) ? 'directory-changed' : 'unavailable');
    });
    child.stdin.on('error', () => { /* receive the final failure/exit through close */ });
    child.stdout.on('data', (bytes) => {
      size += bytes.length;
      if (size > MAX_JSON_BYTES) {
        failure = issue('unavailable');
        child.kill('SIGKILL');
      } else chunks.push(bytes);
    });
    child.once('close', (code) => {
      clearTimeout(timer);
      if (failure || code !== 0) return reject(failure ?? issue('unavailable'));
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(issue('unavailable')); }
    });
    child.stdin.end(JSON.stringify(input));
  });
}

export function createInstructionOperations({ registry, worker = runWorker }) {
  const tails = new Map();
  let closing = false;

  function run(workspaceId, mutation) {
    if (!isId(workspaceId)) return Promise.reject(issue('invalid-request'));
    if (closing) return Promise.reject(issue('unavailable'));
    const operation = (tails.get(workspaceId) ?? Promise.resolve()).then(async () => {
      if (closing) throw issue('unavailable');
      const target = await directory(registry, workspaceId);
      if (closing) throw issue('unavailable');
      const snapshot = await worker({ ...mutation, ...target, workspaceId });
      if (snapshot?.error) throw issue(statuses.has(snapshot.error) ? snapshot.error : 'unavailable');
      return snapshot;
    });
    const tail = operation.catch(() => {});
    tails.set(workspaceId, tail);
    void tail.then(() => { if (tails.get(workspaceId) === tail) tails.delete(workspaceId); });
    return operation;
  }

  return {
    read: (workspaceId) => run(workspaceId),
    async save(data) {
      const { workspaceId, ...mutation } = validatedSave(data);
      return run(workspaceId, mutation);
    },
    async close() {
      closing = true;
      await Promise.all(tails.values());
    },
  };
}

function reply(res, status, value, headers) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
    'x-content-type-options': 'nosniff', ...headers });
  res.end(JSON.stringify(value));
}

async function readJson(req) {
  if (typeof req.headers['content-type'] !== 'string' || !/^application\/json(?:\s*;|\s*$)/i.test(req.headers['content-type'])) {
    throw issue('invalid-request', 415);
  }
  if (Number(req.headers['content-length']) > MAX_JSON_BYTES) throw issue('file-too-large');
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.from(chunk);
    size += bytes.length;
    if (size > MAX_JSON_BYTES) throw issue('file-too-large');
    chunks.push(bytes);
  }
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))); }
  catch { throw issue('invalid-request'); }
}

export function instructionsHttp({ admit, operations, warn = () => {} }) {
  return async (req, res) => {
    try {
      const admission = admit(req);
      if ('rejection' in admission || admission.peer.principal.kind !== 'owner') {
        req.resume();
        return reply(res, admission.rejection ?? 403, { error: 'access-denied' });
      }
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname !== API) {
        req.resume();
        return reply(res, 404, { error: 'invalid-request' });
      }
      if (req.method === 'GET') {
        req.resume();
        const ids = url.searchParams.getAll('workspaceId');
        if (ids.length !== 1 || url.searchParams.size !== 1 || !isId(ids[0])) throw issue('invalid-request');
        return reply(res, 200, await operations.read(ids[0]));
      }
      if (req.method === 'PUT') {
        if (url.searchParams.size) throw issue('invalid-request');
        const input = validatedSave(await readJson(req));
        if (res.destroyed) return;
        return reply(res, 200, await operations.save(input));
      }
      req.resume();
      return reply(res, 405, { error: 'invalid-request' }, { allow: 'GET, PUT' });
    } catch (error) {
      req.resume();
      if (statuses.has(error?.code)) {
        return reply(res, error.status ?? statuses.get(error.code), { error: error.code });
      }
      warn('Workspaces Plus Instructions: request could not be completed');
      return reply(res, 500, { error: 'unavailable' });
    }
  };
}

export function apply(ctx) {
  const operations = createInstructionOperations({ registry: ctx.workspaceRegistry });
  const registry = ctx.workspaceRegistry;
  const skillOperations = createSkillOperations({ registry, directory, onChange: () => inheritance.invalidate(),
    onCleanupPending: () => ctx.logger.warn('Workspaces Plus Skills: installation succeeded, but temporary files could not be removed') });
  const inheritance = createSkillInheritance({ registry, read: skillOperations.read });
  // The dialog stays usable in compositions without a skill registry.
  ctx.inject(['skills'], (scope) => {
    scope.skills.registerProvider(inheritance.provider);
    // The durable roster is published after the domain write resolves. Check
    // it after that continuation, and ignore title, order and session churn.
    const roster = () => JSON.stringify(registry.list().map(({ id, path }) => JSON.stringify([id, path])).sort());
    let last = roster();
    let pending;
    scope.on('domain/changed', ({ domain }) => {
      if (domain !== 'workspace' || pending !== undefined) return;
      pending = setImmediate(() => {
        pending = undefined;
        const next = roster();
        if (next === last) return;
        last = next;
        inheritance.invalidate();
      });
    });
    scope.effect(() => () => clearImmediate(pending), 'workspaces-plus: workspace roster');
  });
  const admit = (req) => ctx.connection.admit(req);
  const warn = (message) => ctx.logger.warn(message);
  ctx.effect(() => {
    const unroute = ctx.webServer.register({ kind: 'exact', path: API, handler: instructionsHttp({
      admit, operations, warn,
    }) });
    return async () => {
      unroute();
      await operations.close();
    };
  }, 'workspaces-plus-instructions: host');
  ctx.effect(() => {
    const catalog = createWorkspaceSkillCatalog({ getSkills: () => ctx.get('skills'), getAgentPresets: () => ctx.get('agentPresets') });
    const handler = skillsHttp({ admit, operations: skillOperations, catalog, warn });
    const unregister = [SKILLS_API, `${SKILLS_API}/import`, `${SKILLS_API}/replace`, `${SKILLS_API}/tree`]
      .map((path) => ctx.webServer.register({ kind: 'exact', path, handler }));
    return async () => {
      unregister.forEach((dispose) => dispose());
      await skillOperations.close();
    };
  }, 'workspaces-plus-instructions: skills');
  ctx.effect(() => {
    const sourceOperations = createSourceOperations({ registry, directory });
    const handler = sourcesHttp({ admit, operations: sourceOperations, warn });
    const unregister = [SOURCES_API, SOURCES_DOWNLOAD_API].map((path) => ctx.webServer.register({ kind: 'exact', path, handler }));
    return async () => {
      unregister.forEach((dispose) => dispose());
      await sourceOperations.close();
    };
  }, 'workspaces-plus-instructions: sources');
  const preferenceScope = ctx.inject(['storageDomain'], async (scope) => {
    const preferences = await openWorkspacePreferences({ storageDomain: scope.storageDomain, registry,
      getMemory: () => scope.get('workspacesPlusMemory') });
    scope.provide('workspacesPlusPreferences', preferences);
    try {
      scope.effect(() => {
        const unroute = scope.webServer.register({ kind: 'exact', path: PREFERENCES_API,
          handler: preferencesHttp({ admit, operations: preferences, warn }) });
        return async () => {
          unroute();
          await preferences.close();
        };
      }, 'workspaces-plus-instructions: preferences');
      scope.inject(['systemPrompt'], (runtimeScope) => {
        const runtime = createProjectStructureRuntime({ registry, preferences, warn });
        runtimeScope.on('system-prompt/assemble', runtime.prepare);
      });
      scope.inject(['permissionPresets'], (permissionScope) => {
        permissionScope.on('agent/created', (event) => {
          try {
            applyWorkspaceSessionDefault(event, { registry, preferences, permissionPresets: permissionScope.permissionPresets });
          } catch {
            warn('Workspaces Plus Preferences: could not initialize the workspace sandbox mode');
          }
        });
      });
    } catch (error) {
      await preferences.close();
      throw error;
    }
  });
  return preferenceScope?.await().then(() => {});
}
