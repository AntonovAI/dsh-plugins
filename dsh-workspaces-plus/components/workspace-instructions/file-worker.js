// Run in a separate process whose working directory has been bound by the OS.
// This file and all filenames it opens are owned by the component, not the caller.
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, constants, fchmodSync, fstatSync, fsyncSync, linkSync, lstatSync,
  openSync, readSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MAX_TEXT_BYTES } from './limits.js';
const NAME = 'AGENTS.md';
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const getId = (s) => `${s.dev}:${s.ino}`;
const getVersion = (s) => [getId(s), s.size, s.ctimeNs, s.mtimeNs, s.mode].join(':');

function deny(code) {
  throw Object.assign(new Error(code), { instructionCode: code });
}

function checkRoot({ root, rootId }) {
  try {
    const here = statSync('.', { bigint: true });
    const entry = lstatSync(root, { bigint: true });
    if (getId(here) === rootId && entry.isDirectory() && getId(entry) === rootId
      && realpathSync(root) === root) return;
  } catch { /* unreachable or no longer the same directory */ }
  deny('directory-changed');
}

function fileStat() {
  let stat;
  try { stat = lstatSync(NAME, { bigint: true }); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  if (!stat.isFile() || stat.nlink !== 1n) deny('unsupported-file');
  if (stat.size > MAX_TEXT_BYTES) deny('file-too-large');
  return stat;
}

function state(input) {
  const before = fileStat();
  let text = '';
  const revision = createHash('sha256');
  revision.update(JSON.stringify([input.workspaceId, input.root, input.rootId, before ? getVersion(before) : null]));
  if (before) {
    let fd;
    try {
      fd = openSync(NAME, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      const same = (s) => s?.isFile() && s.nlink === 1n && getVersion(s) === getVersion(before);
      if (!same(fstatSync(fd, { bigint: true }))) deny('instructions-conflict');
      const bytes = Buffer.allocUnsafe(Number(before.size) + 1);
      let size = 0;
      while (size < bytes.length) {
        const n = readSync(fd, bytes, size, bytes.length - size, size);
        if (n === 0) break;
        size += n;
      }
      if (size !== Number(before.size) || !same(fstatSync(fd, { bigint: true })) || !same(fileStat())) {
        deny('instructions-conflict');
      }
      const content = bytes.subarray(0, size);
      try { text = decoder.decode(content); } catch { deny('invalid-encoding'); }
      revision.update(content);
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ELOOP') deny('instructions-conflict');
      throw error;
    } finally { if (fd !== undefined) closeSync(fd); }
  }
  return { text, exists: Boolean(before), revision: revision.digest('hex'), path: resolve(input.root, NAME),
    mode: before && (Number(before.mode) & 0o777) };
}

function save(input, prior) {
  if (Buffer.byteLength(input.text) > MAX_TEXT_BYTES) deny('file-too-large');
  if (prior.revision !== input.revision) deny('instructions-conflict');
  const assertCurrent = () => {
    checkRoot(input);
    if (state(input).revision !== prior.revision) deny('instructions-conflict');
  };
  if (!input.text.trim()) {
    if (!prior.exists) return;
    assertCurrent();
    try { unlinkSync(NAME); }
    catch (error) { if (error.code === 'ENOENT') deny('instructions-conflict'); throw error; }
    return;
  }
  if (prior.exists && input.text === prior.text) return;
  const tmp = `.dsh-instructions-${randomUUID()}.tmp`;
  let created = false;
  try {
    const fd = openSync(tmp, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    created = true;
    try {
      writeFileSync(fd, input.text, 'utf8');
      if (prior.mode !== null) fchmodSync(fd, prior.mode);
      fsyncSync(fd);
    } finally { closeSync(fd); }
    assertCurrent();
    if (prior.exists) {
      // Rename replaces the directory entry without following a symlink target.
      renameSync(tmp, NAME);
      created = false;
    } else {
      // Publish without overwriting a file created after the final check.
      try { linkSync(tmp, NAME); }
      catch (error) { if (error.code === 'EEXIST') deny('instructions-conflict'); throw error; }
    }
  } finally { if (created) unlinkSync(tmp); }
}

export function runFileOperation(input) {
  try {
    checkRoot(input);
    const prior = state(input);
    if (input.revision !== undefined) save(input, prior);
    if (input.revision === undefined) {
      checkRoot(input);
      const { mode: _mode, ...result } = prior;
      return result;
    }
    // A non-cooperating editor could publish again just after our commit.
    // A failed post-write read is an unconfirmed save, not a rejected write.
    try {
      checkRoot(input);
      const { mode: _mode, ...result } = state(input);
      if (input.text.trim() ? !result.exists || result.text !== input.text : result.exists) deny('unavailable');
      return result;
    } catch { deny('unavailable'); }
  } catch (error) {
    return { error: error.instructionCode ??
      (['EACCES', 'EPERM', 'EROFS'].includes(error.code) ? 'access-denied' : 'unavailable') };
  }
}
