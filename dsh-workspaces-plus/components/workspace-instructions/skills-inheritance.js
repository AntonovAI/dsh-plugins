import { realpath } from 'node:fs/promises';
import { dirname, isAbsolute, join } from 'node:path';
import { isSkillName } from './skills-format.js';
import { isSkillId } from './skills-worker.js';

export const INHERITANCE_PROVIDER = 'workspaces-plus-inheritance';
const MAX_ROOTS = 8;
const MAX_CANDIDATES = 512;
const DISCOVERY_TIMEOUT = 5_000;

const validRow = (row) => row && !row.error && isSkillId(row.id) && isSkillName(row.name)
  && typeof row.description === 'string' && row.description.length > 0
  && typeof row.disableModelInvocation === 'boolean' && typeof row.userInvocable === 'boolean';

function ancestry(registry, workspace) {
  const paths = new Map(registry.list().map((row) => [row.path, row]));
  const chain = [workspace];
  let path = workspace.path;
  for (let parent; (parent = dirname(path)) !== path; path = parent) {
    const source = paths.get(parent);
    if (source) chain.push(source);
    if (chain.length > MAX_ROOTS) break;
  }
  return chain;
}

function location(workspace, id) {
  const [type, leaf] = id.split('/');
  const root = join(workspace.path, '.agents', 'skills');
  return type === 'dir' ? join(root, leaf, 'SKILL.md') : join(root, leaf);
}

function summary(workspace, row) {
  const path = location(workspace, row.id);
  return {
    name: row.name, description: row.description, path, source: 'workspace-agents', provider: INHERITANCE_PROVIDER,
    resourceBase: { kind: 'directory', path: dirname(path) },
    invocation: { modelInvocable: !row.disableModelInvocation, userInvocable: row.userInvocable },
    ...(row.metadata ? { metadata: row.metadata } : {}),
  };
}

export function createSkillInheritance({ registry, read, cacheMs = 30_000 }) {
  let notify;
  let timer;
  let generation = 0;

  function invalidate() {
    generation++;
    clearTimeout(timer);
    timer = undefined;
    notify?.();
  }

  function armCacheExpiry() {
    if (timer !== undefined || !notify) return;
    timer = setTimeout(invalidate, cacheMs);
    timer.unref?.();
  }

  async function select(chain, initialRows, signal) {
    const deadline = AbortSignal.timeout(DISCOVERY_TIMEOUT);
    const io = signal ? AbortSignal.any([signal, deadline]) : deadline;
    const winners = [];
    const seen = new Set();
    for (const [depth, source] of chain.entries()) {
      signal?.throwIfAborted();
      if (depth >= MAX_ROOTS || io.aborted) return { winners, complete: false };
      let observation;
      try {
        observation = depth === 0 && initialRows !== undefined
          ? { skills: initialRows, complete: initialRows.every((row) => !row.error || ['skill-conflict', 'invalid-skill'].includes(row.error)) }
          : await read(source.id, 'discover', { expectedPath: source.path }, io);
        signal?.throwIfAborted();
        if (io.aborted || !Array.isArray(observation?.skills)) return { winners, complete: false };
      } catch {
        signal?.throwIfAborted();
        return { winners, complete: false };
      }
      for (const row of observation.skills) {
        if (seen.has(row.name)) continue;
        if (!validRow(row)) {
          // Same-root duplicates have no valid winner; don't unmask a farther source for that name.
          if (row.error === 'skill-conflict' && isSkillName(row.name)) seen.add(row.name);
          continue;
        }
        if (winners.length >= MAX_CANDIDATES) return { winners, complete: false };
        seen.add(row.name);
        winners.push({ row, source, depth });
      }
      // An unreadable nearer directory could contain any of the farther names.
      if (!observation.complete) return { winners, complete: false };
    }
    return { winners, complete: true };
  }

  async function forCwd(cwd, signal) {
    signal?.throwIfAborted();
    if (typeof cwd !== 'string' || !isAbsolute(cwd) || cwd.includes('\0')) return null;
    const canonical = await realpath(cwd).catch(() => null);
    signal?.throwIfAborted();
    if (!canonical) return null;
    return registry.list().find((row) => row.path === canonical) ?? null;
  }

  function provider(control) {
    const { signal: lifetime, invalidate: publish } = control;
    notify = publish;
    lifetime.addEventListener('abort', () => {
      notify = undefined;
      invalidate();
    }, { once: true });
    return {
      name: INHERITANCE_PROVIDER,
      async list({ cwd, signal } = {}) {
        const io = signal ? AbortSignal.any([signal, lifetime]) : lifetime;
        armCacheExpiry(); // also covers a missing or currently unregistered cwd
        const workspace = await forCwd(cwd, io);
        if (!workspace) return [];
        const selected = await select(ancestry(registry, workspace), undefined, io);
        return { complete: selected.complete, candidates: selected.winners.map(({ row, source }) => ({
          ...summary(source, row),
          // Complement same-layer project roots too; preset layers still take precedence.
          rank: 225,
          locator: { workspaceId: workspace.id, sourceId: source.id, sourcePath: source.path, id: row.id },
        })) };
      },
      async get(candidate, { cwd, signal } = {}) {
        const io = signal ? AbortSignal.any([signal, lifetime]) : lifetime;
        const epoch = generation;
        const workspace = await forCwd(cwd, io);
        const { workspaceId, sourceId, sourcePath, id } = candidate.locator;
        if (!workspace || workspace.id !== workspaceId || !ancestry(registry, workspace).slice(0, MAX_ROOTS)
          .some((row) => row.id === sourceId && row.path === sourcePath)) return undefined;
        let loaded;
        try { loaded = await read(sourceId, 'load', { id, expectedPath: sourcePath }, io); }
        catch { io.throwIfAborted(); invalidate(); return undefined; }
        io.throwIfAborted();
        if (epoch !== generation) return undefined;
        if (!validRow(loaded?.skill) || loaded.skill.name !== candidate.name || typeof loaded.content !== 'string') {
          invalidate();
          return undefined;
        }
        if (loaded.skill.disableModelInvocation === candidate.invocation.modelInvocable
          || loaded.skill.userInvocable !== candidate.invocation.userInvocable
          || loaded.skill.description !== candidate.description) invalidate();
        return { ...summary({ path: sourcePath }, loaded.skill), content: loaded.content,
          ...(loaded.whenToUse ? { whenToUse: loaded.whenToUse } : {}) };
      },
    };
  }

  return {
    provider, invalidate,
    async inherited(workspaceId, localRows, signal) {
      const workspace = registry.get(workspaceId);
      if (!workspace) return { inheritedSkills: [], inheritanceIncomplete: true };
      const chain = ancestry(registry, workspace);
      if (chain.length === 1) return { inheritedSkills: [] };
      const selected = await select(chain, localRows, signal);
      return {
        inheritedSkills: selected.winners.filter(({ depth }) => depth > 0)
          .map(({ row, source }) => ({ ...row, sourceWorkspaceId: source.id, sourceTitle: source.title })),
        ...(!selected.complete ? { inheritanceIncomplete: true } : {}),
      };
    },
  };
}
