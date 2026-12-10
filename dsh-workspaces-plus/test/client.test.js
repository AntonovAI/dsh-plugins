import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

// Exercise the menu/overlay integration boundary and editor controller, not a mock DOM or React renderer.
const source = await readFile(new URL('../components/workspace-instructions/client.js', import.meta.url), 'utf8');
const componentId = 'dsh-workspaces-plus-instructions';
const endpoint = '/workspaces-plus/api/instructions';
const skillsEndpoint = '/workspaces-plus/api/skills';
const hooksEndpoint = '/workspaces-plus/api/hooks';
const preferencesEndpoint = '/workspaces-plus/api/preferences';
const memoryEndpoint = '/workspaces-plus/api/memory';
const defaultMemoryInstruction = [
  'Долговременная память хранится в memory/ в корне рабочего пространства.',
  '`memory/MEMORY.md` — индекс памяти',
  'Отдельные записи хранятся в `memory/*.md` и читаются по мере необходимости.',
  'Самостоятельно сохраняй подтверждённые знания, полезные в будущих сессиях: предпочтения, исправления, решения и их причины.',
  'Не сохраняй временное состояние задач, предположения, секреты и информацию, которую можно восстановить из кода, Git или инструкций.',
  'Перед созданием записи проверяй существующие. Удаляй устаревшие сведения только с подтверждением.',
  'Проверяй актуальность воспоминаний перед применением. Текущие факты и указания пользователя имеют приоритет.',
  'Перед завершением задачи оцени, есть ли что запомнить.',
  '',
  'Формат записи:',
  'Каждая запись — отдельный Markdown-файл с YAML frontmatter:',
  '```',
  '---',
  'name: Название',
  'description: Краткое описание',
  'type: user | feedback | project | reference',
  '---',
  '```',
  '',
  'Типы памяти:',
  '- user — профиль и предпочтения пользователя.',
  '- feedback — исправления и подтверждённые способы работы.',
  '- project — контекст, решения и ограничения проекта.',
  '- reference — указатели на внешние источники информации.',
  '',
  'Для feedback и project сохраняй само знание, причину (Why) и условия применения (How to apply).',
  '',
  'Формат индекса:',
  '`MEMORY.md` содержит только ссылки на записи и краткие описания, без frontmatter и содержимого самих записей.',
  'Формат строки: - [Название](type-slug.md) — описание.',
  'Одна запись на строку, желательно до 150 символов. Группируй записи по смыслу, а не хронологически. Поддерживай индекс в актуальном состоянии и в пределах лимита загрузки.',
].join('\n');
const defaults = { memoryEnabled: false, memoryInstruction: null, memoryDefaultInstruction: defaultMemoryInstruction,
  memoryAvailable: true, permissionPreset: null, revision: 0 };
const preferenceWrite = (mode = null, revision = 0, instruction = null, memoryEnabled = false) => ({
  workspaceId: 'ws & ü', memoryEnabled, memoryInstruction: instruction, permissionPreset: mode, revision,
});
const workspaceQuery = '?workspaceId=ws+%26+%C3%BC';
const file = (text, revision = 'r1', path = '/workspace/AGENTS.md') => ({ text, exists: true, revision, path });
const missing = { ...file(''), exists: false };
const ok = (value) => ({ status: 200, ok: true, json: async () => value });
const failed = (status, error) => ({ status, ok: false, json: async () => ({ error }) });
const settled = () => new Promise((resolve) => setImmediate(resolve));

function client(...responses) {
  return clientWithSkills({ responses });
}

function clientWithSkills({ responses = [ok(file('original'))], skillResponses = [], hookResponses = [], preferenceResponses = [], memoryResponses = [], uploadResponses = [], toolResponses = [], narrow = false, rename, sidebar, renderFactorySlot, language = 'ru', preview = false } = {}) {
  const elements = createElementReader();
  const calls = [];
  const skillCalls = [];
  const hookCalls = [];
  const preferenceCalls = [];
  const memoryCalls = [];
  const toolCalls = [];
  const uploads = [];
  const notices = [];
  const opener = { isConnected: true };
  const effects = [];
  const slots = new Map();
  let ns, contribution, editor, unload, deadline;
  const translate = (key, vars = {}) => ns[language][key]?.replace(/\{(\w+)\}/g, (original, name) => vars[name] ?? original);
  const media = { matches: narrow };
  runInNewContext(source, {
    AbortController, AbortSignal: { any: AbortSignal.any, timeout() { deadline = new AbortController(); return deadline.signal; } },
    URLSearchParams, TextEncoder, document: { activeElement: opener, body: {} },
    XMLHttpRequest: class {
      upload = {};
      headers = {};
      open(method, url) { Object.assign(this, { method, url }); }
      setRequestHeader(key, value) { this.headers[key] = value; }
      send(file) {
        this.file = file;
        uploads.push(this);
        const next = uploadResponses.shift();
        if (next) next(this);
      }
      respond(status, response) { Object.assign(this, { status, response }); this.onload(); }
      abort() { this.aborted = true; this.onabort(); }
    },
    async fetch(url, init) {
      if (url.startsWith('/workspaces-plus/api/tools')) {
        toolCalls.push({ url, ...init });
        const next = toolResponses.shift() ?? failed(503, 'unavailable');
        return typeof next === 'function' ? next(init) : next;
      }
      if (url.startsWith(hooksEndpoint)) {
        hookCalls.push({ url, ...init });
        const next = hookResponses.shift();
        if (!next && init.method === 'GET') return failed(404);
        assert.ok(next, `unexpected ${init.method} ${url}`);
        return typeof next === 'function' ? next(init) : next;
      }
      if (url.startsWith(preferencesEndpoint)) {
        preferenceCalls.push({ url, ...init });
        const next = preferenceResponses.shift() ?? (init.method === 'GET' ? ok(defaults) : null);
        assert.ok(next, `unexpected ${init.method} ${url}`);
        return typeof next === 'function' ? next(init) : next;
      }
      if (url.startsWith(memoryEndpoint)) {
        memoryCalls.push({ url, ...init });
        const next = memoryResponses.shift() ?? (init.method === 'GET' && !url.includes('&name=') ? ok({ entries: [] }) : null);
        assert.ok(next, `unexpected ${init.method} ${url}`);
        return typeof next === 'function' ? next(init) : next;
      }
      const skills = url.startsWith(skillsEndpoint);
      (skills ? skillCalls : calls).push({ url, ...init });
      const next = (skills ? skillResponses : responses).shift();
      assert.ok(next, `unexpected ${init.method} ${url}`);
      return typeof next === 'function' ? next(init) : next;
    },
    window: { location: { search: preview ? '?workspacesPlusHooksPreview=1' : '' }, matchMedia: () => media, __ModuleLoader__: { load(module) {
      assert.equal(module.id, componentId);
      const plugin = module.factory((name) => { assert.equal(name, 'react'); return elements.react; });
      assert.deepEqual(Array.from(plugin.inject), ['slots', 'locale', 'contextMenus']);
      plugin.apply({
        effect(effect) { effects.push(effect()); },
        get(name) { if (name === 'workspaces' && rename) return { rename }; if (name === 'sidebarRight') return sidebar; },
        locale: {
          register(id, dictionaries) { assert.equal(id, module.id); ns = dictionaries; return () => { ns = undefined; }; },
          bind() { return translate; },
        },
        contextMenus: {
          register(value) { assert.equal(contribution, undefined); contribution = value; return () => { contribution = undefined; }; },
          notify(label, success) { notices.push({ label, success }); },
        },
        slots: {
          inject(name, register) { effects.push(register()); assert.ok(slots.has(name)); },
          register(options, component) { slots.set(options.name, { ...options, component }); return () => slots.delete(options.name); },
        },
      });
    } } },
  });
  const overlay = slots.get('shell.overlay');
  const actions = contribution.resolve({ workspaceId: 'ws & ü', displayTitle: 'My Workspace' });
  const controllers = overlay.inject();
  // DSH's bindInjectSources consumes these names rather than passing them
  // through as ordinary component props. The controller must survive binding.
  for (const reserved of ['hooks', 'keyedHooks']) {
    assert.equal(Object.hasOwn(controllers, reserved), false, `reserved slot injection key: ${reserved}`);
  }
  editor = controllers.editor;
  unload = editor.attach();
  return {
    calls, skillCalls, hookCalls, preferenceCalls, memoryCalls, toolCalls, uploads, notices, opener, editor, skills: controllers.skills, hooks: controllers.workspaceHooks, memory: controllers.memory,
    navigation: controllers.navigation, open: actions[0].run,
    contribution, actions, overlay, icon: slots.get('contextMenu.icon'), elements,
    view() {
      const workspaces = { items: sidebar ? [{ workspaceId: 'ws & ü', path: '/workspace', sessionIds: ['session-a'] }] : [], archivedSessionIds: [] };
      return elements.read(elements.react.createElement(overlay.component, { ...controllers, useWorkspaces: (select) => select(workspaces),
        useSessions: (select) => select({ byId: sidebar ? { 'session-a': { cwd: '/workspace' } } : {} }), useWorkspaceAccess: () => true,
        t: translate, renderFactorySlot }));
    },
    openOther() { contribution.resolve({ workspaceId: 'ws-other', displayTitle: 'Other Workspace' })[0].run(); },
    unload, expire: () => deadline.abort(),
    dispose() {
      effects.reverse().forEach((cleanup) => cleanup());
      assert.equal(contribution, undefined);
      assert.equal(slots.size, 0);
    },
  };
}

const body = (call) => JSON.parse(call.body);

test('requires the current revision and removes the confirmed skill without changing the instructions draft', async () => {
  const row = skill({ metadata: { author: 'Ada', version: '1.2' } });
  const ui = clientWithSkills({ skillResponses: [catalog([catalogLocal(row)]), ok({ deleted: true }), catalog()] });
  await openSkills(ui);
  ui.editor.edit('keep this draft');
  await ui.skills.remove(row.id, 'stale-revision');
  assert.equal(ui.skillCalls.length, 1);
  assert.equal(ui.skills.getSnapshot().items[0].metadata.author, 'Ada');
  await ui.skills.remove(row.id, row.revision);
  assert.equal(ui.skillCalls[1].method, 'DELETE');
  assert.equal(ui.skillCalls[1].url, skillsEndpoint);
  assert.deepEqual(body(ui.skillCalls[1]), { workspaceId: 'ws & ü', id: row.id, revision: row.revision });
  assert.equal(ui.skills.getSnapshot().items.length, 0);
  assert.equal(ui.skills.getSnapshot().feedback, 'deleted');
  assert.equal(ui.editor.getSnapshot().draft, 'keep this draft');
  ui.dispose();
});

test('opens the skill through the native Files tab and a docked file resource', async () => {
  const ui = clientWithSkills();
  const calls = [];
  const sidebar = {
    mounted: { getSnapshot: () => 'session-a' },
    openTab(kind) { calls.push(kind); },
    openResource(address, options) { calls.push(address, options.destination); },
  };
  await ui.navigation.openDocument({ sidebar, workspaceId: 'ws', activeSession: 'session-a',
    rows: { 'session-a': { cwd: '/workspace' } }, workspacePath: '/workspace',
    docPath: '.agents/skills/skill #1/SKILL.md', signal: new AbortController().signal });
  assert.deepEqual(calls, ['dsh-resource://file/session/session-a/.agents/skills/skill%20%231/SKILL.md', 'sidebar']);
  ui.dispose();
});

test('reuses an existing non-archived session before creating a blank one', async () => {
  const ui = clientWithSkills();
  const calls = [];
  let active = 'other';
  const sidebar = {
    mounted: { getSnapshot: () => active },
    openTab(kind) { calls.push(kind); },
    openResource(address) { calls.push(address); },
  };
  await ui.navigation.openDocument({ sidebar, workspaceUI: {
    openSession(id) { calls.push(id); active = id; }, openWorkspace() { assert.fail('must reuse existing session'); },
  }, workspaceId: 'ws', activeSession: active, rows: { old: { cwd: '/workspace' }, live: { cwd: '/workspace' } },
  workspacePath: '/workspace', sessionIds: ['old', 'live'], archivedIds: ['old'],
  docPath: '.agents/skills/flat.md', signal: new AbortController().signal });
  assert.deepEqual(calls, ['live', 'dsh-resource://file/session/live/.agents/skills/flat.md']);
  ui.dispose();
});

test('opens the chosen workspace before navigating and rejects an intervening session switch', async () => {
  const ui = clientWithSkills();
  const calls = [];
  let active = 'wrong-session';
  const sidebar = {
    mounted: { getSnapshot: () => active },
    openTab(kind) { calls.push(kind); },
    openResource(address) { calls.push(address); },
  };
  const doc = { sidebar, workspaceId: 'chosen-workspace', activeSession: active,
    rows: { 'wrong-session': { cwd: '/other' } }, workspacePath: '/workspace',
    docPath: '.agents/skills/flat.md', signal: new AbortController().signal };
  await ui.navigation.openDocument({ ...doc, workspaceUI: { async openWorkspace(id, beforeOpen) {
    calls.push(id);
    beforeOpen('right-session');
    active = 'right-session';
  } } });
  assert.deepEqual(calls, ['chosen-workspace', 'dsh-resource://file/session/right-session/.agents/skills/flat.md']);
  await assert.rejects(ui.navigation.openDocument({ ...doc, workspaceUI: { async openWorkspace(_id, beforeOpen) {
    beforeOpen('right-session');
    active = 'wrong-session';
  } } }), /active session changed/);
  assert.equal(calls.length, 2);
  ui.dispose();
});

test('aborts workspace navigation before native selection commits', async () => {
  const ui = client();
  const pending = new AbortController();
  let committed = false;
  await assert.rejects(ui.navigation.openDocument({ sidebar: { mounted: { getSnapshot: () => undefined } },
    workspaceId: 'ws', workspacePath: '/workspace', rows: {}, docPath: 'SKILL.md', signal: pending.signal,
    workspaceUI: { async openWorkspace(_id, beforeOpen) { pending.abort(); beforeOpen('new-session'); committed = true; } },
  }), { name: 'AbortError' });
  assert.equal(committed, false);
  ui.dispose();
});

test('reports failure when Files could not keep its dock expanded', async () => {
  const ui = client();
  const panels = [];
  await assert.rejects(ui.navigation.openDocument({ sidebar: { mounted: { getSnapshot: () => 'a' },
    openResource(_address, options) { panels.push(options.destination); }, isExpanded: () => false },
    workspaceId: 'ws', workspacePath: '/workspace', activeSession: 'a', rows: { a: { cwd: '/workspace' } },
    docPath: 'sources/report.pdf', signal: new AbortController().signal,
    afterCommit: async () => {},
  }), /Files panel is not visible/);
  assert.deepEqual(panels, ['sidebar']);
  ui.dispose();
});

