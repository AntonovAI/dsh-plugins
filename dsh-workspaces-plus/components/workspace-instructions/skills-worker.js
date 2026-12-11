// The worker is launched with a staged OS cwd. It handles one job; no other
// operation in the process relies on cwd while the worker pins child directories.
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, constants, fchmodSync, fstatSync, fsyncSync, lstatSync,
  mkdirSync, mkdtempSync, openSync, readSync, realpathSync, readdirSync, renameSync,
  readFileSync, rmSync, rmdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fail, folded, MAX_ENTRIES, MAX_SEGMENTS, MAX_SKILL_BYTES, parseSkill,
  safeSegment, skillWithFlag } from './skills-format.js';
import { readSkillBranch } from './skill-tree.js';
import { readSkillZip } from './skills-zip.js';

const statOptions = { bigint: true };
const identities = (s) => `${s.dev}:${s.ino}`;
const version = (s, includeCtime = true) => [identities(s), s.size, includeCtime ? s.ctimeNs : '', s.mtimeNs, s.mode, s.nlink].join(':');
const matchesVersion = (s, expected) => Boolean(s && version(s) === expected);
const noFollow = constants.O_NOFOLLOW;
const READ = constants.O_RDONLY | constants.O_NONBLOCK | noFollow;
const CREATE = constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | noFollow;
const SKILL = 'SKILL.md';
const MAX_CHILDREN = 1024;
const MAX_CARDS = 512;
const MAX_DESCRIPTION = 4096;
const MAX_DISCOVERY_BYTES = 16 * MAX_SKILL_BYTES;
// ZIP entries do not have to enumerate their parent directories separately.
const MAX_TREE_ENTRIES = MAX_ENTRIES * MAX_SEGMENTS + 1;
const toError = (error) => error.skillCode ??
  (['EACCES', 'EPERM', 'EROFS'].includes(error.code) ? 'access-denied' : 'unavailable');

