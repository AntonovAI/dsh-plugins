// Run with the installed Desktop runtime:
// ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" test/dsh-runtime-smoke.mjs
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const bundle = process.env.WORKSPACES_PLUS_BUNDLE
  ? resolve(process.env.WORKSPACES_PLUS_BUNDLE)
  : fileURLToPath(new URL('../', import.meta.url));
if (!process.env.DSH_INSTALL_DIR) throw new Error('DSH_INSTALL_DIR is required');
const load = name => import(pathToFileURL(join(dirname(process.env.DSH_INSTALL_DIR), name, 'lib/index.js')));
const [{ Context, Service }, { default: Loader }, { loadOverlayPatches, composeEntries }, { ClientModuleRegistry },
  { SkillRegistry }, filesystemSkills, skillToolPackage, { bindScopeParent, createScope, scopeTarget },
  { Storage }, storageJson, storageDomain, { default: SessionStore }, { default: SessionProjections },
  { default: AgentRegistry }, { default: SandboxPolicy }, { default: Sandbox }, { default: Subprocess }] = await Promise.all([
  'cordis', 'cordis-plugin-loader', 'dsh-app-boot', 'dsh-client-modules',
  'dsh-skill', 'dsh-skill-filesystem', 'dsh-tool-skill', 'dsh-scope',
  'dsh-storage', 'dsh-storage-json', 'dsh-storage-domain', 'dsh-session', 'dsh-session-projection',
  'dsh-agent', 'dsh-sandbox-policy', 'dsh-sandbox-local', 'dsh-subprocess-local',
].map(load));
const require = createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'));
const { zipSync, strToU8 } = require('fflate');
const patches = loadOverlayPatches('dsh', resolve(bundle, 'cordis.patch.yml'));
const [main, component, hooks, memory] = composeEntries([patches]);
assert.equal(main.id, 'workspaces-plus');
assert.equal(component.id, 'workspaces-plus-instructions');
assert.equal(hooks.id, 'workspaces-plus-hooks');
assert.equal(memory.id, 'workspaces-plus-memory');
assert.equal(component.name, pathToFileURL(resolve(bundle, 'components/workspace-instructions/index.js')).href);

const mainRoute = '/workspaces-plus/api';
const instructionsRoute = `${mainRoute}/instructions`;
const skillsRoute = `${mainRoute}/skills`;
const sourcesRoute = `${mainRoute}/sources`;
const preferencesRoute = `${mainRoute}/preferences`;
const hooksRoute = `${mainRoute}/hooks`;
const memoryRoute = `${mainRoute}/memory`;
const mainId = 'dsh-workspaces-plus';
const clientId = 'dsh-workspaces-plus-instructions';
const routes = new Map();
const root = new Context();
// For file confinement checks the fixture must not live under the sandbox's
// writable OS temp roots; use a unique disposable directory in the project.
const tempParent = await realpath(fileURLToPath(new URL('../', import.meta.url)));
const testPrefix = join(tempParent, 'dsh-workspaces-plus-smoke-');
const fixture = await mkdtemp(testPrefix);
assert.ok(fixture.startsWith(testPrefix) && dirname(fixture) === tempParent);
const workspacePath = join(fixture, 'project');
const workspaceId = 'runtime-test-workspace';
const middle = { id: 'middle', path: join(workspacePath, 'middle'), title: 'Middle workspace' };
const leaf = { id: 'leaf', path: join(middle.path, 'container', 'leaf'), title: 'Leaf workspace' };
const unrelated = { id: 'unrelated', path: join(fixture, 'project-other'), title: 'Unrelated workspace' };
const linkedParent = { id: 'linked-parent', path: join(fixture, 'linked-parent'), title: 'Linked parent' };
const linkedLeaf = { id: 'linked-leaf', path: join(linkedParent.path, 'child'), title: 'Linked descendant' };
const unregistered = join(middle.path, 'unregistered');
const workspaces = new Map([
  [workspaceId, { id: workspaceId, path: workspacePath, title: 'Root workspace' }],
  ...[middle, leaf, unrelated, linkedParent, linkedLeaf].map((workspace) => [workspace.id, workspace]),
]);
const skillName = 'wp-smoke-test';
const layeredName = 'wp-layered-skill';
const middleOnlyName = 'wp-middle-only';
const userSkillName = 'wp-model-only-user-skill';
const presetSkillName = 'wp-preset-skill';
const providerName = 'workspaces-plus-inheritance';
const preset = {};
let acquiredScopes = 0;
let disposedScopes = 0;

async function request(method, url, body, contentType = Buffer.isBuffer(body) ? 'application/zip' : 'application/json') {
  const route = routes.get(new URL(url, 'http://localhost/').pathname);
  assert.ok(route, `registered route for ${method} ${url}`);
  const data = body === undefined ? undefined : Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
  const req = Readable.from(data === undefined ? [] : [data]);
  Object.assign(req, { method, url, headers: data === undefined ? {} : {
    'content-type': contentType,
    'content-length': String(data.length),
  } });
  const res = new EventEmitter();
  let response;
  res.writeHead = (status) => { res.statusCode = status; };
  res.end = (value) => {
    res.writableEnded = true;
    res.writableFinished = true;
    response = { status: res.statusCode, data: value ? JSON.parse(value) : undefined };
    res.emit('finish');
  };
  await route.handler(req, res);
  assert.ok(response, `response for ${method} ${url}`);
  return response;
}

