// A subprocess performs one action. Pin each directory by entering it; use
// only relative one-component names for I/O, and re-check the canonical chain.
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, constants, fchmodSync, fstatSync, fsyncSync, linkSync, lstatSync,
  mkdirSync, openSync, opendirSync, readSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compareMemoryRows, INDEX_NAME, parseManagedIndex, isMemoryName,
  MAX_DIRECTORY_ENTRIES, MAX_INDEX_BYTES, MAX_NOTE_BYTES, MAX_NOTE_FILE_BYTES, MEMORIES_DIR,
  memoryIssue, NOTE_MUTATIONS, noteFields, renderIndex, renderNote, setNoteEnabled, validateArgs } from './format.js';

const statOptions = { bigint: true };
const READ = constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW;
const CREATE = constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW;
const utf8 = new TextDecoder('utf-8', { fatal: true });
const fail = (code) => { throw memoryIssue(code); };
const identity = (stat) => `${stat.dev}:${stat.ino}`;
const version = (stat, ctime = true) => [identity(stat), stat.mode, stat.nlink, stat.size,
  stat.mtimeNs, ctime ? stat.ctimeNs : ''].join(':');
const same = (left, right) => left && right ? version(left) === version(right) : left === right;
const regular = (stat, device) => stat?.isFile() && stat.nlink === 1n && stat.dev === device;
const transient = (kind) => `.wpm-${randomUUID()}.${kind}`;

