import { MAX_NOTE_BYTES } from './format.js';

export const MEMORY_API = '/workspaces-plus/api/memory';
const MAX_JSON_BYTES = MAX_NOTE_BYTES * 6 + 8192;
const statusByCode = new Map([
  ['invalid-request', 400], ['access-denied', 403], ['workspace-not-found', 404], ['memory-not-found', 404],
  ['memory-exists', 409], ['memory-conflict', 409], ['index-conflict', 409], ['index-unmanaged', 409],
  ['directory-changed', 409], ['commit-unknown', 503], ['memory-too-large', 413], ['index-too-large', 413],
  ['directory-unavailable', 422], ['unsupported-file', 422], ['invalid-encoding', 422], ['invalid-note', 422], ['too-many-memories', 422],
  ['busy', 503], ['unavailable', 503],
]);
const fieldLists = {
  create: ['name', 'type', 'title', 'description', 'text'],
  delete: ['name', 'revision'],
  'set-enabled': ['name', 'enabled', 'revision'],
  rebuild: [],
};

function issue(code, status = statusByCode.get(code)) {
  return Object.assign(new Error(code), { code, status });
}

function reply(res, status, value, headers) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
    'x-content-type-options': 'nosniff', ...headers });
  res.end(JSON.stringify(value));
}

async function json(req) {
  const type = req.headers['content-type'];
  if (typeof type !== 'string' || type.split(';', 1)[0].trim().toLowerCase() !== 'application/json'
    || (req.headers['content-encoding'] && req.headers['content-encoding'] !== 'identity')) throw issue('invalid-request', 415);
  if (Number(req.headers['content-length']) > MAX_JSON_BYTES) throw issue('memory-too-large');
  const chunks = [];
  let length = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.from(chunk);
    length += bytes.length;
    if (length > MAX_JSON_BYTES) throw issue('memory-too-large');
    chunks.push(bytes);
  }
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))); }
  catch { throw issue('invalid-request'); }
}

function mutation(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw issue('invalid-request');
  const { workspaceId, action, ...args } = data;
  if (!Object.hasOwn(fieldLists, action) || Object.keys(args).length !== fieldLists[action].length
    || !fieldLists[action].every((field) => Object.hasOwn(args, field))) throw issue('invalid-request');
  return { workspaceId, action, args };
}

// The display client sees one exact route. Workspace root and filesystem paths
// are resolved independently of its request, by the shared operations service.
export function memoryHttp({ admit, operations, warn = () => {} }) {
  return async (req, res) => {
    const disconnected = new AbortController();
    const abort = () => disconnected.abort();
    req.once?.('aborted', abort);
    res.once?.('close', abort);
    try {
      const admission = admit(req);
      if ('rejection' in admission || admission.peer.principal.kind !== 'owner') throw issue('access-denied', admission.rejection ?? 403);
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname !== MEMORY_API) throw issue('invalid-request', 404);
      let result;
      if (req.method === 'GET') {
        const params = url.searchParams;
        if (params.getAll('workspaceId').length !== 1 || params.size !== 1) throw issue('invalid-request');
        result = await operations.run(params.get('workspaceId'), 'list', {}, { signal: disconnected.signal });
      } else if (req.method === 'POST') {
        if (url.searchParams.size) throw issue('invalid-request');
        const { workspaceId, action, args } = mutation(await json(req));
        disconnected.signal.throwIfAborted();
        result = await operations.run(workspaceId, action, args, { signal: disconnected.signal });
      } else return reply(res, 405, { error: 'invalid-request' }, { allow: 'GET, POST' });
      if (result.indexError && (result.entry || result.deleted)) {
        return reply(res, 409, { error: result.indexError, partial: true });
      }
      // Only runtime context needs the index text; use list metadata for the UI.
      const { index: _index, ...payload } = result;
      return reply(res, 200, payload);
    } catch (error) {
      if (disconnected.signal.aborted) return;
      const status = statusByCode.get(error?.code);
      if (status) return reply(res, error.status ?? status, { error: error.code });
      warn('Workspaces Plus Memory: workspace memory request failed');
      return reply(res, 503, { error: 'unavailable' });
    } finally {
      req.removeListener?.('aborted', abort);
      res.removeListener?.('close', abort);
      req.resume();
    }
  };
}
