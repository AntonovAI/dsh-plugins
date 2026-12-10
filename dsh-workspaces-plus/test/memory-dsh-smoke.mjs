// ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" test/memory-dsh-smoke.mjs
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, realpath, readFile, writeFile, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';

const parent = await realpath(fileURLToPath(new URL('../', import.meta.url)));
const bundle = process.env.WORKSPACES_PLUS_BUNDLE ? resolve(process.env.WORKSPACES_PLUS_BUNDLE) : parent;
const packages = dirname(process.env.DSH_INSTALL_DIR);
const load = (name) => import(pathToFileURL(join(packages, name, 'lib/index.js')));
const [{ Context, Service }, { default: Loader }, { composeEntries, loadOverlayPatches }, { Storage }, storageJson, storageDomain,
  { default: SessionStore }, { default: Projections }, { default: Agents }, { default: Loop }, sessionJsonl, { default: Registry },
  { default: SystemPrompt }, { default: Llm, LlmAdapter, createUserMessage }, { default: Tools }, native,
  { default: SandboxPolicy }, { default: Approval }, { default: PlanMode }] = await Promise.all(['cordis', 'cordis-plugin-loader', 'dsh-app-boot', 'dsh-storage', 'dsh-storage-json',
  'dsh-storage-domain', 'dsh-session', 'dsh-session-projection', 'dsh-agent', 'dsh-agent-loop', 'dsh-session-persistence-jsonl',
  'dsh-workspace', 'dsh-system-prompt', 'dsh-llm', 'dsh-tools', 'dsh-tool-executor-native', 'dsh-sandbox-policy', 'dsh-user-approval', 'dsh-plan-mode'].map(load));
const root = new Context();
const routes = new Map();
const prefix = join(parent, 'memory-smoke-');
const temp = await mkdtemp(prefix);
const home = join(temp, 'home');
const dir = join(home, 'profiles', 'smoke');
const a = join(temp, 'A');
const b = join(temp, 'B');
const memoryUrl = '/workspaces-plus/api/memory';
const prefsUrl = '/workspaces-plus/api/preferences';
const toolName = 'workspaces_plus_memory';
const customInstruction = 'Пользовательская инструкция';
const instructionContext = (text) => `Workspace memory instructions:\n${text}`;
let owner = true;
const captures = [];
let nextAction;
let counter = 0;

async function request(method, url, data) {
  const route = routes.get(new URL(url, 'http://localhost').pathname);
  assert.ok(route, url);
  const req = Object.assign(Readable.from(data === undefined ? [] : [Buffer.from(JSON.stringify(data))]), {
    url, method, headers: { 'content-type': 'application/json' },
  });
  const res = new EventEmitter();
  let response;
  res.writeHead = (status) => { res.status = status; };
  res.end = (value) => { res.writableEnded = true; response = { status: res.status, data: JSON.parse(value) }; };
  await route.handler(req, res);
  assert.ok(response);
  return response;
}
const textOf = (req) => req.messages.flatMap((message) => message.content.map((block) => block.text ?? '')).join('\n');
const sectionsOf = (agent) => agent.session.snapshotEvents().filter(({ type, data }) => type === 'user/message'
  && data.source.kind === 'runtime-context').map(({ data }) => data.source.sections ?? []);
const memoryOf = (agent) => sectionsOf(agent).at(-1)?.find(({ name }) => name === 'workspaces-plus:memory')?.text;
async function turn(agent, { action, message = 'Test the memory.' } = {}) {
  const from = captures.length;
  nextAction = action;
  agent.followup(createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: message }] }));
  await agent.whenIdle();
  const result = captures.slice(from);
  const end = agent.session.ownEvents().findLast(({ type }) => type === 'turn/end');
  assert.equal(end?.data.reason.kind, 'completed', JSON.stringify(end?.data));
  assert.equal(result.length, action ? 2 : 1, 'one additional step only to settle the requested tool');
  return result;
}