const lookup = (cwd, scope) => ({ cwd, scope });
const listed = async (name, cwd, scope) => (await root.skills.list(lookup(cwd, scope))).find((skill) => skill.name === name);
const skillPath = (workspace, name) => join(workspace, '.agents', 'skills', name, 'SKILL.md');
const archive = (name, body, fields = '') => Buffer.from(zipSync({ 'SKILL.md': strToU8([
  '---', `name: ${name}`, `description: ${body}`, 'metadata: {author: Smoke Tester, version: "1.2.0"}',
  ...(fields ? fields.trimEnd().split('\n') : []), '---', body, '',
].join('\n')) }));
const importSkill = (workspace, bytes) => request('POST', `${skillsRoute}/import?workspaceId=${workspace}`, bytes);
const listSkills = async (workspace) => {
  const previous = acquiredScopes;
  const result = await request('GET', `${skillsRoute}?workspaceId=${workspace}`);
  assert.equal(result.status, 200, JSON.stringify(result));
  assert.deepEqual(Object.keys(result.data), ['catalog']);
  const { catalog } = result.data;
  assert.equal(catalog.status, 'ready', JSON.stringify(result));
  assert.equal(typeof catalog.complete, 'boolean');
  assert.ok(Array.isArray(catalog.skills));
  assert.equal(acquiredScopes, previous + 1);
  assert.equal(disposedScopes, acquiredScopes);
  return catalog;
};

function checkCatalogEntry(catalog, name, expected) {
  const rows = catalog.skills.filter((row) => row.name === name);
  assert.equal(rows.length, 1, `expected exactly one winning catalog entry for ${name}`);
  const row = rows[0];
  const fields = { name, ...expected };
  assert.deepEqual(Object.fromEntries(Object.keys(fields).map((key) => [key, row[key]])), fields);
  if (!row.editable) {
    assert.ok(!Object.hasOwn(row, 'id'));
    assert.ok(!Object.hasOwn(row, 'revision'));
  }
  return row;
}

// Native watcher callbacks are asynchronous. Allow their documented debounce in the smoke.
async function waitForPolicy(name, cwd, scope, modelInvocable, userInvocable) {
  const deadline = Date.now() + 8_000;
  let found;
  do {
    found = await listed(name, cwd, scope);
    if (found?.invocation.modelInvocable === modelInvocable && found?.invocation.userInvocable === userInvocable) return found;
    await delay(50);
  } while (Date.now() < deadline);
  assert.deepEqual(found?.invocation, { modelInvocable, userInvocable }, 'filesystem skill policy did not refresh');
}