test('loads the captured workspace once and preserves CRLF when editing', async () => {
  const { calls, editor, open, notices, opener } = client(ok(file('\uFEFF# First\r\nLast\r\n')), ok(file('\uFEFF# First\r\nEdited\r\n', 'r2')));
  assert.equal(calls.length, 0);
  open();
  open();
  await settled();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${endpoint}?workspaceId=ws+%26+%C3%BC`);
  assert.equal(editor.getSnapshot().displayTitle, 'My Workspace');
  assert.equal(editor.getSnapshot().opener, opener);
  assert.equal(editor.getSnapshot().draft, '\uFEFF# First\nLast\n');
  await editor.save();
  assert.equal(calls.length, 1);
  editor.edit('\uFEFF# First\nEdited\n');
  await editor.save();
  assert.equal(calls[1].url, endpoint);
  assert.equal(calls[1].method, 'PUT');
  assert.deepEqual(body(calls[1]), { workspaceId: 'ws & ü', text: '\uFEFF# First\r\nEdited\r\n', revision: 'r1' });
  assert.equal(editor.getSnapshot(), null);
  assert.deepEqual(notices, [{ label: 'Инструкции сохранены.', success: true }]);
});

test('blank saves use the normal success flow, with or without an existing file', async () => {
  const { calls, editor, open, notices } = client(failed(404, 'workspace-not-found'), ok(missing), ok(missing), ok(file(' \t\r\n')), ok(missing));
  open();
  await settled();
  assert.equal(editor.getSnapshot().error, 'workspace-not-found');
  assert.equal(editor.getSnapshot().base, null);
  await editor.save();
  await editor.retry();
  assert.equal(editor.getSnapshot().base.exists, false);
  editor.edit('\t\n');
  await editor.save();
  assert.equal(body(calls[2]).text, '');
  assert.equal(editor.getSnapshot(), null);
  open();
  await settled();
  assert.equal(editor.getSnapshot().base.exists, true);
  await editor.save();
  assert.equal(body(calls[4]).text, '');
  assert.equal(editor.getSnapshot(), null);
  assert.deepEqual(notices, [
    { label: 'Инструкции сохранены.', success: true },
    { label: 'Инструкции сохранены.', success: true },
  ]);
});

test('checks conflicts without replacing the draft and requires explicit revision acceptance and save', async () => {
  const { calls, editor, open } = client(ok(file('original')), failed(409, 'instructions-conflict'), ok(file('elsewhere', 'r2')), ok(file('draft', 'r3')));
  open();
  await settled();
  editor.edit('draft');
  await editor.save();
  assert.equal(editor.getSnapshot().review.file.text, 'elsewhere');
  assert.equal(editor.getSnapshot().draft, 'draft');
  await editor.save();
  assert.deepEqual(calls.map((request) => request.method), ['GET', 'PUT', 'GET']);
  editor.accept();
  assert.equal(editor.getSnapshot().draft, 'draft');
  assert.equal(calls.length, 3);
  await editor.save();
  assert.equal(body(calls[3]).revision, 'r2');
});

test('save deadline yields unknown result, performs no second PUT, and later check preserves newer draft', async () => {
  const { calls, editor, open, expire } = client(ok(file('original')),
    ({ signal }) => new Promise((_resolve, reject) => signal.addEventListener('abort', reject, { once: true })),
    failed(503, 'unavailable'), ok(file('submitted', 'r2')));
  open();
  await settled();
  editor.edit('submitted');
  const pending = editor.save();
  expire();
  await pending;
  assert.equal(editor.getSnapshot().review.reason, 'result-unknown');
  assert.equal(editor.getSnapshot().review.error, 'unavailable');
  editor.edit('further edits');
  await editor.save();
  assert.equal(calls.length, 3);
  await editor.check();
  assert.equal(editor.getSnapshot().base.text, 'submitted');
  assert.equal(editor.getSnapshot().draft, 'further edits');
  assert.deepEqual(calls.map((request) => request.method), ['GET', 'PUT', 'GET', 'GET']);
});

test('does not adopt a different path after the workspace directory changes', async () => {
  const { calls, editor, open } = client(ok(file('original')), failed(409, 'directory-changed'), ok(file('moved', 'r2', '/other/AGENTS.md')));
  open();
  await settled();
  editor.edit('draft');
  await editor.save();
  editor.accept();
  await editor.save();
  assert.equal(editor.getSnapshot().review.reason, 'directory-changed');
  assert.equal(editor.getSnapshot().review.file.path, '/other/AGENTS.md');
  assert.equal(editor.getSnapshot().draft, 'draft');
  assert.equal(calls.length, 3);
});

test('byte limit and access errors keep the draft, without consulting other services', async () => {
  const { calls, editor, open } = client(ok(file('original')), failed(403, 'access-denied'));
  open();
  await settled();
  const tooLarge = 'я'.repeat(512 * 1024 + 1);
  editor.edit(tooLarge);
  await editor.save();
  assert.equal(calls.length, 1);
  assert.equal(editor.getSnapshot().error, 'file-too-large');
  assert.equal(editor.getSnapshot().draft, tooLarge);
  editor.edit('small draft');
  await editor.save();
  assert.equal(editor.getSnapshot().draft, 'small draft');
  assert.equal(editor.getSnapshot().review.reason, 'access-denied');
});

test('overlay unmount or plugin disposal clears pending I/O and stale menu callbacks cannot open another editor', async () => {
  let complete;
  const { calls, editor, open, unload, dispose } = client(ok(file('original')), () => new Promise((resolve) => { complete = resolve; }));
  open();
  await settled();
  editor.edit('unsaved');
  unload();
  assert.equal(editor.getSnapshot(), null);
  assert.equal(calls.length, 1);
  open();
  assert.equal(calls.length, 1);
  editor.attach();
  open();
  assert.equal(calls.length, 2);
  dispose();
  assert.equal(calls[1].signal.aborted, true);
  complete(ok(file('stale')));
  await settled();
  open();
  assert.equal(calls.length, 2);
  assert.equal(editor.getSnapshot(), null);
});

const skill = (overrides = {}) => ({
  id: 'dir/demo-skill', name: 'demo-skill', description: 'Demo workflow',
  disableModelInvocation: false, userInvocable: true, revision: 's1', ...overrides,
});
const catalogLocal = ({ id, revision, name, description, metadata, disableModelInvocation, userInvocable }) => ({
  id, revision, name, description, ...(metadata ? { metadata } : {}), editable: true,
  path: `/workspace/.agents/skills/${id.slice(id.indexOf('/') + 1)}${id.startsWith('dir/') ? '/SKILL.md' : ''}`,
  origin: 'local', source: 'project-agents', provider: 'filesystem', invocation: { modelInvocable: !disableModelInvocation, userInvocable },
});
const catalogExternal = (overrides = {}) => ({
  name: 'global-skill', description: 'Global workflow', source: 'user-agents', provider: 'filesystem',
  origin: 'inherited', editable: false, invocation: { modelInvocable: true, userInvocable: false }, ...overrides,
});
const catalog = (skills = [], complete = true) => ok({ catalog: { status: 'ready', complete, skills } });
const archive = { name: 'demo.zip', size: 1024 };
const collision = (row) => ({ error: 'skill-exists', skill: row, replacementToken: 'replacement-ticket' });

// Read React element output and keep local state between reads. No effects, subscriptions, or DOM.
function createElementReader() {
  let previous = new Map();
  let frame;
  let id = 0;
  const react = {
    createElement(type, props, ...children) { return { type, props: props ?? {}, children: children.length ? children : props?.children }; },
    useId: () => frame.id,
    useRef: (initial) => ({ current: initial }),
    useState(initial) {
      const { state } = frame;
      const index = frame.index++;
      if (index >= state.length) state.push(typeof initial === 'function' ? initial() : initial);
      return [state[index], (next) => { state[index] = typeof next === 'function' ? next(state[index]) : next; }];
    },
    useLayoutEffect() {}, useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
  };
  function read(root) {
    const current = new Map();
    function expand(element, path) {
      if (Array.isArray(element)) return element.flatMap((child, index) => expand(child, `${path}/${child?.props?.key ?? index}`));
      if (typeof element === 'string') return [element];
      if (!element || typeof element !== 'object') return [];
      if (typeof element.type !== 'function') return [{ ...element, children: expand(element.children, `${path}/children`) }];
      const existing = previous.get(path);
      frame = existing?.type === element.type ? existing : { type: element.type, id: `test-id-${++id}`, state: [] };
      frame.index = 0;
      current.set(path, frame);
      return expand(element.type({ ...element.props, children: element.children }), `${path}/output`);
    }
    const tree = expand(root, 'root');
    previous = current;
    return tree;
  }
  return { react, read };
}

function* descendants(children) {
  for (const child of children) {
    yield child;
    if (child.children) yield* descendants(child.children);
  }
}

function tablistIn(tree) {
  const tablist = [...descendants(tree)].find((node) => node.props?.role === 'tablist');
  assert.ok(tablist, 'settings tablist');
  return tablist;
}

function tabsIn(tree) {
  return [...descendants(tablistIn(tree).children)].filter((node) => node.props?.role === 'tab');
}

const tabLabels = ['Общие', 'Навыки', 'Хуки', 'Память', 'Инструменты', 'MCP'];
const textOf = (node) => [...descendants(node.children)].filter((child) => typeof child === 'string').join('');

function tabFor(tree, label) {
  const tab = tabsIn(tree).find((node) => textOf(node) === label);
  assert.ok(tab, label);
  return tab;
}

function selectTab(ui, label) {
  tabFor(ui.view(), label).props.onClick();
}

function panelsIn(tree) {
  return [...descendants(tree)].filter((node) => node.props?.role === 'tabpanel' && node.props.className === 'wpi-panel');
}

function panelFor(tree, label) {
  const tab = tabFor(tree, label);
  const panel = panelsIn(tree).find((node) => node.props.id === tab.props['aria-controls']);
  assert.ok(panel, `${label} panel`);
  return panel;
}

function assertActiveTab(tree, active) {
  assert.deepEqual(tabsIn(tree).map(textOf), tabLabels);
  assert.equal(panelsIn(tree).length, tabLabels.length);
  for (const label of tabLabels) {
    const tab = tabFor(tree, label);
    const panel = panelFor(tree, label);
    const selected = label === active;
    assert.ok(tab.props.id);
    assert.equal(panel.props['aria-labelledby'], tab.props.id);
    assert.equal(tab.props['aria-selected'], selected, label);
    assert.equal(tab.props.tabIndex, selected ? 0 : -1, label);
    assert.equal(Boolean(panel.props.hidden), !selected, label);
  }
}

test('registers the existing workspace action as settings with the stock gear symbol', () => {
  const ui = clientWithSkills();
  assert.equal(ui.contribution.id, componentId);
  assert.equal(ui.contribution.target, 'workspace');
  assert.equal(ui.contribution.order, 150);
  assert.equal(ui.overlay.locale, componentId);
  assert.equal(ui.actions.length, 1);
  const [action] = ui.actions;
  assert.equal(action.id, 'edit');
  assert.equal(action.label, 'Настройки');
  assert.equal(action.icon.key, `${componentId}.settings`);
  assert.equal(ui.icon?.key, action.icon.key);
  const iconTree = ui.elements.read(ui.elements.react.createElement(ui.icon.component, { icon: action.icon }));
  const svg = iconTree.find((node) => node.type === 'svg');
  assert.ok(svg);
  assert.ok(svg.children.some((node) => node.type === 'use' && node.props.href === '#dsw-icon-settings-outline-medium'));
  assert.equal(ui.editor.getSnapshot(), null);
  assert.equal(ui.calls.length + ui.skillCalls.length + ui.uploads.length, 0);
  ui.dispose();
});

function footerButton(tree, label) {
  const dialog = tree.find((node) => node.props?.role === 'dialog');
  const footer = dialog?.children.find((node) => node.type === 'footer');
  assert.ok(footer, 'footer is outside all tab panels');
  const button = footer.children.find((node) => node.type === 'button' && textOf(node) === label);
  assert.ok(button, label);
  return button;
}

function submitSettings(ui, label = 'Сохранить') {
  const tree = ui.view();
  const save = footerButton(tree, label);
  assert.equal(save.props.disabled, false);
  assert.equal(save.props.type, 'submit');
  const form = [...descendants(tree)].find((node) => node.type === 'form' && node.props.id === save.props.form);
  assert.ok(form, 'the footer submits the common settings form');
  return form.props.onSubmit({ preventDefault() {} });
}

test('saves the name and instructions through the common footer from another tab', async () => {
  const names = [];
  const ui = clientWithSkills({ responses: [ok(file('original')), ok(file('unsaved instructions', 'r2'))], rename: async (id, title) => {
    names.push([id, title]);
    if (names.length === 1) throw new Error('workspace rename failed: workspace/name-conflict: duplicate');
    return { title, updatedAt: '2026-01-01T00:00:00Z' };
  } });
  ui.open();
  await settled();
  const general = () => [...descendants(panelFor(ui.view(), 'Общие').children)];
  const entry = () => general().find((node) => node.type === 'input' && node.props.type === 'text');
  assert.equal(footerButton(ui.view(), 'Сохранить').props.disabled, true);
  assert.ok(!general().some((node) => node.type === 'button' && node.props.type === 'submit'));
  ui.editor.edit('unsaved instructions');
  entry().props.onChange({ target: { value: '  New name  ' } });
  selectTab(ui, 'MCP');
  assertActiveTab(ui.view(), 'MCP');
  await submitSettings(ui);
  assertActiveTab(ui.view(), 'Общие');
  assert.equal(entry().props.value, '  New name  ');
  assert.ok(general().includes('Рабочая область с таким названием уже есть.'));
  assert.equal(ui.editor.getSnapshot().draft, 'unsaved instructions');
  assert.deepEqual(ui.calls.map(({ method }) => method), ['GET']);
  selectTab(ui, 'Хуки');
  await submitSettings(ui);
  assert.deepEqual(names, [['ws & ü', 'New name'], ['ws & ü', 'New name']]);
  assert.deepEqual(body(ui.calls[1]), { workspaceId: 'ws & ü', text: 'unsaved instructions', revision: 'r1' });
  assertActiveTab(ui.view(), 'Хуки');
  assert.equal(entry().props.value, 'New name');
  assert.equal(footerButton(ui.view(), 'Сохранить').props.disabled, true);
  ui.editor.edit('next edit');
  assert.equal(footerButton(ui.view(), 'Сохранить').props.disabled, false);
  footerButton(ui.view(), 'Отмена').props.onClick();
  assert.deepEqual(ui.view(), []);
  ui.dispose();
});

test('keeps the successful name and the instructions draft when the common save hits a file conflict', async () => {
  const names = [];
  const ui = clientWithSkills({ responses: [ok(file('original')), failed(409, 'instructions-conflict'), ok(file('on disk', 'r2')),
    ok(file('draft', 'r3'))], rename: async (_id, title) => {
      names.push(title);
      return { title, updatedAt: '2026-01-01T00:00:00Z' };
    } });
  ui.open();
  await settled();
  const nameInput = () => [...descendants(panelFor(ui.view(), 'Общие').children)]
    .find((node) => node.type === 'input' && node.props.type === 'text');
  nameInput().props.onChange({ target: { value: 'New name' } });
  ui.editor.edit('draft');
  selectTab(ui, 'MCP');
  await submitSettings(ui);
  assertActiveTab(ui.view(), 'Общие');
  assert.equal(nameInput().props.value, 'New name');
  assert.equal(ui.editor.getSnapshot().draft, 'draft');
  assert.equal(ui.editor.getSnapshot().review.file.text, 'on disk');
  assert.equal(footerButton(ui.view(), 'Сохранить').props.disabled, true);
  ui.editor.accept();
  await submitSettings(ui);
  assert.deepEqual(names, ['New name']);
  assert.equal(body(ui.calls[3]).revision, 'r2');
  assertActiveTab(ui.view(), 'Общие');
  assert.equal(footerButton(ui.view(), 'Сохранить').props.disabled, true);
  ui.dispose();
});

const hookOptions = [
  ['turn-completed', 'After the response completes successfully', 'После успешного завершения ответа'],
  ['turn-failed', 'After a response error', 'После ошибки ответа'],
  ['file-tool-succeeded', 'After a successful file-editing tool call', 'После успешного вызова инструмента правки файлов'],
  ['session/created', 'When a live session opens (read-only)', 'При появлении живой сессии (только чтение)'],
  ['agent/inbox/inserted', 'When a message enters the agent inbox', 'При добавлении сообщения во входящие агента'],
  ['turn/start', 'When a turn starts', 'При начале хода'],
  ['turn/end', 'When a turn ends', 'При завершении хода'],
  ['agent/assistant-stream', 'On an assistant stream event', 'При событии потока ответа'],
  ['assistant/message', 'When an assistant message is recorded', 'При записи сообщения ассистента'],
  ['tools/result', 'When a tool result is finalized', 'При получении итогового результата инструмента'],
  ['subagent/start', 'When a subagent starts', 'При запуске субагента'],
  ['subagent/end', 'When a subagent finishes', 'При завершении работы субагента'],
  ['agent/pre-step', 'When the agent prepares a step', 'При подготовке шага агента'],
  ['tools/pre-execute', 'When a tool call is checked', 'При проверке вызова инструмента'],
  ['tools/execute', 'When a tool is dispatched', 'При запуске инструмента'],
  ['tools/post-execute', 'After a tool dispatch attempt', 'После попытки выполнения инструмента'],
  ['agent/turn-stopping', 'When the agent is about to end a turn', 'Когда агент готов завершить ход'],
];
const hookList = (revision, scripts = [], events = ['turn-completed']) => ok({ revision, scripts, events });
const hookScript = (revision, event = null, status = 'unbound') => ({ name: 'hello & мир.sh', event, status, revision });
const hookControls = (ui, tab = 'Хуки') => [...descendants(panelFor(ui.view(), tab).children)];
const hookFeedback = (ui) => hookControls(ui).find((node) => node.props?.role === 'status');

test('previews hook settings in existing cards without touching the Host hook API', async () => {
  const ui = clientWithSkills({ preview: true });
  ui.open();
  await settled();
  selectTab(ui, 'Хуки');
  await settled();
  assert.deepEqual(tabsIn(ui.view()).map(textOf), tabLabels);
  const field = (label) => hookControls(ui).find(node => node.props?.['aria-label'] === `${label} — check-tool.sh`);
  assert.ok(field('Фильтр инструментов'), 'the existing card displays the tool filter');
  assert.ok(field('При сбое хука'), 'an awaited pre-tool hook offers a failure policy');
  field('Фильтр инструментов').props.onChange({ target: { value: 'write, edit' } });
  field('Режим запуска').props.onChange({ target: { value: 'background' } });
  assert.equal(field('При сбое хука'), undefined, 'background runs cannot block');
  assert.ok(hookControls(ui).includes('Добавить контекст к будущему запросу'));
  hookButton(ui, 'Сохранить привязку — check-tool.sh').props.onClick();
  await settled();
  assert.equal(field('Фильтр инструментов').props.value, 'write, edit');
  assert.equal(field('Режим запуска').props.value, 'background');
  field('Событие').props.onChange({ target: { value: 'turn/end' } });
  assert.equal(field('Фильтр инструментов'), undefined);
  assert.equal(field('Режим запуска'), undefined, 'notification-only event has no wait mode');
  assert.deepEqual(ui.hookCalls, []);
});
const hookButton = (ui, label) => {
  const button = hookControls(ui).find((node) => node.type === 'button' && (node.props['aria-label'] === label || textOf(node) === label));
  assert.ok(button, label);
  assert.equal(button.props.type, 'button');
  return button;
};
function escapeSettings(ui) {
  const dialog = ui.view().find((node) => node.props?.role === 'dialog');
  let prevented = false;
  dialog.props.onKeyDown({ key: 'Escape', nativeEvent: {}, preventDefault() { prevented = true; }, stopPropagation() {} });
  assert.equal(prevented, true);
}

test('loads Hooks lazily, reports an unavailable Host, and retries without loading Skills or MCP', async () => {
  const ui = clientWithSkills({ hookResponses: [failed(404), hookList('list-1')] });
  ui.open();
  await settled();
  const initial = ui.view();
  assertActiveTab(initial, 'Общие');
  assert.ok([...descendants(panelFor(initial, 'Общие').children)].includes('Инструкции'));
  assert.deepEqual(panelFor(initial, 'Навыки').children, []);
  assert.deepEqual(panelFor(initial, 'Хуки').children, []);
  assert.equal(tabFor(initial, 'Память').props.disabled, false);
  assert.equal(ui.memoryCalls.length, 0);
  selectTab(ui, 'MCP');
  assertActiveTab(ui.view(), 'MCP');
  assert.deepEqual(panelFor(ui.view(), 'MCP').children, []);
  assert.equal(ui.hookCalls.length, 0);
  selectTab(ui, 'Хуки');
  assertActiveTab(ui.view(), 'Хуки');
  assert.ok(hookControls(ui).includes('Загружаем хуки…'));
  await settled();
  assert.ok(hookControls(ui).includes('Хуки недоступны на этом экземпляре Harness.'));
  assert.ok(!hookControls(ui).includes('Нет скриптов для хуков.'));
  assert.equal(hookButton(ui, '+ Добавить').props.disabled, true);
  assert.deepEqual(ui.hookCalls.map(({ method, url }) => [method, url]), [['GET', `${hooksEndpoint}${workspaceQuery}`]]);
  await hookButton(ui, 'Повторить').props.onClick();
  assert.equal(ui.hookCalls.length, 2);
  assert.ok(hookControls(ui).includes('Нет скриптов для хуков.'));
  assert.equal(hookButton(ui, '+ Добавить').props.disabled, false);
  assert.deepEqual(ui.calls.map(({ method, url }) => [method, url]), [['GET', `${endpoint}${workspaceQuery}`]]);
  assert.equal(ui.skills.getSnapshot(), null);
  assert.equal(ui.skillCalls.length + ui.uploads.length, 0);
  ui.dispose();
});

test('uploads one inert script, explicitly enables its exact revisions, disables and confirms deletion without saving General', async () => {
  const script = hookScript('script-1');
  const event = 'turn-completed';
  let completeUpload;
  const ui = clientWithSkills({ narrow: true, hookResponses: [hookList('list-0'),
    () => new Promise((resolve) => { completeUpload = resolve; }), hookList('list-2', [hookScript('script-1', event, 'enabled')]),
    hookList('list-3', [script]), hookList('list-4')] });
  ui.open();
  await settled();
  ui.editor.edit('Unsaved instructions');
  modeSelect(ui).props.onChange({ target: { value: 'read-only' } });
  selectTab(ui, 'Хуки');
  await settled();
  const picker = hookControls(ui).find((node) => node.type === 'input');
  assert.equal(picker.props.type, 'file');
  assert.equal(picker.props.accept, '.sh');
  assert.notEqual(picker.props.multiple, true);
  for (const [invalid, message] of [[{ name: 'demo.txt', size: 2 }, 'Выберите скрипт оболочки с расширением .sh.'],
    [{ name: script.name, size: 256 * 1024 + 1 }, 'Размер скрипта не должен превышать 256 КиБ.']]) {
    await picker.props.onChange({ currentTarget: { files: [invalid], value: 'invalid' } });
    assert.ok(hookControls(ui).includes(message));
    assert.equal(ui.hookCalls.length, 1);
  }
  const uploaded = { name: script.name, size: 256 * 1024 };
  const selection = { files: [uploaded], value: 'picked.sh' };
  const upload = picker.props.onChange({ currentTarget: selection });
  assert.equal(selection.value, '');
  assert.equal(ui.hookCalls[1].method, 'POST');
  assert.equal(ui.hookCalls[1].url, `${hooksEndpoint}${workspaceQuery}&name=hello+%26+%D0%BC%D0%B8%D1%80.sh`);
  assert.equal(ui.hookCalls[1].body, uploaded);
  assert.equal(ui.hookCalls[1].headers['Content-Type'], 'application/octet-stream');
  assert.equal(footerButton(ui.view(), 'Сохранить').props.disabled, true);
  assert.ok(hookControls(ui).includes('Обновляем хуки…'));
  ui.editor.cancel();
  await ui.editor.save();
  selectTab(ui, 'Общие');
  escapeSettings(ui);
  assertActiveTab(ui.view(), 'Хуки');
  completeUpload(hookList('list-1', [script]));
  await upload;
  assert.ok(hookControls(ui).includes('Отключён'));
  assert.equal(hookFeedback(ui).props['aria-atomic'], true);
  assert.equal(textOf(hookFeedback(ui)), `Скрипт «${script.name}» добавлен и пока отключён.`);
  const pick = (value) => hookControls(ui).find(node => node.type === 'select').props.onChange({ target: { value } });
  const select = hookControls(ui).find(node => node.type === 'select');
  assert.equal(select.props.value, '');
  assert.deepEqual(select.children.map(textOf), ['Без события', 'После успешного завершения ответа']);
  assert.ok(!hookControls(ui).some(node => node.props?.['aria-label'] === `Включить — ${script.name}`));
  await pick(event);
  assert.equal(ui.hookCalls[2].method, 'PUT');
  const target = { workspaceId: 'ws & ü', name: script.name, scriptRevision: 'script-1' };
  assert.deepEqual(body(ui.hookCalls[2]), { ...target, revision: 'list-1', event });
  assert.ok(hookControls(ui).includes('Включён'));
  assert.equal(textOf(hookFeedback(ui)), `Скрипт «${script.name}» включён.`);
  await pick('');
  assert.equal(ui.hookCalls[3].method, 'PUT');
  assert.deepEqual(body(ui.hookCalls[3]), { ...target, revision: 'list-2', event: null });
  assert.equal(textOf(hookFeedback(ui)), `Скрипт «${script.name}» отключён.`);
  assert.equal(hookControls(ui).find((node) => node.type === 'select').props.value, '');
  const askDelete = () => hookButton(ui, `Удалить — ${script.name}`).props.onClick({ currentTarget: { focus() {} } });
  askDelete();
  assert.ok(hookControls(ui).includes(`Удалить «${script.name}» из рабочей области? Это действие нельзя отменить.`));
  assert.equal(ui.hookCalls.length, 4);
  escapeSettings(ui);
  assertActiveTab(ui.view(), 'Хуки');
  assert.ok(!hookControls(ui).some((node) => node.props?.role === 'group'));
  askDelete();
  await hookButton(ui, 'Удалить').props.onClick();
  assert.equal(ui.hookCalls[4].method, 'DELETE');
  assert.deepEqual(body(ui.hookCalls[4]), { ...target, revision: 'list-3' });
  assert.equal(textOf(hookFeedback(ui)), `Скрипт «${script.name}» удалён.`);
  assert.ok(hookControls(ui).includes('Нет скриптов для хуков.'));
  assert.deepEqual(ui.calls.map(({ method }) => method), ['GET']);
  assert.deepEqual(ui.preferenceCalls.map(({ method }) => method), ['GET']);
  assert.equal(footerButton(ui.view(), 'Сохранить').props.disabled, false);
  assert.equal(ui.editor.getSnapshot().draft, 'Unsaved instructions');
  assert.equal(modeSelect(ui).props.value, 'read-only');
  ui.dispose();
});

test('localizes all advertised hooks in the existing event dropdown and explains observer-only execution', async () => {
  const events = hookOptions.map(([value]) => value);
  for (const { language, tab, placeholder, eventLabel, enableLabel, labelIndex, help, streamHelp } of [
    { language: 'en', tab: 'Hooks', placeholder: 'No event', eventLabel: 'Event', enableLabel: 'Enable', labelIndex: 1,
      help: 'Enabled scripts run automatically. Harness does not wait for them, and they cannot change or block events. Busy hooks skip new triggers. Enable only scripts you trust.',
      streamHelp: 'The response stream includes start, chunk, and end frames.' },
    { language: 'ru', tab: 'Хуки', placeholder: 'Без события', eventLabel: 'Событие', enableLabel: 'Включить', labelIndex: 2,
      help: 'Включённые скрипты запускаются автоматически. Harness не ждёт их завершения, и они не могут изменить или заблокировать события. Пока хуки заняты, новые срабатывания пропускаются. Включайте только скрипты, которым доверяете.',
      streamHelp: 'В потоке ответа есть отдельные события начала, фрагментов и конца.' },
  ]) {
    const script = hookScript('script-1');
    const ui = clientWithSkills({ language, hookResponses: [hookList('list-1', [script], ['future-event', ...events.toReversed(), events[0]])] });
    ui.open();
    selectTab(ui, tab);
    await settled();
    const controls = hookControls(ui, tab);
    const selects = controls.filter((node) => node.type === 'select');
    assert.equal(selects.length, 1);
    const [select] = selects;
    assert.equal(select.props.className, 'wpi-mode-select');
    assert.equal(select.props['aria-label'], `${eventLabel} — ${script.name}`);
    assert.deepEqual(select.children.map((option) => [option.props.value, textOf(option)]),
      [['', placeholder], ...hookOptions.map((option) => [option[0], option[labelIndex]])]);
    const description = controls.find(node => node.type === 'p' && node.props.id === select.props['aria-describedby']);
    assert.ok(description, 'the selector describes automatic script execution');
    assert.ok(textOf(description).includes(help));
    assert.ok(textOf(description).includes(streamHelp));
    assert.equal(ui.hookCalls.length, 1, 'viewing the options does not write or enable a hook');
    ui.dispose();
  }
});

for (const { event, events, options } of [
  { event: 'turn-failed', events: ['turn-completed', 'turn-failed', 'future-event', 'turn-failed'],
    options: [['turn-completed', 'После успешного завершения ответа'], ['turn-failed', 'После ошибки ответа']] },
  ...hookOptions.slice(2).map(([event, , label]) => ({ event, events: [event], options: [[event, label]] })),
]) {
  test(`offers and explicitly enables the Host-supported ${event} hook`, async () => {
    const script = hookScript('script-1');
    const ui = clientWithSkills({ hookResponses: [hookList('list-1', [script], events),
      hookList('list-2', [hookScript(script.revision, event, 'enabled')], events)] });
    ui.open();
    selectTab(ui, 'Хуки');
    await settled();
    const controls = hookControls(ui);
    const select = controls.find((node) => node.type === 'select');
    assert.ok(select, 'Host-supported event selector');
    assert.deepEqual(select.children.map((option) => [option.props.value, textOf(option)]), [['', 'Без события'], ...options]);
    const note = 'Успешный вызов инструмента не гарантирует, что файл изменился.';
    assert.equal(controls.some((node) => typeof node === 'string' && node.trim() === note), event === 'file-tool-succeeded');
    await select.props.onChange({ target: { value: event } });
    assert.equal(ui.hookCalls[1].method, 'PUT');
    assert.deepEqual(body(ui.hookCalls[1]), { workspaceId: 'ws & ü', name: script.name,
      revision: 'list-1', scriptRevision: script.revision, event });
    assert.ok(hookControls(ui).includes(options.find(([value]) => value === event)[1]));
    assert.ok(hookControls(ui).includes('Включён'));
    ui.dispose();
  });
}

test('uses Host event capabilities and requires a fresh explicit confirmation when a script changes', async () => {
  const event = 'turn-completed';
  const changed = hookScript('changed-1', event, 'needs-confirmation');
  const ui = clientWithSkills({ responses: [ok(file('one')), ok(file('other'))], hookResponses: [
    hookList('no-events', [changed], ['future-event']), hookList('list-1', [changed]),
    failed(409, 'hooks-conflict'), hookList('list-2', [hookScript('changed-2', event, 'needs-confirmation')]),
    hookList('list-3', [hookScript('changed-2', event, 'enabled')]),
  ] });
  ui.open();
  selectTab(ui, 'Хуки');
  await settled();
  assert.ok(hookControls(ui).includes('Требуется подтверждение'));
  assert.ok(hookControls(ui).includes('В этом экземпляре Harness нет поддерживаемых событий для хуков.'));
  assert.ok(!hookControls(ui).some((node) => node.type === 'select'));
  assert.ok(!hookControls(ui).some((node) => node.props?.['aria-label'] === `Включить — ${changed.name}`));
  await ui.hooks.setEvent({ name: changed.name, revision: 'no-events', scriptRevision: 'changed-1' }, event);
  assert.equal(ui.hookCalls.length, 1);
  footerButton(ui.view(), 'Отмена').props.onClick();
  ui.openOther();
  selectTab(ui, 'Хуки');
  await settled();
  assert.equal(ui.hookCalls[1].url, `${hooksEndpoint}?workspaceId=ws-other`);
  const enable = () => {
    const select = hookControls(ui).find(node => node.type === 'select');
    assert.equal(select.props.value, '');
    return select.props.onChange({ target: { value: event } });
  };
  const expected = { workspaceId: 'ws-other', name: changed.name, event };
  await enable();
  assert.deepEqual(body(ui.hookCalls[2]), { ...expected, revision: 'list-1', scriptRevision: 'changed-1' });
  assert.ok(hookControls(ui).includes('Хуки изменились. Обновите и проверьте список перед повтором.'));
  await hookButton(ui, 'Повторить').props.onClick();
  assert.deepEqual(ui.hookCalls.map((call) => call.method), ['GET', 'GET', 'PUT', 'GET']);
  assert.ok(hookControls(ui).includes('Требуется подтверждение'));
  await enable();
  assert.deepEqual(body(ui.hookCalls[4]), { ...expected, revision: 'list-2', scriptRevision: 'changed-2' });
  assert.ok(hookControls(ui).includes('Включён'));
  ui.dispose();
});

test('refreshes hook status on re-entry and on request without dropping the General draft', async () => {
  const event = 'turn-completed';
  const enabled = hookScript('approved', event, 'enabled');
  const changed = hookScript('changed', event, 'needs-confirmation');
  const ui = clientWithSkills({ hookResponses: [hookList('list', [enabled]), hookList('list', [changed]), hookList('list', [enabled])] });
  ui.open();
  await settled();
  ui.editor.edit('Draft');
  selectTab(ui, 'Хуки');
  await settled();
  assert.ok(hookControls(ui).includes('Включён'));
  selectTab(ui, 'Хуки');
  assert.equal(ui.hookCalls.length, 1, 'selecting the already active tab does not refresh');
  selectTab(ui, 'Общие');
  selectTab(ui, 'Хуки');
  assert.ok(!hookControls(ui).includes('Включён'), 'do not keep showing stale results during refresh');
  await settled();
  assert.ok(hookControls(ui).includes('Требуется подтверждение'));
  assert.ok(hookControls(ui).some(node => node.props?.['data-state'] === 'disabled'));
  assert.ok(hookControls(ui).includes('Проверьте изменённый скрипт, затем выберите событие заново.'));
  await hookButton(ui, 'Обновить').props.onClick();
  assert.ok(hookControls(ui).includes('Включён'));
  assert.deepEqual(ui.hookCalls.map((call) => call.method), ['GET', 'GET', 'GET']);
  assert.equal(ui.editor.getSnapshot().draft, 'Draft');
  ui.dispose();
});

test('aborts Hooks I/O on overlay unload and ignores replies from the previous workspace', async () => {
  let finishUpload;
  const ui = clientWithSkills({ responses: [ok(file('one')), ok(file('other'))], hookResponses: [hookList('list-1'),
    () => new Promise((resolve) => { finishUpload = resolve; }), hookList('other-list')] });
  ui.open();
  selectTab(ui, 'Хуки');
  await settled();
  const script = hookScript('script-1');
  const pending = ui.hooks.upload({ name: script.name, size: 12 });
  ui.unload();
  assert.equal(ui.hookCalls[1].signal.aborted, true);
  assert.equal(ui.hooks.getSnapshot(), null);
  ui.editor.attach();
  ui.openOther();
  selectTab(ui, 'Хуки');
  await settled();
  finishUpload(hookList('stale-list', [script]));
  await pending;
  assert.equal(ui.hooks.getSnapshot().list.revision, 'other-list');
  assert.ok(hookControls(ui).includes('Нет скриптов для хуков.'));
  ui.dispose();
});

const generalControls = (ui) => [...descendants(panelFor(ui.view(), 'Общие').children)];
const memoryControls = (ui, label = 'Память') => [...descendants(panelFor(ui.view(), label).children)];
const memorySwitch = (ui, label = 'Память') => memoryControls(ui, label).find((node) => node.props?.role === 'switch' && node.props['aria-label'] === label);
const modeSelect = (ui) => generalControls(ui).find((node) => node.type === 'select');
const memoryButton = (ui, label, tab) => {
  const control = memoryControls(ui, tab).find((node) => node.type === 'button' && (node.props['aria-label'] === label || textOf(node) === label));
  assert.ok(control, label);
  return control;
};
const memoryInput = (ui, label, tab) => {
  const controls = memoryControls(ui, tab);
  const id = controls.find((node) => node.type === 'label' && textOf(node) === label)?.props.htmlFor;
  const control = id && controls.find((node) => node.props?.id === id && ['input', 'textarea', 'select'].includes(node.type));
  assert.ok(control, label);
  return control;
};
const memoryRow = (overrides = {}) => ({ name: 'project-решение.md', type: 'project', title: 'Решение', description: 'Краткое описание решения',
  revision: '1'.repeat(64), relativePath: 'memory/project-решение.md', ...overrides });
const memoryList = (entries = [], indexStale = false, extra = {}) => ok({ entries, indexStale, ...extra });
const preferenceSnapshot = ({ memoryDefaultInstruction, memoryAvailable, ...value }) => value;
function changeMemoryInput(ui, label, value, tab) {
  memoryInput(ui, label, tab).props.onChange({ target: { value } });
}
function submitMemoryEntry(ui) {
  const form = memoryControls(ui).find((node) => node.type === 'form');
  assert.ok(form, 'entry form');
  return form.props.onSubmit({ preventDefault() {} });
}

test('selects Memory while off and saves its single switch only after explicit enable', async () => {
  const saved = { ...defaults, memoryEnabled: true, permissionPreset: 'read-only', revision: 1 };
  const ui = clientWithSkills({ responses: [ok(file('original')), ok(file('original'))],
    preferenceResponses: [ok(defaults), ok(preferenceSnapshot(saved)), ok(saved)] });
  ui.open();
  await settled();
  assert.equal(memorySwitch(ui).props['aria-checked'], false);
  assert.equal(generalControls(ui).find((node) => node.props?.role === 'switch'), undefined);
  assert.equal(tabFor(ui.view(), 'Память').props.disabled, false);
  assert.equal(ui.memoryCalls.length, 0);
  const modeRow = generalControls(ui).find((node) => node.props?.className === 'wpi-mode-row');
  const [copy, control] = modeRow.children;
  const [label, hint] = copy.children;
  const [mode, chevron] = control.children;
  assert.equal(mode.type, 'select');
  assert.equal(mode.props.className, 'wpi-mode-select');
  assert.equal(label.props.htmlFor, mode.props.id);
  assert.equal(hint.props.id, mode.props['aria-describedby']);
  assert.equal(chevron.props['aria-hidden'], true);
  assert.deepEqual(mode.children.map(textOf), ['Как в Harness', 'Только чтение', 'Запись в рабочей области', 'Полный доступ']);
  for (const label of ['Название', 'Инструкции']) {
    assert.equal(generalControls(ui).find((node) => node.type === 'label' && textOf(node) === label).props.className, 'wpi-section-heading');
  }
  modeSelect(ui).props.onChange({ target: { value: 'read-only' } });
  selectTab(ui, 'Память');
  assertActiveTab(ui.view(), 'Память');
  await settled();
  assert.ok(memoryControls(ui).includes('Фрагментов памяти пока нет.'));
  assert.equal(memoryInput(ui, 'Инструкция по работе с памятью').props.value, defaultMemoryInstruction);
  memorySwitch(ui).props.onClick();
  assert.equal(memorySwitch(ui).props['aria-checked'], true);
  assert.ok(memoryControls(ui).includes('Сохраните настройки, чтобы начать передавать модели инструкцию и индекс памяти.'));
  assert.deepEqual(ui.preferenceCalls.map(({ method }) => method), ['GET']);
  await submitSettings(ui);
  assert.deepEqual(body(ui.preferenceCalls[1]), preferenceWrite('read-only', 0, null, true));
  assertActiveTab(ui.view(), 'Память');
  assert.equal(footerButton(ui.view(), 'Сохранить').props.disabled, true);
  assert.equal(memoryButton(ui, '+ Добавить').props.disabled, false);
  assert.equal(memorySwitch(ui).props['aria-checked'], true);
  assert.equal(modeSelect(ui).props.value, 'read-only');
  selectTab(ui, 'Память');
  memorySwitch(ui).props.onClick();
  assert.equal(tabFor(ui.view(), 'Память').props.disabled, false);
  assert.equal(memorySwitch(ui).props['aria-checked'], false);
  footerButton(ui.view(), 'Отмена').props.onClick();
  assert.equal(ui.preferenceCalls.filter(({ method }) => method === 'PUT').length, 1);
  ui.dispose();
});

test('on a preference conflict keeps the revised instruction and merges only edited preference fields', async () => {
  const newer = { ...defaults, memoryEnabled: true, memoryInstruction: 'new elsewhere', revision: 1 };
  const saved = { ...newer, permissionPreset: 'workspace-write', revision: 2 };
  const ui = clientWithSkills({ responses: [ok(file('original')), ok(file('changed', 'r2'))],
    preferenceResponses: [ok(defaults), failed(409, 'preferences-conflict'), ok(newer), ok(preferenceSnapshot(saved))] });
  ui.open();
  await settled();
  ui.editor.edit('changed');
  modeSelect(ui).props.onChange({ target: { value: 'workspace-write' } });
  selectTab(ui, 'MCP');
  await submitSettings(ui);
  assertActiveTab(ui.view(), 'Общие');
  assert.equal(ui.editor.getSnapshot().base.revision, 'r2');
  assert.equal(memorySwitch(ui).props['aria-checked'], true);
  assert.equal(modeSelect(ui).props.value, 'workspace-write');
  assert.ok(generalControls(ui).includes('Настройки изменились в другом окне. Проверьте свой выбор перед повторным сохранением.'));
  await submitSettings(ui);
  assert.deepEqual(body(ui.preferenceCalls[3]), preferenceWrite('workspace-write', 1, 'new elsewhere', true));
  assert.deepEqual(ui.calls.map(({ method }) => method), ['GET', 'PUT']);
  assertActiveTab(ui.view(), 'Общие');
  assert.equal(footerButton(ui.view(), 'Сохранить').props.disabled, true);
  ui.dispose();
});

test('saving permission leaves memory off and preserves its instruction', async () => {
  const off = { ...defaults, memoryInstruction: 'retained', revision: 3 };
  const saved = { ...off, permissionPreset: 'read-only', revision: 4 };
  const ui = clientWithSkills({ preferenceResponses: [ok(off), ok(preferenceSnapshot(saved))] });
  ui.open(); await settled();
  modeSelect(ui).props.onChange({ target: { value: 'read-only' } });
  await submitSettings(ui);
  assert.deepEqual(body(ui.preferenceCalls[1]), preferenceWrite('read-only', 3, 'retained', false));
  assert.ok(ui.memoryCalls.every(({ method }) => method === 'GET'));
  assert.ok(ui.calls.every(({ method }) => method === 'GET'));
  ui.dispose();
});

test('Restore inserts the exact server default in English and persists null only on Save', async () => {
  const baseline = { ...defaults, memoryEnabled: true, memoryInstruction: 'custom' };
  const restored = { ...defaults, memoryEnabled: true, revision: 1 };
  const ui = clientWithSkills({ language: 'en', preferenceResponses: [ok(baseline), ok(preferenceSnapshot(restored))] });
  ui.open(); await settled(); selectTab(ui, 'Memory');
  assert.equal(memoryInput(ui, 'Instructions for using memory', 'Memory').props.value, 'custom');
  changeMemoryInput(ui, 'Instructions for using memory', 'Ж'.repeat(2050), 'Memory');
  assert.equal(memoryInput(ui, 'Instructions for using memory', 'Memory').props['aria-invalid'], true);
  assert.equal(footerButton(ui.view(), 'Save').props.disabled, true);
  memoryButton(ui, 'Restore', 'Memory').props.onClick();
  assert.equal(memoryInput(ui, 'Instructions for using memory', 'Memory').props.value, defaultMemoryInstruction);
  assert.equal(ui.preferenceCalls.length, 1);
  assert.equal(memorySwitch(ui, 'Memory').props['aria-checked'], true);
  await submitSettings(ui, 'Save');
  assert.deepEqual(body(ui.preferenceCalls[1]), preferenceWrite(null, 0, null, true));
  ui.dispose();
});

test('shows the newly saved instruction alongside the draft when the same preference conflicts', async () => {
  const base = { ...defaults, memoryEnabled: true, memoryInstruction: 'original' };
  const current = { ...base, memoryInstruction: 'changed elsewhere', revision: 1 };
  const saved = { ...current, memoryInstruction: 'my draft', revision: 2 };
  const ui = clientWithSkills({ preferenceResponses: [ok(base), failed(409, 'preferences-conflict'), ok(current), ok(preferenceSnapshot(saved))] });
  ui.open(); await settled(); selectTab(ui, 'Память');
  changeMemoryInput(ui, 'Инструкция по работе с памятью', 'my draft');
  await submitSettings(ui);
  assertActiveTab(ui.view(), 'Память');
  assert.equal(memoryInput(ui, 'Инструкция по работе с памятью').props.value, 'my draft');
  assert.equal(memoryInput(ui, 'Текущая сохранённая инструкция').props.value, 'changed elsewhere');
  await submitSettings(ui);
  assert.deepEqual(body(ui.preferenceCalls[3]), preferenceWrite(null, 1, 'my draft', true));
  ui.dispose();
});

test('unavailable Memory remains accessible and does not interfere with General settings', async () => {
  const unavailable = { ...defaults, memoryEnabled: true, memoryInstruction: 'retained', memoryAvailable: false };
  const saved = { ...unavailable, permissionPreset: 'read-only', revision: 1 };
  const ui = clientWithSkills({ preferenceResponses: [ok(unavailable), ok(preferenceSnapshot(saved))] });
  ui.open(); selectTab(ui, 'Память'); await settled();
  assertActiveTab(ui.view(), 'Память');
  assert.equal(memorySwitch(ui).props.disabled, true);
  assert.equal(memoryInput(ui, 'Инструкция по работе с памятью').props.readOnly, true);
  assert.equal(memoryInput(ui, 'Инструкция по работе с памятью').props.value, 'retained');
  assert.ok(memoryControls(ui).includes('Компонент памяти недоступен. Существующие файлы и настройки сохраняются.'));
  assert.equal(ui.memoryCalls.length, 0);
  selectTab(ui, 'Общие');
  modeSelect(ui).props.onChange({ target: { value: 'read-only' } });
  await submitSettings(ui);
  assert.deepEqual(body(ui.preferenceCalls[1]), preferenceWrite('read-only', 0, 'retained', true));
  ui.dispose();
});

test('creates and explicitly deletes entries while workspace memory is on', async () => {
  const entry = memoryRow();
  const ui = clientWithSkills({ preferenceResponses: [ok({ ...defaults, memoryEnabled: true })], memoryResponses: [memoryList(), ok({ entry }), memoryList([entry]), ok({ deleted: true }), memoryList()] });
  ui.open(); await settled(); selectTab(ui, 'Память'); await settled();
  assert.equal(memorySwitch(ui).props['aria-checked'], true);
  memoryButton(ui, '+ Добавить').props.onClick();
  changeMemoryInput(ui, 'Название', 'Решение');
  assert.equal(memoryInput(ui, 'Имя файла').props.value, '');
  const type = memoryInput(ui, 'Тип фрагмента');
  assert.equal(type.props.required, true);
  assert.deepEqual([...descendants(type.children)].filter((node) => node.type === 'option').map((node) => node.props.value), ['', 'user', 'feedback', 'project', 'reference']);
  changeMemoryInput(ui, 'Тип фрагмента', 'feedback');
  assert.equal(memoryInput(ui, 'Имя файла').props.value, 'feedback-решение.md');
  changeMemoryInput(ui, 'Тип фрагмента', 'project');
  assert.equal(memoryInput(ui, 'Имя файла').props.value, 'project-решение.md');
  changeMemoryInput(ui, 'Краткое описание', entry.description);
  changeMemoryInput(ui, 'Markdown', 'Notes');
  selectTab(ui, 'Общие');
  escapeSettings(ui);
  assertActiveTab(ui.view(), 'Память');
  assert.ok(memoryControls(ui).includes('Сохраните или отмените новый фрагмент, прежде чем закрывать настройки.'));
  assert.equal(memoryInput(ui, 'Markdown').props.value, 'Notes');
  await submitMemoryEntry(ui);
  const noteBody = { workspaceId: 'ws & ü', name: entry.name, type: entry.type, title: entry.title, description: entry.description, text: 'Notes' };
  assert.deepEqual(body(ui.memoryCalls[1]), { ...noteBody, action: 'create' });
  assert.ok(memoryControls(ui).includes('Фрагмент сохранён.'));
  assert.ok(memoryControls(ui).some(node => node.props?.role === 'tab' && textOf(node) === 'Проект (1)'));
  memoryButton(ui, 'Удалить — Решение').props.onClick({});
  assert.equal(ui.memoryCalls.length, 3);
  assert.ok(memoryControls(ui).includes('Удалить «Решение» из памяти? Это действие нельзя отменить.'));
  escapeSettings(ui);
  assert.equal(ui.memoryCalls.length, 3);
  memoryButton(ui, 'Удалить — Решение').props.onClick({});
  await memoryButton(ui, 'Удалить').props.onClick();
  assert.deepEqual(body(ui.memoryCalls[3]), { workspaceId: 'ws & ü', action: 'delete', name: entry.name, revision: entry.revision });
  assert.ok(memoryControls(ui).includes('Фрагмент удалён.'));
  assert.ok(memoryControls(ui).some(node => node.props?.role === 'tab' && textOf(node) === 'Проект (0)'));
  assert.deepEqual(ui.memoryCalls.map(({ method }) => method), ['GET', 'POST', 'GET', 'POST', 'GET']);
  assert.deepEqual(ui.preferenceCalls.map(({ method }) => method), ['GET']);
  ui.dispose();
});

test('reports a committed deletion even when rebuilding the index fails', async () => {
  const entry = memoryRow();
  const partial = { status: 409, ok: false, json: async () => ({ error: 'index-conflict', partial: true }) };
  const ui = clientWithSkills({ preferenceResponses: [ok({ ...defaults, memoryEnabled: true })], memoryResponses: [memoryList([entry]), partial, memoryList([], true), ok({ indexUpdated: true }), memoryList()] });
  ui.open(); await settled(); selectTab(ui, 'Память'); await settled();
  memoryButton(ui, 'Удалить — Решение').props.onClick({});
  await memoryButton(ui, 'Удалить').props.onClick();
  assert.ok(memoryControls(ui).includes('Изменение внесено, но индекс не обновился. Проверьте обновлённый список и пересоберите индекс.'));
  await memoryButton(ui, 'Пересобрать индекс').props.onClick();
  assert.deepEqual(body(ui.memoryCalls[3]), { workspaceId: 'ws & ü', action: 'rebuild' });
  assert.ok(memoryControls(ui).includes('Индекс пересобран.'));
  ui.dispose();
});

test('accepts decomposed Markdown names and distinguishes an unmanaged index from an empty uninitialized workspace', async () => {
  const name = 'reference-cafe\u0301.md';
  const note = memoryRow({ name, relativePath: `memory/${name}`, type: 'reference', title: 'Coffee' });
  const ui = clientWithSkills({ preferenceResponses: [ok({ ...defaults, memoryEnabled: true })], memoryResponses: [memoryList([], true, { indexExists: false, indexManaged: false }),
    memoryList([note], true, { indexExists: true, indexManaged: false }), ok({ indexUpdated: true }), memoryList([note], false, { indexManaged: true })] });
  ui.open(); await settled(); selectTab(ui, 'Память'); await settled();
  assert.ok(memoryControls(ui).includes('Фрагментов памяти пока нет.'));
  assert.ok(!memoryControls(ui).includes('Индекс memory/MEMORY.md не соответствует фрагментам.'));
  await memoryButton(ui, 'Обновить').props.onClick();
  assert.ok(memoryControls(ui).includes('В memory/MEMORY.md есть текст, не входящий в стандартный индекс. Переместите или переименуйте этот файл, затем пересоберите индекс.'));
  assert.equal(memoryButton(ui, 'Открыть — Coffee').props.disabled, false);
  assert.equal(memoryButton(ui, 'Удалить — Coffee').props.disabled, true);
  assert.equal(memoryButton(ui, '+ Добавить').props.disabled, true);
  await memoryButton(ui, 'Пересобрать индекс').props.onClick();
  memoryButton(ui, '+ Добавить').props.onClick();
  changeMemoryInput(ui, 'Тип фрагмента', 'user');
  changeMemoryInput(ui, 'Название', 'Другая запись');
  changeMemoryInput(ui, 'Краткое описание', 'Описание');
  assert.equal(memoryButton(ui, 'Сохранить фрагмент').props.disabled, true, 'Host rejects blank note text');
  changeMemoryInput(ui, 'Markdown', 'has\0NUL');
  assert.equal(memoryButton(ui, 'Сохранить фрагмент').props.disabled, true);
  footerButton(ui.view(), 'Отмена').props.onClick();
  assertActiveTab(ui.view(), 'Память');
  assert.equal(memoryInput(ui, 'Markdown').props.value, 'has\0NUL');
  ui.dispose();
});

test('requires a valid chosen type and filename prefix while preserving a custom stem', async () => {
  const ui = clientWithSkills({ preferenceResponses: [ok({ ...defaults, memoryEnabled: true })] });
  ui.open(); await settled(); selectTab(ui, 'Память'); await settled();
  memoryButton(ui, '+ Добавить').props.onClick();
  changeMemoryInput(ui, 'Название', 'Другая запись');
  changeMemoryInput(ui, 'Краткое описание', 'Описание');
  changeMemoryInput(ui, 'Markdown', 'Постоянный контекст.');
  assert.equal(memoryButton(ui, 'Сохранить фрагмент').props.disabled, true);
  changeMemoryInput(ui, 'Тип фрагмента', 'not-a-type');
  assert.equal(memoryInput(ui, 'Тип фрагмента').props.value, '');
  changeMemoryInput(ui, 'Тип фрагмента', 'user');
  assert.equal(memoryInput(ui, 'Имя файла').props.value, 'user-другая-запись.md');
  changeMemoryInput(ui, 'Имя файла', 'feedback-wrong.md');
  await submitMemoryEntry(ui);
  assert.equal(memoryButton(ui, 'Сохранить фрагмент').props.disabled, true);
  assert.deepEqual(ui.memoryCalls.map(({ method }) => method), ['GET']);
  changeMemoryInput(ui, 'Имя файла', 'user-custom.md');
  changeMemoryInput(ui, 'Тип фрагмента', 'feedback');
  changeMemoryInput(ui, 'Название', 'Новое название');
  assert.equal(memoryInput(ui, 'Имя файла').props.value, 'feedback-custom.md');
  assert.equal(memoryButton(ui, 'Сохранить фрагмент').props.disabled, false);
  ui.dispose();
});

test('rebuilds the current index from the Memory tab', async () => {
  const entry = memoryRow();
  const ui = clientWithSkills({ preferenceResponses: [ok({ ...defaults, memoryEnabled: true })], memoryResponses: [memoryList([entry], true),
    ok({ indexUpdated: true }), memoryList([entry])] });
  ui.open(); await settled(); selectTab(ui, 'Память'); await settled();
  await memoryButton(ui, 'Пересобрать индекс').props.onClick();
  assert.deepEqual(body(ui.memoryCalls[1]), { workspaceId: 'ws & ü', action: 'rebuild' });
  assert.deepEqual(ui.memoryCalls.map(({ method }) => method), ['GET', 'POST', 'GET']);
  assert.ok(memoryControls(ui).includes('Индекс пересобран.'));
  assert.equal(memoryButton(ui, '+ Добавить').props.disabled, false);
  ui.dispose();
});

test('unload aborts Memory requests and ignores responses from the previous workspace', async () => {
  let finish;
  const ui = clientWithSkills({ responses: [ok(file('one')), ok(file('other'))], memoryResponses: [
    () => new Promise((resolve) => { finish = resolve; }), memoryList()] });
  ui.open(); await settled(); selectTab(ui, 'Память');
  ui.unload();
  assert.equal(ui.memoryCalls[0].signal.aborted, true);
  ui.editor.attach(); ui.openOther(); await settled(); selectTab(ui, 'Память'); await settled();
  finish(memoryList([memoryRow()])); await settled();
  assert.equal(ui.memoryCalls[1].url, `${memoryEndpoint}?workspaceId=ws-other`);
  assert.ok(memoryControls(ui).includes('Фрагментов памяти пока нет.'));
  ui.dispose();
});

test('uses orientation-aware arrow keys and Home/End to select tabs', async () => {
  for (const { narrow, rtl, previousKey } of [
    { narrow: false, rtl: false, previousKey: 'ArrowUp' },
    { narrow: true, rtl: false, previousKey: 'ArrowLeft' },
    { narrow: true, rtl: true, previousKey: 'ArrowRight' },
  ]) {
    const ui = clientWithSkills({ narrow });
    ui.open();
    await settled();
    assert.equal(tablistIn(ui.view()).props['aria-orientation'], narrow ? 'horizontal' : 'vertical');
    function press(key) {
      let prevented = false;
      tablistIn(ui.view()).props.onKeyDown({ key,
        currentTarget: { matches: (selector) => rtl && selector === ':dir(rtl)' },
        preventDefault() { prevented = true; }, stopPropagation() {},
      });
      return prevented;
    }
    assert.equal(press(previousKey), true);
    assertActiveTab(ui.view(), 'MCP');
    assert.equal(press('Home'), true);
    assertActiveTab(ui.view(), 'Общие');
    assert.equal(press(narrow ? 'ArrowDown' : 'ArrowRight'), false);
    assertActiveTab(ui.view(), 'Общие');
    assert.equal(press('End'), true);
    assertActiveTab(ui.view(), 'MCP');
    assert.equal(press(previousKey), true);
    assertActiveTab(ui.view(), 'Инструменты');
    assert.equal(press(previousKey), true);
    assertActiveTab(ui.view(), 'Память');
    assert.equal(ui.skillCalls.length, 0);
    assert.equal(ui.memoryCalls.length, 1);
    ui.dispose();
  }
});

test('loads skills on first selection and preserves draft and skill controls across tabs', async () => {
  const ui = clientWithSkills({ skillResponses: [catalog([catalogLocal(skill())])] });
  ui.open();
  await settled();
  const draftField = (tree) => [...descendants(panelFor(tree, 'Общие').children)].find((node) => node.type === 'textarea');
  const skillSummary = (tree) => [...descendants(panelFor(tree, 'Навыки').children)].find((node) => node.props?.['aria-expanded'] !== undefined);
  draftField(ui.view()).props.onChange({ target: { value: 'Сохранить черновик' } });
  assert.equal(ui.skillCalls.length, 0);
  selectTab(ui, 'Навыки');
  await settled();
  let tree = ui.view();
  assertActiveTab(tree, 'Навыки');
  assert.equal(skillSummary(tree).props['aria-expanded'], false);
  skillSummary(tree).props.onClick();
  selectTab(ui, 'Общие');
  tree = ui.view();
  assertActiveTab(tree, 'Общие');
  assert.equal(draftField(tree).props.value, 'Сохранить черновик');
  assert.equal(skillSummary(tree).props['aria-expanded'], true, 'skill card remains mounted in the hidden panel');
  selectTab(ui, 'Навыки');
  tree = ui.view();
  assertActiveTab(tree, 'Навыки');
  assert.equal(skillSummary(tree).props['aria-expanded'], true);
  await settled();
  assert.deepEqual(ui.skillCalls.map(({ method, url }) => [method, url]), [['GET', `${skillsEndpoint}${workspaceQuery}`]]);
  assert.deepEqual(ui.calls.map(({ method }) => method), ['GET']);
  assert.equal(ui.uploads.length, 0);
  ui.dispose();
});

test('keeps blocking operations visible and releases tabs after they finish', async () => {
  let finishSave;
  const ui = clientWithSkills({ responses: [ok(file('original')), () => new Promise((resolve) => { finishSave = resolve; })],
    skillResponses: [catalog(), catalog([catalogLocal(skill())])] });
  ui.open();
  await settled();
  ui.editor.edit('draft');
  selectTab(ui, 'Навыки');
  await settled();
  const upload = ui.skills.import(archive);
  assert.equal(tabFor(ui.view(), 'Общие').props.disabled, true);
  selectTab(ui, 'Общие');
  assertActiveTab(ui.view(), 'Навыки');
  ui.uploads[0].respond(201, { skill: skill() });
  await upload;
  selectTab(ui, 'Общие');
  assertActiveTab(ui.view(), 'Общие');
  const save = ui.editor.save();
  assert.equal(tabFor(ui.view(), 'Память').props.disabled, true);
  selectTab(ui, 'Память');
  assertActiveTab(ui.view(), 'Общие');
  finishSave(ok(file('draft', 'r2')));
  await save;
  assert.deepEqual(ui.view(), []);
  ui.dispose();
});

test('Escape cancels ZIP replacement first and then protects a hidden instructions draft', async () => {
  const row = skill();
  const ui = clientWithSkills({ skillResponses: [catalog([catalogLocal(row)]), ok({ cancelled: true })],
    uploadResponses: [(xhr) => xhr.respond(409, collision(row))] });
  ui.open();
  await settled();
  ui.editor.edit('unsaved');
  selectTab(ui, 'Навыки');
  await settled();
  await ui.skills.import(archive);
  function escape() {
    const dialog = ui.view().find((node) => node.props?.role === 'dialog');
    let prevented = false;
    dialog.props.onKeyDown({ key: 'Escape', nativeEvent: {}, preventDefault() { prevented = true; }, stopPropagation() {} });
    assert.equal(prevented, true);
  }
  escape();
  assertActiveTab(ui.view(), 'Навыки');
  assert.equal(ui.skills.getSnapshot().replacement, null);
  selectTab(ui, 'Хуки');
  escape();
  assertActiveTab(ui.view(), 'Общие');
  assert.equal(ui.editor.getSnapshot().draft, 'unsaved');
  assert.deepEqual(ui.skillCalls.map(({ method }) => method), ['GET', 'DELETE']);
  ui.dispose();
});

test('reopens on General with no skills state or draft carried over', async () => {
  const ui = clientWithSkills({ responses: [ok(file('initial')), ok(file('on disk', 'r2'))],
    skillResponses: [catalog([catalogLocal(skill())]), catalog()] });
  ui.open();
  await settled();
  ui.editor.edit('unsaved draft');
  selectTab(ui, 'Навыки');
  await settled();
  const close = [...descendants(ui.view())].find((node) => node.type === 'button' && node.props['aria-label'] === 'Закрыть');
  assert.ok(close);
  close.props.onClick();
  const general = ui.view();
  assertActiveTab(general, 'Общие');
  assert.equal(ui.editor.getSnapshot().draft, 'unsaved draft');
  const generalPanel = [...descendants(panelFor(general, 'Общие').children)];
  assert.ok(generalPanel.includes('Сохраните или отмените изменения, прежде чем закрыть настройки.'));
  const cancel = footerButton(general, 'Отмена');
  cancel.props.onClick();
  assert.deepEqual(ui.view(), []);
  assert.equal(ui.skills.getSnapshot(), null);

  ui.open();
  await settled();
  const tree = ui.view();
  assertActiveTab(tree, 'Общие');
  assert.equal(ui.editor.getSnapshot().draft, 'on disk');
  assert.deepEqual(panelFor(tree, 'Навыки').children, []);
  assert.equal(ui.skillCalls.length, 1);
  selectTab(ui, 'Навыки');
  await settled();
  assert.equal(ui.skills.getSnapshot().items.length, 0);
  assert.deepEqual(ui.skillCalls.map(({ method, url }) => [method, url]), Array.from({ length: 2 }, () => ['GET', `${skillsEndpoint}${workspaceQuery}`]));
  assert.deepEqual(ui.calls.map(({ method }) => method), ['GET', 'GET']);
  ui.dispose();
});

test('separates local and inherited winners without treating local read-only as inherited', async () => {
  const local = catalogLocal(skill({ metadata: { author: 'Ada', version: '2' } }));
  const global = catalogExternal({ path: '/home/user/.agents/skills/global-skill/SKILL.md' });
  const builtin = catalogExternal({ name: 'builtin', source: 'bundled', provider: 'runtime' });
  const ui = clientWithSkills({ skillResponses: [catalog([global, local, builtin, catalogExternal({ name: 'local-read-only', origin: 'local' })], false), catalog([global, local, builtin, catalogExternal({ name: 'local-read-only', origin: 'local' })])] });
  ui.open();
  selectTab(ui, 'Навыки');
  await settled();
  const tree = [...descendants(panelFor(ui.view(), 'Навыки').children)];
  for (const text of ['Для новых сессий', '+ Добавить', 'Автор: Ada', 'Версия: 2',
    'Не удалось проверить некоторые навыки.']) assert.ok(tree.includes(text), text);
  assert.equal(tree.filter((node) => node.type === 'ul').length, 1);
  assert.ok(tree.some(node => typeof node === 'string' && node.includes('512')));
  const [localCard, localReadOnly] = tree.filter((node) => node.type === 'li');
  assert.equal(tree.filter(node => node.type === 'li').length, 2);
  assert.ok(textOf(localReadOnly).includes('local-read-only'));
  const inherited = tree.find(node => node.props?.role === 'tab' && textOf(node) === 'Унаследованные');
  assert.ok(inherited);
  inherited.props.onClick();
  const inheritedNodes = [...descendants(panelFor(ui.view(), 'Навыки').children)];
  assert.ok(!inheritedNodes.includes('+ Добавить'));
  const [globalCard, builtinCard] = inheritedNodes.filter(node => node.type === 'li');
  assert.equal(inheritedNodes.filter(node => node.type === 'li').length, 2);
  assert.ok(textOf(localCard).includes('demo-skill'));
  assert.ok(![...descendants(localCard.children)].some((node) => node.props?.className?.includes('wpi-card-readonly')));
  assert.ok(textOf(globalCard).includes('global-skill'));
  assert.ok(globalCard.props.className.includes('wpi-skill-card-readonly'));
  assert.ok(!localCard.props.className.includes('wpi-skill-card-readonly'));
  assert.ok([...descendants(globalCard.children)].some((node) => node.props?.className?.includes('wpi-card-readonly')));
  assert.ok(globalCard.props.className.includes('wpi-skill-card-readonly'));
  assert.ok(!localCard.props.className.includes('wpi-skill-card-readonly'));
  assert.ok([...descendants(globalCard.children)].some((node) => node.props?.['data-state'] === 'model'));
  const eye = [...descendants(globalCard.children)].find((node) => node.props?.['aria-label'] === 'Открыть файлы скилла — global-skill');
  assert.ok(eye);
  assert.ok(![...descendants(globalCard.children)].some((node) => node.props?.role === 'switch' || node.props?.href === '#dsw-icon-trash-outline-regular'));
  assert.ok(![...descendants(builtinCard.children)].some((node) => node.props?.href === '#dsw-icon-eye-outline-regular'));
  ui.editor.edit('не терять черновик');
  const draftEye = [...descendants(panelFor(ui.view(), 'Навыки').children)].find((node) => node.props?.['aria-label'] === eye.props['aria-label']);
  await draftEye.props.onClick();
  assert.equal(ui.editor.getSnapshot().draft, 'не терять черновик');
  await ui.skills.toggle(global.name, 'userInvocable', true);
  await ui.skills.remove(global.name, 'not-editable');
  assert.deepEqual(ui.skillCalls.map(({ method }) => method), ['GET']);
  const retry = tree.find((node) => node.type === 'button' && textOf(node) === 'Повторить');
  assert.ok(retry);
  retry.props.onClick();
  await settled();
  assert.deepEqual(ui.skillCalls.map(({ method }) => method), ['GET', 'GET']);
  assert.equal(ui.skills.getSnapshot().complete, true);
  ui.dispose();
});

test('opens the catalog winner by its absolute path through the selected workspace session', async () => {
  const ui = clientWithSkills();
  const calls = [];
  const sidebar = {
    mounted: { getSnapshot: () => 'child-session' }, openTab(kind) { calls.push(kind); },
    openResource(address) { calls.push(address); },
  };
  const workspaces = [{ workspaceId: 'ws-child', path: '/parent/child', sessionIds: ['child-session'] }];
  const options = { skill: catalogExternal({ path: '/parent/.agents/skills/demo #1.md' }), workspaceId: 'ws-child', workspaces, sidebar,
    workspaceUI: { openSession() { assert.fail('must reuse active session'); } }, activeSession: 'child-session',
    rows: { 'child-session': { cwd: '/parent/child' } }, signal: new AbortController().signal };
  await ui.navigation.openSkill(options);
  assert.deepEqual(calls, ['dsh-resource://file/session/child-session//parent/.agents/skills/demo%20%231.md']);
  await assert.rejects(ui.navigation.openSkill({ ...options, skill: catalogExternal({ path: '/parent/../invalid.md' }) }), /Workspace Files is unavailable/);
  await assert.rejects(ui.navigation.openDocument({ sidebar, workspaceUI: { openWorkspace() { assert.fail('must not create a session'); } },
    workspaceId: 'empty', workspacePath: '/empty', rows: {}, docPath: 'sources/report.pdf',
    allowCreate: false, signal: new AbortController().signal }), /Workspace navigation is unavailable/);
  assert.equal(calls.length, 1);
  ui.dispose();
});

test('uses only registry winners after import and deletion, not mutation response rows', async () => {
  const global = catalogExternal({ name: 'demo-skill', path: '/parent/.agents/skills/demo.md' });
  const local = skill({ revision: 'l1', disableModelInvocation: true, userInvocable: false });
  let finishRefresh;
  const ui = clientWithSkills({ skillResponses: [catalog([global]),
    () => new Promise((resolve) => { finishRefresh = resolve; }), ok({ deleted: true }), catalog([global])],
    uploadResponses: [(xhr) => xhr.respond(201, { skill: local })] });
  await openSkills(ui);
  const importing = ui.skills.import(archive);
  await settled();
  assert.ok(finishRefresh);
  assert.equal(ui.skills.getSnapshot().items[0], global);
  finishRefresh(catalog([catalogLocal(local)]));
  await importing;
  assert.deepEqual(ui.skills.getSnapshot().items[0], catalogLocal(local));
  await ui.skills.remove(local.id, local.revision);
  assert.deepEqual(ui.skillCalls.map(({ method }) => method), ['GET', 'GET', 'DELETE', 'GET']);
  assert.deepEqual(body(ui.skillCalls[2]), { workspaceId: 'ws & ü', id: local.id, revision: local.revision });
  assert.equal(ui.skills.getSnapshot().items[0], global);
  assert.equal(ui.skills.getSnapshot().feedback, 'deleted');
  ui.dispose();
});

test('does not treat unavailable catalog as empty or fall back to the local inventory', async () => {
  const ui = clientWithSkills({ skillResponses: [ok({ catalog: { status: 'unavailable' }, skills: [skill()] }), catalog()] });
  ui.open();
  selectTab(ui, 'Навыки');
  await settled();
  const tree = [...descendants(panelFor(ui.view(), 'Навыки').children)];
  assert.equal(ui.skills.getSnapshot().items, null);
  assert.ok(tree.includes('Каталог навыков для новых сессий недоступен.'));
  assert.ok(!tree.includes('Нет доступных навыков.'));
  tree.find((node) => node.type === 'button' && textOf(node) === 'Повторить').props.onClick();
  await settled();
  assert.ok([...descendants(panelFor(ui.view(), 'Навыки').children)].includes('Нет доступных навыков.'));
  ui.dispose();
});

function openSkills(ui) {
  ui.open();
  ui.skills.open(ui.editor.getSnapshot().workspaceId);
  return settled();
}

test('loads the captured workspace and edits each skill flag independently of the instructions draft', async () => {
  const original = skill();
  const modelOff = skill({ disableModelInvocation: true, revision: 's2' });
  const bothOff = skill({ disableModelInvocation: true, userInvocable: false, revision: 's3' });
  const ui = clientWithSkills({ skillResponses: [catalog([catalogLocal(original)]), ok({ skill: modelOff }),
    catalog([catalogLocal(modelOff)]), ok({ skill: bothOff }), catalog([catalogLocal(bothOff)])] });
  await openSkills(ui);
  assert.equal(ui.skillCalls[0].url, `${skillsEndpoint}${workspaceQuery}`);
  ui.editor.edit('unsaved draft');
  await ui.skills.toggle(original.id, 'disableModelInvocation', true);
  await ui.skills.toggle(original.id, 'userInvocable', false);
  assert.deepEqual(body(ui.skillCalls[1]), { workspaceId: 'ws & ü', id: original.id, revision: 's1', disableModelInvocation: true });
  assert.deepEqual(body(ui.skillCalls[3]), { workspaceId: 'ws & ü', id: original.id, revision: 's2', userInvocable: false });
  assert.deepEqual(ui.skills.getSnapshot().items[0], catalogLocal(bothOff));
  assert.equal(ui.editor.getSnapshot().draft, 'unsaved draft');
  assert.equal(ui.calls.length, 1);
  ui.dispose();
});

test('validates upload responses and replaces a noncanonical row only after confirmation', async () => {
  const old = skill({ id: 'file/demo-skill.md', disableModelInvocation: true, userInvocable: false });
  const added = skill({ revision: 'r-new' });
  const ui = clientWithSkills({ skillResponses: [catalog([catalogLocal(old)]), ok({ skill: added }), catalog([catalogLocal(added)])], uploadResponses: [
    (xhr) => xhr.respond(422, { error: 'invalid-skill' }),
    (xhr) => {
      xhr.upload.onprogress({ loaded: 512, total: 1024, lengthComputable: true });
      xhr.upload.onload();
    },
  ] });
  await openSkills(ui);
  ui.editor.edit('do not touch');
  await ui.skills.import(archive);
  assert.equal(ui.skills.getSnapshot().importError, 'invalid-skill');
  assert.equal(ui.skills.getSnapshot().items[0].id, old.id);
  const work = ui.skills.import(archive);
  const xhr = ui.uploads[1];
  assert.equal(xhr.url, `${skillsEndpoint}/import${workspaceQuery}`);
  assert.equal(xhr.headers['Content-Type'], 'application/zip');
  assert.equal(ui.skills.getSnapshot().importing.phase, 'validating');
  xhr.respond(409, collision(old));
  await work;
  assert.equal(ui.skills.getSnapshot().replacement.name, old.name);
  assert.equal(ui.skillCalls.length, 1);
  await ui.skills.replace();
  assert.equal(ui.skillCalls[1].url, `${skillsEndpoint}/replace`);
  assert.equal(ui.skillCalls[1].method, 'POST');
  assert.deepEqual(body(ui.skillCalls[1]), { workspaceId: 'ws & ü', replacementToken: 'replacement-ticket' });
  assert.deepEqual(Array.from(ui.skills.getSnapshot().items), [catalogLocal(added)]);
  assert.equal(ui.editor.getSnapshot().draft, 'do not touch');
  ui.dispose();
});

test('closing or cancelling the editor releases replacement receipts for the original workspace', async () => {
  const old = skill();
  const ui = clientWithSkills({ responses: [ok(file('one')), ok(file('other'))],
    skillResponses: [catalog([catalogLocal(old)]), ok({ cancelled: true }), ok({ cancelled: true }), catalog()],
    uploadResponses: [(xhr) => xhr.respond(409, collision(old)), (xhr) => xhr.respond(409, collision(old))],
  });
  await openSkills(ui);
  await ui.skills.import(archive);
  ui.skills.cancelReplacement();
  assert.equal(ui.skills.getSnapshot().replacement, null);
  await ui.skills.import(archive);
  ui.editor.cancel();
  assert.equal(ui.skills.getSnapshot(), null);
  ui.openOther();
  ui.skills.open(ui.editor.getSnapshot().workspaceId);
  await settled();
  assert.deepEqual(ui.skillCalls.slice(1, 3).map((call) => [call.method, body(call)]), [
    ['DELETE', { workspaceId: 'ws & ü', replacementToken: 'replacement-ticket' }],
    ['DELETE', { workspaceId: 'ws & ü', replacementToken: 'replacement-ticket' }],
  ]);
  assert.equal(ui.skillCalls[3].url, `${skillsEndpoint}?workspaceId=ws-other`);
  ui.dispose();
});

test('refreshes skill revisions after a conflict without reverting instructions', async () => {
  const original = skill();
  const external = skill({ userInvocable: false, revision: 'from-disk' });
  const ui = clientWithSkills({ skillResponses: [catalog([catalogLocal(original)]), failed(409, 'skill-conflict'), catalog([catalogLocal(external)])] });
  await openSkills(ui);
  ui.editor.edit('local draft');
  await ui.skills.toggle(original.id, 'disableModelInvocation', true);
  assert.deepEqual(ui.skillCalls.map(({ method }) => method), ['GET', 'PATCH', 'GET']);
  assert.equal(ui.skills.getSnapshot().rows.get(original.id).error, 'skill-conflict');
  assert.deepEqual(ui.skills.getSnapshot().items[0], catalogLocal(external));
  assert.equal(ui.editor.getSnapshot().draft, 'local draft');
  ui.dispose();
});

test('waits for the upload result before closing or saving the instructions draft', async () => {
  const ui = clientWithSkills({ skillResponses: [catalog(), catalog([catalogLocal(skill())])] });
  await openSkills(ui);
  ui.editor.edit('unsaved draft');
  const uploading = ui.skills.import(archive);
  ui.editor.cancel();
  await ui.editor.save();
  assert.equal(ui.editor.getSnapshot().draft, 'unsaved draft');
  assert.equal(ui.calls.length, 1);
  assert.equal(ui.uploads[0].aborted, undefined);
  ui.uploads[0].respond(201, { skill: skill() });
  await uploading;
  assert.equal(ui.skills.getSnapshot().feedback, 'installed');
  ui.editor.cancel();
  assert.equal(ui.editor.getSnapshot(), null);
  ui.dispose();
});

test('aborts an in-flight upload on overlay unmount and ignores its stale response', async () => {
  const ui = clientWithSkills({ responses: [ok(file('one')), ok(file('other'))], skillResponses: [catalog(), catalog()] });
  await openSkills(ui);
  const uploading = ui.skills.import(archive);
  const xhr = ui.uploads[0];
  ui.unload();
  assert.equal(xhr.aborted, true);
  ui.editor.attach();
  ui.openOther();
  ui.skills.open(ui.editor.getSnapshot().workspaceId);
  xhr.respond(201, { skill: skill() });
  await uploading;
  await settled();
  assert.equal(ui.skills.getSnapshot().items.length, 0);
  assert.equal(ui.skills.getSnapshot().feedback, null);
  ui.dispose();
});


const nativeSkillTree = (name, input) => ({ type: 'native-tree', props: { name, input }, children: [] });

test('loads skill branches only when expanded and opens a nested file in the existing session', async () => {
  const key = 'a'.repeat(64), opened = [];
  const winner = catalogExternal({ name: 'on-disk', path: '/parent/.agents/skills/on-disk/SKILL.md', tree: { key, kind: 'directory', label: 'on-disk' } });
  const ui = clientWithSkills({ sidebar: { mounted: { getSnapshot: () => 'session-a' }, openTab() {}, openResource: address => opened.push(address) },
    renderFactorySlot: nativeSkillTree, skillResponses: [catalog([winner]), ok({ entries: [{ name: 'assets', type: 'directory' }], truncated: true }),
      ok({ entries: [{ name: 'a #1.txt', type: 'file' }], truncated: false })] });
  ui.open(); selectTab(ui, 'Навыки'); await settled();
  const nodes = () => [...descendants(panelFor(ui.view(), 'Навыки').children)];
  const button = (text) => nodes().find(node => node.type === 'button' && textOf(node).trim().replace(/^[▸▾] /, '') === text);
  button('Унаследованные').props.onClick();
  assert.ok(button('on-diskGlobal workflow'), 'file-backed inherited card expands');
  button('on-diskGlobal workflow').props.onClick();
  assert.equal(ui.skillCalls.length, 1);
  const tree = () => nodes().find(node => node.type === 'native-tree').props.input;
  assert.deepEqual(Array.from(tree().expanded), []);
  await tree().onToggle(tree().entries[0], true);
  assert.equal(new URLSearchParams(ui.skillCalls[1].url.split('?')[1]).get('dir'), '');
  assert.equal(tree().directories.skill.truncated, true);
  await tree().onToggle(tree().entries.find(entry => entry.name === 'assets'), true);
  assert.equal(new URLSearchParams(ui.skillCalls[2].url.split('?')[1]).get('dir'), 'assets');
  await tree().onOpen(tree().entries.find(entry => entry.name === 'a #1.txt'));
  assert.deepEqual(opened, ['dsh-resource://file/session/session-a//parent/.agents/skills/on-disk/assets/a%20%231.txt']);
  ui.dispose();
});


test('shows hook controls together on the right, changes an active event and previews without another write', async () => {
  const a = 'turn-completed', b = 'turn-failed', opened = [];
  const script = hookScript('r1', a, 'enabled');
  const ui = clientWithSkills({ sidebar: { mounted: { getSnapshot: () => 'session-a' }, openTab() {}, openResource: address => opened.push(address) },
    hookResponses: [hookList('l1', [script], [a, b]), hookList('l2', [hookScript('r1', b, 'enabled')], [a, b])] });
  ui.open(); selectTab(ui, 'Хуки'); await settled();
  const pick = () => hookControls(ui).find(node => node.type === 'select');
  assert.equal(pick()?.props.value, a);
  await pick().props.onChange({ target: { value: b } });
  assert.equal(body(ui.hookCalls[1]).event, b);
  assert.equal(pick().props.value, b);
  const controls = hookControls(ui).find(node => node.props?.className === 'wpi-hook-controls');
  assert.ok(controls);
  const styles = [...descendants(ui.view())].find(node => node.type === 'style');
  assert.match(textOf(styles), /\.wpi-hook-row\s*\{[^}]*flex-wrap:\s*wrap/);
  assert.match(textOf(styles), /\.wpi-hook-controls\s*\{[^}]*margin-inline-start:\s*auto/);
  const actions = [...descendants(controls.children)].filter(node => ['select', 'button'].includes(node.type));
  assert.deepEqual(actions.map(node => node.type === 'select' ? 'select' : node.props['aria-label']), ['select', `Открыть скрипт — ${script.name}`, `Удалить — ${script.name}`]);
  assert.ok(hookControls(ui).some(node => node.props?.['data-state'] === 'enabled'));
  ui.editor.edit('Draft retained during hook preview');
  await actions[1].props.onClick();
  assert.equal(ui.editor.getSnapshot().draft, 'Draft retained during hook preview');
  assertActiveTab(ui.view(), 'Хуки');
  assert.deepEqual(opened, ['dsh-resource://file/session/session-a/.dsh/workspaces-plus/hooks/scripts/hello%20%26%20%D0%BC%D0%B8%D1%80.sh']);
  assert.deepEqual(ui.hookCalls.map(call => call.method), ['GET', 'PUT']);
  ui.dispose();
});


test('filters memory by counted category and previews the original source without an editor request', async () => {
  const entry = memoryRow();
  const rows = [entry, ...Array.from({ length: 122 }, (_, i) => memoryRow({ name: `project-row-${i}.md`, relativePath: `memory/project-row-${i}.md`, title: `Entry ${i}` }))];
  const opened = [];
  const ui = clientWithSkills({ preferenceResponses: [ok({ ...defaults, memoryEnabled: true })], sidebar: { mounted: { getSnapshot: () => 'session-a' }, openTab() {}, openResource: address => opened.push(address) },
    memoryResponses: [memoryList(rows)] });
  ui.open(); await settled(); selectTab(ui, 'Память'); await settled();
  const tabs = () => memoryControls(ui).filter(node => node.props?.role === 'tab');
  assert.deepEqual(tabs().map(textOf), ['Все (123)', 'Пользователь (0)', 'Обратная связь (0)', 'Проект (123)', 'Ссылка (0)']);
  tabs()[1].props.onClick();
  assert.equal(memoryControls(ui).filter(node => node.type === 'li').length, 0);
  assert.equal(textOf(tabs()[0]), 'Все (123)');
  tabs()[3].props.onClick();
  const card = memoryControls(ui).find(node => node.type === 'li');
  const copy = [...descendants(card.children)].find(node => node.props?.className === 'wpi-card-copy');
  assert.deepEqual(copy.children.map(textOf), [entry.title, entry.description, 'Проект']);
  assert.ok(!textOf(card).includes(entry.relativePath));
  await memoryButton(ui, 'Открыть — Решение').props.onClick();
  assert.deepEqual(opened, [`dsh-resource://file/session/session-a/memory/${encodeURIComponent(entry.name)}`]);
  assertActiveTab(ui.view(), 'Память');
  assert.equal(tabs()[3].props['aria-selected'], true);
  assert.deepEqual(ui.memoryCalls.map(call => call.url), [`${memoryEndpoint}${workspaceQuery}`]);
  ui.dispose();
});


