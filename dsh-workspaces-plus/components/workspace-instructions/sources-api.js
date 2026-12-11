import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isSourceName, SOURCE_CHUNK_BYTES, SOURCE_TEMP_PREFIX, sourceIssue, sourceRevision } from './sources-format.js';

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
  ['source-no-space', 507], ['busy', 503], ['unavailable', 503],
]);
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isWorkspaceId = (id) => typeof id === 'string' && id.length > 0 && id.length <= 256 && !/[\x00-\x1f\x7f]/.test(id);
const fail = (code, status) => { throw sourceIssue(code, status); };

async function runWorker(input, body, signal, { idleMs = TIMEOUT_MS, graceMs = 5000 } = {}) {
  if (signal.aborted) fail('unavailable');
  const child = spawn(process.execPath, [WORKER], { cwd: input.root,
    env: process.versions.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {}, stdio: ['pipe', 'pipe', 'ignore'] });
  let failure, idle, hardStop, forced = false, stage, allowBody;
  const ready = new Promise(resolve => { allowBody = resolve; });
  const stageName = input.operation === 'upload' ? `${SOURCE_TEMP_PREFIX}${child.pid}-${randomUUID()}.upload` : undefined;
  const abort = new AbortController();
  function stop() {
    if (abort.signal.aborted) return;
    abort.abort();
    // EOF without a terminal frame rejects a partial upload and lets the worker clean up.
    child.stdin.destroy();
    child.stdout.destroy();
    hardStop = setTimeout(() => { forced = child.kill('SIGKILL'); }, graceMs);
    hardStop.unref();
  }
  function touch() {
    clearTimeout(idle);
    if (!abort.signal.aborted) { idle = setTimeout(stop, idleMs); idle.unref(); }
  }
  signal.addEventListener('abort', stop, { once: true });
  child.stdin.on('error', () => { /* An early worker response can close its input. */ });
  child.on('error', error => { failure = sourceIssue(['ENOENT', 'ENOTDIR'].includes(error.code) ? 'directory-changed' : 'unavailable'); });
  const closed = new Promise(resolve => child.once('close', code => {
    clearTimeout(idle); clearTimeout(hardStop);
    signal.removeEventListener('abort', stop);
    abort.abort();
    allowBody(false);
    resolve(code);
  }));
  async function send(bytes) {
    if (abort.signal.aborted || child.stdin.destroyed) fail('unavailable');
    if (!child.stdin.write(bytes)) await once(child.stdin, 'drain', { signal: abort.signal });
    touch();
  }
  touch();
  const sending = (async () => {
    try {
      await send(`${JSON.stringify({ ...input, stageName })}\n`);
      if (body !== undefined) {
        if (!await ready) return;
        for await (const value of body) {
          const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value);
          for (let offset = 0; offset < bytes.length; offset += SOURCE_CHUNK_BYTES) {
            const chunk = bytes.subarray(offset, offset + SOURCE_CHUNK_BYTES);
            const frame = Buffer.allocUnsafe(chunk.length + 4);
            frame.writeUInt32BE(chunk.length);
            chunk.copy(frame, 4);
            await send(frame);
          }
        }
        if (signal.aborted) fail('unavailable');
        await send(Buffer.alloc(4));
      }
      child.stdin.end();
    } catch { child.stdin.destroy(); }
  })();
  const stdout = child.stdout[Symbol.asyncIterator]();
  try {
    let headers = [];
    let size = 0, leftover, result;
    let remainder;
    while (true) {
      const { value, done } = remainder?.length ? { value: remainder, done: false } : await stdout.next();
      remainder = undefined;
      if (done) fail('unavailable');
      touch();
      const end = value.indexOf(10);
      const part = end < 0 ? value : value.subarray(0, end);
      size += part.length;
      if (size >= MAX_JSON) fail('unavailable');
      headers.push(part);
      if (end < 0) continue;
      result = JSON.parse(Buffer.concat(headers, size).toString('utf8'));
      leftover = value.subarray(end + 1);
      if (result?.stage && stageName && !stage) {
        stage = result.stage;
        await send(Buffer.from([1]));
        allowBody(true);
        remainder = leftover;
        headers = [];
        size = 0;
        continue;
      }
      break;
    }
    if (!record(result)) fail('unavailable');
    if (input.operation === 'download' && !result.error) {
      if (!Number.isSafeInteger(result.length) || result.length < 0) fail('unavailable');
      return { length: result.length, closed, cancel: stop, stream: (async function* () {
        // Hold the final chunk until the worker has checked that the file stayed unchanged.
        let pending = leftover, count = leftover.length;
        try {
          while (true) {
            const { value, done } = await stdout.next();
            if (done) break;
            touch();
            count += value.length;
            if (count > result.length) fail('unavailable');
            if (pending.length) yield pending;
            pending = value;
          }
          if (await closed !== 0 || count !== result.length) fail('source-conflict');
          if (pending.length) yield pending;
        } finally { stop(); await closed; }
      })() };
    }
    if (leftover.length || !(await stdout.next()).done || await closed !== 0) fail('unavailable');
    if (!result.error) await sending;
    return result;
  } catch (error) {
    stop();
    await closed;
    if (forced && stage) {
      const cleanup = spawn(process.execPath, [WORKER], { cwd: input.root,
        env: process.versions.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {}, stdio: ['pipe', 'ignore', 'ignore'] });
      cleanup.stdin.on('error', () => {});
      cleanup.on('error', () => {});
      const exited = new Promise(resolve => cleanup.once('close', resolve));
      const timer = setTimeout(() => cleanup.kill('SIGKILL'), graceMs);
      cleanup.stdin.end(`${JSON.stringify({ ...input, operation: 'cleanup-stage', stageName, stage })}\n`);
      try { await exited; } finally { clearTimeout(timer); }
    }
    throw failure ?? error;
  }
}

