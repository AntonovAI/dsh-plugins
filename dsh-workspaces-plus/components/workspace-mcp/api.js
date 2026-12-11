import { createHash } from 'node:crypto';
import { z } from 'zod';
import { mcpName, workspaceKey, revisionValue, McpIssue } from './grants.js';
import { bearerRef, credentialTemplate, createMcpCredentials } from './credentials.js';
import { connectionFailure, liveFailure, probeRefusal } from './diagnostics.js';

export const MCP_API = '/workspaces-plus/api/mcp';
const namespace = 'mcp-manager';
const maxBytes = 24 * 1024;
const statuses = new Set(['disabled','connecting','connected','reconnecting','waiting-credentials','failed','closed']);
const part = z.string().max(4096).refine(s => s.isWellFormed() && !/[\x00-\x1f\x7f]/.test(s));
const httpUrl = part.trim().refine(value => {
  try { const u = new URL(value); return /^https?:\/\//i.test(value) && !u.username && !u.password
    && !u.hash && !u.search && !value.includes('${'); }
  catch { return false; }
});
const tokenEdit = z.discriminatedUnion('mode', [
  z.strictObject({mode:z.literal('keep')}), z.strictObject({mode:z.literal('clear')}),
  z.strictObject({mode:z.literal('replace'),value:z.string().min(1).max(4096).regex(/^[\x21-\x7e]+$/)}),
]);
const entrySchema = z.discriminatedUnion('transport', [
  z.strictObject({transport:z.literal('streamable-http'),url:httpUrl,token:tokenEdit.optional()}),
  z.strictObject({transport:z.literal('stdio'),command:part.trim().min(1),args:z.array(part).max(64),cwd:part.trim().optional()}),
]);
const fields = {workspaceId: workspaceKey, name: mcpName};
const actionSchema = z.discriminatedUnion('action', [
  z.strictObject({action:z.literal('add'),...fields,entry:entrySchema}),
  z.strictObject({action:z.literal('toggle'),...fields,enabled:z.boolean(),revision:revisionValue}),
  z.strictObject({action:z.literal('details'),...fields}),
  z.strictObject({action:z.literal('update'),...fields,newName:mcpName,entry:entrySchema,configRevision:revisionValue}),
  z.strictObject({action:z.literal('remove'),...fields,configRevision:revisionValue}),
  z.strictObject({action:z.literal('reveal'),...fields,configRevision:revisionValue}),
]);
const authorization = entry => Object.entries(entry?.headers ?? {}).find(([key])=>key.toLowerCase()==='authorization')?.[1];
const originOf = url => { try { return new URL(url).origin; } catch { return undefined; } };
const secureUrl = url => new URL(url).protocol === 'https:';
function connectionEntry(input) {
  const entry = entrySchema.safeParse(input);
  if (!entry.success) throw new McpIssue('invalid-request');
  if (entry.data.token?.mode === 'replace' && !secureUrl(entry.data.url)) throw new McpIssue('mcp-token-https-required');
  return entry.data;
}
const ensure = (schema, input) => {
  if (!schema.safeParse(input).success) throw new McpIssue('invalid-request');
};
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value,key) => Object.hasOwn(value,key) ? value[key] : undefined;
const rowFor = (snapshot,name) => own(snapshot.servers,name);
const hasExpression = value => value !== null && typeof value === 'object' &&
  (Object.hasOwn(value,'__jsExpr') || Object.values(value).some(hasExpression));
function ordered(value) {
  if (Array.isArray(value)) return value.map(ordered);
  return record(value) ? Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])])) : value;
}
function digest(entry) {
  if (!entry) return undefined;
  const fields = entry.transport === 'stdio'
    ? [entry.command,entry.args ?? [],entry.cwd ?? '',Object.entries(entry.env ?? {}).sort()]
    : [entry.url,Object.entries(entry.headers ?? {}).sort()];
  return createHash('sha256').update(JSON.stringify([entry.transport,entry.enabled !== false,entry.startupTimeoutMs,entry.toolCallTimeoutMs,entry.closeTimeoutMs,ordered(entry.reconnect),...fields])).digest('hex');
}
const setEntry = (name,value) => ({op:'set',path:['servers',name],value});
const unsetEntry = name => ({op:'unset',path:['servers',name]});
function usesRef(snapshot,ref) {
  const marker = credentialTemplate(ref);
  return [snapshot.servers,snapshot.base,snapshot.user].some(entries=>JSON.stringify(entries)?.includes(marker));
}

