import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isSourceName, MAX_SOURCE_BYTES, sourceIssue, sourceRevision } from './sources-format.js';

export const SOURCES_API = '/workspaces-plus/api/sources';
export const SOURCES_DOWNLOAD_API = `${SOURCES_API}/download`;
const WORKER = fileURLToPath(new URL('./sources-worker-entry.js', import.meta.url));
// Up to 1024 names of 255 bytes, doubled by quote escaping and present in
// both `name` and `relativePath`, plus fixed row metadata.
const MAX_JSON = 2 * 1024 * 1024;
const MAX_ACTIVE = 2;
const TIMEOUT_MS = 30_000;
const jsonType = 'application/json';
const bytesType = 'application/octet-stream';
const statuses = new Map([
  ['invalid-request', 400], ['access-denied', 403], ['workspace-not-found', 404], ['source-not-found', 404],
  ['directory-changed', 409], ['source-conflict', 409], ['source-exists', 409], ['source-too-large', 413],
  ['directory-unavailable', 422], ['unsupported-file', 422], ['too-many-sources', 422],
  ['busy', 503], ['unavailable', 503],
]);
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isWorkspaceId = (id) => typeof id === 'string' && id.length > 0 && id.length <= 256 && !/[\x00-\x1f\x7f]/.test(id);
const fail = (code, status) => { throw sourceIssue(code, status); };

function runWorker(input, bytes, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(sourceIssue('unavailable')); return; }
    const child = spawn(process.execPath, [WORKER], { cwd: input.root,
      env: process.versions.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {}, stdio: ['pipe', 'pipe', 'ignore'] });
    const readOnly = input.operation === 'list' || input.operation === 'download';
    let failure;
    const stop = () => { failure = sourceIssue('unavailable'); child.kill('SIGKILL'); };
    // An admitted mutation must finish or clean up its transaction, even if the UI disconnects.
    if (readOnly) signal.addEventListener('abort', stop, { once: true });
    const timer = setTimeout(stop, TIMEOUT_MS);
    timer.unref();
    const chunks = [];
    let size = 0;
    child.once('error', (error) => { failure = sourceIssue(['ENOENT', 'ENOTDIR'].includes(error.code) ? 'directory-changed' : 'unavailable'); });
    child.stdin.on('error', () => { /* receive final worker status via close */ });
    child.stdout.on('data', (chunk) => {
      if ((size += chunk.length) > (input.operation === 'download' ? MAX_SOURCE_BYTES + MAX_JSON : MAX_JSON)) stop();
      else chunks.push(chunk);
    });
    child.once('close', (code) => {
      clearTimeout(timer);
      if (readOnly) signal.removeEventListener('abort', stop);
      if (failure || code !== 0) { reject(failure ?? sourceIssue('unavailable')); return; }
      try {
        const body = Buffer.concat(chunks, size);
        const end = body.indexOf(10);
        if (end < 0 || end >= MAX_JSON) throw new Error('invalid worker frame');
        const result = JSON.parse(body.subarray(0, end).toString('utf8'));
        if (!record(result)) throw new Error('invalid worker result');
        if (input.operation === 'download' && !result.error) {
          result.bytes = body.subarray(end + 1);
          if (result.bytes.length > MAX_SOURCE_BYTES) throw new Error('oversize worker result');
        }
        resolve(result);
      } catch { reject(sourceIssue('unavailable')); }
    });
    child.stdin.write(`${JSON.stringify(input)}\n`);
    child.stdin.end(bytes);
  });
}

export function createSourceOperations({ registry, directory, worker = runWorker }) {
  const requests = new Set();
  const running = new Map();
  const shutdown = new AbortController();

  function access(handler, signal) {
    if (shutdown.signal.aborted) fail('unavailable');
    if (requests.size >= MAX_ACTIVE) fail('busy');
    const io = AbortSignal.any(signal ? [shutdown.signal, signal] : [shutdown.signal]);
    const pending = Promise.resolve().then(() => handler(io));
    requests.add(pending);
    return pending.finally(() => requests.delete(pending));
  }

  function run(workspaceId, operation, { name, revision } = {}, bytes, signal) {
    if (!isWorkspaceId(workspaceId) || !['list', 'upload', 'delete', 'download'].includes(operation)
      || (operation !== 'list' && !isSourceName(name)) || (operation === 'delete' && !sourceRevision(revision))) fail('invalid-request');
    if (operation === 'upload' && !Buffer.isBuffer(bytes)) fail('invalid-request');
    if (operation === 'upload' && bytes.length > MAX_SOURCE_BYTES) fail('source-too-large');
    if (shutdown.signal.aborted || signal?.aborted) fail('unavailable');
    if (running.has(workspaceId) || running.size >= MAX_ACTIVE) fail('busy');
    const io = AbortSignal.any(signal ? [shutdown.signal, signal] : [shutdown.signal]);
    const pending = (async () => {
      const target = await directory(registry, workspaceId).catch((error) => { fail(statuses.has(error.code) ? error.code : 'unavailable'); });
      if (io.aborted) fail('unavailable');
      const result = await worker({ ...target, workspaceId, operation, name, revision }, bytes, io);
      if (!record(result) || result.error !== undefined) fail(statuses.has(result?.error) ? result.error : 'unavailable');
      if (registry.get(workspaceId)?.path !== target.root) fail('directory-changed');
      return result;
    })();
    running.set(workspaceId, pending);
    return pending.finally(() => running.delete(workspaceId));
  }

  return { access, run, async close() {
    shutdown.abort();
    await Promise.allSettled([...requests, ...running.values()]);
  } };
}