try {
  await Promise.all([dir, a, b].map((path) => mkdir(path, { recursive: true })));
  await writeFile(join(a, 'AGENTS.md'), 'Do not change this file.\n');
  await root.plugin(Loader, { baseUrl: pathToFileURL(join(bundle, 'package.json')).href });
  for (const [service, methods] of Object.entries({
    profileContext: { home, dir },
    connection: { admit: () => ({ peer: { principal: { kind: owner ? 'owner' : 'external' } } }) },
    webServer: { register(route) { assert.ok(!routes.has(route.path)); routes.set(route.path, route); return () => routes.delete(route.path); } },
  })) {
    await root.plugin(class extends Service {
      constructor(ctx) { super(ctx, service); Object.assign(this, methods); }
    });
  }
  await root.plugin(Storage);
  await root.plugin(storageJson, { root: join(home, 'storages') });
  await root.plugin(storageDomain, { backend: 'json' });
  await root.plugin(SessionStore);
  await root.plugin(Projections);
  await root.plugin(sessionJsonl, { root: join(home, 'sessions'), compression: 'none' });
  await root.plugin(Registry);
  await root.plugin(Agents);
  await root.plugin(SystemPrompt);
  await root.plugin(Llm);
  await root.plugin(Tools);
  await root.plugin(native);
  await root.plugin(SandboxPolicy, { mode: 'workspace-write', workspaceRoot: a });
  await root.plugin(Loop);
  await root.plugin(Approval);
  await root.plugin(PlanMode, { section: 'Plan mode fixture.' });
  let approvalOutcome = 'rejected';
  root.on('approval/request', (request, next) => request.toolName === toolName ? approvalOutcome : next());
  await root.plugin({ inject: ['llm'], apply(ctx) {
    const adapter = new class extends LlmAdapter {
      async *stream(req) {
        captures.push(req);
        if (nextAction) {
          const args = nextAction; nextAction = undefined;
          const raw = JSON.stringify(args);
          const id = `memory-tool-${++counter}`;
          yield { type: 'block-start', index: 0, blockType: 'tool-call' };
          yield { type: 'tool-call-delta', index: 0, id, name: toolName, argumentsDelta: raw };
          yield { type: 'block-end', index: 0, block: { type: 'tool-call', id, name: toolName, arguments: raw } };
          yield { type: 'finish', reason: { kind: 'tool-calls' } };
        } else {
          yield { type: 'block-start', index: 0, blockType: 'text' };
          yield { type: 'text-delta', index: 0, text: 'OK' };
          yield { type: 'block-end', index: 0, block: { type: 'text', text: 'OK' } };
          yield { type: 'finish', reason: { kind: 'stop' } };
        }
      }
    }();
    ctx.llm.registerAdapter(['smoke'], adapter);
  } });
  const entries = composeEntries([loadOverlayPatches('dsh', join(bundle, 'cordis.patch.yml'))]);
  const instructionsRow = await root.loader.create(entries.find((entry) => entry.id === 'workspaces-plus-instructions'));
  const memoryRow = await root.loader.create(entries.find((entry) => entry.id === 'workspaces-plus-memory'));
  await root.loader.await();
  const instructionsEntry = root.loader.resolve(instructionsRow);
  const preferenceFiber = [...root.registry.values()].flatMap((runtime) => [...runtime.fibers])
    .find((fiber) => fiber.entry === instructionsEntry && Object.hasOwn(fiber.inject, 'storageDomain'));
  assert.ok(preferenceFiber, 'preferences has a storage dependency scope');
  await preferenceFiber.await();
  await root.loader.await();
  assert.ok(routes.has(prefsUrl));
  const wsA = await root.workspaceRegistry.create(a, 'A');
  const wsB = await root.workspaceRegistry.create(b, 'B');
  const workspaceId = wsA.id;
  const url = `${memoryUrl}?workspaceId=${workspaceId}`;
  const { memoryAvailable, memoryDefaultInstruction } = (await request('GET', `${prefsUrl}?workspaceId=${workspaceId}`)).data;
  assert.equal(memoryAvailable, true);
  assert.match(memoryDefaultInstruction, /^Долговременная память хранится в memory\//);
  assert.match(memoryDefaultInstruction, /type: user \| feedback \| project \| reference/);
  owner = false;
  assert.equal((await request('GET', url)).status, 403);
  owner = true;
  const prefs = (memoryEnabled, revision, extra = {}) => request('PUT', prefsUrl, { workspaceId, memoryEnabled,
    permissionPreset: null, memoryInstruction: customInstruction, revision, ...extra });
  assert.equal((await prefs(true, 0, { memoryInstruction: null })).status, 200);
  const create = { action: 'create', name: 'project-smoke.md', type: 'project', title: 'Smoke', description: 'Memory test summary', text: 'Private note body' };
  assert.equal((await request('POST', memoryUrl, { workspaceId, ...create })).status, 200);

  const options = { provider: 'smoke', model: 'smoke' };
  const ha = await root.agents.create({ sessionId: 'memory-a', agentOptions: options, meta: { cwd: a } });
  const hb = await root.agents.create({ sessionId: 'memory-b', agentOptions: options, meta: { cwd: b } });
  await wsA.attachSession(ha.agent.id);
  await wsB.attachSession(hb.agent.id);
  const [first] = await turn(ha.agent);
  assert.ok(memoryOf(ha.agent).startsWith(instructionContext(memoryDefaultInstruction)));
  assert.match(memoryOf(ha.agent), /- \[Smoke\]\(project-smoke\.md\) — Memory test summary/);
  assert.doesNotMatch(textOf(first), /Private note body/);
  assert.ok(first.tools.some(({ name }) => name === toolName));
  await turn(ha.agent);
  assert.equal(sectionsOf(ha.agent).length, 1, 'unchanged runtime snapshot is not added again');
  const [other] = await turn(hb.agent);
  assert.ok(!other.tools?.some(({ name }) => name === toolName));
  assert.doesNotMatch(textOf(other), /Memory test summary/);
  assert.equal(memoryOf(hb.agent), undefined);

  assert.deepEqual(first.tools.find(({ name }) => name === toolName).parameters.properties.action.enum, ['list', 'read', 'create', 'delete']);
  const [, read] = await turn(ha.agent, { action: { action: 'read', name: create.name } });
  assert.match(textOf(read), /Private note body/);
  const revised = { ...create, description: 'Updated synopsis' };
  assert.equal((await request('POST', memoryUrl, { workspaceId, ...revised, action: 'update', revision: 'a'.repeat(64) })).status, 400);
  await writeFile(join(a, 'memory', create.name), `---\nname: Smoke\ndescription: Updated synopsis\ntype: project\n---\nPrivate note body\n`);
  assert.equal((await request('POST', memoryUrl, { workspaceId, action: 'rebuild' })).status, 200);
  await turn(ha.agent);
  assert.match(memoryOf(ha.agent), /Updated synopsis/);
  assert.doesNotMatch(memoryOf(ha.agent), /Private note body/);
  assert.equal((await prefs(true, 1)).status, 200);
  await turn(ha.agent);
  assert.ok(memoryOf(ha.agent).startsWith(instructionContext(customInstruction)));
  assert.equal((await request('GET', url)).data.entries[0].description, 'Updated synopsis');
  const shown = (await request('GET', url)).data.entries[0];
  const notePath = join(a, 'memory', shown.name);
  const toggle = (enabled, revision) => request('POST', memoryUrl, { workspaceId, action: 'set-enabled', name: shown.name, enabled, revision });
  const beforePauseBody = (await readFile(notePath, 'utf8')).split('\n---\n')[1];
  assert.equal((await toggle(false, shown.revision)).status, 200);
  const paused = (await request('GET', url)).data.entries[0];
  assert.equal(paused.enabled, false);
  assert.equal((await readFile(notePath, 'utf8')).split('\n---\n')[1], beforePauseBody);
  assert.doesNotMatch(await readFile(join(a, 'memory', 'MEMORY.md'), 'utf8'), /Updated synopsis/);
  const [, hidden] = await turn(ha.agent, { action: { action: 'list' } });
  assert.match(textOf(hidden), /\{"entries":\[\],"indexExists":true,"indexManaged":true,"indexStale":false\}$/);
  assert.doesNotMatch(memoryOf(ha.agent), /Updated synopsis|project-smoke/);
  const [, hiddenRead] = await turn(ha.agent, { action: { action: 'read', name: shown.name } });
  assert.match(textOf(hiddenRead), /memory-not-found/);
  assert.equal((await toggle(true, paused.revision)).status, 200);
  const doomed = { action: 'delete', name: 'project-smoke.md', revision: (await request('GET', url)).data.entries[0].revision };
  const [, rejectedDelete] = await turn(ha.agent, { action: doomed });
  assert.match(textOf(rejectedDelete), /access-denied/);
  assert.equal((await request('GET', url)).data.entries.length, 1);
  const second = { ...create, name: 'project-second.md' };
  await turn(ha.agent, { action: second });
  approvalOutcome = 'allowed-once';
  const victim = (await request('GET', url)).data.entries.find(({ name }) => name === second.name);
  await turn(ha.agent, { action: { action: 'delete', name: victim.name, revision: victim.revision } });
  assert.equal((await request('GET', url)).data.entries.length, 1);
  root.planMode.set(ha.agent, true);
  const [, planning] = await turn(ha.agent, { action: second });
  assert.match(textOf(planning), /access-denied/);
  assert.equal((await request('GET', url)).data.entries.length, 1);
  root.planMode.set(ha.agent, false);
  ha.agent.session.append('sandbox/mode', { mode: 'read-only' });
  const [, denied] = await turn(ha.agent, { action: { ...create, name: 'project-blocked.md' } });
  assert.match(textOf(denied), /access-denied/);
  assert.equal((await request('GET', url)).data.entries.length, 1);
  await ha.dispose();
  const resumed = await root.agents.resume({ resumeSessionId: 'memory-a', agentOptions: options });
  await turn(resumed.agent);
  assert.ok(memoryOf(resumed.agent).startsWith(instructionContext(customInstruction)));
  assert.equal((await prefs(false, 2)).status, 200);
  const [disabled] = await turn(resumed.agent);
  assert.ok(!disabled.tools?.some(({ name }) => name === toolName));
  assert.equal(memoryOf(resumed.agent), undefined, 'new snapshot deactivates the retained memory');
  assert.equal((await request('GET', url)).data.entries.length, 1);
  assert.match(await readFile(join(a, 'memory', 'MEMORY.md'), 'utf8'), /Updated synopsis/);
  assert.equal(await readFile(join(a, 'AGENTS.md'), 'utf8'), 'Do not change this file.\n');
  assert.equal((await prefs(true, 3)).status, 200);
  await turn(resumed.agent);
  assert.ok(memoryOf(resumed.agent).startsWith(instructionContext(customInstruction)));
  await root.loader.update(memoryRow, { disabled: true });
  await root.loader.await();
  assert.equal(routes.has(memoryUrl), false);
  assert.equal((await request('GET', `${prefsUrl}?workspaceId=${workspaceId}`)).data.memoryAvailable, false);
  assert.ok(routes.has('/workspaces-plus/api/instructions'));
  assert.ok(routes.has('/workspaces-plus/api/sources'));
  await turn(resumed.agent);
  assert.equal(memoryOf(resumed.agent), undefined);
  await root.loader.update(memoryRow, { disabled: false });
  await root.loader.await();
  assert.equal((await request('GET', url)).data.entries.length, 1);
  await turn(resumed.agent);
  assert.ok(memoryOf(resumed.agent).startsWith(instructionContext(customInstruction)));
  const indexPath = join(a, 'memory', 'MEMORY.md');
  const manyLines = Array.from({ length: 102 }, (_, i) => {
    const n = `${i + 1}`.padStart(3, '0');
    return `- [Synthetic ${n}](project-entry-${n}.md) — Fixture ${n}`;
  });
  await Promise.all(manyLines.map((_line, i) => {
    const n = `${i + 1}`.padStart(3, '0');
    return writeFile(join(a, 'memory', `project-entry-${n}.md`), `---\nname: Synthetic ${n}\ndescription: Fixture ${n}\ntype: project\n---\nBody\n`);
  }));
  await writeFile(indexPath, `${manyLines.join('\n')}\n`);
  await turn(resumed.agent);
  const excerpt = memoryOf(resumed.agent);
  assert.equal(excerpt.match(/^- \[Synthetic /gm)?.length, 100);
  assert.match(excerpt, /Synthetic 100/);
  assert.doesNotMatch(excerpt, /Synthetic 101|Synthetic 102/);
  assert.match(excerpt, /Use `workspaces_plus_memory` with `action: list` for the remaining entries/);
  assert.match(await readFile(indexPath, 'utf8'), /Synthetic 102/);
  await Promise.all([resumed.dispose(), hb.dispose()]);
  console.log('Workspaces Plus memory: real Cordis, agent loop, session log/resume, sandbox policy, bundle reactivation and Host API verified without a network model');
} finally {
  try { await root.fiber.dispose(); }
  finally {
    assert.equal(dirname(temp), parent);
    assert.ok(temp.startsWith(prefix) && temp !== prefix);
    await rm(temp, { recursive: true, force: true });
  }
}