export function createSourceOperations({ registry, directory, worker = runWorker, idleMs = TIMEOUT_MS, graceMs }) {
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

  function run(workspaceId, operation, { name, revision, expectedBytes, sessionId } = {}, body, signal) {
    if (!isWorkspaceId(workspaceId) || !['list', 'upload', 'delete', 'download'].includes(operation)
      || (operation !== 'list' && !isSourceName(name)) || (operation === 'delete' && !sourceRevision(revision))) fail('invalid-request');
    if (operation === 'upload' && typeof body?.[Symbol.asyncIterator] !== 'function') fail('invalid-request');
    const member = () => sessionId === undefined || (registry.get(workspaceId)?.sessionIds?.includes(sessionId)
      && !registry.archivedSessionIds?.includes(sessionId));
    if (!member()) fail('access-denied');
    if (shutdown.signal.aborted || signal?.aborted) fail('unavailable');
    if (running.has(workspaceId) || running.size >= MAX_ACTIVE) fail('busy');
    const io = AbortSignal.any(signal ? [shutdown.signal, signal] : [shutdown.signal]);
    const pending = (async () => {
      const target = await directory(registry, workspaceId).catch((error) => { fail(statuses.has(error.code) ? error.code : 'unavailable'); });
      if (io.aborted) fail('unavailable');
      if (!member()) fail('access-denied');
      const result = await worker({ ...target, workspaceId, operation, name, revision, expectedBytes }, body, io, { idleMs, graceMs });
      if (!record(result) || result.error !== undefined) fail(statuses.has(result?.error) ? result.error : 'unavailable');
      if (registry.get(workspaceId)?.path !== target.root) { result.cancel?.(); fail('directory-changed'); }
      return result;
    })();
    running.set(workspaceId, pending);
    pending.then(result => result.closed, () => {}).finally(() => running.delete(workspaceId));
    return pending;
  }

  return { access, run, idleMs, async close() {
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

function uploadBody(req) {
  const type = req.headers['content-type'];
  if (typeof type !== 'string' || type.split(';', 1)[0].trim().toLowerCase() !== bytesType
    || (req.headers['content-encoding'] && req.headers['content-encoding'] !== 'identity')) fail('invalid-request', 415);
  const length = req.headers['content-length'];
  const expectedBytes = length === undefined ? undefined : Number(length);
  if (length !== undefined && (!/^\d+$/.test(length) || !Number.isSafeInteger(expectedBytes))) fail('invalid-request');
  return { expectedBytes, body: req.iterator({ destroyOnReturn: false }) };
}

function decodeJson(bytes) {
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { fail('invalid-request'); }
}

function parseQuery(url, withName, allowSession = false) {
  const params = url.searchParams;
  const workspaceId = params.get('workspaceId');
  const name = withName ? params.get('name') : undefined;
  const sessionId = allowSession && params.has('sessionId') ? params.get('sessionId') : undefined;
  if (params.size !== (withName ? 2 : 1) + (sessionId === undefined ? 0 : 1) || !isWorkspaceId(workspaceId)
    || (withName && !isSourceName(name)) || (sessionId !== undefined && !isWorkspaceId(sessionId))) fail('invalid-request');
  return { workspaceId, name, sessionId };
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
          try {
            if (res.destroyed || res.writableEnded || signal.aborted) return;
            // Prepare the first chunk before sending headers (also validates empty files).
            const iterator = result.stream[Symbol.asyncIterator]();
            let item = await iterator.next();
            res.writeHead(200, { ...portableHeaders, 'content-type': bytesType, 'content-length': result.length,
              'content-disposition': attachment(name), 'content-security-policy': "sandbox; default-src 'none'" });
            while (!item.done) {
              if (signal.aborted) break;
              if (!res.write(item.value)) await once(res, 'drain', { signal: AbortSignal.any([signal, AbortSignal.timeout(operations.idleMs ?? TIMEOUT_MS)]) });
              item = await iterator.next();
            }
            if (!signal.aborted) res.end();
          } catch (error) {
            if (!res.headersSent) throw error;
            res.destroy();
          } finally { result.cancel(); await result.closed; }
          return;
        }
        if (req.method === 'POST') {
          const { workspaceId, name, sessionId } = parseQuery(url, true, true);
          const { expectedBytes, body } = uploadBody(req);
          // DSH's @-reference grammar cannot quote these characters. Preserve the bytes,
          // and keep the existing raw-name behavior in the manual Sources dialog.
          const storedName = sessionId === undefined ? name : name.replace(/["\u0080-\u009f]/gu, '_');
          return reply(res, 201, await operations.run(workspaceId, 'upload', { name: storedName, expectedBytes, sessionId }, body, signal));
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