test('discards loaded skill branches after a catalog refresh at the same path', async () => {
  const winner = catalogExternal({ name: 'branch', path: '/parent/.agents/skills/branch/SKILL.md',
    tree: { key: 'b'.repeat(64), kind: 'directory', label: 'skill root' } });
  const ui = clientWithSkills({ renderFactorySlot: nativeSkillTree, skillResponses: [catalog([winner]), ok({ entries: [{ name: 'removed.txt', type: 'file' }], truncated: false }),
    catalog([{ ...winner }]), ok({ entries: [{ name: 'new.txt', type: 'file' }], truncated: false })] });
  ui.open(); selectTab(ui, 'Навыки'); await settled();
  const nodes = () => [...descendants(panelFor(ui.view(), 'Навыки').children)];
  const button = text => nodes().find(node => node.type === 'button' && textOf(node).replace(/^[▸▾] /, '') === text);
  button('Унаследованные').props.onClick();
  button('branchGlobal workflow').props.onClick();
  const tree = () => nodes().find(node => node.type === 'native-tree').props.input;
  await tree().onToggle(tree().entries[0], true);
  assert.ok(tree().entries.some(entry => entry.name === 'removed.txt'));
  await ui.skills.refresh();
  assert.ok(!tree().entries.some(entry => entry.name === 'removed.txt'));
  assert.deepEqual(Array.from(tree().expanded), []);
  await tree().onToggle(tree().entries[0], true);
  assert.ok(tree().entries.some(entry => entry.name === 'new.txt'));
  ui.dispose();
});


