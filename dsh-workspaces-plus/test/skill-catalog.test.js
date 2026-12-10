import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { createWorkspaceSkillCatalog } from '../components/workspace-instructions/skill-catalog.js';
import { createSkillOperations, SKILLS_API, skillsHttp } from '../components/workspace-instructions/skills-api.js';

const workspaceId = 'catalog-fixture';
const cwd = '/workspace';
const localPath = join(cwd, '.agents', 'skills', 'managed', 'SKILL.md');
const rev = 'a'.repeat(64);
const local = { id: 'dir/managed', revision: rev, name: 'managed', description: 'Local summary',
  disableModelInvocation: false, userInvocable: false, metadata: { author: 'Fixture' } };
const summary = (name, overrides = {}) => ({
  name, description: `Summary: ${name}`, source: 'runtime', provider: 'fixture',
  invocation: { modelInvocable: true, userInvocable: false }, ...overrides,
});
const withoutBrowserFields = (result) => ({ ...result, skills: result.skills.map(({ origin, tree, ...row }) => row) });
const okAdmission = () => ({ peer: { principal: { kind: 'owner' } } });

function presetFixture(onSnapshot) {
  const key = {};
  const calls = [];
  const catalog = createWorkspaceSkillCatalog({
    getSkills: () => ({ snapshot(options) {
      calls.push('snapshot');
      assert.equal(options.scope, key);
      assert.equal(options.cwd, cwd);
      return onSnapshot(options);
    } }),
    getAgentPresets: () => ({ async acquireScope(...args) {
      calls.push('acquire');
      assert.deepEqual(args, []);
      return { key, async [Symbol.asyncDispose]() { calls.push('release'); } };
    } }),
  });
  return { catalog, calls };
}

async function send(handler, method = 'GET', body, url = method === 'GET' ? `${SKILLS_API}?workspaceId=${workspaceId}` : SKILLS_API) {
  const bytes = body === undefined ? undefined : Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
  const req = Object.assign(Readable.from(bytes ? [bytes] : []), { method, url, headers: !bytes ? {} : {
    'content-type': Buffer.isBuffer(body) ? 'application/zip' : 'application/json', 'content-length': String(bytes.length),
  } });
  const res = new EventEmitter();
  let response;
  res.writeHead = (status) => { res.status = status; };
  res.end = (json) => { res.writableEnded = true; response = { status: res.status, data: JSON.parse(json) }; };
  await handler(req, res);
  assert.ok(response);
  return response;
}

function operationsFixture(t, worker, { directory = () => ({ root: cwd, rootId: 'original-identity' }), onChange, onCleanupPending } = {}) {
  const operations = createSkillOperations({ registry: {}, directory, worker, onChange, onCleanupPending });
  t.after(() => operations.close());
  return operations;
}

test('reads one scoped snapshot, preserves its order and flags, and edits only matching paths with revisions', async () => {
  const chosenPath = '/global/managed/SKILL.md';
  const flatPath = join(cwd, '.agents', 'skills', 'odd-filename.md');
  const rows = [
    local, { id: 'file/odd-filename.md', name: 'flat', description: 'Summary: flat',
      disableModelInvocation: false, userInvocable: false, revision: rev },
    { id: 'file/revision-missing.md', name: 'invalid' },
    { id: 'file/broken.md', name: 'broken', revision: rev, error: 'invalid-skill' },
  ];
  const managed = summary('managed', { source: 'project-agents', path: localPath, content: 'must not be serialized' });
  const flat = summary('flat', { path: flatPath });
  const shadowed = summary('managed', { path: chosenPath });
  const invalid = summary('invalid', { path: join(cwd, '.agents/skills/revision-missing.md') });
  const broken = summary('broken', { path: join(cwd, '.agents/skills/broken.md') });
  const pathless = summary('pathless');
  const relative = summary('relative', { path: 'relative/SKILL.md' });
  const { catalog, calls } = presetFixture(async ({ signal }) => {
    assert.ok(signal instanceof AbortSignal);
    return { complete: false, skills: [flat, invalid, broken, pathless, relative, shadowed] };
  });
  const result = await catalog(cwd, rows, new AbortController().signal);
  assert.deepEqual(calls, ['acquire', 'snapshot', 'release']);
  const readOnly = ({ content, ...entry }) => ({ ...entry, editable: false });
  assert.equal(result.skills[1].origin, 'local');
  assert.equal(result.skills.at(-1).origin, 'inherited');
  assert.equal(result.skills[0].tree.kind, 'file');
  assert.equal(result.skills[3].tree, undefined);
  assert.deepEqual(withoutBrowserFields(result), { status: 'ready', complete: false, skills: [
    { ...flat, editable: true, id: rows[1].id, revision: rev }, readOnly(invalid), readOnly(broken), readOnly(pathless),
    readOnly(summary('relative')), readOnly(shadowed),
  ] });
  const matching = presetFixture(async () => ({ complete: true, skills: [managed] }));
  assert.deepEqual(withoutBrowserFields(await matching.catalog(cwd, rows)), { status: 'ready', complete: true, skills: [{
    ...readOnly(managed), description: 'Local summary', editable: true, id: local.id, revision: local.revision, metadata: local.metadata,
  }] });
});