const portableHeaders = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
function reply(res, status, value, headers) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, { ...portableHeaders, 'content-type': `${jsonType}; charset=utf-8`, ...headers });
  res.end(JSON.stringify(value));
}

function attachment(name) {
  const fallback = name.replace(/[^\x20-\x7e]|["\\%]/g, '_');
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

async function readBody(req, type, max, signal, oversize = 'invalid-request') {
  const contentType = req.headers['content-type'];
  if (typeof contentType !== 'string' || contentType.split(';', 1)[0].trim().toLowerCase() !== type
    || (req.headers['content-encoding'] && req.headers['content-encoding'] !== 'identity')) fail('invalid-request', 415);
  if (Number(req.headers['content-length']) > max) fail(oversize);
  if (signal.aborted) fail('unavailable');
  const cancel = () => req.destroy();
  signal.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(cancel, TIMEOUT_MS);
  timer.unref();
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      if ((size += chunk.length) > max) fail(oversize);
      chunks.push(chunk);
    }
    if (signal.aborted) fail('unavailable');
    return Buffer.concat(chunks, size);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

function decodeJson(bytes) {
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { fail('invalid-request'); }
}

function parseQuery(url, withName) {
  const params = url.searchParams;
  const workspaceId = params.get('workspaceId');
  const name = withName ? params.get('name') : undefined;
  if (params.size !== (withName ? 2 : 1) || !isWorkspaceId(workspaceId) || (withName && !isSourceName(name))) fail('invalid-request');
  return { workspaceId, name };
}

export function sourcesHttp({ admit, operations, warn = () => {} }) {
  return async (req, res) => {
    const disconnected = new AbortController();
    const abort = () => disconnected.abort();
    req.once('aborted', abort);
    res.once?.('close', abort);
    try {
      const admission = admit(req);
      if ('rejection' in admission || admission.peer.principal.kind !== 'owner') fail('access-denied', admission.rejection ?? 403);
      let url;
      try { url = new URL(req.url, 'http://localhost'); }
      catch { fail('invalid-request'); }
      const file = url.pathname === SOURCES_DOWNLOAD_API;
      if (!file && url.pathname !== SOURCES_API) fail('invalid-request', 404);
      const methods = file ? ['GET'] : ['GET', 'POST', 'DELETE'];
      if (!methods.includes(req.method)) {
        req.resume();
        return reply(res, 405, { error: 'invalid-request' }, { allow: methods.join(', ') });
      }
      await operations.access(async (signal) => {
        if (req.method === 'GET') {
          req.resume();
          const { workspaceId, name } = parseQuery(url, file);
          const result = await operations.run(workspaceId, file ? 'download' : 'list', { name }, undefined, signal);
          if (!file) return reply(res, 200, result);
          if (res.destroyed || res.writableEnded || signal.aborted) return;
          res.writeHead(200, { ...portableHeaders, 'content-type': bytesType, 'content-length': result.bytes.length,
            'content-disposition': attachment(name), 'content-security-policy': "sandbox; default-src 'none'" });
          return res.end(result.bytes);
        }
        if (req.method === 'POST') {
          const { workspaceId, name } = parseQuery(url, true);
          const bytes = await readBody(req, bytesType, MAX_SOURCE_BYTES, signal, 'source-too-large');
          return reply(res, 201, await operations.run(workspaceId, 'upload', { name }, bytes, signal));
        }
        if (url.searchParams.size) fail('invalid-request');
        const payload = decodeJson(await readBody(req, jsonType, 8192, signal));
        if (!record(payload) || Object.keys(payload).length !== 3 || !isWorkspaceId(payload.workspaceId)
          || !isSourceName(payload.name) || !sourceRevision(payload.revision)) fail('invalid-request');
        return reply(res, 200, await operations.run(payload.workspaceId, 'delete', payload, undefined, signal));
      }, disconnected.signal);
    } catch (error) {
      req.resume();
      const code = error.sourceCode;
      if (statuses.has(code)) return reply(res, error.status ?? statuses.get(code), { error: code });
      if (!res.destroyed && !disconnected.signal.aborted) {
        warn('Workspaces Plus Sources: request could not be completed');
        return reply(res, 503, { error: 'unavailable' });
      }
    } finally {
      req.off('aborted', abort);
      res.off?.('close', abort);
    }
  };
}
