import { spawn } from 'node:child_process';
import { lstat, realpath } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMemoryIssueCode, isRecord, isWorkspaceId, MAX_WORKER_OUTPUT, memoryIssue, READ_ACTIONS, validateArgs } from './format.js';

export { MemoryIssue, memoryIssue } from './format.js';
const WORKER = fileURLToPath(new URL('./worker-entry.js', import.meta.url));
const MAX_ACTIVE = 2;
const MAX_PER_WORKSPACE = 4;
const TIMEOUT_MS = 15_000;

function runWorker(input, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(memoryIssue('unavailable')); return; }
    const readOnly = READ_ACTIONS.has(input.action);
    const child = spawn(process.execPath, [WORKER], {
      cwd: input.root,
      env: process.versions.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {},
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    let failure;
    let partial;
    let result;
    let total = 0;
    let pending = Buffer.alloc(0);
    const stop = () => {
      failure ??= memoryIssue(readOnly ? 'unavailable' : 'commit-unknown');
      child.kill('SIGKILL');
    };
    // Once admitted, a mutation finishes even if its client disconnects. The
    // hard watchdog still bounds a hung child; don't guess its commit status.
    if (readOnly) signal.addEventListener('abort', stop, { once: true });
    const timer = setTimeout(stop, TIMEOUT_MS);
    timer.unref();
    child.once('error', (error) => {
      failure ??= memoryIssue(['ENOENT', 'ENOTDIR'].includes(error.code) ? 'directory-changed' : 'unavailable');
    });
    child.stdin.on('error', () => { /* receive final status through close */ });
    child.stdout.on('data', (chunk) => {
      if ((total += chunk.length) > MAX_WORKER_OUTPUT) { stop(); return; }
      pending = Buffer.concat([pending, chunk]);
      for (let end; (end = pending.indexOf(10)) >= 0; ) {
        try {
          const frame = JSON.parse(pending.subarray(0, end).toString('utf8'));
          pending = pending.subarray(end + 1);
          if (!isRecord(frame) || !isRecord(frame.value) || result) throw new Error('invalid worker frame');
          if (frame.kind === 'partial' && !readOnly && frame.value.committed === true) partial = frame.value;
          else if (frame.kind === 'result') result = frame.value;
          else throw new Error('invalid worker frame');
        } catch { stop(); return; }
      }
    });
    child.once('close', (code) => {
      clearTimeout(timer);
      if (readOnly) signal.removeEventListener('abort', stop);
      if (!failure && code === 0 && result && !pending.length) { resolve(result); return; }
      if (partial) { resolve({ ...partial, indexUpdated: false, indexError: 'commit-unknown' }); return; }
      reject(failure ?? memoryIssue(readOnly ? 'unavailable' : 'commit-unknown'));
    });
    child.stdin.end(JSON.stringify(input));
  });
}

async function directory(registry, workspaceId) {
  const workspace = registry.get(workspaceId);
  if (!workspace) throw memoryIssue('workspace-not-found');
  const root = workspace.path;
  if (typeof root !== 'string' || !isAbsolute(root) || root.includes('\0') || !root.isWellFormed()) {
    throw memoryIssue('directory-unavailable');
  }
  const stat = await lstat(root, { bigint: true }).catch((error) => {
    throw memoryIssue(['EACCES', 'EPERM'].includes(error.code) ? 'access-denied' : 'directory-unavailable');
  });
  if (!stat.isDirectory() || await realpath(root).catch(() => null) !== root) throw memoryIssue('directory-changed');
  if (registry.get(workspaceId)?.path !== root) throw memoryIssue('directory-changed');
  return { workspaceId, root, rootId: `${stat.dev}:${stat.ino}` };
}

export function createMemoryOperations({ registry, guardRoot, worker = runWorker }) {
  const running = new Map();
  const shutdown = new AbortController();

  async function run(workspaceId, action, args = {}, { signal, admit } = {}) {
    if (!isWorkspaceId(workspaceId) || (admit !== undefined && typeof admit !== 'function')) throw memoryIssue('invalid-request');
    const fields = validateArgs(action, args);
    if (shutdown.signal.aborted || signal?.aborted) throw memoryIssue('unavailable');
    let lane = running.get(workspaceId);
    if (lane ? lane.count >= MAX_PER_WORKSPACE : running.size >= MAX_ACTIVE) throw memoryIssue('busy');
    if (!lane) { lane = { count: 0, tail: Promise.resolve() }; running.set(workspaceId, lane); }
    lane.count += 1;
    const io = signal ? AbortSignal.any([shutdown.signal, signal]) : shutdown.signal;
    const pending = lane.tail.then(async () => {
      if (io.aborted) throw memoryIssue('unavailable');
      const target = await directory(registry, workspaceId);
      if (io.aborted) throw memoryIssue('unavailable');
      if (guardRoot && await guardRoot(target, io) === false) throw memoryIssue('access-denied');
      if (io.aborted) throw memoryIssue('unavailable');
      if (registry.get(workspaceId)?.path !== target.root) throw memoryIssue('directory-changed');
      if (admit?.(target) === false) throw memoryIssue('access-denied');
      if (io.aborted) throw memoryIssue('unavailable');
      const result = await worker({ ...target, action, ...fields }, io);
      if (!isRecord(result)) throw memoryIssue('unavailable');
      if (result.error !== undefined) throw memoryIssue(isMemoryIssueCode(result.error) ? result.error : 'unavailable');
      if (registry.get(workspaceId)?.path !== target.root) {
        // A successful write is not undone by a registry change after admission.
        if (result.committed || (result.indexUpdated && !READ_ACTIONS.has(action))) {
          return { ...result, workspaceChanged: true };
        }
        throw memoryIssue('directory-changed');
      }
      return result;
    });
    lane.tail = pending.catch(() => {}).then(() => {
      if (--lane.count === 0) running.delete(workspaceId);
    });
    return pending;
  }

  return { run, async close() {
    shutdown.abort();
    await Promise.allSettled([...running.values()].map(({ tail }) => tail));
  } };
}
