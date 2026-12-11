import { z } from 'zod';
import { DEFAULT_MEMORY_INSTRUCTION, MAX_MEMORY_INSTRUCTION_BYTES } from '../workspace-memory/defaults.js';

export const PREFERENCES_API = '/workspaces-plus/api/preferences';
const MAX_BODY_BYTES = MAX_MEMORY_INSTRUCTION_BYTES * 6 + 4096;
const workspaceIdSchema = z.string().min(1).max(256).refine((id) => !/[\x00-\x1f\x7f]/.test(id) && id.isWellFormed());
const memoryInstruction = z.string().refine((text) => text.trim() && text.isWellFormed()
  && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text) && Buffer.byteLength(text) <= MAX_MEMORY_INSTRUCTION_BYTES).nullable();
const preferenceFields = {
  // These are stored sandbox modes, not DSH permission preset IDs.
  permissionPreset: z.enum(['read-only', 'workspace-write', 'danger-full-access']).nullable(),
  revision: z.number().int().nonnegative(),
  memoryInstruction: memoryInstruction.optional(),
};
// Only an explicit opt-in written by this implementation enables memory.
const snapshotSchema = z.object({ ...preferenceFields, memoryOptIn: z.boolean().default(false), projectStructureEnabled: z.boolean().default(false) });
const saveSchema = z.strictObject({ ...preferenceFields, workspaceId: workspaceIdSchema, memoryEnabled: z.boolean(), projectStructureEnabled: z.boolean().optional() });
const view = ({ projectStructureEnabled, memoryOptIn, memoryInstruction, permissionPreset, revision }) => ({
  projectStructureEnabled, memoryEnabled: memoryOptIn, memoryInstruction: memoryInstruction ?? null, permissionPreset, revision,
});
const defaults = Object.freeze({ projectStructureEnabled: false, memoryOptIn: false, permissionPreset: null, revision: 0 });
const domainSpec = {
  name: 'workspaces_plus_preferences', version: 1,
  tables: { preferences: { valueSchema: snapshotSchema } },
};

class PreferencesIssue extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export async function openWorkspacePreferences({ storageDomain, registry, getMemory = () => undefined }) {
  const domain = await storageDomain.open(domainSpec);
  let table;
  try { table = domain.table('preferences'); }
  catch (error) {
    await domain.close();
    throw error;
  }
  const tails = new Map();
  let closing;

  function current(workspaceId) {
    // Registration, not the current path or any workspace file, authorizes this key.
    if (!registry.get(workspaceId)) throw new PreferencesIssue('workspace-not-found', 404);
    return table.get(workspaceId) ?? defaults;
  }

  return {
    // Synchronous Host accessor. Return a copy, never the domain record itself.
    read(workspaceId) {
      if (closing) throw new PreferencesIssue('unavailable', 503);
      if (!workspaceIdSchema.safeParse(workspaceId).success) throw new PreferencesIssue('invalid-request');
      return view(current(workspaceId));
    },
    publicView(workspaceId) {
      return { ...this.read(workspaceId), memoryDefaultInstruction: DEFAULT_MEMORY_INSTRUCTION, memoryAvailable: Boolean(getMemory()) };
    },
    async save(data) {
      if (closing) throw new PreferencesIssue('unavailable', 503);
      const parsed = saveSchema.safeParse(data);
      if (!parsed.success) throw new PreferencesIssue('invalid-request');
      const { workspaceId, memoryEnabled, permissionPreset, revision } = parsed.data;
      // The compare and write must share a queue slot, including the first
      // write, because a domain table cannot update an absent row atomically.
      const write = (tails.get(workspaceId) ?? Promise.resolve()).then(async () => {
        const prior = view(current(workspaceId));
        if (prior.revision !== revision) throw new PreferencesIssue('preferences-conflict', 409);
        if (revision === Number.MAX_SAFE_INTEGER) throw new PreferencesIssue('unavailable', 503);
        const { memoryInstruction = prior.memoryInstruction } = parsed.data;
        const memory = getMemory();
        if ((memoryEnabled !== prior.memoryEnabled || memoryInstruction !== prior.memoryInstruction) && !memory) {
          throw new PreferencesIssue('memory-unavailable', 503);
        }
        if (memoryEnabled && !prior.memoryEnabled) {
          try {
            const initialized = await memory.run(workspaceId, 'initialize');
            if (initialized?.indexUpdated === false) throw new PreferencesIssue(initialized.indexError ?? 'unavailable', 409);
          } catch (error) {
            if (error instanceof PreferencesIssue || error?.name !== 'MemoryIssue') throw error;
            throw new PreferencesIssue(error.code, error.status ?? (error.code === 'index-conflict' ? 409 : 422));
          }
          if (getMemory() !== memory) throw new PreferencesIssue('memory-unavailable', 503);
          current(workspaceId);
        }
        const next = { projectStructureEnabled: parsed.data.projectStructureEnabled ?? prior.projectStructureEnabled,
          memoryOptIn: memoryEnabled, memoryInstruction,
          permissionPreset, revision: revision + 1 };
        await table.put(workspaceId, next);
        return view(next);
      });
      const tail = write.catch(() => {});
      tails.set(workspaceId, tail);
      void tail.then(() => { if (tails.get(workspaceId) === tail) tails.delete(workspaceId); });
      return write;
    },
    close() {
      closing ??= Promise.all(tails.values()).then(() => domain.close());
      return closing;
    },
  };
}

function reply(res, status, value, headers) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
    'x-content-type-options': 'nosniff', ...headers });
  res.end(JSON.stringify(value));
}

async function json(req) {
  const contentType = req.headers['content-type'];
  if (typeof contentType !== 'string' || !/^application\/json(?:\s*;|\s*$)/i.test(contentType)) {
    throw new PreferencesIssue('invalid-request', 415);
  }
  if (Number(req.headers['content-length']) > MAX_BODY_BYTES) throw new PreferencesIssue('file-too-large', 413);
  const chunks = [];
  let length = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.from(chunk);
    length += bytes.length;
    if (length > MAX_BODY_BYTES) throw new PreferencesIssue('file-too-large', 413);
    chunks.push(bytes);
  }
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))); }
  catch { throw new PreferencesIssue('invalid-request'); }
}

export function preferencesHttp({ admit, operations, warn = () => {} }) {
  return async (req, res) => {
    try {
      const admission = admit(req);
      if ('rejection' in admission || admission.peer.principal.kind !== 'owner') {
        return reply(res, admission.rejection ?? 403, { error: 'access-denied' });
      }
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname !== PREFERENCES_API) return reply(res, 404, { error: 'invalid-request' });
      if (req.method === 'GET') {
        if (url.searchParams.size !== 1) throw new PreferencesIssue('invalid-request');
        return reply(res, 200, operations.publicView(url.searchParams.get('workspaceId')));
      }
      if (req.method === 'PUT') {
        if (url.searchParams.size) throw new PreferencesIssue('invalid-request');
        const data = await json(req);
        if (res.destroyed) return;
        return reply(res, 200, await operations.save(data));
      }
      return reply(res, 405, { error: 'invalid-request' }, { allow: 'GET, PUT' });
    } catch (error) {
      if (error instanceof PreferencesIssue) return reply(res, error.status, { error: error.code });
      warn('Workspaces Plus Preferences: request could not be completed');
      return reply(res, 500, { error: 'unavailable' });
    } finally {
      req.resume();
    }
  };
}