export function createMcpOperations({ registry, grants, settings, mcpManager, credentials, refresh = () => {}, warn = () => {} }) {
  const vault = createMcpCredentials({credentials,grants});
  let tail = Promise.resolve(), closing;
  const catalogAbort = new AbortController(), probes = new Set(), localWrites = new Set();
  const pending = new Set(), unavailable = new Set(), journalFence = new Set();
  for (const {name,newName} of grants.mutations?.() ?? []) { journalFence.add(name); if (newName) journalFence.add(newName); }
  const fenced = name => pending.has(name) || unavailable.has(name) || journalFence.has(name);
  const checkOpen = () => { if (catalogAbort.signal.aborted) throw new McpIssue('mcp-unavailable',503); };
  function writeLocal(fn) {
    checkOpen();
    const running = fn();
    localWrites.add(running);
    const done = () => localWrites.delete(running);
    void running.then(done,done);
    return running;
  }
  let seen = new Set(mcpManager.list().filter(row=>row.configured).map(row=>row.name));
  const queue = work => {
    if (closing) return Promise.reject(new McpIssue('mcp-unavailable',503));
    const result = tail.then(() => { checkOpen(); return work(); });
    tail = result.catch(() => {});
    return result;
  };
  function workspace(id) {
    ensure(workspaceKey,id);
    const row = registry.get(id);
    if (!row) throw new McpIssue('workspace-not-found',404);
    return row;
  }
  function snapshot(requireWritable = false) {
    if (requireWritable && settings.writable === false) throw new McpIssue('mcp-unavailable',503);
    const item = settings.describe({redactSecrets:true}).find(row=>row.ns===namespace);
    if (!item) {
      if (requireWritable) throw new McpIssue('mcp-unavailable',503);
      return {servers:{}};
    }
    const servers = item.value?.servers;
    return {revision:item.revision, servers:record(servers)?servers:{}, base:item.base?.servers ?? {}, user:item.user?.servers ?? {}};
  }
  function currentRow(name) {
    return mcpManager.list().find(row=>row.configured && row.name===name);
  }
  function binding(name,entry) {
    const ref = bearerRef(authorization(entry)), owner = vault.owner(ref);
    return owner?.name === name && owner.origin === originOf(entry?.url) && entry.transport === 'streamable-http' ? ref : undefined;
  }
  function details(id,name) {
    workspace(id); ensure(mcpName,name);
    if (!currentRow(name)) throw new McpIssue('mcp-not-found',404);
    const global = snapshot(), entry = rowFor(global,name);
    const source = own(global.base ?? {},name) !== undefined ? 'inherited'
      : own(global.user ?? {},name) !== undefined ? 'profile' : 'registered';
    const enabledWorkspaces = (registry.list?.() ?? []).filter(row=>grants.read(row.id).names.includes(name))
      .map(row=>({id:row.id,title:row.title ?? row.id}));
    const projectable = source === 'profile' && !hasExpression(own(global.user,name));
    let connection;
    if (projectable && entry?.transport === 'streamable-http' && httpUrl.safeParse(entry.url).success) {
      connection = {transport:entry.transport,url:entry.url,tokenState:binding(name,entry) ? 'owned' : authorization(entry) ? 'external' : 'none'};
    } else if (projectable && entry?.transport === 'stdio' && !Object.keys(entry.env ?? {}).length) {
      const input = {transport:entry.transport,command:entry.command,args:entry.args ?? [],cwd:entry.cwd ?? ''};
      if (entrySchema.safeParse(input).success) connection = input;
    }
    const removable = source === 'profile' && settings.writable !== false;
    return {configRevision:global.revision,source,editable:removable && !!connection,removable,connection,enabledWorkspaces};
  }
  async function reveal(id,name,revision) {
    checkOpen(); workspace(id); ensure(mcpName,name); ensure(revisionValue,revision);
    const before = snapshot(), ref = binding(name,rowFor(before,name));
    if (before.revision !== revision) throw new McpIssue('mcp-conflict',409);
    if (!ref || !currentRow(name)) throw new McpIssue('mcp-token-unavailable',404);
    const value = await vault.reveal(ref), after = snapshot();
    checkOpen(); workspace(id);
    if (after.revision !== revision || binding(name,rowFor(after,name)) !== ref || !currentRow(name)) throw new McpIssue('mcp-conflict',409);
    return {value};
  }
  async function removeUnreferenced(ref) {
    if (!ref) return;
    const global = snapshot(true);
    if (usesRef(global,ref)) return;
    // Manager registrations expose no headers; absence in Settings does not prove non-use.
    if (mcpManager.list().some(row=>row.configured && !rowFor(global,row.name))) throw new McpIssue('mcp-cleanup-incomplete',409);
    await writeLocal(() => vault.remove(ref));
  }
  function forEdit(id,name,revision,requiresEditor) {
    ensure(revisionValue,revision);
    const detail = details(id,name), before = snapshot(true);
    if (revision !== before.revision) throw new McpIssue('mcp-conflict',409);
    if (fenced(name)) throw new McpIssue('mcp-conflict',409);
    if (!(requiresEditor ? detail.editable : detail.removable)) throw new McpIssue('mcp-read-only',409);
    return before;
  }
  function nameTaken(global,name) {
    return rowFor(global,name) !== undefined || mcpManager.list().some(row=>row.name===name) || fenced(name);
  }
  async function commit(ops,revision) {
    checkOpen();
    try { await settings.mutate(namespace,ops,revision); }
    catch (error) {
      checkOpen();
      throw new McpIssue(error?.code==='SETTINGS_CONFLICT'?'mcp-conflict':'mcp-save-failed',409);
    }
    checkOpen();
  }
  async function begin(record) {
    await writeLocal(()=>grants.putMutation(record.name,record));
    journalFence.add(record.name);
    if (record.newName) journalFence.add(record.newName);
    refresh();
  }
  // Settings and workspace grants have separate durability points. During recovery
  // only move grants if the committed definition matches the intended destination.
  async function finish(record, confirmed) {
    const {name,newName,oldRef,newRef,keepRef} = record;
    const global = snapshot(true), old = rowFor(global,name), target = newName && rowFor(global,newName);
    const committed = confirmed ?? (record.confirmed === true || (!newName && !old));
    if (committed && newName && !old && digest(target) === record.digest) {
      await writeLocal(()=>grants.replaceServer(name,newName));
      const owner = vault.owner(keepRef);
      if (owner?.name === name) await writeLocal(()=>grants.rememberRef(keepRef,{...owner,name:newName}));
    } else {
      if (newName) await writeLocal(()=>grants.dropServer(newName));
      if (record.retired || !old || committed || (!newName && confirmed === undefined) || digest(old) !== record.oldDigest) await writeLocal(()=>grants.dropServer(name));
    }
    // Uncommitted edits own any newly reserved ref; committed edits retire the old one.
    await writeLocal(()=>grants.deleteMutation(name));
    journalFence.delete(name); if (newName) journalFence.delete(newName);
    refresh();
    await removeUnreferenced(committed && !keepRef ? oldRef : !committed ? newRef : undefined);
  }
  async function finishQuietly(record,confirmed) {
    try { await finish(record,confirmed); return undefined; }
    catch { warn('Workspaces Plus: MCP cleanup incomplete'); return 'mcp-cleanup-incomplete'; }
  }
  function enabled(snapshot, row) {
    return row.status.state !== 'disabled' && rowFor(snapshot,row.name)?.enabled !== false && !fenced(row.name);
  }
  function list(id) {
    workspace(id);
    const local = grants.read(id), global = snapshot();
    const items = mcpManager.list().filter(row=>row.configured && mcpName.safeParse(row.name).success)
      .map(row=>{
        const failure = liveFailure(row.status);
        return {name:row.name,enabledHere:local.names.includes(row.name),canEnableHere:enabled(global,row),
          connection:statuses.has(row.status.state)?row.status.state:'failed',...(failure?{failure}:{}),
          ...(row.status.state==='connected' && Number.isSafeInteger(row.status.connectedAt)?{connectedAt:row.status.connectedAt}:{})};
      });
    const names = new Set(items.map(item=>item.name));
    const workspaceGrants = (registry.list?.() ?? []).flatMap(row=>{
      const granted = grants.read(row.id).names.filter(name=>names.has(name) && !fenced(name));
      return granted.length ? [{id:row.id,title:row.title ?? row.id,names:granted}] : [];
    });
    return {revision:local.revision,items,workspaceGrants};
  }
  async function change(op,path,revision,value) {
    checkOpen();
    await settings.mutate(namespace,[op==='set'?{op,path,value}:{op,path}],revision);
    checkOpen();
  }
  function observe(rows) {
    const next = new Set(rows.filter(row=>row.configured).map(row=>row.name));
    const removed = [...seen].filter(name=>!next.has(name) && !fenced(name));
    seen = next;
    if (!removed.length) { refresh(); return; }
    for (const name of removed) unavailable.add(name);
    refresh();
    void queue(async () => {
      for (const name of removed) {
        const retired = {name,retired:true};
        if (grants.putMutation) {
          await begin(retired);
          await finish(retired,true);
        } else await writeLocal(() => grants.dropServer(name));
        unavailable.delete(name);
      }
      refresh();
    }).catch(()=>warn('Workspaces Plus: could not revoke retired MCP permissions'));
  }
  const observation = typeof mcpManager.watch === 'function' ? (async () => {
    try { for await (const rows of mcpManager.watch(catalogAbort.signal)) observe(rows); }
    catch { if (!catalogAbort.signal.aborted) warn('Workspaces Plus: MCP catalog observation ended'); }
  })() : Promise.resolve();
  const recovery = queue(async () => {
    for (const record of grants.mutations?.() ?? []) await finishQuietly(record);
    for (const ref of grants.ownedRefs?.() ?? []) {
      try { await removeUnreferenced(ref); }
      catch { warn('Workspaces Plus: cleanup of an unused MCP token deferred'); }
    }
  });
  void recovery.catch(()=>{});
  return {
    list, details, reveal, recovery,
    getManagedNames() { return new Set([...pending,...unavailable,...journalFence,...mcpManager.list().map(row=>row.name)]); },
    readGrants(id) {
      const local = grants.read(id);
      return {...local,names:local.names.filter(name=>!fenced(name))};
    },
    add(id,name,entry) {
      return queue(async () => {
        ensure(mcpName,name);
        const origin = workspace(id), {token,...definition} = connectionEntry(entry);
        if (token?.mode === 'keep') throw new McpIssue('invalid-request');
        const before = snapshot(true);
        if (nameTaken(before,name)) {
          throw new McpIssue('mcp-name-taken',409);
        }
        const path = ['servers',name];
        let stagedRev, grantedRev, ref;
        pending.add(name);
        refresh();
        try {
          if (token?.mode === 'replace') {
            ref = await writeLocal(() => vault.store(token.value,{name,origin:originOf(definition.url)}));
            definition.headers = {Authorization:`Bearer ${credentialTemplate(ref)}`};
          }
          await change('set',path,before.revision,{...definition,enabled:false});
          stagedRev = before.revision + 1;
          const stage = snapshot(true);
          if (stage.revision !== stagedRev || rowFor(stage,name)?.enabled !== false || workspace(id).id !== origin.id) {
            throw new McpIssue('mcp-conflict',409);
          }
          // Clear any dormant grant under a name which was absent when adding.
          if (grants.dropServer) await writeLocal(() => grants.dropServer(name));
          const result = await writeLocal(() => grants.set(id,name,true,grants.read(id).revision));
          grantedRev = result.revision;
          refresh();
          workspace(id);
          await change('set',path,stagedRev,{...definition,enabled:true});
        } catch (error) {
          checkOpen();
          if (grantedRev !== undefined) {
            try { await writeLocal(() => grants.set(id,name,false,grantedRev)); }
            catch { unavailable.add(name); warn('Workspaces Plus: could not roll back an MCP grant'); }
          }
          if (stagedRev !== undefined) {
            try {
              const actual = snapshot(true);
              if (actual.revision === stagedRev && rowFor(actual,name)?.enabled === false) await change('unset',path,stagedRev);
            } catch { warn('Workspaces Plus: could not roll back a staged MCP entry'); }
          }
          try { await removeUnreferenced(ref); }
          catch { warn('Workspaces Plus: could not clean up an unused MCP token'); }
          if (error instanceof McpIssue) throw error;
          if (error?.code === 'SETTINGS_CONFLICT') throw new McpIssue('mcp-conflict',409);
          throw new McpIssue('mcp-save-failed',409);
        } finally { pending.delete(name); refresh(); }
        return list(id);
      });
    },
    update(id,name,newName,entry,revision) {
      return queue(async () => {
        ensure(mcpName,newName);
        const before = forEdit(id,name,revision,true), current = rowFor(before,name);
        const {token,...form} = connectionEntry(entry), renamed = name !== newName;
        if (renamed && nameTaken(before,newName)) throw new McpIssue('mcp-name-taken',409);
        const headers = {...current.headers};
        const auth = authorization(current), keep = !token || token.mode === 'keep';
        const sameOrigin = current.transport === 'streamable-http' && form.transport === 'streamable-http' && originOf(current.url) === originOf(form.url);
        if (form.transport === 'streamable-http' && !sameOrigin && keep && auth) throw new McpIssue('mcp-token-origin-changed',409);
        if (form.transport === 'streamable-http' && !sameOrigin && Object.keys(headers).some(key=>key.toLowerCase()!=='authorization')) throw new McpIssue('mcp-headers-origin-changed',409);
        if (form.transport === 'streamable-http' && keep && auth && !secureUrl(form.url)) throw new McpIssue('mcp-token-https-required');
        const {url,command,args,cwd,env,headers:ignored,...options} = current;
        const next = {...options,...form,enabled:current.enabled !== false};
        if (form.transport === 'streamable-http') {
          if (!keep) for (const key of Object.keys(headers)) if (key.toLowerCase()==='authorization') delete headers[key];
          if (Object.keys(headers).length || current.headers) next.headers = headers;
        } else if (current.transport === 'stdio' && env) next.env = env;
        if (!renamed && token?.mode !== 'replace' && digest(current) === digest(next) && current.transport === next.transport) return list(id);
        const oldRef = binding(name,current);
        const keepRef = form.transport === 'streamable-http' && keep && sameOrigin ? oldRef : undefined;
        let newRef, journal, started;
        try {
          if (token?.mode === 'replace') {
            newRef = await writeLocal(()=>vault.store(token.value,{name:newName,origin:originOf(form.url)}));
            next.headers = {...next.headers,Authorization:`Bearer ${credentialTemplate(newRef)}`};
          }
          if (renamed) {
            journal = {name,newName,digest:digest(next),oldDigest:digest(current),oldRef,newRef,keepRef};
            await writeLocal(()=>grants.dropServer(newName));
            await begin(journal); started=true;
          }
          await commit(renamed?[setEntry(newName,next),unsetEntry(name)]:[setEntry(name,next)],revision);
        } catch (error) {
          checkOpen();
          if (started) await finishQuietly(journal);
          else try { await removeUnreferenced(newRef); } catch { warn('Workspaces Plus: could not clean up an unused MCP token'); }
          throw error;
        }
        let warning;
        if (started) {
          try {
            await writeLocal(()=>grants.putMutation(name,{...journal,confirmed:true}));
            warning = await finishQuietly(journal,true);
          } catch { warning = 'mcp-cleanup-incomplete'; }
        }
        else if (!keepRef) try { await removeUnreferenced(oldRef); } catch { warning = 'mcp-cleanup-incomplete'; }
        return {...list(id),...(warning?{warning}:{})};
      });
    },
    remove(id,name,revision) {
      return queue(async () => {
        const before = forEdit(id,name,revision,false), current = rowFor(before,name);
        const journal = {name,oldRef:binding(name,current),oldDigest:digest(current)};
        await begin(journal);
        try { await commit([unsetEntry(name)],revision); }
        catch (error) { checkOpen(); await finishQuietly(journal,false); throw error; }
        const warning = await finishQuietly(journal,true);
        return {...list(id),...(warning?{warning}:{})};
      });
    },
    async toggle(id,name,active,revision,signal = new AbortController().signal) {
      const changed = await queue(async () => {
        workspace(id); ensure(mcpName,name);
        const row = currentRow(name);
        if (!row) throw new McpIssue('mcp-not-found',404);
        if (fenced(name)) throw new McpIssue('mcp-conflict',409);
        if (active && !enabled(snapshot(),row)) throw new McpIssue('mcp-global-disabled',409);
        const previous = grants.read(id).names.includes(name);
        await writeLocal(() => grants.set(id,name,active,revision));
        refresh();
        return active && !previous;
      });
      if (!changed || signal.aborted) return list(id);
      let outcome;
      try { outcome = await this.probe(id,name,signal); }
      catch { outcome = {ok:false,reason:'unavailable'}; }
      const catalog = list(id);
      if (!catalog.items.some(row=>row.name === name && row.enabledHere)) return catalog;
      const {ok,reason,status,stage} = outcome;
      return {...catalog,diagnostic:{name,ok,...(reason?{reason}:{}),...(status?{status}:{}),...(stage?{stage}:{})}};
    },
    async probe(id,name,signal) {
      checkOpen(); workspace(id); ensure(mcpName,name);
      if (!currentRow(name)) throw new McpIssue('mcp-not-found',404);
      let running;
      try {
        running = mcpManager.probe(name,{signal:AbortSignal.any([signal,catalogAbort.signal])});
        probes.add(running);
        const result = await running;
        if (!result.closeConfirmed || result.cleanupError !== undefined) return {ok:false,reason:'cleanup'};
        if (!result.ok) return {ok:false,...connectionFailure(result.message,result.stage==='list'?'list':'connect')};
        return {ok:true,toolNames:result.toolNames.slice(0,512).map(n=>n.replace(/[\x00-\x1f\x7f]/g,'').slice(0,128)),truncated:result.truncated || result.toolNames.length>512};
      } catch (error) { return {ok:false,...probeRefusal(error)}; }
      finally { if (running) probes.delete(running); }
    },
    close() {
      if (!closing) {
        catalogAbort.abort();
        // Settings writes can be waiting on the same HMR lock as this disposal.
        // Fence continuations but drain only operations that do not need that lock.
        closing = Promise.allSettled([observation,...probes,...localWrites]);
      }
      return closing;
    },
  };
}