test('hands the skill tree to the native factory after invocation switches and before delete', async () => {
  const winner = { ...catalogLocal(skill()), tree: { key: 'a'.repeat(64), label: 'demo-skill', kind: 'directory' } };
  const ui = clientWithSkills({ skillResponses: [catalog([winner]), ok({ entries: [{ name: 'SKILL.md', type: 'file' }], truncated: true })],
    renderFactorySlot(name, input) { return { type: 'native-tree', props: { name, input }, children: [] }; } });
  ui.open(); selectTab(ui, 'Навыки'); await settled();
  const nodes = () => [...descendants(panelFor(ui.view(), 'Навыки').children)];
  nodes().find(node => node.props?.className === 'wpi-card-summary').props.onClick();
  const rows = nodes();
  const tree = rows.find(node => node.type === 'native-tree');
  assert.ok(tree, 'native tree factory should render');
  assert.equal(tree.props.name, 'sidebar.files.tree');
  assert.ok(rows.findLastIndex(node => node.props?.role === 'switch') < rows.indexOf(tree));
  assert.ok(rows.findIndex(node => node.type === 'hr') > rows.indexOf(tree));
  const input = tree.props.input;
  assert.equal(input.root, '');
  assert.deepEqual(Array.from(input.expanded), []);
  assert.equal(input.entries[0].name, 'demo-skill');
  await input.onToggle(input.entries[0], true);
  assert.equal(new URLSearchParams(ui.skillCalls[1].url.split('?')[1]).get('dir'), '');
  const loaded = nodes().find(node => node.type === 'native-tree').props.input;
  assert.equal(loaded.entries[1].name, 'SKILL.md');
  assert.equal(loaded.directories[input.entries[0].path].truncated, true);
  ui.dispose();
});


