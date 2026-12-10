import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { access, lstat, open, realpath, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const TTL = 30 * 60 * 1000;
const MAX_TICKETS = 256;

export class WorkspaceIssue extends Error {
  constructor(code, details = {}, cause) {
    super(code, { cause });
    this.code = code;
    this.details = details;
  }
}

export function absoluteDirectory(value) {
  return typeof value === 'string' && isAbsolute(value) && !value.includes('\0') && Buffer.byteLength(value) <= 8192;
}

export function folderFromTitle(value) {
  const title = typeof value === 'string' ? value.trim() : '';
  if (!title || title.length > 200 || /[\p{Cc}]/u.test(title)) throw new WorkspaceIssue('invalid-title');
  const cleaned = title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  let leaf = '';
  for (const cp of cleaned) {
    if (Buffer.byteLength(leaf + cp) > 160) break;
    leaf += cp;
  }
  leaf = leaf.replace(/-+$/g, '');
  return { title, leaf: /[\p{L}\p{N}]/u.test(leaf) ? leaf : 'workspace' };
}

const identity = (info) => `${info.dev}:${info.ino}`;
const sameDirectory = (info, id) => info.isDirectory() && identity(info) === id;
const metadata = (path) => lstat(path, { bigint: true });

async function openBase(path, { writable = true, canonicalOnly = true } = {}) {
  if (!absoluteDirectory(path)) throw new WorkspaceIssue('invalid-directory');
  let handle;
  try {
    const canonical = await realpath(path);
    if (canonicalOnly && canonical !== path) throw new WorkspaceIssue('directory-changed');
    handle = await open(canonical, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
    const info = await handle.stat({ bigint: true });
    const base = { path: canonical, id: identity(info), handle };
    if (!info.isDirectory()) throw new WorkspaceIssue('invalid-directory');
    await assertBase(base);
    if (writable) await access(canonical, constants.W_OK | constants.X_OK);
    return base;
  } catch (error) {
    await handle?.close();
    if (error instanceof WorkspaceIssue) throw error;
    throw new WorkspaceIssue('directory-unavailable', {}, error);
  }
}

async function assertBase(base) {
  try {
    if (await realpath(base.path) !== base.path || !sameDirectory(await metadata(base.path), base.id)) {
      throw new WorkspaceIssue('directory-changed');
    }
  } catch (error) { throw new WorkspaceIssue('directory-changed', {}, error); }
}

// A child process gets an OS-pinned working directory. Checking its identity
// before a one-segment, relative mkdir avoids both process-wide chdir and /proc.
// This helper does not read user code, invoke a shell, or inherit credentials.
const MKDIR_WORKER = String.raw`
const fs = require('node:fs');
const [leaf, parent] = process.argv.slice(1);
const id = (s) => String(s.dev) + ':' + String(s.ino);
try {
  const here = fs.statSync('.', { bigint: true });
  if (!here.isDirectory() || id(here) !== parent) throw Object.assign(new Error(), {code: 'CHANGED'});
  if (!leaf || leaf === '.' || leaf === '..' || /[\\/\0]/.test(leaf)) throw Object.assign(new Error(), {code: 'INVALID'});
  let created = true;
  try { fs.mkdirSync(leaf, { mode: 0o755 }); }
  catch (e) { if (e.code !== 'EEXIST') throw e; created = false; }
  const child = fs.lstatSync(leaf, { bigint: true });
  process.stdout.write(JSON.stringify({ created, directory: child.isDirectory(), id: id(child) }));
} catch (e) { process.stdout.write(JSON.stringify({ error: e.code || 'UNKNOWN' })); }
`;

async function pinnedMkdir(base, leaf) {
  try {
    const { stdout } = await exec(process.execPath, ['-e', MKDIR_WORKER, '--', leaf, base.id], {
      cwd: base.path,
      env: process.versions.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {},
      timeout: 10_000,
      maxBuffer: 4096,
    });
    const result = JSON.parse(stdout);
    if (result.error === 'CHANGED') throw new WorkspaceIssue('directory-changed');
    if (result.error || typeof result.id !== 'string') throw new WorkspaceIssue('directory-unavailable');
    return result;
  } catch (error) {
    if (error instanceof WorkspaceIssue) throw error;
    throw new WorkspaceIssue('directory-unavailable', {}, error);
  }
}

async function childPath(base, leaf, id) {
  const path = join(base.path, leaf);
  try {
    await assertBase(base);
    if (!sameDirectory(await metadata(path), id)) throw new WorkspaceIssue('directory-changed');
    const canonical = await realpath(path);
    if (dirname(canonical) !== base.path || !sameDirectory(await metadata(canonical), id)) {
      throw new WorkspaceIssue('directory-changed');
    }
    return canonical;
  } catch (error) { throw new WorkspaceIssue('directory-changed', { path }, error); }
}

function result(workspace) {
  return { workspaceId: workspace.id, path: workspace.path, title: workspace.title };
}

export function createWorkspaceOperations({ settings, registry, defaultDirectory, mkdirChild = pinnedMkdir }) {
  const tickets = new Map();
  let queue = Promise.resolve();

  function run(action) {
    const task = queue.then(action);
    queue = task.then(() => {}, () => {});
    return task;
  }

  function remember(data) {
    const now = Date.now();
    for (const [key, entry] of tickets) if (now >= entry.expires) tickets.delete(key);
    while (tickets.size >= MAX_TICKETS) tickets.delete(tickets.keys().next().value);
    const key = randomUUID();
    tickets.set(key, { ...data, expires: now + TTL });
    return key;
  }

  async function getBase(parentWorkspaceId) {
    if (parentWorkspaceId !== undefined) {
      const parent = registry.get(parentWorkspaceId);
      if (!parent) throw new WorkspaceIssue('parent-not-found');
      return openBase(parent.path);
    }
    const { directory, revision } = settings.get();
    if (directory === defaultDirectory && revision === 0) {
      try { await metadata(directory); }
      catch (error) {
        if (error?.code !== 'ENOENT') throw new WorkspaceIssue('directory-unavailable', {}, error);
        const outer = await openBase(dirname(directory));
        try {
          const info = await mkdirChild(outer, basename(directory));
          if (!info.directory) throw new WorkspaceIssue('invalid-directory');
          await childPath(outer, basename(directory), info.id);
        } finally { await outer.handle.close(); }
      }
    }
    return openBase(directory);
  }

  async function register(base, data, ticket) {
    const path = await childPath(base, data.leaf, data.id);
    let workspace;
    try { workspace = await registry.create(path, data.title); }
    catch (error) {
      // Files and registrations are separate commits. Never delete on failure;
      // keep an opaque retry associated with this exact directory identity.
      throw new WorkspaceIssue('registration-failed', { path, ticket: ticket ?? remember(data) }, error);
    }
    if (workspace.path !== await childPath(base, data.leaf, data.id)) throw new WorkspaceIssue('directory-changed', { path });
    return result(workspace);
  }

  return {
    getSettings: () => ({ ...settings.get() }),
    saveSettings({ directory, revision }) {
      return run(async () => {
        const current = settings.get();
        if (current.revision !== revision || revision === Number.MAX_SAFE_INTEGER) throw new WorkspaceIssue('settings-conflict');
        const base = await openBase(directory, { canonicalOnly: false });
        try {
          const next = { directory: base.path, revision: revision + 1 };
          await settings.set(next);
          return next;
        } finally { await base.handle.close(); }
      });
    },
    create({ title: input, parentWorkspaceId }, { permit } = {}) {
      return run(async () => {
        const { title, leaf } = folderFromTitle(input);
        // Agent callers must authorize the exact selected root before even a
        // lazy default directory may be created. UI calls are owner-only.
        if (permit) {
          const selection = parentWorkspaceId === undefined ? settings.get().directory : registry.get(parentWorkspaceId)?.path;
          if (selection === undefined) throw new WorkspaceIssue('parent-not-found');
          await permit(selection);
        }
        const base = await getBase(parentWorkspaceId);
        try {
          const info = await mkdirChild(base, leaf);
          if (!info.directory) throw new WorkspaceIssue('path-occupied', { path: join(base.path, leaf) });
          const path = await childPath(base, leaf, info.id);
          const data = { parent: base.path, parentId: base.id, parentWorkspaceId, leaf, id: info.id, title, created: info.created };
          if (!info.created) {
            // Return an existing registration without renaming it. If this path
            // is not registered, only an explicit recovery action may adopt it.
            const existing = await registry.resolveByPath(path);
            if (existing === undefined) {
              throw new WorkspaceIssue('directory-exists', { path, ticket: remember(data) });
            }
            await childPath(base, leaf, info.id);
            return result(existing);
          }
          return await register(base, data);
        } finally { await base.handle.close(); }
      });
    },
    recover({ ticket }, { permit } = {}) {
      return run(async () => {
        const data = tickets.get(ticket);
        if (!data || Date.now() >= data.expires) {
          tickets.delete(ticket);
          throw new WorkspaceIssue('recovery-expired');
        }
        if (data.parentWorkspaceId !== undefined && registry.get(data.parentWorkspaceId)?.path !== data.parent) {
          throw new WorkspaceIssue('parent-not-found');
        }
        if (permit && !data.created) throw new WorkspaceIssue('access-denied');
        await permit?.(data.parent);
        const base = await openBase(data.parent, { writable: false });
        try {
          if (base.id !== data.parentId) throw new WorkspaceIssue('directory-changed');
          // Keep the ticket live for an idempotent retry after a lost response.
          return await register(base, data, ticket);
        } finally { await base.handle.close(); }
      });
    },
    drain: () => queue,
  };
}
