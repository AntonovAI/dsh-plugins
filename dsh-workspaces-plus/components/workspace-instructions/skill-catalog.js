import { createHash } from 'node:crypto';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';
import { fail } from './skills-format.js';
import { isSkillId } from './skills-worker.js';

const REVISION = /^[0-9a-f]{64}$/;
const readablePath = (path) => typeof path === 'string' && isAbsolute(path) && !path.includes('\0') && path.isWellFormed();
const unavailable = () => ({ status: 'unavailable' });

function localPath(path, cwd) {
  const parts = relative(join(cwd, '.agents', 'skills'), path).split('/');
  return parts.length === 1 ? isSkillId(`file/${parts[0]}`)
    : parts.length === 2 && parts[1] === 'SKILL.md' && isSkillId(`dir/${parts[0]}`);
}

function skillTreeTarget(skill, cwd) {
  const primary = skill.path;
  if (!readablePath(primary) || !primary.slice(1).split('/').every(part => part && part !== '.' && part !== '..' && !/[\\\x00-\x1f\x7f]/.test(part))) return;
  const directory = dirname(primary);
  const collection = dirname(directory);
  const knownCollection = (['project-agents', 'user-agents', 'workspace-agents'].includes(skill.source) && basename(collection) === 'skills' && basename(dirname(collection)) === '.agents')
    || (['project-dsh', 'user-dsh'].includes(skill.source) && basename(collection) === 'skills' && basename(dirname(collection)) === '.dsh')
    || (skill.source === 'bundled' && collection === process.env.DSH_BUNDLED_SKILL_DIR);
  const bundled = ['filesystem', 'workspaces-plus-inheritance'].includes(skill.provider) && knownCollection
    && basename(primary) === 'SKILL.md' && skill.resourceBase?.kind === 'directory' && skill.resourceBase.path === directory;
  const kind = bundled ? 'directory' : 'file';
  const key = createHash('sha256').update(JSON.stringify([cwd, skill.name, skill.provider, skill.source, primary, directory, kind])).digest('hex');
  return { key, kind, label: basename(bundled ? directory : primary), directory, primary };
}

function editablePaths(cwd, rows) {
  const paths = new Map();
  for (const row of rows) {
    if (!row || row.error || !isSkillId(row.id) || typeof row.revision !== 'string' || !REVISION.test(row.revision)
      || typeof row.description !== 'string' || !row.description.length
      || typeof row.disableModelInvocation !== 'boolean' || typeof row.userInvocable !== 'boolean') continue;
    const [kind, leaf] = row.id.split('/');
    const base = join(cwd, '.agents', 'skills', leaf);
    paths.set(kind === 'dir' ? join(base, 'SKILL.md') : base, row);
  }
  return paths;
}

/** Read the default preset's existing registry view without activating a Session. */
export function createWorkspaceSkillCatalog({ getSkills, getAgentPresets }) {
  async function snapshotFor(cwd, signal) {
    signal?.throwIfAborted();
    const skills = getSkills();
    if (!skills) fail('unavailable');
    const presets = getAgentPresets();
    if (!presets) fail('unavailable');
    await using lease = await presets.acquireScope();
    signal?.throwIfAborted();
    const snapshot = await skills.snapshot({ cwd, scope: lease.key, signal });
    signal?.throwIfAborted();
    return snapshot;
  }
  async function catalog(cwd, localRows, signal) {
    try {
      const snapshot = await snapshotFor(cwd, signal);
      const paths = editablePaths(cwd, localRows);
      return {
        status: 'ready', complete: snapshot.complete,
        skills: snapshot.skills.map((skill) => {
          const path = readablePath(skill.path) ? skill.path : undefined;
          const candidate = path === undefined ? undefined : paths.get(path);
          const local = candidate?.name === skill.name ? candidate : undefined;
          // Explicitly project registry summaries; do not expose provider-private data or skill bodies.
          const tree = skillTreeTarget(skill, cwd);
          return {
            origin: path !== undefined && localPath(path, cwd) ? 'local' : 'inherited',
            ...(tree ? { tree: { key: tree.key, label: tree.label, kind: tree.kind } } : {}),
            name: skill.name, description: local?.description ?? skill.description, source: skill.source, provider: skill.provider,
            invocation: local
              ? { modelInvocable: !local.disableModelInvocation, userInvocable: local.userInvocable }
              : { modelInvocable: skill.invocation.modelInvocable, userInvocable: skill.invocation.userInvocable },
            ...(path === undefined ? {} : { path }),
            ...(local ? { editable: true, id: local.id, revision: local.revision,
              ...(local.metadata === undefined ? {} : { metadata: local.metadata }) } : { editable: false }),
          };
        }),
      };
    } catch {
      signal?.throwIfAborted();
      return unavailable();
    }
  }
  catalog.resolveTree = async (cwd, { name, key }, signal) => {
    const snapshot = await snapshotFor(cwd, signal);
    if (!snapshot.complete) fail('unavailable');
    const skill = snapshot.skills.find(row => row.name === name);
    if (!skill) fail('skill-not-found');
    const target = skillTreeTarget(skill, cwd);
    if (!target || target.key !== key) fail('skill-conflict');
    return target;
  };
  return catalog;
}