test('projects local skill description and invocation from the revision snapshot', async () => {
  const winner = summary('managed', { path: localPath, description: 'Old summary' });
  const { catalog } = presetFixture(async () => ({ complete: true, skills: [winner] }));
  const result = await catalog(cwd, [{ ...local, disableModelInvocation: true, userInvocable: true }]);
  assert.deepEqual(withoutBrowserFields(result).skills[0], {
    name: 'managed', source: 'runtime', provider: 'fixture', path: localPath,
    description: 'Local summary', invocation: { modelInvocable: false, userInvocable: true },
    editable: true, id: 'dir/managed', revision: rev, metadata: { author: 'Fixture' },
  });
});

test('does not attach a local revision to a different or incomplete skill', async () => {
  const row = { ...local, disableModelInvocation: false, userInvocable: false };
  const winner = summary('managed', { path: localPath });
  for (const [skill, localRow] of [
    [{ ...winner, path: '/global/managed/SKILL.md' }, row],
    [{ ...winner, name: 'old-name' }, row],
    [winner, { ...row, userInvocable: undefined }],
    [winner, { ...row, revision: 'invalid' }],
    [summary('managed'), row],
  ]) {
    const { catalog } = presetFixture(async () => ({ complete: false, skills: [skill] }));
    assert.deepEqual(withoutBrowserFields(await catalog(cwd, [localRow])), { status: 'ready', complete: false, skills: [{ ...skill, editable: false }] });
  }
});

test('reports absent or broken registry explicitly and releases the default scope on failure and cancellation', async () => {
  const missing = createWorkspaceSkillCatalog({ getSkills: () => undefined, getAgentPresets: assert.fail });
  const noPreset = createWorkspaceSkillCatalog({ getSkills: () => ({}), getAgentPresets: () => undefined });
  const brokenPreset = createWorkspaceSkillCatalog({ getSkills: () => ({ snapshot: assert.fail }),
    getAgentPresets: () => ({ acquireScope() { throw new Error('broken preset'); } }) });
  const broken = presetFixture(async () => { throw new Error('private error'); });
  for (const catalog of [missing, noPreset, brokenPreset, broken.catalog]) {
    assert.deepEqual(await catalog(cwd, [local]), { status: 'unavailable' });
  }
  assert.deepEqual(broken.calls, ['acquire', 'snapshot', 'release']);
  const abort = new AbortController();
  const cancellation = new Error('request aborted');
  const cancelled = presetFixture(async () => {
    abort.abort(cancellation);
    return { complete: true, skills: [] };
  });
  await assert.rejects(() => cancelled.catalog(cwd, [local], abort.signal), (error) => error === cancellation);
  assert.deepEqual(cancelled.calls, ['acquire', 'snapshot', 'release']);
});

test('one GET returns the registry envelope only, without falling back to local rows; admission runs first', async (t) => {
  const work = [];
  const operations = operationsFixture(t, async ({ operation }) => { work.push(operation); return { skills: [local] }; });
  const unavailable = createWorkspaceSkillCatalog({ getSkills: () => undefined, getAgentPresets: () => ({}) });
  const configured = skillsHttp({ admit: okAdmission, operations, catalog: unavailable });
  assert.deepEqual(await send(configured), { status: 200, data: { catalog: { status: 'unavailable' } } });
  const unconfigured = skillsHttp({ admit: okAdmission, operations });
  assert.deepEqual(await send(unconfigured), { status: 200, data: { catalog: { status: 'unavailable' } } });
  const rejected = skillsHttp({ admit: () => ({ peer: { principal: { kind: 'other' } } }), operations, catalog: assert.fail });
  assert.deepEqual(await send(rejected), { status: 403, data: { error: 'access-denied' } });
  assert.deepEqual(work, ['list', 'list']);
});