try {
  // Use one Git root for native discovery, while the registered workspace chain
  // includes a child, a grandchild, and an unregistered intermediate directory.
  await Promise.all([join(workspacePath, '.git'), leaf.path, unrelated.path, linkedLeaf.path, unregistered]
    .map((path) => mkdir(path, { recursive: true })));
  await root.plugin(Loader, { baseUrl: pathToFileURL(resolve(bundle, 'package.json')).href });
  const profileHome = join(fixture, 'host-home');
  const profileDir = join(profileHome, 'profiles', 'smoke');
  await mkdir(profileDir, { recursive: true });
  const services = {
    profileContext: { home: profileHome, dir: profileDir },
    permissionPresets: {
      catalog: () => ({ defaultPreset: 'workspace-write' }),
      resolve: () => ({ sandbox: 'workspace-write', approval: 'ask' }),
    },
    workspaceRegistry: {
      get: (id) => workspaces.get(id),
      list: () => [...workspaces.values()],
      archivedSessionIds: [],
      async resolveByPath(path) { return [...workspaces.values()].find((workspace) => workspace.path === path); },
    },
    agentPresets: {
      async acquireScope(id) {
        assert.equal(id, undefined, 'workspace catalog reads the default preset');
        acquiredScopes++;
        let released = false;
        return {
          key: preset,
          async [Symbol.asyncDispose]() {
            assert.ok(!released, 'dispose this lease once');
            released = true;
            disposedScopes++;
          },
        };
      },
    },
    connection: { admit: () => ({ peer: { principal: { kind: 'owner' } } }) },
    webServer: { register(route) {
      assert.equal(routes.has(route.path), false, `duplicate route: ${route.path}`);
      routes.set(route.path, route);
      return () => { routes.delete(route.path); };
    } },
  };
  for (const [service, methods] of Object.entries(services)) {
    await root.plugin(class extends Service {
      constructor(ctx) { super(ctx, service); Object.assign(this, methods); }
    });
  }
  const storageRoot = join(profileHome, 'storages');
  await root.plugin(SessionStore);
  await root.plugin(SessionProjections);
  await root.plugin(AgentRegistry);
  await root.plugin(SandboxPolicy, { mode: 'workspace-write', workspaceRoot: workspacePath });
  await root.plugin(Sandbox);
  await root.plugin(Subprocess);
  root.on('agent/created', ({ agent: { session } }) => {
    // Same initialization order and facts as rc.5 permissionPresets.
    session.append('permission/preset', { preset: 'workspace-write' });
    session.append('sandbox/mode', { mode: 'workspace-write' });
    session.append('approval/policy', { policy: 'ask' });
  }, { prepend: true });
  let permissionFixtureCount = 0;
  async function checkInitialMode(expected, source = 'startup') {
    const session = root.sessions.create(`preference-smoke-${++permissionFixtureCount}`, { meta: { cwd: workspacePath } });
    const agent = { session };
    await root.serial(scopeTarget(agent, agent), 'agent/created', { agent, source });
    const events = session.ownEvents();
    assert.deepEqual(events.filter(({ type }) => type === 'approval/policy').map(({ data }) => data.policy), ['ask']);
    assert.equal(events.filter(({ type }) => type === 'sandbox/mode').at(-1)?.data.mode, expected);
  }
  await root.plugin(Storage);
  await root.plugin(storageJson, { root: storageRoot });
  await root.plugin(storageDomain, { backend: 'json' });
  await root.plugin(ClientModuleRegistry);
  await root.plugin(SkillRegistry);
  // Match Desktop: the registry is shared, but its stock filesystem provider
  // registers in a preset scope that shadows same-name global candidates.
  const dshHome = join(fixture, 'dsh-home');
  const agentsHome = join(fixture, 'agents-home');
  const userSkillPath = join(dshHome, 'skills', `${userSkillName}.md`);
  await mkdir(dirname(userSkillPath), { recursive: true });
  await writeFile(userSkillPath, `---\nname: ${userSkillName}\ndescription: Model-only fixture from the DSH user directory.\nuser-invocable: false\n---\nFixture instructions.\n`);
  await root.plugin({ inject: ['skills'], async apply(ctx) {
    const stock = createScope(ctx, preset);
    await stock.ctx.plugin(filesystemSkills, { dshHome, agentsHome });
    await stock.ctx.plugin({ inject: ['skills'], apply(scoped) {
      scoped.skills.register({ name: presetSkillName, description: 'Preset-provided fixture.',
        content: 'Fixture instructions.', source: 'bundled' });
    } });
  } });
  const mainRow = await root.loader.create(main);
  const instructionsRow = await root.loader.create(component);
  const hooksRow = await root.loader.create(hooks);
  const memoryRow = await root.loader.create(memory);
  const assertActive = async (core, instructions) => {
    await root.loader.await();
    if (instructions) {
      // The loader settles entry fibers, while the preferences dependency
      // scope opens the domain asynchronously on a child fiber.
      const entry = root.loader.resolve(instructionsRow);
      const scope = [...root.registry.values()].flatMap((runtime) => [...runtime.fibers])
        .find((fiber) => fiber.entry === entry && Object.hasOwn(fiber.inject, 'storageDomain'));
      assert.ok(scope, 'preferences has a storage dependency scope');
      await scope.await();
    }
    const names = new Set(root.clientModules.graph().entries.map(row => row.id));
    assert.equal(names.has(mainId), core);
    assert.equal(names.has(clientId), instructions);
    assert.equal(routes.has(mainRoute), core);
    assert.equal(routes.has(instructionsRoute), instructions);
    assert.equal(routes.has(preferencesRoute), instructions);
    for (const suffix of ['', '/download']) {
      assert.equal(routes.has(`${sourcesRoute}${suffix}`), instructions);
    }
    for (const suffix of ['', '/import', '/replace', '/tree']) {
      assert.equal(routes.has(`${skillsRoute}${suffix}`), instructions);
    }
  };
  await assertActive(true, true);
  assert.ok(routes.has(hooksRoute));
  const hooksUrl = `${hooksRoute}?workspaceId=${workspaceId}`;
  workspaces.set('unsafe-profile-root', { id: 'unsafe-profile-root', path: profileHome });
  assert.deepEqual(await request('GET', `${hooksRoute}?workspaceId=unsafe-profile-root`),
    { status: 422, data: { error: 'directory-unavailable' } });
  workspaces.delete('unsafe-profile-root');
  const hookName = 'runtime-smoke.sh';
  const marker = join(workspacePath, 'hook-marker');
  const outsideMarker = join(unrelated.path, 'hook-outside');
  const seen = new Map();
  function hookSession(id, path, origin) {
    const session = root.sessions.create(id, { meta: { cwd: path, ...(origin ? { origin } : {}) } });
    const workspace = [...workspaces.values()].find((item) => item.path === path);
    workspace.sessionIds = [...(workspace.sessionIds ?? []), id];
    const detach = root.agents.enter({ id, session });
    seen.set(id, detach);
    return session;
  }
  function hookTurn(session, turn, reason = 'completed', withStep = true) {
    session.append('turn/start', { turn });
    if (withStep) {
      session.append('step/start', { turn, step: 1 });
      session.append('step/end', { turn, step: 1 });
    }
    session.append('turn/end', { turn, reason: reason === 'aborted' ? { kind: 'aborted', reason: { kind: 'user' } } : { kind: reason } });
  }
  const positive = hookSession('hook-live', workspacePath);
  const neighbour = hookSession('hook-other', unrelated.path);
  const child = hookSession('hook-subagent', workspacePath, 'subagent');
  const readonly = hookSession('hook-readonly', workspacePath);
  readonly.append('sandbox/mode', { mode: 'read-only' });
  let hookView = await request('POST', `${hooksUrl}&name=${hookName}`, Buffer.from([
    `printf denied > '${outsideMarker}'`,
    `printf '%s\\n' ran >> '${marker}'`,
    '',
  ].join('\n')), 'application/octet-stream');
  assert.ok([200, 201].includes(hookView.status), JSON.stringify(hookView));
  assert.equal(hookView.data.scripts[0].status, 'unbound');
  hookTurn(positive, 1);
  await delay(120);
  await assert.rejects(readFile(marker), { code: 'ENOENT' });
  hookView = await request('PUT', hooksRoute, { workspaceId, name: hookName, event: 'turn-completed',
    revision: hookView.data.revision, scriptRevision: hookView.data.scripts[0].revision });
  assert.equal(hookView.status, 200, JSON.stringify(hookView));
  assert.equal(hookView.data.scripts[0].status, 'enabled');
  hookTurn(positive, 2, 'aborted');
  hookTurn(positive, 3, 'completed', false);
  hookTurn(neighbour, 1);
  hookTurn(child, 1);
  hookTurn(readonly, 1);
  await delay(350);
  await assert.rejects(readFile(marker), { code: 'ENOENT' });
  hookTurn(positive, 4);
  let mark;
  for (const deadline = Date.now() + 7000; Date.now() < deadline;) {
    mark = await readFile(marker, 'utf8').catch((error) => { if (error.code !== 'ENOENT') throw error; });
    if (mark) break;
    await delay(50);
  }
  assert.equal(mark, 'ran\n', 'sandboxed hook ran once after a successful live turn');
  await assert.rejects(readFile(outsideMarker), { code: 'ENOENT' });
  await root.loader.update(hooksRow, { disabled: true });
  await assertActive(true, true);
  assert.ok(!routes.has(hooksRoute));
  hookTurn(positive, 5);
  await root.loader.update(hooksRow, { disabled: false });
  await assertActive(true, true);
  assert.equal((await request('GET', hooksUrl)).data.scripts[0].status, 'enabled');
  assert.equal(await readFile(marker, 'utf8'), 'ran\n');
  const waitForHookMarker = async (target, expected) => {
    let contents;
    for (const deadline = Date.now() + 7000; Date.now() < deadline;) {
      contents = await readFile(target, 'utf8').catch((error) => { if (error.code !== 'ENOENT') throw error; });
      if (contents) break;
      await delay(50);
    }
    assert.equal(contents, expected);
  };
  async function bindAdditionalHook(name, event, markerName) {
    const upload = await request('POST', `${hooksUrl}&name=${name}`, Buffer.from(`printf ran > ${markerName}\n`), 'application/octet-stream');
    assert.equal(upload.status, 201);
    const script = upload.data.scripts.find((row) => row.name === name);
    const bind = await request('PUT', hooksRoute, { workspaceId, name, event,
      revision: upload.data.revision, scriptRevision: script.revision });
    assert.equal(bind.status, 200);
    assert.ok(bind.data.scripts.every(({ status }) => status === 'enabled'));
  }
  await bindAdditionalHook('turn-failed.sh', 'turn-failed', 'hook-error-marker');
  await bindAdditionalHook('file-written.sh', 'file-tool-succeeded', 'hook-edit-marker');
  positive.append('turn/start', { turn: 6 });
  positive.append('step/start', { turn: 6, step: 1 });
  positive.append('step/end', { turn: 6, step: 1 });
  positive.append('turn/end', { turn: 6, reason: { kind: 'error', error: { code: 'UNKNOWN', message: 'fixture' } } });
  await waitForHookMarker(join(workspacePath, 'hook-error-marker'), 'ran');
  // Recompose to join the previous process range deterministically before
  // dispatching the next trigger under the workspace's no-queue semantics.
  await root.loader.update(hooksRow, { disabled: true });
  await root.loader.await();
  await root.loader.update(hooksRow, { disabled: false });
  await root.loader.await();
  positive.append('turn/start', { turn: 7 });
  positive.append('step/start', { turn: 7, step: 1 });
  const caller = root.agents.get(positive.id);
  root.emit(scopeTarget(caller, caller), 'tools/result', { name: 'write', agent: caller }, { isError: false });
  await waitForHookMarker(join(workspacePath, 'hook-edit-marker'), 'ran');
  await root.loader.update(hooksRow, { disabled: true });
  await root.loader.await();
  await root.loader.update(hooksRow, { disabled: false });
  await root.loader.await();
  assert.equal((await request('GET', hooksUrl)).data.events.length, 17);
  await bindAdditionalHook('observe-tool.sh', 'tools/pre-execute', 'hook-observer-marker');
  const originalDecision = { kind: 'deny', reason: 'smoke fixture' };
  const forwarded = await root.waterfall(scopeTarget(caller, caller), 'tools/pre-execute', { agent: caller }, async () => originalDecision);
  assert.equal(forwarded, originalDecision);
  await waitForHookMarker(join(workspacePath, 'hook-observer-marker'), 'ran');
  for (const detach of seen.values()) detach();
  console.log('DSH hooks: live triggers, non-blocking waterfall, owner authorization, workspace boundary and component reactivation verified');
  const entry = root.clientModules.graph().entries.find(row => row.id === clientId);
  const response = await root.clientModules.fetchBundle(new Request(new URL(entry.url, 'http://localhost/')));
  assert.equal(response.status, 200);
  assert.match(await response.text(), /dsh-workspaces-plus-instructions/);

  const preferencesUrl = `${preferencesRoute}?workspaceId=${workspaceId}`;
  const defaultPreferences = { memoryEnabled: false, memoryInstruction: null, permissionPreset: null, revision: 0 };
  const savedPreferences = { ...defaultPreferences, memoryEnabled: true, permissionPreset: 'read-only', revision: 1 };
  const initialPreferences = await request('GET', preferencesUrl);
  assert.equal(initialPreferences.status, 200);
  const { memoryAvailable, memoryDefaultInstruction, ...initialEffective } = initialPreferences.data;
  assert.equal(memoryAvailable, true);
  assert.match(memoryDefaultInstruction, /^Долговременная память хранится в memory\//);
  assert.deepEqual(initialEffective, defaultPreferences);
  assert.deepEqual(await request('PUT', preferencesRoute, { memoryEnabled: true, memoryInstruction: null, permissionPreset: 'read-only', workspaceId, revision: 0 }),
    { status: 200, data: savedPreferences });
  const preferencesDocument = JSON.parse(await readFile(join(storageRoot, 'workspaces_plus_preferences.json'), 'utf8'));
  assert.deepEqual(preferencesDocument.tables.preferences, { [workspaceId]: { memoryOptIn: true, memoryInstruction: null, permissionPreset: 'read-only', revision: 1 } });
  await checkInitialMode('read-only');
  await checkInitialMode('workspace-write', 'resume');
  const memoryUrl = `${memoryRoute}?workspaceId=${workspaceId}`;
  assert.deepEqual((await request('GET', memoryUrl)).data.entries, []);
  const note = { workspaceId, action: 'create', name: 'project-smoke.md', type: 'project', title: 'Smoke', description: 'Memory test summary', text: 'Private note body' };
  const createdNote = await request('POST', memoryRoute, note);
  assert.equal(createdNote.status, 200, JSON.stringify(createdNote));
  assert.equal((await request('GET', `${memoryUrl}&name=project-smoke.md`)).status, 400);
  assert.match(await readFile(join(workspacePath, 'memory', note.name), 'utf8'), /Private note body/);
  assert.match(await readFile(join(workspacePath, 'memory', 'MEMORY.md'), 'utf8'), /project-smoke\.md.*Memory test summary/);
  assert.deepEqual((await request('GET', `${memoryRoute}?workspaceId=${unrelated.id}`)).data.entries, []);
  await root.loader.update(memoryRow, { disabled: true });
  await root.loader.await();
  assert.equal(routes.has(memoryRoute), false);
  assert.equal((await request('GET', preferencesUrl)).data.memoryAvailable, false);
  assert.equal(routes.has(instructionsRoute), true);
  assert.equal(routes.has(hooksRoute), true);
  await root.loader.update(memoryRow, { disabled: false });
  await root.loader.await();
  assert.equal((await request('GET', memoryUrl)).data.entries.length, 1);
  console.log('DSH memory: authenticated Host route, workspace files, isolation and component reactivation verified');

  const sourceName = 'Smoke source #1.txt';
  const sourceBytes = Buffer.from('Reference material for the runtime smoke.\n');
  const sourceQuery = new URLSearchParams({ workspaceId, name: sourceName });
  const sourceListUrl = `${sourcesRoute}?workspaceId=${workspaceId}`;
  assert.deepEqual(await request('GET', sourceListUrl), { status: 200, data: { sources: [] } });
  const uploaded = await request('POST', `${sourcesRoute}?${sourceQuery}`, sourceBytes, 'application/octet-stream');
  assert.equal(uploaded.status, 201, JSON.stringify(uploaded));
  const source = uploaded.data.source;
  assert.match(source.revision, /^[a-f0-9]{64}$/);
  assert.deepEqual(source, { name: sourceName, bytes: sourceBytes.length, revision: source.revision,
    relativePath: `sources/${sourceName}` });
  assert.deepEqual(await request('GET', sourceListUrl), { status: 200, data: { sources: [source] } });
  assert.deepEqual(await readFile(join(workspacePath, source.relativePath)), sourceBytes);
  await assert.rejects(readFile(join(workspacePath, sourceName)), { code: 'ENOENT' });
  const duplicate = await request('POST', `${sourcesRoute}?${sourceQuery}`, Buffer.from('Different bytes'), 'application/octet-stream');
  assert.equal(duplicate.status, 409, JSON.stringify(duplicate));
  assert.deepEqual(await readFile(join(workspacePath, source.relativePath)), sourceBytes);
  assert.deepEqual(await request('DELETE', sourcesRoute, { workspaceId, name: source.name, revision: source.revision }),
    { status: 200, data: { deleted: true } });
  await assert.rejects(readFile(join(workspacePath, source.relativePath)), { code: 'ENOENT' });
  assert.deepEqual(await request('GET', sourceListUrl), { status: 200, data: { sources: [] } });

  // Use the real DSH model/tool and explicit user invocation without a model call.
  const preSteps = [];
  const makeAgent = (cwd) => {
    const agent = { cwd, session: { seq: 0, surface: { nodes: [] } } };
    bindScopeParent(agent, preset);
    return agent;
  };
  const smokeAgent = makeAgent(workspacePath);
  const leafAgent = makeAgent(leaf.path);
  let tool;
  skillToolPackage.apply({
    skills: root.skills,
    workingDirectory: { ensure: async (agent) => agent.cwd },
    tools: { register(registered) { tool = registered; }, get: () => tool },
    on(event, handler) { assert.equal(event, 'agent/pre-step'); preSteps.push(handler); },
  });
  assert.equal(preSteps.length, 2);
  assert.equal(tool.name, 'skill');
  const runUserStep = async (name, agent, signal) => {
    const messages = [{ source: { kind: 'user' }, content: [{ type: 'text', text: `/${name}` }] }];
    const payload = { agent, messages, signal };
    return preSteps.reduceRight((next, handler) => () => handler(payload, next),
      async () => ({ kind: 'enter', messages }))();
  };
  const expectInvocation = async (model, user, {
    name = skillName, agent = smokeAgent, body = /Instructions for the smoke test/, expectedProvider,
  } = {}) => {
    const summary = await waitForPolicy(name, agent.cwd, agent, model, user);
    if (expectedProvider) assert.equal(summary.provider, expectedProvider);
    const signal = AbortSignal.timeout(10_000);
    const loadByModel = () => tool.execute({ name }, { agent, signal });
    if (model) assert.match((await loadByModel()).content, body);
    else await assert.rejects(loadByModel, /not available for model invocation/);
    const { messages } = await runUserStep(name, agent, signal);
    const invocation = messages.find(({ source }) => source.kind === 'skill-invocation' && source.name === name);
    assert.equal(Boolean(invocation), user);
    if (user) assert.match(invocation.content[0].text, body);
    assert.equal(messages.some(({ source }) => source.kind === 'skill-catalog'
      && source.entries.some((entry) => entry.name === name)), model);
  };
  assert.equal(await listed(skillName, workspacePath, smokeAgent), undefined);
  const bytes = archive(skillName, 'Instructions for the smoke test.');
  const installed = await importSkill(workspaceId, bytes);
  assert.equal(installed.status, 201, JSON.stringify(installed));
  let skill = installed.data.skill;
  assert.deepEqual(skill.metadata, { author: 'Smoke Tester', version: '1.2.0' });
  const toggle = async (invocation) => {
    const updated = await request('PATCH', skillsRoute, { workspaceId, id: skill.id, revision: skill.revision, ...invocation });
    assert.equal(updated.status, 200, JSON.stringify(updated));
    skill = updated.data.skill;
  };
  await expectInvocation(true, true);
  await toggle({ disableModelInvocation: true });
  await expectInvocation(false, true);
  await toggle({ userInvocable: false });
  await expectInvocation(false, false);
  await toggle({ disableModelInvocation: false });
  await expectInvocation(true, false);

  const conflict = await request('POST', `${skillsRoute}/import?workspaceId=${workspaceId}`, bytes);
  assert.equal(conflict.status, 409, JSON.stringify(conflict));
  assert.equal(conflict.data.error, 'skill-exists');
  await expectInvocation(true, false);
  const replaced = await request('POST', `${skillsRoute}/replace`, {
    workspaceId, replacementToken: conflict.data.replacementToken,
  });
  assert.equal(replaced.status, 200, JSON.stringify(replaced));
  skill = replaced.data.skill;
  await expectInvocation(true, true);

  const rootLayer = await importSkill(workspaceId, archive(layeredName, 'Root version of layered skill.'));
  const middleLayer = await importSkill(middle.id, archive(layeredName, 'Middle version of layered skill.',
    'disable-model-invocation: true\nuser-invocable: false\n'));
  const middleOnly = await importSkill(middle.id, archive(middleOnlyName, 'Instructions from the registered parent.'));
  for (const result of [rootLayer, middleLayer, middleOnly]) assert.equal(result.status, 201, JSON.stringify(result));
  const instructionPath = skillPath(workspacePath, skillName);
  const beforeDisable = await readFile(instructionPath, 'utf8');
  const original = skillPath(middle.path, layeredName);
  const originalContents = await readFile(original, 'utf8');

  const inherited = await listSkills(leaf.id);
  assert.equal(inherited.complete, true);
  const stockLayer = {
    description: 'Root version of layered skill.', provider: 'filesystem', source: 'project-agents',
    path: skillPath(workspacePath, layeredName), invocation: { modelInvocable: true, userInvocable: true },
    editable: false,
  };
  checkCatalogEntry(inherited, layeredName, stockLayer);
  checkCatalogEntry(inherited, skillName, { path: instructionPath, provider: 'filesystem', editable: false });
  checkCatalogEntry(inherited, middleOnlyName, { description: 'Instructions from the registered parent.',
    path: skillPath(middle.path, middleOnlyName), provider: providerName, source: 'workspace-agents',
    invocation: { modelInvocable: true, userInvocable: true }, editable: false });
  checkCatalogEntry(inherited, userSkillName, { description: 'Model-only fixture from the DSH user directory.',
    path: userSkillPath, provider: 'filesystem', source: 'user-dsh',
    invocation: { modelInvocable: true, userInvocable: false }, editable: false });
  const presetEntry = checkCatalogEntry(inherited, presetSkillName, { description: 'Preset-provided fixture.',
    provider: 'runtime', source: 'bundled', invocation: { modelInvocable: true, userInvocable: true }, editable: false });
  assert.ok(!Object.hasOwn(presetEntry, 'path'));
  assert.ok(!Object.hasOwn(presetEntry, 'content'));
  const editableRoot = checkCatalogEntry(await listSkills(workspaceId), skillName, {
    path: instructionPath, provider: 'filesystem', editable: true, id: skill.id,
    metadata: { author: 'Smoke Tester', version: '1.2.0' },
  });
  assert.match(editableRoot.revision, /^[a-f0-9]{64}$/);
  const unrelatedCatalog = await listSkills(unrelated.id);
  assert.ok(!unrelatedCatalog.skills.some(({ name }) => [layeredName, middleOnlyName, skillName].includes(name)));
  assert.ok(unrelatedCatalog.skills.some(({ name }) => name === userSkillName));
  for (const cwd of [undefined, unrelated.path, unregistered]) {
    assert.equal(await listed(middleOnlyName, cwd), undefined, `provider should not serve ${cwd}`);
  }
  assert.equal((await listed(layeredName, leaf.path)).provider, providerName);
  assert.deepEqual((await listed(layeredName, leaf.path)).invocation, { modelInvocable: false, userInvocable: false });
  const nearest = await root.skills.get(layeredName, lookup(leaf.path));
  assert.match(nearest.content, /Middle version of layered skill/);
  assert.equal(nearest.path, original);
  assert.deepEqual(nearest.resourceBase, { kind: 'directory', path: dirname(original) });
  // The actual preset's stock provider finds the root version and wins this
  // name in both the HTTP catalog and tool, not just against the parent provider.
  await expectInvocation(true, true, { name: layeredName, agent: leafAgent,
    body: /Root version of layered skill/, expectedProvider: 'filesystem' });
  await expectInvocation(true, true, { name: middleOnlyName, agent: leafAgent,
    body: /Instructions from the registered parent/, expectedProvider: providerName });

  // Even a forged request with the ancestor's true mutation coordinates must
  // not touch its source. A same-named local file can only change the leaf.
  const ancestorRef = { workspaceId: leaf.id, id: middleLayer.data.skill.id, revision: middleLayer.data.skill.revision };
  for (const [method, payload] of [['PATCH', { ...ancestorRef, userInvocable: true }], ['DELETE', ancestorRef]]) {
    const result = await request(method, skillsRoute, payload);
    assert.ok([404, 409].includes(result.status), JSON.stringify(result));
  }
  const localImport = await importSkill(leaf.id, archive(layeredName, 'Leaf version of layered skill.'));
  assert.equal(localImport.status, 201, JSON.stringify(localImport));
  checkCatalogEntry(await listSkills(leaf.id), layeredName, stockLayer);
  assert.match((await root.skills.get(layeredName, lookup(leaf.path))).content, /Leaf version of layered skill/);
  const stale = await request('PATCH', skillsRoute, { ...ancestorRef, userInvocable: true });
  assert.equal(stale.status, 409, JSON.stringify(stale));
  const leafToggle = await request('PATCH', skillsRoute, {
    workspaceId: leaf.id, id: localImport.data.skill.id, revision: localImport.data.skill.revision, userInvocable: false,
  });
  assert.equal(leafToggle.status, 200, JSON.stringify(leafToggle));
  assert.equal((await listed(layeredName, leaf.path)).invocation.userInvocable, false);
  const leafDelete = await request('DELETE', skillsRoute, {
    workspaceId: leaf.id, id: leafToggle.data.skill.id, revision: leafToggle.data.skill.revision,
  });
  assert.deepEqual(leafDelete, { status: 200, data: { deleted: true } });
  assert.match((await root.skills.get(layeredName, lookup(leaf.path))).content, /Middle version of layered skill/);
  assert.equal(await readFile(original, 'utf8'), originalContents);
  checkCatalogEntry(await listSkills(leaf.id), layeredName, stockLayer);

  // Edit a parent's flags via its own API and prove that its descendants see
  // the change through the user's slash path and the model-facing consumer.
  const userOnly = await request('PATCH', skillsRoute, { workspaceId: middle.id, id: middleOnly.data.skill.id,
    revision: middleOnly.data.skill.revision, disableModelInvocation: true });
  assert.equal(userOnly.status, 200, JSON.stringify(userOnly));
  await expectInvocation(false, true, { name: middleOnlyName, agent: leafAgent,
    body: /Instructions from the registered parent/, expectedProvider: providerName });
  const hidden = await request('PATCH', skillsRoute, { workspaceId: middle.id, id: userOnly.data.skill.id,
    revision: userOnly.data.skill.revision, userInvocable: false });
  assert.equal(hidden.status, 200, JSON.stringify(hidden));
  await expectInvocation(false, false, { name: middleOnlyName, agent: leafAgent, expectedProvider: providerName });

  // Registry summaries may be cached, but selecting the same skill should
  // re-read the body from its pinned source even after an out-of-band edit.
  const bodyPath = skillPath(middle.path, middleOnlyName);
  const previousBody = await readFile(bodyPath, 'utf8');
  const replacementBody = 'Updated parent instructions without import.';
  assert.match(previousBody, /Instructions from the registered parent\./);
  await writeFile(bodyPath, previousBody.replace(/Instructions from the registered parent\.\n$/, `${replacementBody}\n`));
  assert.equal((await root.skills.get(middleOnlyName, lookup(leaf.path))).content, replacementBody);

  // The actual worker must reject links both to individual definitions and to
  // a complete discovery root. Link targets live inside this disposable fixture.
  const linkName = 'wp-linked-definition';
  const linkDir = dirname(skillPath(linkedParent.path, linkName));
  const linkTarget = join(fixture, 'linked-target.md');
  const linkText = `---\nname: ${linkName}\ndescription: Skill behind a symbolic link.\n---\nDo not load through a link.\n`;
  await mkdir(linkDir, { recursive: true });
  await writeFile(linkTarget, linkText);
  await symlink(linkTarget, skillPath(linkedParent.path, linkName));
  const linkedDefinitionView = await listSkills(linkedLeaf.id);
  assert.equal(linkedDefinitionView.complete, false);
  assert.ok(!linkedDefinitionView.skills.some(({ name }) => name === linkName));
  checkCatalogEntry(linkedDefinitionView, userSkillName, { editable: false });
  const linkedDefinitionCatalog = await root.skills.snapshot(lookup(linkedLeaf.path));
  assert.equal(linkedDefinitionCatalog.complete, false);
  assert.ok(!linkedDefinitionCatalog.skills.some(({ name }) => name === linkName));
  assert.equal(await root.skills.get(linkName, lookup(linkedLeaf.path)), undefined);

  await mkdir(join(linkedLeaf.path, '.agents'));
  await symlink(dirname(dirname(bodyPath)), join(linkedLeaf.path, '.agents', 'skills'));
  const linkedRootCatalog = await root.skills.snapshot(lookup(linkedLeaf.path));
  assert.equal(linkedRootCatalog.complete, false);
  assert.ok(!linkedRootCatalog.skills.some(({ name }) => name === middleOnlyName));
  assert.equal(await root.skills.get(middleOnlyName, lookup(linkedLeaf.path)), undefined);
  assert.equal(await readFile(linkTarget, 'utf8'), linkText);
  assert.ok((await readFile(bodyPath, 'utf8')).endsWith(`${replacementBody}\n`));

  await root.loader.update(instructionsRow, { disabled: true });
  await assertActive(true, false);
  await checkInitialMode('workspace-write');
  assert.equal(await readFile(instructionPath, 'utf8'), beforeDisable);
  assert.equal(await readFile(original, 'utf8'), originalContents);
  assert.equal(await listed(middleOnlyName, leaf.path, leafAgent), undefined);
  await expectInvocation(true, true, { expectedProvider: 'filesystem' });
  await root.loader.update(instructionsRow, { disabled: false });
  await assertActive(true, true);
  assert.deepEqual(await request('GET', preferencesUrl), { status: 200, data: { ...savedPreferences, memoryAvailable: true, memoryDefaultInstruction } });
  await checkInitialMode('read-only');
  assert.equal((await listed(middleOnlyName, leaf.path, leafAgent)).provider, providerName);
  await root.loader.update(mainRow, { disabled: true });
  await assertActive(false, true);
  assert.equal((await listed(middleOnlyName, leaf.path, leafAgent)).provider, providerName);
  await root.loader.update(mainRow, { disabled: false });
  await assertActive(true, true);
  const deleted = await request('DELETE', skillsRoute, { workspaceId, id: skill.id, revision: skill.revision });
  assert.deepEqual(deleted, { status: 200, data: { deleted: true } });
  await assert.rejects(readFile(instructionPath), { code: 'ENOENT' });
  console.log('DSH Cordis: both rows compose, register routes and publish client modules independently');
  console.log('DSH skills: scoped catalog, local editability, ancestor mutation fences, and native invocation verified');
  console.log('DSH sources: raw upload, catalog, conflict, and revision-checked removal verified');
  console.log('DSH preferences: storage, initial sandbox mode and component reactivation verified');
} finally {
  try { await root.fiber.dispose(); }
  finally {
    assert.ok(resolve(fixture) === fixture && fixture.startsWith(testPrefix) && dirname(fixture) === tempParent);
    await rm(fixture, { recursive: true, force: true });
  }
}