function entry(name) {
  try { return lstatSync(name, statOptions); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

function verifyPaths(chain) {
  try {
    if (chain.every(({ path, id }) => {
      const current = entry(path);
      return current?.isDirectory() && identity(current) === id && realpathSync(path) === path;
    })) return;
  } catch { /* missing, replaced, or inaccessible */ }
  fail('directory-changed');
}

function verify(chain) {
  if (identity(statSync('.', statOptions)) !== chain.at(-1).id) fail('directory-changed');
  verifyPaths(chain);
}

function inDirectory(chain, action) {
  // Re-enter the root first. No relative pathname is used until its identity
  // has been verified, including on the way back from the notes directory.
  const root = [chain[0]];
  try { process.chdir(root[0].path); }
  catch { fail('directory-changed'); }
  verify(root);
  if (chain.length > 1) {
    const notes = entry(chain[1].name);
    if (!notes?.isDirectory() || identity(notes) !== chain[1].id) fail('directory-changed');
    try { process.chdir(chain[1].name); }
    catch { fail('directory-changed'); }
    verify(chain);
  }
  return action();
}

function notesChain(root, mkdir = false) {
  const name = MEMORIES_DIR;
  verify(root);
  let stat = entry(name);
  if (!stat && mkdir) {
    try { mkdirSync(name, { mode: 0o700 }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    stat = entry(name);
    if (!stat) fail('directory-changed');
  }
  if (!stat) return null;
  if (!stat.isDirectory() || stat.dev !== root[0].device) fail('unsupported-file');
  return [...root, { name, path: join(root[0].path, name), id: identity(stat) }];
}

function fileSnapshot(chain, name, cap, tooLarge, conflict) {
  const before = entry(name);
  if (!before) return null;
  if (!regular(before, chain[0].device)) fail('unsupported-file');
  if (before.size > BigInt(cap)) fail(tooLarge);
  let fd;
  try {
    fd = openSync(name, READ);
    if (!same(before, fstatSync(fd, statOptions))) fail(conflict);
    const bytes = Buffer.allocUnsafe(Number(before.size) + 1);
    let used = 0;
    while (used < bytes.length) {
      const count = readSync(fd, bytes, used, bytes.length - used, used);
      if (!count) break;
      used += count;
    }
    if (used !== Number(before.size) || !same(before, fstatSync(fd, statOptions)) || !same(before, entry(name))) fail(conflict);
    verify(chain);
    return { stat: before, bytes: bytes.subarray(0, used) };
  } catch (error) {
    if (['ELOOP', 'ENOENT'].includes(error.code)) fail(conflict);
    throw error;
  } finally { if (fd !== undefined) closeSync(fd); }
}

function readNote(input, chain, name) {
  const file = fileSnapshot(chain, name, MAX_NOTE_FILE_BYTES, 'memory-too-large', 'memory-conflict');
  if (!file) fail('memory-not-found');
  let decoded;
  try { decoded = utf8.decode(file.bytes); }
  catch { fail('invalid-encoding'); }
  if (decoded.includes('\0')) fail('invalid-encoding');
  const { text, ...metadata } = noteFields(name, decoded);
  return { ...file, decoded, text, row: noteRow(input, chain, name, file.stat, file.bytes, metadata) };
}

function noteRow(input, chain, name, stat, bytes, { title, description, type, enabled = true }) {
  const revision = createHash('sha256').update(JSON.stringify([
    input.workspaceId, chain.map(({ path, id }) => [path, id]), name, version(stat),
  ])).update(bytes).digest('hex');
  return { name, title, description, type, enabled, revision, relativePath: `${MEMORIES_DIR}/${name}` };
}

function scanDirectory(chain, visit) {
  const dir = opendirSync('.');
  let count = 0;
  try {
    for (let item; (item = dir.readSync()); ) {
      if (item.name === INDEX_NAME) continue;
      if (++count > MAX_DIRECTORY_ENTRIES) fail('too-many-memories');
      visit(item.name);
    }
  } finally { dir.closeSync(); }
  verify(chain);
  return count;
}

const skippedFiles = new Set(['unsupported-file', 'memory-too-large', 'invalid-encoding', 'memory-not-found', 'invalid-note']);

function scan(input, chain) {
  const rows = [];
  const count = scanDirectory(chain, (name) => {
    if (!isMemoryName(name)) return;
    try { rows.push(readNote(input, chain, name).row); }
    catch (error) {
      // Do not list external files, invalid frontmatter, or mismatched types.
      if (!skippedFiles.has(error.code)) throw error;
    }
  });
  return { count, rows: rows.sort(compareMemoryRows) };
}

function readIndex(chain) {
  const file = fileSnapshot(chain, INDEX_NAME, MAX_INDEX_BYTES, 'index-too-large', 'index-conflict');
  if (!file) return { file, text: '', managed: true, rows: [] };
  let text;
  try { text = utf8.decode(file.bytes); }
  catch { fail('invalid-encoding'); }
  const rows = parseManagedIndex(text);
  return { file, text, managed: rows !== null, rows };
}

function stage(chain, prior, bytes) {
  const name = transient('tmp');
  const fd = openSync(name, CREATE, 0o600);
  let id;
  try {
    try {
      id = identity(fstatSync(fd, statOptions));
      writeFileSync(fd, bytes);
      if (prior) fchmodSync(fd, Number(prior.stat.mode) & 0o777);
      fsyncSync(fd);
    } finally { closeSync(fd); }
    verify(chain);
    const staged = entry(name);
    if (!regular(staged, chain[0].device) || identity(staged) !== id || staged.size !== BigInt(bytes.length)) fail('unavailable');
    return { name, id, stat: staged };
  } catch (error) {
    try { clean(chain, name, id); } catch { /* never clean an unverifiable path */ }
    throw error;
  }
}

function clean(chain, name, id) {
  verify(chain);
  const staged = entry(name);
  if (staged?.isFile() && identity(staged) === id) unlinkSync(name);
}

function restore(chain, retired, name, originalStat) {
  verify(chain);
  const current = entry(retired);
  if (!same(current, originalStat) || !regular(current, chain[0].device)) fail('commit-unknown');
  try { linkSync(retired, name); }
  catch (error) { if (error.code === 'EEXIST') fail('commit-unknown'); throw error; }
  clean(chain, retired, identity(current));
}

function change(chain, name, prior, bytes, conflict, exists,
  { beforePublish = () => {}, onCommit = () => {}, rename = renameSync, preserveConcurrent = false } = {}) {
  if (bytes && prior?.bytes.equals(bytes)) {
    verify(chain);
    if (!same(prior.stat, entry(name))) fail(conflict);
    beforePublish();
    onCommit(prior.stat);
    return;
  }
  const staged = bytes ? stage(chain, prior, bytes) : null;
  let retired;
  let moved;
  let parked = false;
  let committed = false;
  try {
    verify(chain);
    beforePublish();
    if (staged && !same(staged.stat, entry(staged.name))) fail(conflict);
    if (!same(entry(name), prior?.stat ?? null)) fail(prior ? conflict : exists);
    if (staged) {
      // New files must never clobber another creator. Replacements, however,
      // atomically move the staged inode over the checked directory entry so
      // a concurrent reader never observes a missing name. rename does not
      // follow the destination, even if an external editor races this check.
      if (prior && preserveConcurrent) {
        // Node has no portable compare-and-swap rename. Park the old name,
        // verify the actual displaced inode and link without overwriting a
        // name claimed meanwhile. Keep both versions on an uncertain race.
        retired = transient('retired');
        if (entry(retired)) fail('unavailable');
        try { rename(name, retired); }
        catch (error) { if (error.code === 'ENOENT') fail(conflict); throw error; }
        parked = true;
        moved = entry(retired);
        if (!moved || version(moved, false) !== version(prior.stat, false)) fail(conflict);
        verify(chain);
        if (!same(moved, entry(retired)) || !same(staged.stat, entry(staged.name))) fail(conflict);
        try { linkSync(staged.name, name); }
        catch (error) { if (error.code === 'EEXIST') fail(conflict); throw error; }
      } else if (prior) {
        try { rename(staged.name, name); }
        catch (error) { if (error.code === 'ENOENT') fail(conflict); throw error; }
      } else {
        try { linkSync(staged.name, name); }
        catch (error) { if (error.code === 'EEXIST') fail(exists); throw error; }
      }
      committed = true;
      try {
        if (!prior || parked) clean(chain, staged.name, staged.id);
        if (parked) {
          verify(chain);
          if (!same(moved, entry(retired))) fail('commit-unknown');
          clean(chain, retired, identity(moved));
        }
      }
      finally {
        // Publication can change ctime; report the stored revision when the
        // published inode is still present, rather than a racing replacement.
        let published;
        try { published = entry(name); } catch { /* use staged metadata */ }
        onCommit(published && identity(published) === staged.id ? published : staged.stat);
      }
    } else {
      retired = transient('retired');
      if (entry(retired)) fail('unavailable');
      try { rename(name, retired); }
      catch (error) { if (error.code === 'ENOENT') fail(conflict); throw error; }
      parked = true;
      moved = entry(retired);
      if (!moved || version(moved, false) !== version(prior.stat, false)) fail(conflict);
      verify(chain);
      if (!same(moved, entry(retired))) fail(conflict);
      unlinkSync(retired);
      committed = true;
      onCommit(null);
    }
    verify(chain);
    const published = entry(name);
    if (staged ? !regular(published, chain[0].device) || identity(published) !== staged.id : published) fail(conflict);
  } catch (error) {
    if (parked && !committed) {
      try {
        if (!moved) fail('commit-unknown');
        restore(chain, retired, name, moved);
      } catch { fail('commit-unknown'); }
    }
    throw error;
  } finally {
    if (staged && !committed) {
      try { clean(chain, staged.name, staged.id); } catch { /* don't hide the primary failure */ }
    }
  }
}

function code(error) {
  return error?.name === 'MemoryIssue' ? error.code
    : ['EACCES', 'EPERM', 'EROFS'].includes(error?.code) ? 'access-denied' : 'unavailable';
}

export function runMemoryOperation(input, { progress = () => {}, rename = renameSync } = {}) {
  let outcome;
  try {
    const args = validateArgs(input.action, input);
    const { action } = input;
    const root = [{ path: input.root, id: input.rootId, device: statSync('.', statOptions).dev }];
    verify(root);
    let chain = notesChain(root);
    if (action === 'read') {
      if (!chain) fail('memory-not-found');
      const { row, text } = inDirectory(chain, () => readNote(input, chain, args.name));
      if (args.enabledOnly && !row.enabled) fail('memory-not-found');
      return { ...row, text };
    }

    let index = { file: null, text: '', managed: true, rows: [] };
    let indexError;
    if (chain) {
      try { index = inDirectory(chain, () => readIndex(chain)); }
      catch (error) {
        if (action !== 'list' || code(error) === 'directory-changed') throw error;
        indexError = code(error);
      }
    }
    if (action !== 'list' && !index.managed) fail('index-unmanaged');
    // The disk index is derived and can lag a committed note. Only check
    // its bounded, validated targets; never send note bodies to the runtime.
    if (action === 'snapshot') return { index: chain && index.rows.length ? inDirectory(chain, () => {
      let text = '';
      for (const { name, line } of index.rows) {
        try { if (readNote(input, chain, name).row.enabled) text += `${line}\n`; }
        catch (error) { if (!skippedFiles.has(error.code)) throw error; }
      }
      return text;
    }) : '' };

    const { rows, count } = chain ? inDirectory(chain, () => scan(input, chain)) : { rows: [], count: 0 };
    inDirectory(root, () => { if (chain) verifyPaths(chain); });
    if (action === 'list') {
      const indexManaged = !indexError && Boolean(index.file) && index.managed;
      const indexExists = Boolean(index.file || indexError);
      return { entries: args.enabledOnly ? rows.filter(row => row.enabled) : rows, indexExists, indexManaged,
        indexStale: !indexManaged || index.text !== renderIndex(rows),
        ...(indexError ? { indexError } : {}) };
    }
    if (action === 'initialize' || action === 'rebuild') {
      if (!chain) chain = inDirectory(root, () => notesChain(root, true));
      return inDirectory(chain, () => {
        // Use the current destination under its pinned directory, even if a
        // separate editor added a note since the preliminary discovery.
        const lines = renderIndex(scan(input, chain).rows);
        change(chain, INDEX_NAME, index.file, Buffer.from(lines), 'index-conflict', 'index-conflict', { rename });
        return { index: lines, indexExists: true, indexUpdated: true };
      });
    }

    if (!NOTE_MUTATIONS.has(action)) fail('invalid-request');
    const { name, revision } = args;
    if (action === 'create' && count >= MAX_DIRECTORY_ENTRIES) fail('too-many-memories');
    if (action !== 'create' && !chain) fail('memory-not-found');
    const next = rows.filter((row) => row.name !== name);
    if (action === 'create') next.push(args);
    if (action === 'set-enabled') {
      const target = rows.find(row => row.name === name);
      if (target) next.push({ ...target, enabled: args.enabled });
    }
    // Check bounds before mutation, then render from the actual committed set.
    renderIndex(next);
    if (!chain) chain = inDirectory(root, () => notesChain(root, true));
    return inDirectory(chain, () => {
      const checkIndex = () => {
        if (!same(index.file?.stat ?? null, entry(INDEX_NAME))) fail('index-conflict');
      };
      checkIndex();
      const prior = action === 'create' ? null : readNote(input, chain, name);
      if (args.enabledOnly && prior && !prior.row.enabled) fail('memory-not-found');
      if (prior && prior.row.revision !== revision) fail('memory-conflict');
      if (action === 'set-enabled' && prior.row.enabled === args.enabled) {
        const lines = renderIndex(scan(input, chain).rows);
        change(chain, INDEX_NAME, index.file, Buffer.from(lines), 'index-conflict', 'index-conflict', { rename, preserveConcurrent: action === 'set-enabled' });
        if (readNote(input, chain, name).row.revision !== revision) fail('memory-conflict');
        return { entry: prior.row, index: lines, indexUpdated: true };
      }
      const bytes = action === 'delete' ? null : action === 'create' ? renderNote(args) : setNoteEnabled(name, prior.decoded, args.enabled);
      const metadata = action === 'set-enabled' ? { ...prior.row, enabled: args.enabled } : args;
      change(chain, name, prior, bytes, 'memory-conflict', 'memory-exists', {
        beforePublish: checkIndex,
        rename,
        preserveConcurrent: action === 'set-enabled',
        onCommit(stat) {
          outcome = action === 'delete' ? { deleted: true, committed: true }
            : { entry: noteRow(input, chain, name, stat, bytes, metadata), committed: true };
          progress(outcome);
        },
      });
      const fresh = scan(input, chain).rows;
      const stored = fresh.find((row) => row.name === name);
      if (outcome.entry ? stored?.revision !== outcome.entry.revision : stored) fail('memory-conflict');
      const lines = renderIndex(fresh);
      change(chain, INDEX_NAME, index.file, Buffer.from(lines), 'index-conflict', 'index-conflict', { rename, preserveConcurrent: action === 'set-enabled' });
      return { ...outcome, index: lines, indexUpdated: true };
    });
  } catch (error) {
    if (outcome) return { ...outcome, indexUpdated: false, indexError: code(error) };
    return { error: code(error) };
  }
}