function entry(path) {
  try { return lstatSync(path, statOptions); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

function sameDirectory(stats, id) { return stats?.isDirectory() && identities(stats) === id; }
function pwdId() { return identities(statSync('.', statOptions)); }

function assertDirectory(path, id) {
  try {
    if (sameDirectory(entry(path), id) && realpathSync(path) === path) return;
  } catch { /* missing, replaced, or inaccessible */ }
  fail('directory-changed');
}

function pin(path, id) {
  assertDirectory(path, id);
  process.chdir(path);
  if (pwdId() !== id) fail('directory-changed');
  assertDirectory(path, id);
}

function enterLevel(parent, name, create) {
  assertDirectory(parent.path, parent.id);
  if (pwdId() !== parent.id) fail('directory-changed');
  let stats = entry(name);
  if (!stats && create) {
    try { mkdirSync(name, { mode: 0o755 }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    stats = entry(name);
  }
  if (!stats) return null;
  if (!stats.isDirectory()) fail('unsupported-file');
  const path = join(parent.path, name);
  const id = identities(stats);
  pin(path, id);
  return { path, id };
}

function paths(input, create = false) {
  const root = { path: input.root, id: input.rootId };
  if (pwdId() !== root.id) fail('directory-changed');
  assertDirectory(root.path, root.id);
  const agents = enterLevel(root, '.agents', create);
  const skills = agents && enterLevel(agents, 'skills', create);
  return { root, agents, skills };
}

function verify(p, cwd) {
  for (const dir of [p.root, p.agents, p.skills]) if (dir) assertDirectory(dir.path, dir.id);
  if (pwdId() !== cwd.id) fail('directory-changed');
  assertDirectory(cwd.path, cwd.id);
}

function nearestProjectRoot(path) {
  for (let cursor = path; ; cursor = dirname(cursor)) {
    // The DSH finder accepts a `.git` entry for both worktrees and repos.
    if (entry(join(cursor, '.git'))) return cursor;
    if (dirname(cursor) === cursor) return path;
  }
}

function safeId(raw) {
  if (typeof raw !== 'string' || raw.length > 263) return false;
  const [type, leaf, ...extra] = raw.split('/');
  return extra.length === 0 && safeSegment(leaf) && !leaf.startsWith('.wpi-skills-')
    && (type === 'dir' || (type === 'file' && leaf.endsWith('.md')));
}
export const isSkillId = safeId;

function children(path) {
  const all = readdirSync(path, { withFileTypes: true });
  if (all.length > MAX_CHILDREN) fail('archive-too-large');
  return all.sort((a, b) => a.name < b.name ? -1 : a.name === b.name ? 0 : 1);
}

function bytesAt(path, original) {
  if (!original.isFile() || original.nlink !== 1n) fail('unsupported-file');
  if (original.size > MAX_SKILL_BYTES) fail('archive-too-large');
  const rev = version(original);
  let fd;
  try {
    fd = openSync(path, READ);
    if (version(fstatSync(fd, statOptions)) !== rev) fail('skill-conflict');
    const bytes = Buffer.allocUnsafe(Number(original.size) + 1);
    let read = 0;
    for (let size; read < bytes.length && (size = readSync(fd, bytes, read, bytes.length - read, read));) read += size;
    const after = entry(path);
    if (read !== Number(original.size) || version(fstatSync(fd, statOptions)) !== rev
      || !after || version(after) !== rev) fail('skill-conflict');
    return bytes.subarray(0, read);
  } catch (error) {
    if (error.code === 'ELOOP' || error.code === 'ENOENT') fail('skill-conflict');
    throw error;
  } finally { if (fd !== undefined) closeSync(fd); }
}

function view(input, p, id, summaryOnly = false, debit = () => {}) {
  const [type, leaf] = id.split('/');
  const root = p.skills;
  verify(p, root);
  const candidate = entry(leaf);
  if (!candidate) return null;
  const rootStat = statSync('.', statOptions);
  const mount = type === 'dir' ? mountOfDirectory(root) : '';
  if (candidate.dev !== rootStat.dev) fail('unsupported-file');
  let dir = root;
  let filename = leaf;
  if (type === 'dir') {
    if (!candidate.isDirectory()) fail('unsupported-file');
    dir = { path: join(root.path, leaf), id: identities(candidate) };
    filename = SKILL;
  }
  try {
    if (type === 'dir') pin(dir.path, dir.id);
    verify(p, dir);
    if (summaryOnly && type === 'dir' && mountOfDirectory(dir) !== mount) fail('unsupported-file');
    const info = entry(filename);
    if (!info) return null;
    if (info.isFile() && info.nlink === 1n && info.size <= MAX_SKILL_BYTES) debit(Number(info.size));
    const bytes = bytesAt(filename, info);
    const parsed = parseSkill(bytes);
    const tree = type === 'dir' && !summaryOnly ? diskTree(dir, candidate, mount) : null;
    if (tree && tree.children.find((child) => child.leaf === SKILL)?.version !== version(info)) fail('skill-conflict');
    if (!matchesVersion(entry(filename), version(info))) fail('skill-conflict');
    const revision = createHash('sha256').update(JSON.stringify([input.workspaceId, root.id, id,
      dir.id, version(info), tree?.version, tree?.hash])).update(bytes).digest('hex');
    const { name, description, ...details } = parsed.meta;
    return {
      row: { id, name, description: description.slice(0, MAX_DESCRIPTION), ...details, revision },
      dir, candidate, filename, info, parsed, tree,
    };
  } finally { if (type === 'dir') pin(root.path, root.id); }
}

function catalog(input, p, summaryOnly = false) {
  if (!p.skills) return { skills: [], complete: true };
  const rows = [];
  let budget = MAX_DISCOVERY_BYTES;
  let complete = true;
  for (const { name: leaf } of children('.')) {
    // In-flight transaction workspaces do not contain a direct SKILL.md; the
    // prefix also keeps cleanup leftovers out of this editor's catalogue.
    if (!safeSegment(leaf) || leaf.startsWith('.wpi-skills-')) continue;
    const st = entry(leaf);
    if (!st) continue;
    const flat = leaf.endsWith('.md') && !st.isDirectory();
    if (!flat && !st.isDirectory() && !st.isSymbolicLink()) continue;
    const id = `${flat ? 'file' : 'dir'}/${leaf}`;
    try {
      if (st.isSymbolicLink()) fail('unsupported-file');
      const skill = view(input, p, id, summaryOnly, (size) => {
        if (summaryOnly && (budget -= size) < 0) fail('archive-too-large');
      });
      if (skill) rows.push(skill.row);
    } catch (error) {
      const code = toError(error);
      if (code === 'directory-changed') throw error;
      if (summaryOnly && budget < 0) { complete = false; break; }
      if (summaryOnly && code !== 'invalid-skill') complete = false;
      rows.push({ id, name: flat ? leaf.slice(0, -3) : leaf, error: code });
    }
    if (rows.length > MAX_CARDS) {
      if (!summaryOnly) fail('archive-too-large');
      rows.pop();
      complete = false;
      break;
    }
  }
  const counts = new Map();
  for (const row of rows) if (!row.error) counts.set(row.name, (counts.get(row.name) ?? 0) + 1);
  return { complete, skills: rows.map(({ id, name, ...row }) => counts.get(name) > 1
    ? { id, name, error: 'skill-conflict' } : { id, name, ...row }) };
}

function writeNew(path, bytes, mode = 0o644) {
  const fd = openSync(path, CREATE, 0o600);
  try {
    writeFileSync(fd, bytes);
    fchmodSync(fd, mode);
    fsyncSync(fd);
  } finally { closeSync(fd); }
}

function toggle(input, p) {
  if (!safeId(input.id)) fail('invalid-request');
  if (!p.skills) fail('skill-not-found');
  const row = catalog(input, p).skills.find((candidate) => candidate.id === input.id);
  if (!row) fail('skill-not-found');
  if (row.error) fail(row.error);
  const prior = view(input, p, input.id);
  if (!prior || prior.row.revision !== input.revision || row.revision !== input.revision) fail('skill-conflict');
  const bytes = skillWithFlag(prior.parsed, input.key, input.value);
  if (prior.row[input.key] === input.value) return { skill: prior.row };
  const tmp = `.wpi-skills-${randomUUID()}.tmp`;
  pin(prior.dir.path, prior.dir.id);
  try {
    verify(p, prior.dir);
    writeNew(tmp, bytes, Number(prior.info.mode) & 0o777);
    verify(p, prior.dir);
    const current = entry(prior.filename);
    if (!current || version(current) !== version(prior.info)) fail('skill-conflict');
    renameSync(tmp, prior.filename); // both paths are names in the pinned cwd
  } finally {
    try { unlinkSync(tmp); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    pin(p.skills.path, p.skills.id);
  }
  const result = view(input, p, input.id);
  if (result?.row[input.key] !== input.value) fail('unavailable');
  return { skill: result.row };
}

// Fingerprint metadata for a bounded tree; never open non-definition files or
// follow links. Pin each real directory before traversing its direct children.
function mountOfDirectory(dir) {
  if (process.platform !== 'linux') return '';
  if (pwdId() !== dir.id) fail('directory-changed');
  const fd = openSync('.', READ | constants.O_DIRECTORY);
  try {
    // st_dev alone does not distinguish bind mounts of the same filesystem.
    const text = readFileSync(`/proc/self/fdinfo/${fd}`, 'utf8');
    const mount = /^mnt_id:\s*(\d+)$/m.exec(text)?.[1];
    if (!mount) fail('unsupported-file');
    return mount;
  } finally { closeSync(fd); }
}

function diskTree(root, rootStat, mount) {
  const hash = createHash('sha256');
  let count = 0;
  function descend(dir, stats, leaf, depth) {
    if (++count > MAX_TREE_ENTRIES || depth > MAX_SEGMENTS) fail('archive-too-large');
    if (stats.dev !== rootStat.dev) fail('unsupported-file');
    const before = version(stats);
    hash.update(JSON.stringify([depth, leaf, version(stats, depth !== 0)]));
    const node = { leaf, id: identities(stats), version: before, hardLink: !stats.isDirectory() && stats.nlink > 1n };
    if (!stats.isDirectory()) return node;
    if (pwdId() !== dir.id) fail('directory-changed');
    assertDirectory(dir.path, dir.id);
    if (mountOfDirectory(dir) !== mount) fail('unsupported-file');
    node.children = children('.').map(({ name }) => {
      // A replacement character could be a lossy decoding of a distinct path.
      if (name.includes('\ufffd')) fail('unsupported-file');
      const child = entry(name);
      if (!child) fail('skill-conflict');
      if (!child.isDirectory()) return descend(null, child, name, depth + 1);
      const childDir = { path: join(dir.path, name), id: identities(child) };
      try {
        pin(childDir.path, childDir.id);
        return descend(childDir, child, name, depth + 1);
      } finally { pin(dir.path, dir.id); }
    });
    if (version(statSync('.', statOptions)) !== before) fail('skill-conflict');
    assertDirectory(dir.path, dir.id);
    return node;
  }
  const tree = descend(root, rootStat, '', 0);
  return { ...tree, hash: hash.digest('hex') };
}

// Delete individual names from pinned parents, never a pathname whose parent
// could have been replaced by a symlink. A link leaf is itself unlinked.
function removeTree(p, parent, node, mount, markRemoval) {
  verify(p, parent);
  const current = entry(node.leaf);
  if (!matchesVersion(current, node.version)) fail('skill-conflict');
  if (!node.children) {
    unlinkSync(node.leaf);
    markRemoval();
    return;
  }
  if (!current.isDirectory()) fail('skill-conflict');
  const dir = { path: join(parent.path, node.leaf), id: node.id };
  try {
    pin(dir.path, dir.id);
    if (mountOfDirectory(dir) !== mount) fail('unsupported-file');
    for (const child of node.children) removeTree(p, dir, child, mount, markRemoval);
  } finally { pin(parent.path, parent.id); }
  verify(p, parent);
  if (!sameDirectory(entry(node.leaf), node.id)) fail('skill-conflict');
  rmdirSync(node.leaf);
  markRemoval();
}

function assertRemovable(node) {
  // Removing a hard link could change the revision of an unselected file.
  if (node.hardLink) fail('unsupported-file');
  for (const child of node.children ?? []) assertRemovable(child);
}

function deleteSkill(input, p, rename) {
  if (!safeId(input.id)) fail('invalid-request');
  if (!p.skills) fail('skill-not-found');
  const [type, leaf] = input.id.split('/');
  const located = entry(leaf);
  if (!located) fail('skill-not-found');
  if (type === 'dir' ? !located.isDirectory() : !located.isFile()) fail('skill-conflict');
  let prior;
  try { prior = view(input, p, input.id); }
  catch (error) {
    if (['invalid-skill', 'unsupported-file'].includes(error.skillCode)) fail('skill-conflict');
    throw error;
  }
  if (!prior || prior.row.revision !== input.revision || version(prior.candidate) !== version(located)) fail('skill-conflict');
  if (prior.tree) assertRemovable(prior.tree);
  const root = p.skills;
  const mount = prior.tree ? mountOfDirectory(root) : '';
  const quarantine = `.wpi-skills-${randomUUID()}.deleted`;
  verify(p, root);
  if (!matchesVersion(entry(leaf), version(prior.candidate)) || entry(quarantine)) fail('skill-conflict');
  // Use two single-component paths in the pinned root. The retired name is
  // never accepted by this API. Check the moved identity and revision before
  // removing anything so that an uncoordinated replacement isn't deleted.
  rename(leaf, quarantine);
  let removed = false;
  let removalStarted = false;
  const markRemoval = () => { removalStarted = true; };
  const moved = entry(quarantine);
  try {
    verify(p, root);
    if (!moved || version(moved, false) !== version(prior.candidate, false)) fail('skill-conflict');
    if (prior.tree) {
      const dir = { path: join(root.path, quarantine), id: prior.tree.id };
      let tree;
      try {
        pin(dir.path, dir.id);
        tree = diskTree(dir, moved, mount);
        if (tree.hash !== prior.tree.hash) fail('skill-conflict');
      } finally { pin(root.path, root.id); }
      // Drop the definition first so an interrupted cleanup cannot leave an
      // invocable skill under the retired directory's temporary name.
      const children = [...tree.children.filter((child) => child.leaf === SKILL), ...tree.children.filter((child) => child.leaf !== SKILL)];
      removeTree(p, root, { ...tree, leaf: quarantine, children }, mount, markRemoval);
    } else {
      if (!bytesAt(quarantine, moved).equals(Buffer.from(prior.parsed.raw))) fail('skill-conflict');
      verify(p, root);
      if (!matchesVersion(entry(quarantine), version(moved))) fail('skill-conflict');
      unlinkSync(quarantine);
    }
    removed = true;
  } catch (error) {
    if (removalStarted) fail('unavailable');
    throw error;
  } finally {
    if (!removed && !removalStarted && moved) {
      verify(p, root);
      if (entry(leaf) || !matchesVersion(entry(quarantine), version(moved))) fail('unavailable');
      rename(quarantine, leaf);
    }
  }
  return { deleted: true };
}

function installTarget(input, p, name) {
  verify(p, p.skills);
  const { skills: rows } = catalog(input, p);
  const matches = rows.filter((s) => s.name === name && !s.error);
  if (matches.length > 1 || rows.some((s) => s.name === name && s.error === 'skill-conflict')) fail('skill-conflict');
  const prior = matches[0];
  const occupied = children('.').map((item) => item.name).filter((leaf) => folded(leaf) === folded(name));
  if (occupied.length && (occupied.length > 1 || prior?.id !== `dir/${name}` || occupied[0] !== name)) fail('skill-conflict');
  if (!prior) return null;
  const current = view(input, p, prior.id);
  if (!current || current.row.revision !== prior.revision) fail('skill-conflict');
  const leaf = prior.id.split('/')[1];
  return { row: prior, leaf, treeVersion: current.tree?.hash ?? version(current.candidate), id: identities(current.candidate) };
}

function compareTarget(prior, target) {
  return prior?.row.id === target?.id && prior?.row.revision === target?.revision
    && prior?.treeVersion === target?.treeVersion;
}

function buildStage(p, stage, archive) {
  const folders = new Map([['', stage]]);
  for (const { parts, directory, content, executable } of archive.entries) {
    let folder = stage;
    const folderParts = directory ? parts : parts.slice(0, -1);
    for (let i = 0; i < folderParts.length; i++) {
      const key = folderParts.slice(0, i + 1).join('/');
      let child = folders.get(key);
      if (!child) {
        pin(folder.path, folder.id);
        verify(p, folder);
        mkdirSync(folderParts[i], { mode: 0o755 });
        child = { path: join(folder.path, folderParts[i]), id: identities(entry(folderParts[i])) };
        folders.set(key, child);
      }
      folder = child;
    }
    if (!directory) {
      pin(folder.path, folder.id);
      verify(p, folder);
      writeNew(parts.at(-1), content, 0o644 | executable);
    }
  }
}

function install(input, p, archive, prior, rename, removeStage) {
  const name = archive.meta.name;
  verify(p, p.skills);
  // The provider scans one level. Put both the payload and the backup under
  // the private wrapper so neither can ever supply an extra visible skill.
  const leaf = mkdtempSync('.wpi-skills-');
  const wrapper = { leaf, path: join(p.skills.path, leaf), id: identities(entry(leaf)) };
  const payloadPath = join(leaf, 'payload');
  const backupPath = join(leaf, 'backup');
  let payload;
  let backupId;
  let committed = false;
  let result;
  const checkWrapper = () => {
    verify(p, p.skills);
    assertDirectory(wrapper.path, wrapper.id);
  };
  try {
    try {
      pin(wrapper.path, wrapper.id);
      verify(p, wrapper);
      mkdirSync('payload', { mode: 0o755 });
      payload = { path: join(wrapper.path, 'payload'), id: identities(entry('payload')) };
      buildStage(p, payload, archive);
    } finally { pin(p.skills.path, p.skills.id); }
    const current = installTarget(input, p, name);
    const expected = prior && { id: prior.row.id, revision: prior.row.revision, treeVersion: prior.treeVersion };
    if (!compareTarget(current, expected)) fail('skill-conflict');
    checkWrapper();
    assertDirectory(payload.path, payload.id);
    if (current) {
      if (entry(backupPath)) fail('skill-conflict');
      const old = entry(current.leaf);
      if (!old || identities(old) !== current.id) fail('skill-conflict');
      rename(current.leaf, backupPath);
      const moved = entry(backupPath);
      if (!moved) fail('unavailable');
      backupId = identities(moved);
      if (backupId !== current.id) fail('skill-conflict');
    }
    checkWrapper();
    assertDirectory(payload.path, payload.id);
    if (entry(name)) fail('skill-conflict');
    rename(payloadPath, name);
    committed = true;
    const installed = view(input, p, `dir/${name}`);
    if (!installed || installed.dir.id !== payload.id) fail('unavailable');
    result = { skill: installed.row };
  } catch (error) {
    if (backupId && !committed) {
      checkWrapper();
      const backupEntry = entry(backupPath);
      if (entry(prior.leaf) || !backupEntry || identities(backupEntry) !== backupId) fail('unavailable');
      rename(backupPath, prior.leaf);
      backupId = undefined;
    }
    if (committed) fail('unavailable');
    throw error;
  } finally {
    try {
      checkWrapper();
      // Do not discard the old version unless the replacement was verified.
      const backupEntry = entry(backupPath);
      if (!backupEntry || (result && backupId && identities(backupEntry) === backupId
        && sameDirectory(entry(name), payload.id))) {
        removeStage(wrapper.leaf, { recursive: true });
      } else if (result) {
        result.cleanupPending = true;
      }
    } catch (error) {
      if (!result) throw error;
      result.cleanupPending = true;
    }
  }
  return result;
}

export async function runSkillOperation(input, zipBytes, { rename = renameSync, removeStage = rmSync } = {}) {
  try {
    if (input.operation === 'tree') return readSkillBranch(input, { assertDirectory, pin, mountOfDirectory });
    let p = paths(input);
    if (input.operation === 'list' || input.operation === 'discover') {
      const discovery = input.operation === 'discover';
      const snapshot = catalog(input, p, discovery);
      verify(p, p.skills ?? p.agents ?? p.root);
      if (discovery) return snapshot;
      return { skills: snapshot.skills, ...(nearestProjectRoot(input.root) !== input.root ? { discoveryWarning: 'outside-project-root' } : {}) };
    }
    if (input.operation === 'load') {
      if (!safeId(input.id)) fail('invalid-request');
      const result = p.skills && view(input, p, input.id, true);
      if (!result) return {};
      verify(p, p.skills);
      const { parsed, row, dir, filename } = result;
      const content = parsed.raw.slice(parsed.end + 3).trim();
      const whenToUse = typeof parsed.data.whenToUse === 'string' && parsed.data.whenToUse.trim()
        ? parsed.data.whenToUse.trim().slice(0, MAX_DESCRIPTION) : undefined;
      return { skill: row, content, path: join(dir.path, filename), resourceBase: { kind: 'directory', path: dir.path },
        ...(whenToUse ? { whenToUse } : {}) };
    }
    if (input.operation === 'toggle') return toggle(input, p);
    if (input.operation === 'delete') return deleteSkill(input, p, rename);
    if (input.operation !== 'import' && input.operation !== 'replace') fail('invalid-request');
    const archive = await readSkillZip(zipBytes);
    if (!p.skills) {
      if (input.operation === 'replace') fail('skill-conflict');
      verify(p, p.agents ?? p.root);
      pin(p.root.path, p.root.id);
      p = paths(input, true);
    }
    const current = installTarget(input, p, archive.meta.name);
    if (input.operation === 'import' && current) return { collision: current };
    if (input.operation === 'replace' && (!current || !compareTarget(current, input.target))) fail('skill-conflict');
    return install(input, p, archive, current, rename, removeStage);
  } catch (error) { return { error: toError(error) }; }
}
