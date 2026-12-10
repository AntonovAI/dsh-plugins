// One operation per subprocess. Pin each directory by entering it before using
// a relative single-component name; never use caller-supplied paths.
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, constants, fstatSync, fsyncSync, linkSync, lstatSync,
  mkdirSync, openSync, opendirSync, readSync, realpathSync, renameSync,
  statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isSourceName, MAX_SOURCE_BYTES, MAX_SOURCE_ENTRIES, SOURCES_RELATIVE_DIR,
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
    if (regular(st, device) && st.size <= MAX_SOURCE_BYTES) sources.push(row(input, chain, name, st));
  });
  verify(chain);
  return { sources: sources.sort((a, b) => a.name < b.name ? -1 : a.name === b.name ? 0 : 1) };
}

function download(chain, name) {
  const current = entry(name);
  if (!current) fail('source-not-found');
  if (!regular(current, statSync('.', statOptions).dev)) fail('unsupported-file');
  if (current.size > MAX_SOURCE_BYTES) fail('source-too-large');
  const same = (stat) => stat && version(stat) === version(current);
  let fd;
  try {
    fd = openSync(name, READ);
    if (!same(fstatSync(fd, statOptions))) fail('source-conflict');
    const bytes = Buffer.allocUnsafe(Number(current.size) + 1);
    let count = 0;
    while (count < bytes.length) {
      const read = readSync(fd, bytes, count, bytes.length - count, count);
      if (!read) break;
      count += read;
    }
    if (count !== Number(current.size) || !same(fstatSync(fd, statOptions)) || !same(entry(name))) fail('source-conflict');
    verify(chain);
    return { bytes: bytes.subarray(0, count) };
  } catch (error) {
    if (error.code === 'ELOOP' || error.code === 'ENOENT') fail('source-conflict');
    throw error;
  } finally { if (fd !== undefined) closeSync(fd); }
}

function upload(input, chain, bytes) {
  const { name } = input;
  if (entry(name)) fail('source-exists');
  scanEntries(MAX_SOURCE_ENTRIES - 1);
  verify(chain);
  const temp = `${SOURCE_TEMP_PREFIX}${randomUUID()}.upload`;
  const fd = openSync(temp, CREATE, 0o600);
  let stagedId;
  try {
    try {
      stagedId = identity(fstatSync(fd, statOptions));
      writeFileSync(fd, bytes);
      fsyncSync(fd);
    } finally { closeSync(fd); }
    verify(chain);
    const staged = entry(temp);
    if (!staged?.isFile() || staged.nlink !== 1n || identity(staged) !== stagedId) fail('source-conflict');
    try { linkSync(temp, name); }
    catch (error) { if (error.code === 'EEXIST') fail('source-exists'); throw error; }
  } finally {
    const staged = entry(temp);
    if (staged?.isFile() && identity(staged) === stagedId) unlinkSync(temp);
  }
  try {
    verify(chain);
    const stored = entry(name);
    if (!stored?.isFile() || stored.nlink !== 1n || identity(stored) !== stagedId || stored.size !== BigInt(bytes.length)) fail('unavailable');
    return { source: row(input, chain, name, stored) };
  } catch { fail('unavailable'); }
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

export function runSourceOperation(input, bytes, { rename = renameSync } = {}) {
  try {
    if (!['list', 'upload', 'delete', 'download'].includes(input.operation)
      || (input.operation !== 'list' && !isSourceName(input.name))
      || (input.operation === 'delete' && !sourceRevision(input.revision))) fail('invalid-request');
    if (input.operation === 'upload') {
      if (!Buffer.isBuffer(bytes)) fail('invalid-request');
      if (bytes.length > MAX_SOURCE_BYTES) fail('source-too-large');
    }
    const chain = enter(input);
    if (input.operation === 'list') return list(input, chain);
    if (!chain) fail('source-not-found');
    if (input.operation === 'upload') return upload(input, chain, bytes);
    if (input.operation === 'download') return download(chain, input.name);
    return remove(input, chain, rename);
  } catch (error) {
    return { error: error.sourceCode ?? (['EACCES', 'EPERM', 'EROFS'].includes(error.code) ? 'access-denied' : 'unavailable') };
  }
}
