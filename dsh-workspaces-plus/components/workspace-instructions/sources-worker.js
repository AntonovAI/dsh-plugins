// One operation per subprocess. Pin each directory by entering it before using
// a relative single-component name; never use caller-supplied paths.
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, constants, fstatSync, fsyncSync, linkSync, lstatSync,
  mkdirSync, openSync, opendirSync, readSync, realpathSync, renameSync,
  statSync, statfsSync, unlinkSync, writeSync } from 'node:fs';
import { extname, join } from 'node:path';
import { isSourceName, MAX_SOURCE_ENTRIES, SOURCE_CHUNK_BYTES, SOURCES_RELATIVE_DIR,
  SOURCE_TEMP_PREFIX, sourceIssue, sourceRevision } from './sources-format.js';

const statOptions = { bigint: true };
const READ = constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW;
const CREATE = constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW;
const identity = (stat) => `${stat.dev}:${stat.ino}`;
const version = (stat, ctime = true) => [identity(stat), stat.mode, stat.nlink, stat.size,
  stat.mtimeNs, ctime ? stat.ctimeNs : ''].join(':');
const fail = (code) => { throw sourceIssue(code); };

function entry(name) {
  try { return lstatSync(name, statOptions); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

function assertDirectory({ path, id }) {
  try {
    const stat = entry(path);
    if (stat?.isDirectory() && identity(stat) === id && realpathSync(path) === path) return;
  } catch { /* missing, replaced, or inaccessible */ }
  fail('directory-changed');
}

function verify(chain) {
  if (identity(statSync('.', statOptions)) !== chain.at(-1).id) fail('directory-changed');
  for (const dir of chain) assertDirectory(dir);
}

function enter(input) {
  const chain = [{ path: input.root, id: input.rootId }];
  const rootDevice = statSync('.', statOptions).dev;
  for (const part of SOURCES_RELATIVE_DIR.split('/')) {
    verify(chain);
    let candidate = entry(part);
    if (!candidate && input.operation === 'upload') {
      try { mkdirSync(part, { mode: 0o700 }); }
      catch (error) { if (error.code !== 'EEXIST') throw error; }
      candidate = entry(part);
      if (!candidate) fail('directory-changed');
    }
    if (!candidate) return null;
    if (!candidate.isDirectory() || candidate.dev !== rootDevice) fail('unsupported-file');
    const dir = { path: join(chain.at(-1).path, part), id: identity(candidate) };
    assertDirectory(dir);
    process.chdir(part);
    chain.push(dir);
  }
  verify(chain);
  return chain;
}

function row(input, chain, name, stat) {
  return {
    name, bytes: Number(stat.size), relativePath: `${SOURCES_RELATIVE_DIR}/${name}`,
    revision: createHash('sha256').update(JSON.stringify([
      input.workspaceId, chain.map(({ path, id }) => [path, id]), name, version(stat),
    ])).digest('hex'),
  };
}

function regular(stat, device) {
  return stat?.isFile() && stat.nlink === 1n && stat.dev === device;
}

function scanEntries(limit, visit = () => {}) {
  const dir = opendirSync('.');
  try {
    let count = 0;
    for (let item; (item = dir.readSync()); ) {
      if (++count > limit) fail('too-many-sources');
      visit(item.name);
    }
  } finally { dir.closeSync(); }
}

function list(input, chain) {
  if (!chain) return { sources: [] };
  const device = statSync('.', statOptions).dev;
  const sources = [];
  scanEntries(MAX_SOURCE_ENTRIES, (name) => {
    if (!isSourceName(name)) return;
    const st = entry(name);
    if (regular(st, device)) sources.push(row(input, chain, name, st));
  });
  verify(chain);
  return { sources: sources.sort((a, b) => a.name < b.name ? -1 : a.name === b.name ? 0 : 1) };
}

function download(chain, name) {
  const current = entry(name);
  if (!current) fail('source-not-found');
  if (!regular(current, statSync('.', statOptions).dev)) fail('unsupported-file');
  const same = (stat) => stat && version(stat) === version(current);
  let fd;
  try {
    fd = openSync(name, READ);
    if (!same(fstatSync(fd, statOptions))) fail('source-conflict');
    verify(chain);
  } catch (error) {
    if (fd !== undefined) closeSync(fd);
    if (error.code === 'ELOOP' || error.code === 'ENOENT') fail('source-conflict');
    throw error;
  }
  return { length: Number(current.size), stream: (function* () {
    try {
      let remaining = current.size;
      while (remaining > 0) {
        const bytes = Buffer.allocUnsafe(Number(remaining < BigInt(SOURCE_CHUNK_BYTES) ? remaining : BigInt(SOURCE_CHUNK_BYTES)));
        const count = readSync(fd, bytes, 0, bytes.length, null);
        if (!count) fail('source-conflict');
        remaining -= BigInt(count);
        yield bytes.subarray(0, count);
      }
      if (!same(fstatSync(fd, statOptions)) || !same(entry(name))) fail('source-conflict');
      verify(chain);
    } finally { closeSync(fd); }
  })() };
}

function availableBytes() {
  const { bavail, bsize } = statfsSync('.', statOptions);
  return bavail * bsize;
}

function collisionName(name, index) {
  if (index === 0) return name;
  const ext = extname(name);
  const stem = ext ? name.slice(0, -ext.length) : name;
  const suffix = ` (${index})`;
  // Trim only on Unicode character boundaries; keep the extension where possible.
  const fit = (value, limit) => {
    let result = '', used = 0;
    for (const char of value) {
      used += Buffer.byteLength(char);
      if (used > limit) break;
      result += char;
    }
    return result;
  };
  const ending = fit(ext, 255 - Buffer.byteLength(suffix) - Buffer.byteLength([...stem][0]));
  return `${fit(stem, 255 - Buffer.byteLength(suffix + ending))}${suffix}${ending}`;
}

async function upload(input, chain, chunks, freeBytes, stageReady) {
  const expected = input.expectedBytes;
  if (expected !== undefined && BigInt(expected) > freeBytes()) fail('source-no-space');
  scanEntries(MAX_SOURCE_ENTRIES - 1);
  verify(chain);
  const temp = input.stageName;
  if (!isStageName(temp) || !temp.startsWith(`${SOURCE_TEMP_PREFIX}${process.pid}-`)) fail('invalid-request');
  const fd = openSync(temp, CREATE, 0o600);
  let stagedId, total = 0, name;
  try {
    try {
      stagedId = identity(fstatSync(fd, statOptions));
      await stageReady({ directory: chain.at(-1).id, file: stagedId });
      let allowance = 0n;
      for await (const chunk of chunks) {
        if (!Buffer.isBuffer(chunk) || chunk.length > SOURCE_CHUNK_BYTES) fail('invalid-request');
        total += chunk.length;
        if (!Number.isSafeInteger(total) || (expected !== undefined && total > expected)) fail('invalid-request');
        if (allowance < BigInt(chunk.length)) {
          const free = freeBytes();
          allowance = free < 1048576n ? free : 1048576n;
          if (allowance < BigInt(chunk.length)) fail('source-no-space');
        }
        allowance -= BigInt(chunk.length);
        for (let offset = 0; offset < chunk.length;) {
          const written = writeSync(fd, chunk, offset, chunk.length - offset);
          if (!written) fail('unavailable');
          offset += written;
        }
      }
      if (expected !== undefined && total !== expected) fail('invalid-request');
      fsyncSync(fd);
    } finally { closeSync(fd); }
    verify(chain);
    const staged = entry(temp);
    if (!staged?.isFile() || staged.nlink !== 1n || identity(staged) !== stagedId) fail('source-conflict');
    // Count again after transfer, allowing for the one staged file.
    scanEntries(MAX_SOURCE_ENTRIES);
    for (let i = 0; i <= MAX_SOURCE_ENTRIES; i++) {
      const candidate = collisionName(input.name, i);
      try { linkSync(temp, candidate); name = candidate; break; }
      catch (error) { if (error.code !== 'EEXIST') throw error; }
    }
    if (name === undefined) fail('too-many-sources');
  } finally {
    const staged = entry(temp);
    if (staged?.isFile() && identity(staged) === stagedId) unlinkSync(temp);
  }
  verify(chain);
  const stored = entry(name);
  if (!stored?.isFile() || stored.nlink !== 1n || identity(stored) !== stagedId || stored.size !== BigInt(total)) fail('unavailable');
  return { source: row(input, chain, name, stored) };
}

function remove(input, chain, rename) {
  const { name, revision } = input;
  const original = entry(name);
  if (!original) fail('source-not-found');
  if (!regular(original, statSync('.', statOptions).dev) || row(input, chain, name, original).revision !== revision) fail('source-conflict');
  verify(chain);
  const current = entry(name);
  if (!current || version(current) !== version(original)) fail('source-conflict');
  const retired = `${SOURCE_TEMP_PREFIX}${randomUUID()}.deleted`;
  if (entry(retired)) fail('unavailable');
  try { rename(name, retired); }
  catch (error) { if (error.code === 'ENOENT') fail('source-conflict'); throw error; }
  const moved = entry(retired);
  try {
    verify(chain);
    // rename changes ctime; all other parts of the inspected file's identity must match.
    const ready = entry(retired);
    if (!moved || !ready || version(moved, false) !== version(original, false) || version(ready) !== version(moved)) fail('source-conflict');
    unlinkSync(retired);
    return { deleted: true };
  } catch (error) {
    // Restore only the quarantined inode, without clobbering a concurrent
    // occupant. A non-regular replacement is never followed or destroyed.
    try {
      verify(chain);
      const left = entry(retired);
      if (!moved || !left?.isFile() || left.nlink !== 1n || identity(left) !== identity(moved)) fail('unavailable');
      linkSync(retired, name);
      unlinkSync(retired);
    } catch { fail('unavailable'); }
    throw error;
  }
}

function isStageName(name) {
  return typeof name === 'string' && /^\.wpi-source-\d+-[0-9a-f-]{36}\.upload$/.test(name);
}

function cleanupStage(input, chain) {
  verify(chain);
  if (!isStageName(input.stageName) || chain.at(-1).id !== input.stage?.directory) fail('directory-changed');
  const current = entry(input.stageName);
  if (current?.isFile() && current.nlink === 1n && identity(current) === input.stage.file) unlinkSync(input.stageName);
  return {};
}

export function sourceErrorResult(error) {
  return { error: error.sourceCode ?? (['ENOSPC', 'EDQUOT'].includes(error.code) ? 'source-no-space'
    : ['EACCES', 'EPERM', 'EROFS'].includes(error.code) ? 'access-denied' : 'unavailable') };
}

export function runSourceOperation(input, chunks, { rename = renameSync, freeBytes = availableBytes, stageReady = async () => {} } = {}) {
  try {
    if (!['list', 'upload', 'delete', 'download', 'cleanup-stage'].includes(input.operation)
      || (input.operation !== 'list' && !isSourceName(input.name))
      || (input.operation === 'delete' && !sourceRevision(input.revision))
      || (input.operation === 'upload' && input.expectedBytes !== undefined
        && (!Number.isSafeInteger(input.expectedBytes) || input.expectedBytes < 0))) fail('invalid-request');
    const chain = enter(input);
    if (input.operation === 'list') return list(input, chain);
    if (!chain) fail('source-not-found');
    if (input.operation === 'cleanup-stage') return cleanupStage(input, chain);
    if (input.operation === 'upload') return upload(input, chain, chunks, freeBytes, stageReady).catch(sourceErrorResult);
    if (input.operation === 'download') return download(chain, input.name);
    return remove(input, chain, rename);
  } catch (error) { return sourceErrorResult(error); }
}
