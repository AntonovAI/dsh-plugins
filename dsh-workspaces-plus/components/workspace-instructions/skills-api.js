import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { MAX_ARCHIVE_BYTES, fail, isSkillName } from './skills-format.js';
import { isSkillId } from './skills-worker.js';

import { skillBranchSegments } from './skill-tree.js';

export const SKILLS_API = '/workspaces-plus/api/skills';
const WORKER = fileURLToPath(new URL('./skills-worker-entry.js', import.meta.url));
const MAX_RESULT_BYTES = 16 * 1024 * 1024;
const MAX_JSON_BYTES = 8 * 1024;
const MAX_ACTIVE = 2;
const MAX_ACTIVE_READS = 2;
const READ_TIMEOUT_MS = 5_000;
const MAX_RECEIPTS = 4;
const MAX_STAGED_BYTES = 2 * MAX_ARCHIVE_BYTES;
const RECEIPT_TTL = 2 * 60 * 1000;
const WORKER_TIMEOUT_MS = 30_000;
const BODY_TIMEOUT_MS = 30_000;
const HEX = /^[0-9a-f]{64}$/;
const statuses = new Map([
  ['invalid-request', 400], ['access-denied', 403], ['workspace-not-found', 404], ['directory-changed', 409],
  ['directory-unavailable', 422], ['skill-conflict', 409], ['skill-not-found', 404], ['invalid-archive', 422],
  ['invalid-skill', 422], ['archive-too-large', 413], ['unsupported-file', 422], ['replacement-expired', 409],
  ['busy', 503], ['unavailable', 503],
]);

const isId = (id) => typeof id === 'string' && id.length > 0 && id.length <= 256 && !/[\x00-\x1f\x7f]/.test(id);
const hasHex = (value) => typeof value === 'string' && HEX.test(value);
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const issue = (code, status) => Object.assign(new Error(code), { skillCode: code, ...(status ? { status } : {}) });

function runWorker(input, archive, signal) {
  return new Promise((resolve, reject) => {
    const readOnly = ['list', 'discover', 'load', 'tree'].includes(input.operation);
    if (signal?.aborted) { reject(issue('unavailable')); return; }
    const child = spawn(process.execPath, [WORKER], {
      cwd: input.root, env: process.versions.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {},
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const chunks = [];
    let size = 0;
    let failure;
    // Do not kill on an ordinary UI close once launched: a worker that has
    // begun a directory commit must be allowed to finish or roll it back.
    const abortRead = () => {
      failure = issue('unavailable');
      child.kill('SIGKILL');
    };
    if (readOnly) signal?.addEventListener('abort', abortRead, { once: true });
    const timer = setTimeout(abortRead, WORKER_TIMEOUT_MS);
    child.once('error', (error) => { failure = issue(['ENOENT', 'ENOTDIR'].includes(error.code) ? 'directory-changed' : 'unavailable'); });
    child.stdin.on('error', () => { /* receive final worker status via close */ });
    child.stdout.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_RESULT_BYTES) {
        failure = issue('unavailable');
        child.kill('SIGKILL');
      } else chunks.push(chunk);
    });
    child.once('close', (code) => {
      clearTimeout(timer);
      if (readOnly) signal?.removeEventListener('abort', abortRead);
      if (failure || code !== 0) return reject(failure ?? issue('unavailable'));
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(issue('unavailable')); }
    });
    if (signal?.aborted) { child.stdin.end(); return; }
    child.stdin.write(`${JSON.stringify(input)}\n`);
    child.stdin.end(archive);
  });
}

