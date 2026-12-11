import { exactKeys, HooksIssue, isName, isWorkspaceId, MAX_SCRIPT_BYTES, validEdit } from './format.js';

export const HOOKS_API = '/workspaces-plus/api/hooks';
const METHODS = ['GET', 'POST', 'PUT', 'DELETE'];
const fail = (code = 'invalid-request', status) => { throw new HooksIssue(code, status); };

function reply(res, status, value, headers) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
    'x-content-type-options': 'nosniff', ...headers });
  res.end(JSON.stringify(value));
}

async function readBody(req, type, max, oversize) {
  const contentType = req.headers['content-type'];
  if (typeof contentType !== 'string' || contentType.split(';', 1)[0].trim().toLowerCase() !== type
    || (req.headers['content-encoding'] && req.headers['content-encoding'] !== 'identity')) fail('invalid-request', 415);
  if (Number(req.headers['content-length']) > max) fail(oversize, 413);
  const timer = setTimeout(() => req.destroy(), 30_000);
  timer.unref();
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      if ((size += chunk.length) > max) fail(oversize, 413);
      chunks.push(chunk);
    }
    return Buffer.concat(chunks, size);
  } finally { clearTimeout(timer); }
}

function query(params, upload) {
  const workspaceId = params.get('workspaceId');
  const name = params.get('name');
  if (params.size !== (upload ? 2 : 1) || !isWorkspaceId(workspaceId) || (upload && !isName(name))) fail();
  return { workspaceId, name };
}

function edit(bytes, bind) {
  let value;
  try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { fail(); }
  const keys = ['workspaceId', 'name', 'revision', 'scriptRevision'];
  if (bind) keys.push('event');
  if (!exactKeys(value, keys) || !isWorkspaceId(value.workspaceId) || !validEdit(value, bind)) fail();
  return value;
}

export function hooksHttp({ admit, storage, warn = () => {} }) {
  return async (req, res) => {
    try {
      const admission = admit(req);
      if ('rejection' in admission || admission.peer.principal.kind !== 'owner') fail('access-denied', admission.rejection ?? 403);
      let url;
      try { url = new URL(req.url, 'http://localhost'); }
      catch { fail(); }
      if (url.pathname !== HOOKS_API) fail('invalid-request', 404);
      const method = req.method;
      if (!METHODS.includes(method)) return reply(res, 405, { error: 'invalid-request' }, { allow: METHODS.join(', ') });
      if (method === 'GET') return reply(res, 200, await storage.list(query(url.searchParams, false).workspaceId));
      if (method === 'POST') {
        const { workspaceId, name } = query(url.searchParams, true);
        const bytes = await readBody(req, 'application/octet-stream', MAX_SCRIPT_BYTES, 'script-too-large');
        if (res.destroyed) return;
        return reply(res, 201, await storage.upload(workspaceId, name, bytes));
      }
      if (url.searchParams.size) fail();
      const bind = method === 'PUT';
      const { workspaceId, ...change } = edit(await readBody(req, 'application/json', 8192, 'invalid-request'), bind);
      if (res.destroyed) return;
      return reply(res, 200, await (bind ? storage.setBinding(workspaceId, change) : storage.remove(workspaceId, change)));
    } catch (error) {
      if (error instanceof HooksIssue) return reply(res, error.status, { error: error.code });
      if (!res.destroyed) {
        warn('Workspaces Plus Hooks: request could not be completed');
        return reply(res, 503, { error: 'unavailable' });
      }
    } finally { req.resume(); }
  };
}
