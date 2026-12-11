import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, realpath } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { EVENTS, HooksIssue, isHookEvent, isName, isRevision, isWorkspaceId, MAX_SCRIPT_BYTES, MAX_SCRIPTS,
  statuses, validEdit } from './format.js';

const WORKER = fileURLToPath(new URL('./io-entry.js', import.meta.url));
const MAX_HEADER = 32 * 1024;
const MAX_PENDING = 16;
const revisionSchema = z.string().refine(isRevision);
const grantSchema = z.strictObject({ name: z.string().refine(isName), event: z.enum(EVENTS),
  hash: revisionSchema, scriptRevision: revisionSchema });
const recordSchema = z.strictObject({ configRevision: revisionSchema, scripts: z.array(grantSchema).max(MAX_SCRIPTS) })
  .refine(({ scripts }) => new Set(scripts.map(({ name }) => name)).size === scripts.length);
const spec = {
  name: 'workspaces_plus_hooks', version: 1,
  tables: { approvals: { valueSchema: recordSchema } },
};
const fail = (code) => { throw new HooksIssue(code); };
const hashOf = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function directory(registry, workspaceId, guardRoot) {
  const row = registry.get(workspaceId);
  if (!row) fail('workspace-not-found');
  const root = row.path;
  if (typeof root !== 'string' || !isAbsolute(root) || root.includes('\0')) fail('directory-unavailable');
  const st = await lstat(root, { bigint: true }).catch(() => { fail('directory-unavailable'); });
  if (!st.isDirectory() || await realpath(root).catch(() => null) !== root) fail('directory-changed');
  await guardRoot(root);
  const current = await lstat(root, { bigint: true }).catch(() => null);
  if (!current?.isDirectory() || current.dev !== st.dev || current.ino !== st.ino
    || await realpath(root).catch(() => null) !== root || registry.get(workspaceId)?.path !== root) fail('directory-changed');
  return { root, rootId: `${st.dev}:${st.ino}` };
}

function runWorker(input, bytes) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [WORKER], { cwd: input.root,
      env: process.versions.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {}, stdio: ['pipe', 'pipe', 'ignore'] });
    const runtime = input.operation === 'runnable';
    const limit = MAX_HEADER + (runtime ? (input.name === undefined ? MAX_SCRIPTS : 1) * MAX_SCRIPT_BYTES : 0);
    let failure, length = 0;
    const chunks = [];
    const stop = () => { failure = new HooksIssue('unavailable'); child.kill('SIGKILL'); };
    const timer = setTimeout(stop, 10_000);
    timer.unref();
    child.once('error', (error) => { failure = new HooksIssue(['ENOENT', 'ENOTDIR'].includes(error.code) ? 'directory-changed' : 'unavailable'); });
    child.stdin.on('error', () => { /* receive final worker status via close */ });
    child.stdout.on('data', (chunk) => {
      if ((length += chunk.length) > limit) stop();
      else chunks.push(chunk);
    });
    child.once('close', (code) => {
      clearTimeout(timer);
      if (failure || code !== 0) return reject(failure ?? new HooksIssue('unavailable'));
      try {
        const body = Buffer.concat(chunks, length);
        const end = body.indexOf(10);
        if (end < 0 || end >= MAX_HEADER) fail('unavailable');
        const result = JSON.parse(body.subarray(0, end).toString('utf8'));
        if (result?.error) fail(statuses.has(result.error) ? result.error : 'unavailable');
        if (!Array.isArray(result?.rows) || result.rows.length > MAX_SCRIPTS) fail('unavailable');
        let offset = end + 1;
        if (runtime) {
          result.rows = result.rows.map(({ name, event, size, hash, revision: scriptRevision }) => {
            if (!Number.isInteger(size) || size < 0 || size > MAX_SCRIPT_BYTES || offset + size > length) fail('unavailable');
            const bytes = body.subarray(offset, offset + size);
            offset += size;
            if (!isHookEvent(event) || (input.event !== undefined && event !== input.event)
              || hashOf(bytes) !== hash || (input.name !== undefined && name !== input.name)
              || !input.grants.scripts.some((grant) => grant.name === name && grant.event === event
                && grant.hash === hash && grant.scriptRevision === scriptRevision)) fail('unavailable');
            return { name, event, bytes };
          });
        }
        if (offset !== body.length) fail('unavailable');
        resolve(result);
      } catch (error) { reject(error instanceof HooksIssue ? error : new HooksIssue('unavailable')); }
    });
    child.stdin.write(`${JSON.stringify(input)}\n`);
    child.stdin.end(bytes);
  });
}

