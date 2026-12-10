// Only the dedicated file subprocess calls these functions. Its cwd pins the
// last directory in the checked chain, so relative writes never follow a
// replaced ancestor or any caller-provided path.
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, constants, fstatSync, fsyncSync, linkSync, lstatSync, mkdirSync, openSync,
  opendirSync, readSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { exactKeys, HooksIssue, isHookEvent, isName, MAX_SCRIPT_BYTES, MAX_SCRIPTS, validEdit } from './format.js';

const CONFIG = 'hooks.json';
const MAX_CONFIG_BYTES = 64 * 1024;
const statOptions = { bigint: true };
const READ = constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW;
const CREATE = constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW;
const utf8 = new TextDecoder('utf-8', { fatal: true });
const identity = (stat) => `${stat.dev}:${stat.ino}`;
const version = (stat, ctime = true) => stat && [identity(stat), stat.mode, stat.nlink, stat.size,
  stat.mtimeNs, ctime ? stat.ctimeNs : ''].join(':');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const fail = (code) => { throw new HooksIssue(code); };

function entry(path) {
  try { return lstatSync(path, statOptions); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

function verify(chain) {
  try {
    if (identity(statSync('.', statOptions)) === chain.at(-1).id && chain.every(({ path, id }) => {
      const st = entry(path);
      return st?.isDirectory() && identity(st) === id && realpathSync(path) === path;
    })) return;
  } catch { /* missing, replaced, or inaccessible */ }
  fail('directory-changed');
}

function moveTo(chain) {
  try { process.chdir(chain.at(-1).path); }
  catch { fail('directory-changed'); }
  verify(chain);
}

function enter(chain, part, create) {
  verify(chain);
  let candidate = entry(part);
  if (!candidate && create) {
    try { mkdirSync(part, { mode: 0o700 }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    candidate = entry(part);
    if (!candidate) fail('directory-changed');
  }
  if (!candidate) return null;
  if (!candidate.isDirectory() || candidate.dev !== statSync('.', statOptions).dev) fail('unsupported-file');
  const next = [...chain, { path: join(chain.at(-1).path, part), id: identity(candidate) }];
  try { process.chdir(part); }
  catch { fail('directory-changed'); }
  verify(next);
  return next;
}

function regular(stat) {
  return stat?.isFile() && stat.nlink === 1n && stat.dev === statSync('.', statOptions).dev;
}

function readChecked(chain, name, original) {
  const stamp = version(original);
  let fd;
  try {
    fd = openSync(name, READ);
    if (version(fstatSync(fd, statOptions)) !== stamp) fail('hooks-conflict');
    const bytes = Buffer.allocUnsafe(Number(original.size) + 1);
    let count = 0;
    while (count < bytes.length) {
      const n = readSync(fd, bytes, count, bytes.length - count, count);
      if (!n) break;
      count += n;
    }
    if (count !== Number(original.size) || version(fstatSync(fd, statOptions)) !== stamp
      || version(entry(name)) !== stamp) fail('hooks-conflict');
    verify(chain);
    return bytes.subarray(0, count);
  } catch (error) {
    if (['ELOOP', 'ENOENT', 'ENOTDIR'].includes(error.code)) fail('hooks-conflict');
    throw error;
  } finally { if (fd !== undefined) closeSync(fd); }
}

function revision(input, chain, name, stamp, hash) {
  return sha256(JSON.stringify([input.workspaceId, chain, name, stamp, hash]));
}

function config(input, root, hooks) {
  const original = hooks ? entry(CONFIG) : null;
  if (!original) return { bindings: [], original, revision: revision(input, root, CONFIG, null, null) };
  if (!regular(original) || original.size > MAX_CONFIG_BYTES) fail('invalid-config');
  const bytes = readChecked(hooks, CONFIG, original);
  let value;
  try { value = JSON.parse(utf8.decode(bytes)); }
  catch { fail('invalid-config'); }
  if (!exactKeys(value, ['version', 'hooks']) || value.version !== 1 || !Array.isArray(value.hooks)
    || value.hooks.length > MAX_SCRIPTS || value.hooks.some((row) => !exactKeys(row, ['script', 'event'])
      || !isName(row.script) || !isHookEvent(row.event))
    || new Set(value.hooks.map(({ script }) => script)).size !== value.hooks.length) fail('invalid-config');
  return { bindings: value.hooks, original, revision: revision(input, hooks, CONFIG, version(original), sha256(bytes)) };
}

function names(chain) {
  verify(chain);
  const dir = opendirSync('.');
  const result = [];
  let count = 0;
  try {
    for (let item; (item = dir.readSync()); ) {
      if (++count > MAX_SCRIPTS) fail('too-many-scripts');
      if (isName(item.name)) result.push(item.name);
    }
  } finally { dir.closeSync(); }
  return { names: result.sort(), count };
}

function readScripts(input, chain, candidates) {
  if (!chain) return [];
  const rows = [];
  for (const name of candidates) {
    const original = entry(name);
    if (!original) fail('hooks-conflict');
    if (!regular(original) || original.size > MAX_SCRIPT_BYTES) continue;
    const bytes = readChecked(chain, name, original);
    try { utf8.decode(bytes); }
    catch { continue; }
    const hash = sha256(bytes);
    rows.push({ name, hash, revision: revision(input, chain, name, version(original), hash), original, bytes });
  }
  verifyScripts(chain, rows);
  return rows;
}

function verifyScripts(chain, rows) {
  if (!chain) return;
  verify(chain);
  for (const row of rows) if (version(entry(row.name)) !== version(row.original)) fail('hooks-conflict');
}

function verifyConfig(hooks, before) {
  verify(hooks);
  if (version(entry(CONFIG)) !== version(before.original)) fail('hooks-conflict');
}

function publish(chain, target, bytes, check, before = null) {
  verify(chain);
  const temp = `.wpp-hook-${randomUUID()}.tmp`;
  const fd = openSync(temp, CREATE, 0o600);
  let staged;
  try {
    try {
      staged = identity(fstatSync(fd, statOptions));
      writeFileSync(fd, bytes);
      fsyncSync(fd);
    } finally { closeSync(fd); }
    verify(chain);
    check();
    const current = entry(temp);
    if (!regular(current) || identity(current) !== staged) fail('hooks-conflict');
    if (before) renameSync(temp, target);
    else {
      try { linkSync(temp, target); }
      catch (error) {
        if (error.code === 'EEXIST') fail(target === CONFIG ? 'hooks-conflict' : 'script-exists');
        throw error;
      }
    }
  } finally {
    const left = entry(temp);
    if (left?.isFile() && identity(left) === staged) unlinkSync(temp);
  }
  verify(chain);
  const stored = entry(target);
  if (!regular(stored) || identity(stored) !== staged || stored.size !== BigInt(bytes.length)
    || !readChecked(chain, target, stored).equals(bytes)) fail('hooks-conflict');
  return version(stored);
}

function remove(chain, row) {
  verifyScripts(chain, [row]);
  const retired = `.wpp-hook-${randomUUID()}.deleted`;
  if (entry(retired)) fail('unavailable');
  try { renameSync(row.name, retired); }
  catch (error) { if (error.code === 'ENOENT') fail('hooks-conflict'); throw error; }
  const moved = entry(retired);
  try {
    verify(chain);
    // rename changes ctime; do not delete a replacement moved by the race.
    const ready = entry(retired);
    if (!regular(ready) || version(ready, false) !== version(row.original, false)
      || version(ready) !== version(moved)) fail('hooks-conflict');
    unlinkSync(retired);
  } catch (error) {
    try {
      verify(chain);
      const left = entry(retired);
      if (!regular(left) || version(left) !== version(moved)) fail('unavailable');
      linkSync(retired, row.name);
      unlinkSync(retired);
    } catch { fail('unavailable'); }
    throw error;
  }
}

function snapshot(input, root, hooks, scriptsDir, before, namesToRead) {
  const rows = readScripts(input, scriptsDir, namesToRead);
  if (hooks) {
    moveTo(hooks);
    verifyConfig(hooks, before);
    if (scriptsDir) {
      moveTo(scriptsDir);
      verifyScripts(scriptsDir, rows);
    } else if (entry('scripts')) fail('directory-changed');
  } else {
    // Detect a new hook directory during an initially empty read.
    moveTo(root);
    for (const part of ['.dsh', 'workspaces-plus', 'hooks']) {
      root = enter(root, part, false);
      if (!root) break;
    }
    if (root) fail('directory-changed');
  }
  return rows;
}

function publicRows(rows, bindings, includeBytes) {
  const events = new Map(bindings.map(({ script, event }) => [script, event]));
  return rows.map(({ name, revision, hash, bytes }) => ({ name, revision, hash,
    event: events.get(name) ?? null, ...(includeBytes ? { size: bytes.length } : {}) }));
}

export function runHookIO(input, bytes) {
  const { operation, name } = input;
  if (!['list', 'upload', 'setBinding', 'remove', 'runnable'].includes(operation)
    || (operation === 'upload' && (!isName(name) || bytes.length > MAX_SCRIPT_BYTES))
    || (operation === 'runnable' && name !== undefined && !isName(name))
    || (['setBinding', 'remove'].includes(operation) && !validEdit(input, operation === 'setBinding'))) fail('invalid-request');
  const root = [{ path: input.root, id: input.rootId }];
  verify(root);
  const getHooks = (create) => {
    moveTo(root);
    return ['.dsh', 'workspaces-plus', 'hooks'].reduce((chain, part) => chain && enter(chain, part, create), root);
  };
  let hooks = getHooks(false);
  let before = config(input, root, hooks);
  const previousRevision = before.revision;
  if (operation === 'runnable' && input.grants?.configRevision !== before.revision) return { rows: [] };
  if (operation === 'upload' && !hooks) {
    hooks = getHooks(true);
    before = config(input, root, hooks);
  }
  const scriptsDir = hooks && enter(hooks, 'scripts', operation === 'upload');
  const scan = scriptsDir ? names(scriptsDir) : { names: [], count: 0 };

  if (operation === 'runnable') {
    const grants = new Map(input.grants.scripts.map((grant) => [grant.name, grant]));
    const bound = new Map(before.bindings.map(({ script, event }) => [script, event]));
    const candidates = scan.names.filter((file) => {
      const event = bound.get(file);
      return (name === undefined || name === file) && (input.event === undefined || event === input.event)
        && event !== undefined && grants.get(file)?.event === event;
    });
    const rows = snapshot(input, root, hooks, scriptsDir, before, candidates).filter((row) => {
      const grant = grants.get(row.name);
      return grant.scriptRevision === row.revision && grant.hash === row.hash;
    });
    return { rows: publicRows(rows, before.bindings, true), payload: rows.map((row) => row.bytes) };
  }

  if (operation === 'upload') {
    if (entry(name)) fail('script-exists');
    if (scan.count >= MAX_SCRIPTS) fail('too-many-scripts');
    publish(scriptsDir, name, bytes, () => {});
  } else if (operation !== 'list') {
    if (input.revision !== before.revision) fail('hooks-conflict');
    if (!scan.names.includes(name)) fail('script-not-found');
    const [reviewed] = readScripts(input, scriptsDir, [name]);
    if (!reviewed || reviewed.revision !== input.scriptRevision) fail('hooks-conflict');
    const nextEvent = operation === 'remove' ? null : input.event;
    const currentEvent = before.bindings.find((binding) => binding.script === name)?.event ?? null;
    if (nextEvent !== currentEvent) {
      const bindings = before.bindings.filter((binding) => binding.script !== name);
      if (nextEvent) bindings.push({ script: name, event: nextEvent });
      if (bindings.length > MAX_SCRIPTS) fail('too-many-scripts');
      moveTo(hooks);
      const data = Buffer.from(`${JSON.stringify({ version: 1, hooks: bindings }, null, 2)}\n`);
      const stored = publish(hooks, CONFIG, data, () => verifyConfig(hooks, before), before.original);
      before = config(input, root, hooks);
      if (version(before.original) !== stored) fail('hooks-conflict');
      moveTo(scriptsDir);
    }
    if (operation === 'remove') remove(scriptsDir, reviewed);
  }

  const rows = snapshot(input, root, hooks, scriptsDir, before, scriptsDir ? names(scriptsDir).names : []);
  if (operation === 'setBinding' && !rows.some((row) => row.name === name && row.revision === input.scriptRevision)) fail('hooks-conflict');
  if (operation === 'remove' && rows.some((row) => row.name === name)) fail('hooks-conflict');
  return { revision: before.revision, previousRevision, rows: publicRows(rows, before.bindings, false) };
}
