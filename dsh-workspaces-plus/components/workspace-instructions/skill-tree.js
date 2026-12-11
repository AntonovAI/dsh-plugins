import { lstatSync, opendirSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fail, MAX_SEGMENTS, safeSegment } from './skills-format.js';

const MAX_TREE_CHILDREN = 1024;
const MAX_SCANNED_CHILDREN = 4096;
const statOptions = { bigint: true };
const identity = (stat) => `${stat.dev}:${stat.ino}`;
const stamp = (stat) => `${identity(stat)}:${stat.mtimeNs}:${stat.ctimeNs}`;
const entry = (path) => {
  try { return lstatSync(path, statOptions); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
};

export function skillBranchSegments(value) {
  if (typeof value !== 'string' || value.length > 4096) fail('invalid-request');
  const parts = value === '' ? [] : value.split('/');
  if (parts.length > MAX_SEGMENTS || !parts.every(safeSegment)) fail('invalid-request');
  return parts;
}

// Runs in the disposable worker only. Enumerates metadata, never file contents.
export function readSkillBranch(input, { assertDirectory, pin, mountOfDirectory }) {
  const { root, rootId, target } = input;
  const parts = skillBranchSegments(input.dir);
  assertDirectory(root, rootId);
  if (identity(statSync('.', statOptions)) !== rootId) fail('directory-changed');
  if (target.kind === 'file' && parts.length) fail('invalid-request');
  const collectionPath = target.kind === 'directory' ? dirname(target.directory) : target.directory;
  const collection = entry(collectionPath);
  if (!collection) fail('skill-not-found');
  if (!collection.isDirectory()) fail('unsupported-file');
  const directories = [{ path: collectionPath, id: identity(collection) }];
  pin(collectionPath, directories[0].id);
  const mount = mountOfDirectory(directories[0]);
  function descend(part) {
    const path = join(directories.at(-1).path, part);
    const stat = entry(part);
    if (!stat) fail('skill-not-found');
    if (!stat.isDirectory() || stat.dev !== collection.dev) fail('unsupported-file');
    const directory = { path, id: identity(stat) };
    pin(path, directory.id);
    if (mountOfDirectory(directory) !== mount) fail('unsupported-file');
    directories.push(directory);
  }
  if (target.kind === 'directory') descend(basename(target.directory));
  const primaryName = basename(target.primary);
  if (!safeSegment(primaryName)) fail('unsupported-file');
  const regular = (stat) => stat?.isFile() && stat.nlink === 1n && stat.dev === collection.dev;
  const primary = entry(primaryName);
  if (!primary) fail('skill-not-found');
  if (!regular(primary)) fail('unsupported-file');
  for (const part of parts) descend(part);
  const listing = directories.at(-1);
  const before = statSync('.', statOptions);
  const entries = [];
  let truncated = false;
  if (target.kind === 'file') entries.push({ name: primaryName, type: 'file' });
  else {
    const dir = opendirSync('.');
    try {
      let scanned = 0;
      for (let item; (item = dir.readSync()); ) {
        if (++scanned > MAX_SCANNED_CHILDREN) { truncated = true; break; }
        if (!safeSegment(item.name)) continue;
        const stat = entry(item.name);
        if (!stat || stat.dev !== collection.dev) continue;
        let type;
        if (stat.isDirectory() && parts.length < MAX_SEGMENTS) {
          const child = { path: join(listing.path, item.name), id: identity(stat) };
          try {
            pin(child.path, child.id);
            if (mountOfDirectory(child) === mount) type = 'directory';
          } finally { pin(listing.path, listing.id); }
        } else if (stat.isDirectory()) truncated = true;
        else if (regular(stat)) type = 'file';
        if (!type) continue;
        if (entries.length === MAX_TREE_CHILDREN) { truncated = true; break; }
        entries.push({ name: item.name, type });
      }
    } finally { dir.closeSync(); }
  }
  const currentPrimary = entry(target.primary);
  if (!regular(currentPrimary) || stamp(currentPrimary) !== stamp(primary)) fail('skill-conflict');
  if (stamp(statSync('.', statOptions)) !== stamp(before)) fail('directory-changed');
  assertDirectory(root, rootId);
  for (const directory of directories) assertDirectory(directory.path, directory.id);
  entries.sort((a, b) => a.type !== b.type ? (a.type === 'directory' ? -1 : 1) : a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  return { entries, truncated };
}