test('workspace settings expose an always-open non-modal dialog and distinguish access mode', async () => {
  const ui = client();
  ui.open(); await settled();
  const dialog = ui.view().find(node => node.props?.role === 'dialog');
  assert.ok(dialog, 'non-modal dialog is rendered in the frame overlay');
  assert.notEqual(dialog.props['aria-modal'], true);
  assert.ok(generalControls(ui).includes('Режим доступа по умолчанию'));
  ui.dispose();
});


test('paused memory card updates immediately and remains in its category', async () => {
  const row = memoryRow({ enabled: true });
  const paused = { ...row, enabled: false, revision: '2'.repeat(64) };
  const ui = clientWithSkills({ preferenceResponses: [ok({ ...defaults, memoryEnabled: true })],
    memoryResponses: [memoryList([row]), ok({ entry: paused, indexUpdated: true }), memoryList([paused]),
      ok({ entry: row, indexUpdated: true }), memoryList([row])] });
  ui.open(); selectTab(ui, 'Память'); await settled();
  const control = () => memoryControls(ui).find(node => node.props?.role === 'switch' && node.props['aria-label'].includes(row.title));
  const category = () => memoryControls(ui).find(node => node.props?.role === 'tab' && textOf(node) === 'Проект (1)');
  category().props.onClick();
  assert.ok(control());
  const dot = () => memoryControls(ui).find(node => node.props?.className === 'wpi-skill-state');
  assert.equal(dot()?.props['data-state'], 'enabled');
  await control().props.onClick();
  assert.deepEqual(body(ui.memoryCalls[1]), { workspaceId: 'ws & ü', action: 'set-enabled', name: row.name, enabled: false, revision: row.revision });
  assert.equal(control().props['aria-checked'], false);
  assert.equal(dot()?.props['data-state'], 'disabled');
  assert.equal(category().props['aria-selected'], true);
  await control().props.onClick();
  assert.equal(body(ui.memoryCalls[3]).revision, paused.revision);
  assert.equal(control().props['aria-checked'], true);
  assert.equal(dot()?.props['data-state'], 'enabled');
  memorySwitch(ui).props.onClick();
  assert.equal(dot()?.props['data-state'], 'enabled');
  assert.equal(control().props.disabled, true);
  assert.equal(ui.preferenceCalls.length, 1);
  ui.dispose();
});