export function createSkillOperations({ registry, directory, worker = runWorker, receiptTtl = RECEIPT_TTL, onChange = () => {}, onCleanupPending = () => {} }) {
  const receipts = new Map();
  const running = new Map();
  const reading = new Set();
  const shutdown = new AbortController();
  let stagedBytes = 0;
  let activeRequests = 0;
  let closing = false;

  function removeReceipt(token) {
    const receipt = receipts.get(token);
    if (!receipt) return;
    receipts.delete(token);
    clearTimeout(receipt.timer);
    stagedBytes -= receipt.archive.length;
    return receipt;
  }

  function hold(workspaceId, target, collision, archive) {
    if (closing) fail('unavailable');
    if (receipts.size >= MAX_RECEIPTS || stagedBytes + archive.length > MAX_STAGED_BYTES) fail('busy');
    const token = randomBytes(32).toString('hex');
    const receipt = { workspaceId, target: { ...target, id: collision.row.id, revision: collision.row.revision,
      treeVersion: collision.treeVersion }, archive, expires: Date.now() + receiptTtl, timer: null };
    receipt.timer = setTimeout(() => { removeReceipt(token); }, receiptTtl);
    receipt.timer.unref();
    receipts.set(token, receipt);
    stagedBytes += archive.length;
    return token;
  }

  function access(handler) {
    if (closing) fail('unavailable');
    if (activeRequests >= MAX_ACTIVE) fail('busy');
    activeRequests++;
    return Promise.resolve().then(handler).finally(() => { activeRequests--; });
  }

  async function resolveDirectory(workspaceId) {
    try { return await directory(registry, workspaceId); }
    catch (error) { throw issue(statuses.has(error.code) ? error.code : 'unavailable'); }
  }

  async function readCatalog(input, catalog, signal) {
    const timeout = AbortSignal.timeout(READ_TIMEOUT_MS);
    const io = AbortSignal.any(signal ? [shutdown.signal, timeout, signal] : [shutdown.signal, timeout]);
    let localRows = [];
    try {
      const local = await worker(input, undefined, io);
      if (local?.error === 'directory-changed') fail('directory-changed');
      if (Array.isArray(local?.skills) && local.error === undefined) localRows = local.skills;
    } catch (error) {
      if (error?.skillCode === 'directory-changed') throw error;
      // Local metadata is for editing only: it is not the catalog source.
    }
    if (signal?.aborted || closing) fail('unavailable');
    let snapshot = { status: 'unavailable' };
    try {
      if (!io.aborted && catalog) snapshot = await catalog(input.root, localRows, io);
    } catch (error) {
      if (!io.aborted) throw error;
    }
    if (signal?.aborted || closing) fail('unavailable');
    const current = await resolveDirectory(input.workspaceId);
    if (current.root !== input.root || current.rootId !== input.rootId) fail('directory-changed');
    if (signal?.aborted || closing) fail('unavailable');
    return snapshot;
  }

  function run(workspaceId, operation, args, archive, signal, receipt, catalog) {
    if (closing) fail('unavailable');
    if (running.has(workspaceId) || running.size >= MAX_ACTIVE) fail('busy');
    const promise = (async () => {
      const root = await resolveDirectory(workspaceId);
      if (signal?.aborted || closing) fail('unavailable');
      if (receipt && (receipt.target.root !== root.root || receipt.target.rootId !== root.rootId)) fail('skill-conflict');
      const input = { ...root, workspaceId, operation, ...args };
      if (catalog) return { catalog: await readCatalog(input, catalog, signal) };
      const output = await worker(input, archive, signal);
      if (!record(output)) fail('unavailable');
      if (output.error !== undefined) fail(statuses.has(output.error) ? output.error : 'unavailable');
      if (!output.collision) {
        if ((operation === 'delete' && output.deleted === true)
          || (['import', 'replace', 'toggle'].includes(operation) && output.skill)) onChange();
        const { cleanupPending, ...result } = output;
        if (cleanupPending === true && output.skill && ['import', 'replace'].includes(operation)) onCleanupPending();
        return result;
      }
      if (signal?.aborted) fail('unavailable');
      const { collision } = output;
      return { error: 'skill-exists', skill: collision.row, replacementToken: hold(workspaceId, root, collision, archive) };
    })();
    running.set(workspaceId, promise);
    return promise.finally(() => { running.delete(workspaceId); });
  }

  function admitRead(signal, action) {
    if (closing || reading.size >= MAX_ACTIVE_READS) fail('busy');
    const timeout = AbortSignal.timeout(READ_TIMEOUT_MS);
    const io = AbortSignal.any(signal ? [shutdown.signal, timeout, signal] : [shutdown.signal, timeout]);
    const pending = Promise.resolve().then(() => { io.throwIfAborted(); return action(io); });
    reading.add(pending);
    return pending.finally(() => reading.delete(pending));
  }

  function read(workspaceId, operation, { expectedPath, ...args }, signal) {
    return admitRead(signal, async (io) => {
      const root = await directory(registry, workspaceId);
      if (root.root !== expectedPath) fail('directory-changed');
      io.throwIfAborted();
      const output = await worker({ ...root, workspaceId, operation, ...args }, undefined, io);
      io.throwIfAborted();
      if (!record(output) || output.error) fail(statuses.has(output?.error) ? output.error : 'unavailable');
      // A stale registration cannot authorize delivery of a worker result.
      if (registry.get(workspaceId)?.path !== expectedPath) fail('directory-changed');
      return output;
    });
  }

  function tree(workspaceId, locator, catalog, signal) {
    return admitRead(signal, async io => {
      if (!catalog?.resolveTree) fail('unavailable');
      const root = await resolveDirectory(workspaceId);
      const target = await catalog.resolveTree(root.root, locator, io);
      const output = await worker({ ...root, workspaceId, operation: 'tree', target, dir: locator.dir }, undefined, io);
      io.throwIfAborted();
      if (!record(output) || output.error) fail(statuses.has(output?.error) ? output.error : 'unavailable');
      await catalog.resolveTree(root.root, locator, io);
      const current = await resolveDirectory(workspaceId);
      io.throwIfAborted();
      if (current.root !== root.root || current.rootId !== root.rootId) fail('directory-changed');
      return output;
    });
  }

  return {
    access,
    run,
    read,
    tree,
    catalog(workspaceId, readCatalog = async () => ({ status: 'unavailable' }), signal) {
      return run(workspaceId, 'list', {}, undefined, signal, undefined, readCatalog);
    },
    replace(workspaceId, token, signal) {
      const receipt = receipts.get(token);
      if (!receipt || receipt.workspaceId !== workspaceId || receipt.expires <= Date.now()) fail('replacement-expired');
      if (running.has(workspaceId) || running.size >= MAX_ACTIVE) fail('busy');
      removeReceipt(token);
      return run(workspaceId, 'replace', { target: receipt.target }, receipt.archive, signal, receipt);
    },
    cancel(workspaceId, token) {
      if (receipts.get(token)?.workspaceId === workspaceId) removeReceipt(token);
      return { cancelled: true };
    },
    async close() {
      closing = true;
      shutdown.abort();
      for (const token of receipts.keys()) removeReceipt(token);
      await Promise.allSettled([...running.values(), ...reading]);
    },
  };
}