function listOf(snapshot, approvals) {
  const grants = approvals?.configRevision === snapshot.revision ? approvals.scripts : [];
  return { scripts: snapshot.rows.map(({ name, event, revision, hash }) => ({ name, event, revision,
    status: !event ? 'unbound' : grants.some((grant) => grant.name === name && grant.event === event
      && grant.hash === hash && grant.scriptRevision === revision) ? 'enabled' : 'needs-confirmation',
  })), events: EVENTS, revision: snapshot.revision };
}

export async function openHooksStorage({ registry, storageDomain, guardRoot = () => {} }) {
  const domain = await storageDomain.open(spec);
  let table;
  try { table = domain.table('approvals'); }
  catch (error) { await domain.close(); throw error; }
  // Serialize one transaction including the private commit and fresh list.
  // Bounded queue protects the Host from too many live subprocesses or uploads.
  let tail = Promise.resolve();
  let pending = 0;
  let closing;
  const blocked = new Set();

  function approvals(workspaceId) {
    const record = table.get(workspaceId);
    if (record !== undefined && !recordSchema.safeParse(record).success) fail('unavailable');
    return blocked.has(workspaceId) ? undefined : record;
  }

  function run(workspaceId, input, bytes) {
    if (!isWorkspaceId(workspaceId)) fail('invalid-request');
    if (closing) fail('unavailable');
    if (pending >= MAX_PENDING) fail('busy');
    pending++;
    const result = tail.then(async () => {
      if (closing) fail('unavailable');
      const target = await directory(registry, workspaceId, guardRoot);
      const grants = approvals(workspaceId);
      const io = async (operation, data, payload) => {
        const snapshot = await runWorker({ ...data, ...target, workspaceId, operation }, payload);
        const current = await directory(registry, workspaceId, guardRoot);
        if (current.root !== target.root || current.rootId !== target.rootId) fail('directory-changed');
        return snapshot;
      };
      const { operation, ...change } = input;
      if (operation === 'runnable') {
        if (!grants?.scripts.some(({ name, event }) => (change.name === undefined || name === change.name)
          && (change.event === undefined || event === change.event))) return [];
        const result = await io(operation, { ...change, grants });
        return closing ? [] : result.rows;
      }
      const snapshot = await io(operation, change, bytes);
      if (operation === 'list' || operation === 'upload') return listOf(snapshot, grants);

      // A file commit without its corresponding Host commit never grants
      // authority. Carry only unchanged, already-granted tuples forward.
      const scripts = [];
      for (const row of snapshot.rows) {
        if (!row.event) continue;
        if (row.name === change.name) {
          if (operation !== 'setBinding' || row.event !== change.event || row.revision !== change.scriptRevision) continue;
        } else if (grants?.configRevision !== snapshot.previousRevision || !grants.scripts.some((grant) => (
          grant.name === row.name && grant.event === row.event && grant.hash === row.hash && grant.scriptRevision === row.revision
        ))) continue;
        scripts.push({ name: row.name, event: row.event, hash: row.hash, scriptRevision: row.revision });
      }
      try {
        if (scripts.length) await table.put(workspaceId, { configRevision: snapshot.revision, scripts });
        else await table.delete(workspaceId);
        blocked.delete(workspaceId);
        return listOf(await io('list'), approvals(workspaceId));
      } catch {
        blocked.add(workspaceId);
        fail('unavailable');
      }
    }).finally(() => { pending--; });
    tail = result.catch(() => {});
    return result;
  }

  return {
    hasGrant(workspaceId, event) {
      return !closing && approvals(workspaceId)?.scripts.some((grant) => grant.event === event) === true;
    },
    async list(workspaceId) { return run(workspaceId, { operation: 'list' }); },
    async upload(workspaceId, name, bytes) {
      if (!isName(name) || !Buffer.isBuffer(bytes)) fail('invalid-request');
      if (bytes.length > MAX_SCRIPT_BYTES) fail('script-too-large');
      try { new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
      catch { fail('invalid-encoding'); }
      return run(workspaceId, { operation: 'upload', name }, Buffer.from(bytes));
    },
    async setBinding(workspaceId, change) {
      if (!validEdit(change, true)) fail('invalid-request');
      const { name, revision, scriptRevision, event } = change;
      return run(workspaceId, { operation: 'setBinding', name, revision, scriptRevision, event });
    },
    async remove(workspaceId, change) {
      if (!validEdit(change, false)) fail('invalid-request');
      const { name, revision, scriptRevision } = change;
      return run(workspaceId, { operation: 'remove', name, revision, scriptRevision });
    },
    async runnable(workspaceId, name, event) {
      try {
        if ((name !== undefined && !isName(name)) || (event !== undefined && !isHookEvent(event))) return [];
        return await run(workspaceId, { operation: 'runnable', name, event });
      } catch { return []; }
    },
    close() {
      closing ??= tail.then(() => domain.close());
      return closing;
    },
  };
}