test('workspace memory off keeps its content visible but prevents interaction', async () => {
  const ui = clientWithSkills({ memoryResponses: [memoryList([memoryRow()])] });
  ui.open(); selectTab(ui, 'Память'); await settled();
  const blocked = () => memoryControls(ui).find(node => node.props?.inert === true);
  assert.ok(blocked());
  assert.equal(memoryInput(ui, 'Инструкция по работе с памятью').props.disabled, true);
  assert.equal(memoryButton(ui, '+ Добавить').props.disabled, true);
  assert.equal(memorySwitch(ui).props.disabled, false);
  memorySwitch(ui).props.onClick();
  assert.equal(memoryInput(ui, 'Инструкция по работе с памятью').props.disabled, false);
  assert.equal(memoryButton(ui, '+ Добавить').props.disabled, true);
  assert.ok(memoryControls(ui).some(node => node.type === 'li'));
  assert.equal(ui.preferenceCalls.length, 1);
  ui.dispose();
});

test('memory categories scroll in one row and reveal keyboard selection', async () => {
  const ui = clientWithSkills({ preferenceResponses: [ok({ ...defaults, memoryEnabled: true })], memoryResponses: [memoryList()] });
  ui.open(); selectTab(ui, 'Память'); await settled();
  const strip = () => memoryControls(ui).find(node => node.props?.role === 'tablist');
  assert.equal(strip().props['data-scrollable'], true);
  const styles = [...descendants(ui.view())].find(node => node.type === 'style');
  assert.match(textOf(styles), /\.wpi-filter-tabs\[data-scrollable\]\s*\{[^}]*flex-wrap:\s*nowrap[^}]*overflow-x:\s*auto/);
  const calls = [];
  strip().props.onKeyDown({ key: 'End', preventDefault() {}, currentTarget: { children: { 4: {
    focus: options => calls.push(options.preventScroll), scrollIntoView: options => calls.push(options.inline),
  } } } });
  assert.deepEqual(calls, [true, 'nearest']);
  assert.equal(strip().children[4].props['aria-selected'], true);
  ui.dispose();
});


