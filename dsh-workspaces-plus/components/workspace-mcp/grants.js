import { z } from 'zod';

export const mcpName = z.string().regex(/^[A-Za-z0-9_-]{1,32}$/);
export const workspaceKey = z.string().min(1).max(256).refine(id => id.isWellFormed() && !/[\x00-\x1f\x7f]/.test(id));
export const revisionValue = z.number().int().nonnegative();
const schema = z.strictObject({ revision: revisionValue, names: z.array(mcpName) });
const ownerSchema = z.strictObject({ name: mcpName, origin: z.string().url() });
const managedRef = z.string().regex(/^WORKSPACES_PLUS_MCP_[a-f0-9]{32}$/);
const mutationSchema = z.strictObject({
  name: mcpName, newName: mcpName.optional(), digest: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  oldDigest: z.string().regex(/^[a-f0-9]{64}$/).optional(), retired: z.literal(true).optional(), confirmed: z.boolean().optional(), oldRef: managedRef.optional(), keepRef: managedRef.optional(), newRef: managedRef.optional(),
});
const spec = { name: 'workspaces_plus_mcp', version: 1, tables: {
  grants: { valueSchema: schema }, refs: { valueSchema: ownerSchema }, mutations: { valueSchema: mutationSchema },
} };
const initial = { revision: 0, names: [] };

export class McpIssue extends Error {
  constructor(code, status = 400) { super(code); this.code = code; this.status = status; }
}

export async function openMcpGrants({ storageDomain, registry }) {
  const domain = await storageDomain.open(spec);
  let table, refs, mutations;
  try { table = domain.table('grants'); refs = domain.table('refs'); mutations = domain.table('mutations'); }
  catch (error) { await domain.close(); throw error; }
  let tail = Promise.resolve(), closing;
  const queue = (work) => {
    if (closing) return Promise.reject(new McpIssue('mcp-unavailable', 503));
    const result = tail.then(work);
    tail = result.catch(() => {});
    return result;
  };
  function read(id) {
    if (!workspaceKey.safeParse(id).success) throw new McpIssue('invalid-request');
    if (!registry.get(id)) throw new McpIssue('workspace-not-found', 404);
    const row = table.get(id) ?? initial;
    return { revision: row.revision, names: [...row.names] };
  }
  async function put(id, row, names) {
    if (row.revision === Number.MAX_SAFE_INTEGER) throw new McpIssue('mcp-unavailable', 503);
    const next = { revision: row.revision + 1, names };
    await table.put(id, next);
    return { revision: next.revision, names: [...next.names] };
  }
  return {
    read(id) {
      if (closing) throw new McpIssue('mcp-unavailable', 503);
      return read(id);
    },
    set(id, name, enabled, expectedRevision) {
      return queue(async () => {
        if (!mcpName.safeParse(name).success || typeof enabled !== 'boolean' || !revisionValue.safeParse(expectedRevision).success) {
          throw new McpIssue('invalid-request');
        }
        const row = read(id);
        if (row.revision !== expectedRevision) throw new McpIssue('mcp-conflict', 409);
        if (row.names.includes(name) === enabled) return row;
        return put(id, row, enabled ? [...row.names, name].sort() : row.names.filter(value => value !== name));
      });
    },
    refOwner(ref) { return refs.get(ref); },
    ownsRef(ref) { return refs.get(ref) !== undefined; },
    ownedRefs() { return [...refs.keys()]; },
    rememberRef(ref, owner) { return queue(() => refs.put(ref, ownerSchema.parse(owner))); },
    forgetRef(ref) { return queue(() => refs.delete(ref)); },
    mutations() { return [...mutations.entries()].map(([,row])=>row); },
    putMutation(name, row) { return queue(() => mutations.put(name, mutationSchema.parse(row))); },
    deleteMutation(name) { return queue(() => mutations.delete(name)); },
    replaceServer(from, to) {
      return queue(async () => {
        if (from === to || !mcpName.safeParse(from).success || !mcpName.safeParse(to).success) throw new McpIssue('invalid-request');
        for (const [id,row] of [...table.entries()]) {
          if (row.names.includes(from)) await put(id,row,[...new Set(row.names.map(name=>name===from?to:name))].sort());
        }
      });
    },
    dropServer(name) {
      return queue(async () => {
        if (!mcpName.safeParse(name).success) throw new McpIssue('invalid-request');
        for (const [id, row] of [...table.entries()]) {
          if (row.names.includes(name)) await put(id, row, row.names.filter(value => value !== name));
        }
      });
    },
    close() { return closing ??= tail.then(() => domain.close()); },
  };
}