function reply(res, status, value, headers) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
    'x-content-type-options': 'nosniff', ...headers });
  res.end(JSON.stringify(value));
}

async function readBody(req, type, max, oversize = 'invalid-request') {
  const contentType = req.headers['content-type'];
  if (typeof contentType !== 'string' || contentType.split(';', 1)[0].trim().toLowerCase() !== type) {
    throw issue('invalid-request', 415);
  }
  if (req.headers['content-encoding'] && req.headers['content-encoding'] !== 'identity') throw issue('invalid-request', 415);
  if (Number(req.headers['content-length']) > max) fail(oversize);
  const timer = setTimeout(() => { req.destroy(); }, BODY_TIMEOUT_MS);
  timer.unref();
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      const bytes = Buffer.from(chunk);
      if ((size += bytes.length) > max) fail(oversize);
      chunks.push(bytes);
    }
    return Buffer.concat(chunks, size);
  } finally { clearTimeout(timer); }
}

async function readJson(req) {
  const body = await readBody(req, 'application/json', MAX_JSON_BYTES);
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body)); }
  catch { fail('invalid-request'); }
}

function queryWorkspace(url) {
  const ids = url.searchParams.getAll('workspaceId');
  if (url.searchParams.size !== 1 || ids.length !== 1 || !isId(ids[0])) fail('invalid-request');
  return ids[0];
}