test('turning memory off protects an active draft and can be cancelled', async () => {
  const initial = { ...defaults, memoryEnabled: true, memoryInstruction: 'Saved' };
  const ui = clientWithSkills({ preferenceResponses: [ok(initial), ok(initial)], memoryResponses: [memoryList(), memoryList()] });
  ui.open(); selectTab(ui, 'Память'); await settled();
  memoryButton(ui, '+ Добавить').props.onClick();
  changeMemoryInput(ui, 'Название', 'Непустой черновик');
  assert.equal(memorySwitch(ui).props.disabled, true);
  assert.ok(textOf(memoryControls(ui).find(node => node.props?.id === memorySwitch(ui).props['aria-describedby'])).includes('прежде чем выключать память'));
  memoryButton(ui, 'Отмена').props.onClick();
  memoryButton(ui, '+ Добавить').props.onClick();
  memorySwitch(ui).props.onClick();
  assert.equal(memorySwitch(ui).props['aria-checked'], false);
  assert.ok(!memoryControls(ui).some(node => node.type === 'form'));
  assert.equal(footerButton(ui.view(), 'Сохранить').props.disabled, false);
  footerButton(ui.view(), 'Отмена').props.onClick();
  assert.deepEqual(ui.preferenceCalls.map(call => call.method), ['GET']);
  ui.open(); selectTab(ui, 'Память'); await settled();
  assert.equal(memorySwitch(ui).props['aria-checked'], true);
  ui.dispose();
});


