import { ENV_ENDPOINTS } from '../shared/contract.js';
import { validateKey } from './env-document.js';

const MAX_BODY_BYTES = 1024 * 1024;
const MAX_RPC_ID_LENGTH = 128;
const NO_STORE = { 'cache-control': 'no-store' };
const oversized = Symbol('oversized');
const decoder = new TextDecoder('utf-8', { fatal: true });
const domainCodes = new Set([
  'invalid-key', 'duplicate-key', 'invalid-value', 'unsafe-file', 'unreadable',
  'write-failed', 'busy', 'not-found', 'conflict',
]);
const rowCodes = new Set(['duplicate-key', 'invalid-value', 'unsafe-file', 'not-found']);

const empty = status => new Response(null, { status, headers: NO_STORE });
const failure = code => ({ ok: false, error: { code } });
const reply = (rpcId, value) => Response.json({
  type: 'server-response', rpcId, result: { ok: true, value },
}, { headers: NO_STORE });

function hasFields(value, ...fields) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field));
}

function validPayload(action, payload) {
  if (action === 'list') return hasFields(payload);
  if (action === 'reveal') {
    // Existing dotenv names need not be editable identifiers. They are looked
    // up literally in the store, never interpreted as filenames.
    return hasFields(payload, 'key', 'revision') && typeof payload.revision === 'string'
      && typeof payload.key === 'string' && payload.key.length > 0;
  }
  return hasFields(payload, 'revision', 'changes') && typeof payload.revision === 'string'
    && Array.isArray(payload.changes) && payload.changes.every(change =>
      (hasFields(change, 'key', 'value') && typeof change.key === 'string' && typeof change.value === 'string')
      || (hasFields(change, 'key', 'remove') && typeof change.key === 'string' && change.remove === true));
}

async function readEnvelope(request, signal) {
  const length = request.headers.get('content-length');
  if (length !== null && /^\d+$/.test(length) && Number(length) > MAX_BODY_BYTES) throw oversized;
  signal.throwIfAborted();
  const reader = request.body.getReader();
  // Releasing the reader rejects a pending read without cancelling the
  // upstream stream. The stock HTTP bridge owns unread-body/socket cleanup.
  const interrupt = () => reader.releaseLock();
  signal.addEventListener('abort', interrupt, { once: true });
  let bytes = Buffer.alloc(0);
  let used = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      signal.throwIfAborted();
      if (done) return JSON.parse(decoder.decode(bytes.subarray(0, used)));
      if (value.byteLength > MAX_BODY_BYTES - used) throw oversized;
      if (used + value.byteLength > bytes.length) {
        const next = Buffer.allocUnsafe(Math.min(MAX_BODY_BYTES, Math.max(4096, bytes.length * 2, used + value.byteLength)));
        bytes.copy(next, 0, 0, used);
        bytes = next;
      }
      bytes.set(value, used);
      used += value.byteLength;
    }
  } finally {
    signal.removeEventListener('abort', interrupt);
    reader.releaseLock();
  }
}

function storeFailure(action, payload, error) {
  const code = error?.code;
  if (!domainCodes.has(code)) return failure(action === 'save' ? 'write-failed' : 'unreadable');
  const result = failure(code);
  if (action === 'save' && rowCodes.has(code) && typeof error.key === 'string'
    && payload.changes.some(change => change.key === error.key)) {
    try {
      validateKey(error.key);
      result.error.key = error.key;
    } catch { /* Do not reflect unvalidated keys. */ }
  }
  return result;
}

export function registerEnvRoutes(ctx, store) {
  const lifetime = new AbortController();
  // Connection's exact /api routes already enforce owner admission.
  const disposers = Object.entries(ENV_ENDPOINTS).map(([action, endpoint]) => ctx.connection.fetch.register({
    path: `/api/${endpoint}`, methods: ['POST'], requestBody: 'streaming',
    async fetch(request) {
      const mediaType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
      if (mediaType !== 'application/json') return empty(415);
      const signal = AbortSignal.any([request.signal, lifetime.signal]);
      let message;
      try {
        message = await readEnvelope(request, signal);
      } catch (error) {
        return empty(error === oversized ? 413 : signal.aborted ? 408 : 400);
      }
      if (signal.aborted) return empty(408);
      const rpcId = message?.rpcId;
      if (typeof rpcId !== 'string' || rpcId.length === 0 || rpcId.length > MAX_RPC_ID_LENGTH) return empty(400);
      const payload = message.payload;
      if (!hasFields(message, 'type', 'method', 'rpcId', 'payload') || message.type !== 'client-request'
        || message.method !== endpoint || !validPayload(action, payload)) return reply(rpcId, failure('invalid-request'));
      let result;
      try {
        const value = await (action === 'list' ? store.list() : store[action](payload));
        result = { ok: true, value };
      } catch (error) {
        result = storeFailure(action, payload, error);
      }
      // A disconnect after dispatch does not cancel or retry a store write.
      // Transport failure means the caller cannot confirm the outcome.
      return signal.aborted ? empty(408) : reply(rpcId, result);
    },
  }));
  let disposed;
  return () => {
    lifetime.abort();
    return disposed ??= Promise.all(disposers.map(dispose => dispose())).then(() => {});
  };
}