export function skillsHttp({ admit, operations, catalog, warn = () => {} }) {
  const paths = new Map([[SKILLS_API, ['GET', 'PATCH', 'DELETE']], [`${SKILLS_API}/import`, ['POST']],
    [`${SKILLS_API}/replace`, ['POST', 'DELETE']], [`${SKILLS_API}/tree`, ['GET']]]);
  return async (req, res) => {
    const abort = new AbortController();
    const disconnected = () => abort.abort();
    req.once('aborted', disconnected);
    res.once?.('close', disconnected);
    try {
      const admission = admit(req);
      if ('rejection' in admission || admission.peer.principal.kind !== 'owner') {
        req.resume();
        return reply(res, admission.rejection ?? 403, { error: 'access-denied' });
      }
      const url = new URL(req.url, 'http://localhost');
      const methods = paths.get(url.pathname);
      if (!methods) { req.resume(); return reply(res, 404, { error: 'invalid-request' }); }
      if (!methods.includes(req.method)) { req.resume(); return reply(res, 405, { error: 'invalid-request' }, { allow: methods.join(', ') }); }
      await operations.access(async () => {
        const signal = abort.signal;
        if (url.pathname === `${SKILLS_API}/tree`) {
          req.resume();
          const params = url.searchParams;
          const keys = ['workspaceId', 'name', 'key', 'dir'];
          if (params.size !== keys.length || keys.some(key => params.getAll(key).length !== 1)) fail('invalid-request');
          const [workspaceId, name, key, dir] = keys.map(key => params.get(key));
          if (!isId(workspaceId) || name.length > 255 || !isSkillName(name) || !hasHex(key)) fail('invalid-request');
          skillBranchSegments(dir);
          return reply(res, 200, await operations.tree(workspaceId, { name, key, dir }, catalog, signal));
        }
        if (url.pathname === SKILLS_API && req.method === 'GET') {
          req.resume();
          const workspaceId = queryWorkspace(url);
          return reply(res, 200, await operations.catalog(workspaceId, catalog, signal));
        }
        if (url.pathname === `${SKILLS_API}/import`) {
          const workspaceId = queryWorkspace(url);
          const archive = await readBody(req, 'application/zip', MAX_ARCHIVE_BYTES, 'archive-too-large');
          const output = await operations.run(workspaceId, 'import', {}, archive, signal);
          return reply(res, output.error === 'skill-exists' ? 409 : 201, output);
        }
        if (url.searchParams.size) fail('invalid-request');
        const body = await readJson(req);
        if (!record(body) || !isId(body.workspaceId)) fail('invalid-request');
        if (url.pathname === SKILLS_API) {
          const { workspaceId, id, revision } = body;
          if (!isSkillId(id) || !hasHex(revision)) fail('invalid-request');
          if (req.method === 'DELETE') {
            if (Object.keys(body).length !== 3) fail('invalid-request');
            return reply(res, 200, await operations.run(workspaceId, 'delete', { id, revision }, undefined, signal));
          }
          const keys = ['disableModelInvocation', 'userInvocable'].filter((key) => Object.hasOwn(body, key));
          if (keys.length !== 1 || typeof body[keys[0]] !== 'boolean' || Object.keys(body).length !== 4) fail('invalid-request');
          return reply(res, 200, await operations.run(workspaceId, 'toggle', { id, revision, key: keys[0],
            value: body[keys[0]] }, undefined, signal));
        }
        const { workspaceId, replacementToken } = body;
        if (Object.keys(body).length !== 2 || !hasHex(replacementToken)) fail('invalid-request');
        return reply(res, 200, req.method === 'DELETE' ? operations.cancel(workspaceId, replacementToken)
          : await operations.replace(workspaceId, replacementToken, signal));
      });
    } catch (error) {
      req.resume();
      if (abort.signal.aborted) return;
      if (statuses.has(error?.skillCode)) return reply(res, error.status ?? statuses.get(error.skillCode), { error: error.skillCode });
      if (!res.destroyed) {
        warn('Workspaces Plus Skills: request could not be completed');
        reply(res, 500, { error: 'unavailable' });
      }
    } finally {
      req.off('aborted', disconnected);
      res.off?.('close', disconnected);
    }
  };
}