test('partial memory toggle trusts the refreshed flag and keeps the selected category', async () => {
  const row = memoryRow({ enabled: true });
  const paused = { ...row, enabled: false, revision: '2'.repeat(64) };
  const pending = Promise.withResolvers();
  const ui = clientWithSkills({ preferenceResponses: [ok({ ...defaults, memoryEnabled: true })],
    memoryResponses: [memoryList([row]), () => pending.promise, memoryList([paused], true)] });
  ui.open(); selectTab(ui, 'Память'); await settled();
  const control = () => memoryControls(ui).find(node => node.props?.role === 'switch' && node.props['aria-label'].includes(row.title));
  const category = () => memoryControls(ui).find(node => node.props?.role === 'tab' && textOf(node) === 'Проект (1)');
  category().props.onClick();
  const staleClick = control().props.onClick;
  const first = staleClick();
  assert.equal(control().props.disabled, true);
  await staleClick();
  assert.equal(ui.memoryCalls.length, 2);
  pending.resolve({ status: 409, ok: false, json: async () => ({ error: 'index-conflict', partial: true }) });
  await first;
  assert.equal(control().props['aria-checked'], false);
  assert.equal(category().props['aria-selected'], true);
  assert.ok(memoryControls(ui).some(node => node.props?.role === 'alert' && textOf(node).includes('индекс не обновился')));
  ui.dispose();
});


test('saving on Memory preserves the category even across a master switch update', async () => {
  const active = { ...defaults, memoryEnabled: true };
  const saved = { ...active, memoryEnabled: false, revision: 1 };
  const ui = clientWithSkills({ preferenceResponses: [ok(active), ok(preferenceSnapshot(saved))],
    memoryResponses: [memoryList([memoryRow({ enabled: false })])] });
  ui.open(); selectTab(ui, 'Память'); await settled();
  const project = () => memoryControls(ui).find(node => node.props?.role === 'tab' && textOf(node) === 'Проект (1)');
  project().props.onClick();
  memorySwitch(ui).props.onClick();
  await submitSettings(ui);
  assertActiveTab(ui.view(), 'Память');
  assert.equal(project().props['aria-selected'], true);
  assert.equal(project().props.disabled, true);
  assert.equal(footerButton(ui.view(), 'Сохранить').props.disabled, true);
  assert.equal(ui.preferenceCalls.length, 2);
  ui.dispose();
});


test('loads Tools lazily and keeps one workspace policy while browsing presets', async () => {
  const presets = [{ id: 'standard', label: 'Standard', isDefault: true, isCurrent: true, status: 'ready' },
    { id: 'creator', label: 'Creator', isDefault: false, isCurrent: false, status: 'ready' }];
  const rows = [{ name: 'grep', description: 'Search', mode: 'editable', parameters: { properties: { path: { type: 'string', description: 'Where to search' } }, required: ['path'] } },
    { name: 'archive', description: 'Archive', mode: 'outside-preset', parameters: {} }];
  const view = (selectedPresetId, revision, disabled) => ok({ presets, rows, selectedPresetId, policy: { revision, disabled } });
  const ui = clientWithSkills({ toolResponses: [view('standard', 0, []), ok({ policy: { revision: 1, disabled: ['grep'] } }), view('creator', 1, ['grep'])] });
  ui.open(); await settled();
  assert.equal(ui.toolCalls.length, 0);
  ui.editor.edit('draft');
  selectTab(ui, 'Инструменты'); await settled();
  const nodes = () => [...descendants(panelFor(ui.view(), 'Инструменты').children)];
  const options = nodes().filter(n => n.type === 'option').map(textOf);
  assert.match(options[0], /Текущая сессия.*По умолчанию для новых сессий/);
  const summary = name => nodes().find(n => n.type === 'button' && n.props['aria-expanded'] !== undefined && textOf(n).includes(name));
  summary('grep').props.onClick();
  assert.ok(nodes().some(n => n.type === 'dd' && textOf(n).includes('Where to search')));
  const toggle = () => nodes().find(n => n.props?.role === 'switch' && n.props['aria-label'].includes('grep'));
  toggle().props.onClick(); await settled();
  nodes().find(n => n.type === 'select').props.onChange({ target: { value: 'creator' } }); await settled();
  assert.equal(toggle().props['aria-checked'], false);
  summary('archive').props.onClick();
  assert.equal(nodes().find(n => n.props?.role === 'switch' && n.props['aria-label'].includes('archive')).props.disabled, true);
  assert.deepEqual(ui.toolCalls.map(c => c.method), ['GET', 'PUT', 'GET']);
  assert.deepEqual(body(ui.toolCalls[1]), { workspaceId: 'ws & ü', presetId: 'standard', name: 'grep', enabled: false, revision: 0 });
  assert.equal(ui.editor.getSnapshot().draft, 'draft');
  ui.dispose();
});

function toolsFixture(edition = 0, disabled = []) {
  return ok({ selectedPresetId: 'standard', presets: [{ id: 'standard', label: 'Standard', isDefault: true, isCurrent: false, status: 'ready' }],
    rows: [{ name: 'grep', description: 'Search', mode: 'editable', parameters: {} }], policy: { revision: edition, disabled } });
}
const toolNodes = ui => [...descendants(panelFor(ui.view(), 'Инструменты').children)];
const grepSwitch = ui => toolNodes(ui).find(n => n.props?.role === 'switch' && n.props['aria-label'].includes('grep'));

test('lost tool write response reconciles by GET without replaying PUT', async () => {
  const ui = clientWithSkills({ toolResponses: [toolsFixture(), () => { throw Error('lost reply'); }, toolsFixture(1, ['grep'])] });
  ui.open(); await settled();
  selectTab(ui, 'Инструменты'); await settled();
  await grepSwitch(ui).props.onClick();
  assert.deepEqual(ui.toolCalls.map(c => c.method), ['GET', 'PUT', 'GET']);
  assert.equal(grepSwitch(ui).props['aria-checked'], false);
  assert.ok(toolNodes(ui).some(n => n.props?.role === 'alert' && textOf(n).includes('Результат не подтверждён')));
  ui.dispose();
});

test('closing workspace settings cancels Tools I/O before another workspace opens', async () => {
  const { promise, resolve } = Promise.withResolvers();
  const ui = clientWithSkills({ responses: [ok(file('one')), ok(file('other'))], toolResponses: [() => promise, toolsFixture()] });
  ui.open(); await settled();
  selectTab(ui, 'Инструменты');
  ui.editor.cancel();
  assert.equal(ui.toolCalls[0].signal.aborted, true);
  ui.view();
  ui.openOther(); await settled();
  selectTab(ui, 'Инструменты'); await settled();
  resolve(toolsFixture(3, ['grep'])); await settled();
  assert.equal(grepSwitch(ui).props['aria-checked'], true);
  assert.match(ui.toolCalls[1].url, /workspaceId=ws-other/);
  ui.dispose();
});

test('a session-owned override does not display a misleading workspace switch', async () => {
  const initial = await toolsFixture(1, ['grep']).json();
  initial.rows[0].mode = 'session-owned';
  const ui = clientWithSkills({ toolResponses: [ok(initial)] });
  ui.open(); await settled();
  selectTab(ui, 'Инструменты'); await settled();
  assert.equal(grepSwitch(ui), undefined);
  assert.ok(toolNodes(ui).some(n => n.type === 'p' && textOf(n).includes('Управляется сессией')));
  ui.dispose();
});

test('a save that discovers a session override immediately shows the exception', async () => {
  const ui = clientWithSkills({ toolResponses: [toolsFixture(), ok({ policy: { revision: 1, disabled: ['grep'] }, sessionOwned: true })] });
  ui.open(); await settled();
  selectTab(ui, 'Инструменты'); await settled();
  await grepSwitch(ui).props.onClick();
  assert.equal(grepSwitch(ui), undefined);
  assert.ok(toolNodes(ui).some(n => n.type === 'p' && textOf(n).includes('Управляется сессией')));
  ui.dispose();
});