async function json(req) {
  if (typeof req.headers['content-type'] !== 'string' || !/^application\/json(?:\s*;|\s*$)/i.test(req.headers['content-type'])) {
    throw new McpIssue('invalid-request',415);
  }
  if (Number(req.headers['content-length']) > maxBytes) throw new McpIssue('invalid-request',413);
  const chunks = []; let size = 0;
  for await (const chunk of req.iterator({destroyOnReturn:false})) {
    size += chunk.length;
    if (size > maxBytes) throw new McpIssue('invalid-request',413);
    chunks.push(chunk);
  }
  try { return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))); }
  catch { throw new McpIssue('invalid-request'); }
}

function reply(res,status,data,headers) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...headers});
  res.end(JSON.stringify(data));
}

function secureBrowser(req) {
  if (req.socket?.encrypted === true) return true;
  if (!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket?.remoteAddress)) return false;
  try { return ['localhost','127.0.0.1','[::1]'].includes(new URL(`http://${req.headers.host}`).hostname); }
  catch { return false; }
}

export function mcpHttp({admit,operations,warn=()=>{}}) {
  return async (req,res) => {
    const controller = new AbortController();
    const abort = () => controller.abort();
    res.once('close',abort);
    try {
      const admission = admit(req);
      if ('rejection' in admission || admission.peer.principal.kind !== 'owner') return reply(res,admission.rejection??403,{error:'access-denied'});
      const url = new URL(req.url,'http://localhost');
      if (url.pathname !== MCP_API) return reply(res,404,{error:'invalid-request'});
      if (req.method === 'GET') {
        if (url.searchParams.size !== 1) throw new McpIssue('invalid-request');
        return reply(res,200,operations.list(url.searchParams.get('workspaceId')));
      }
      if (req.method !== 'POST') return reply(res,405,{error:'invalid-request'},{allow:'GET, POST'});
      if (url.searchParams.size) throw new McpIssue('invalid-request');
      const result = actionSchema.safeParse(await json(req));
      if (!result.success) throw new McpIssue('invalid-request');
      if (controller.signal.aborted) return;
      const {action,workspaceId,name,newName,entry,enabled,revision,configRevision} = result.data;
      if ((action === 'reveal' || entry?.token?.mode === 'replace') && !secureBrowser(req)) {
        return reply(res,403,{error:'access-denied'});
      }
      const value = action === 'add' ? await operations.add(workspaceId,name,entry)
        : action === 'toggle' ? await operations.toggle(workspaceId,name,enabled,revision,controller.signal)
          : action === 'update' ? await operations.update(workspaceId,name,newName,entry,configRevision)
            : action === 'remove' ? await operations.remove(workspaceId,name,configRevision)
              : action === 'details' ? operations.details(workspaceId,name)
                : await operations.reveal(workspaceId,name,configRevision);
      return reply(res,200,value);
    } catch (error) {
      if (error instanceof McpIssue) return reply(res,error.status,{error:error.code});
      warn('Workspaces Plus: MCP request failed');
      return reply(res,503,{error:'mcp-unavailable'});
    } finally { res.off('close',abort); req.resume(); }
  };
}