test('does not expose local edit metadata when its directory is unsafe or the workspace changes during lookup', async (t) => {
  let identity = 'original-identity';
  const operations = operationsFixture(t, async () => ({ error: 'unsupported-file' }), { directory: () => ({ root: cwd, rootId: identity }) });
  const winner = summary('managed', { path: localPath });
  const native = presetFixture(async () => ({ complete: true, skills: [winner] }));
  const handler = skillsHttp({ admit: okAdmission, operations, catalog: native.catalog });
  const reply = await send(handler);
  reply.data.catalog = withoutBrowserFields(reply.data.catalog);
  assert.deepEqual(reply, { status: 200, data: { catalog: {
    status: 'ready', complete: true, skills: [{ ...winner, editable: false }],
  } } });
  const changed = presetFixture(async () => {
    identity = 'replaced-identity';
    return { complete: true, skills: [winner] };
  });
  assert.deepEqual(await send(skillsHttp({ admit: okAdmission, operations, catalog: changed.catalog })),
    { status: 409, data: { error: 'directory-changed' } });
  assert.deepEqual(changed.calls, ['acquire', 'snapshot', 'release']);
});

test('mutation invalidates before the next GET; it still has the existing edit response and revision contract', async (t) => {
  let current = local;
  let invalidations = 0;
  const operations = operationsFixture(t, async ({ operation, ...input }) => {
    if (operation === 'list') return { skills: [current] };
    assert.equal(operation, 'toggle');
    assert.equal(input.id, local.id);
    assert.equal(input.revision, rev);
    assert.equal(input.key, 'userInvocable');
    assert.equal(input.value, true);
    current = { ...local, revision: 'b'.repeat(64), userInvocable: true };
    return { skill: current };
  }, { onChange: () => { invalidations++; } });
  const { catalog, calls } = presetFixture(async () => ({ complete: true, skills: [summary('managed', {
    path: localPath, invocation: { modelInvocable: true, userInvocable: invalidations === 1 },
  })] }));
  const handler = skillsHttp({ admit: okAdmission, operations, catalog });
  assert.equal((await send(handler)).data.catalog.skills[0].invocation.userInvocable, false);
  const updated = await send(handler, 'PATCH', { workspaceId, id: local.id, revision: rev, userInvocable: true });
  assert.deepEqual(updated, { status: 200, data: { skill: current } });
  assert.equal(invalidations, 1);
  const next = await send(handler);
  assert.equal(next.data.catalog.skills[0].invocation.userInvocable, true);
  assert.equal(next.data.catalog.skills[0].revision, current.revision);
  assert.deepEqual(calls, ['acquire', 'snapshot', 'release', 'acquire', 'snapshot', 'release']);
});


test('invalidates and warns without exposing replacement cleanup state', async (t) => {
  const events = [];
  const installed = { ...local, revision: 'b'.repeat(64), description: 'Installed version', disableModelInvocation: false, userInvocable: true };
  const operations = operationsFixture(t, async ({ operation }) => {
    if (operation === 'import') return { collision: { row: local, treeVersion: 'fixture-tree' } };
    assert.equal(operation, 'replace');
    return { skill: installed, cleanupPending: true };
  }, { onChange: () => events.push('invalidate'), onCleanupPending: () => events.push('cleanup-warning') });
  const handler = skillsHttp({ admit: okAdmission, operations });
  const pending = await send(handler, 'POST', Buffer.from('archive fixture'), `${SKILLS_API}/import?workspaceId=${workspaceId}`);
  assert.equal(pending.status, 409);
  assert.equal(pending.data.error, 'skill-exists');
  assert.deepEqual(events, []);
  const response = await send(handler, 'POST', { workspaceId, replacementToken: pending.data.replacementToken }, `${SKILLS_API}/replace`);
  assert.deepEqual(response, { status: 200, data: { skill: installed } });
  assert.deepEqual(events, ['invalidate', 'cleanup-warning']);
});


test('only a verified collection subfolder may expose a directory tree', async () => {
  const entry = (name, path, provider = 'filesystem') => summary(name, { path, provider, source: 'user-agents',
    resourceBase: { kind: 'directory', path: new URL('.', `file://${path}`).pathname.slice(0, -1) } });
  const winners = [entry('bundle', '/home/.agents/skills/bundle/SKILL.md'), entry('flat', '/home/.agents/skills/SKILL.md'),
    entry('custom', '/home/.agents/skills/bundle/SKILL.md', 'other')];
  const { catalog } = presetFixture(async () => ({ complete: true, skills: winners }));
  const result = await catalog(cwd, []);
  assert.deepEqual(result.skills.map(row => [row.tree.kind, row.tree.label]), [['directory', 'bundle'], ['file', 'SKILL.md'], ['file', 'SKILL.md']]);
  assert.match(result.skills[0].tree.key, /^[a-f0-9]{64}$/);
});
