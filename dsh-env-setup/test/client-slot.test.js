import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { build } from 'esbuild';

async function compile() {
  // Run the actual Client registrations and element handlers; this is not a DOM renderer.
  const entry = new URL('../client/entry.js', import.meta.url);
  await readFile(entry);
  const { outputFiles } = await build({
    entryPoints: [entry.pathname], write: false, bundle: true, format: 'cjs', jsx: 'automatic',
    loader: { '.css': 'text' }, external: ['react', 'react/jsx-runtime'], logLevel: 'silent',
  });
  const react = {
    useEffect() {}, useLayoutEffect() {}, useId: () => 'env-test', useRef: () => ({ current: null }),
    useState: create => [create === null && react.editor ? react.editor : typeof create === 'function' ? create() : create, () => {}],
    useSyncExternalStore: (_subscribe, get) => react.snapshot ?? get(),
  };
  const jsx = (type, props) => typeof type === 'function' ? type(props) : { type, props };
  const env = { exports: {} };
  new Function('module', 'exports', 'require', outputFiles[0].text)(env, env.exports, name => {
    if (name === 'react') return react;
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'fragment' };
    throw new Error(`Unexpected external: ${name}`);
  });
  return { ...env.exports, react };
}

function all(node, predicate) {
  if (Array.isArray(node)) return node.flatMap(child => all(child, predicate));
  if (!node?.props) return [];
  return [...(predicate(node) ? [node] : []), ...all(node.props.children, predicate)];
}

const contour = 'M1.5 8C2.9 5.25 5.25 3.5 8 3.5C10.75 3.5 13.1 5.25 14.5 8C13.1 10.75 10.75 12.5 8 12.5C5.25 12.5 2.9 10.75 1.5 8Z';

test('native settings slot, RPC wrapper, and accessible Models eye', async () => {
  const { apply, react } = await compile();
  const registrations = [];
  const listeners = new Set();
  let generation;
  const setGeneration = value => { generation = value; for (const fn of listeners) fn(); };
  let stop;
  let dictionaries;
  let language = 'en';
  let rpcResult = { ok: true, value: { ok: true, value: { revision: 'r', rows: [] } } };
  const calls = [];
  apply({
    effect: fn => { const cleanup = fn(); if (cleanup) stop = cleanup; },
    on() {},
    locale: { register: (_ns, values) => { dictionaries = values; }, bind: () => key => dictionaries[language][key], getLocale: () => ({ active: language }) },
    slots: { inject: (name, fn) => { assert.equal(name, 'settings.section'); fn(); }, register: (...args) => registrations.push(args) },
    connection: { generation: { getSnapshot: () => generation, subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); } }, rpc: { call: async (...args) => { calls.push(args); return rpcResult; } } },
  });
  assert.equal(registrations.length, 1);
  const [slot, Section] = registrations[0];
  assert.deepEqual([slot.name, slot.id, slot.order], ['settings.section', 'dsh-env-setup', 11]);
  assert.equal(slot.label(), 'Environment');
  language = 'ru';
  assert.equal(slot.label(), 'Окружение');
  language = 'en';
  const props = slot.inject();
  assert.equal(props.locale, 'en');
  const signal = new AbortController().signal;
  assert.deepEqual(await props.call('list', {}, signal), rpcResult.value);
  assert.deepEqual(calls[0], ['/api', 'dsh-env-setup/list', {}, signal]);
  rpcResult = { ok: true, value: { ok: false, error: { code: 'conflict' } } };
  assert.deepEqual(await props.call('save', { revision: 'r', changes: [] }, signal), rpcResult.value);
  rpcResult = { ok: false, error: { message: 'not for display' } };
  await assert.rejects(props.call('save', { revision: 'r', changes: [] }, signal), { message: 'Transport error' });
  const resets = [];
  const unsubscribe = props.onReset(() => resets.push('reset'));
  const first = { id: 1 };
  setGeneration(first);
  setGeneration(first);
  assert.deepEqual(resets, []);
  setGeneration(undefined);
  assert.deepEqual(resets, ['reset']);
  setGeneration({ id: 2 });
  assert.deepEqual(resets, ['reset']);
  setGeneration({ id: 3 });
  assert.deepEqual(resets, ['reset', 'reset']);
  unsubscribe();
  stop();
  assert.equal(listeners.size, 0);
  for (const visible of [false, true]) {
    react.snapshot = { status: 'ready', rows: [{ id: 1, key: 'TOKEN', editable: true, updatedAt: null, visible, canReveal: true, value: visible ? 'a\nb' : '' }] };
    const tree = Section(props);
    const [eye] = all(tree, node => node.type === 'button' && node.props['aria-pressed'] !== undefined);
    assert.equal(eye.props['aria-label'], visible ? 'Hide value' : 'Show value');
    assert.equal(eye.props['aria-pressed'], visible);
    const [svg] = all(eye, node => node.type === 'svg');
    assert.deepEqual([svg.props.width, svg.props.height, svg.props.strokeWidth], ['16', '16', 1.3]);
    assert.equal(all(svg, node => node.type === 'path')[0].props.d, contour + (visible ? 'M2.5 2.5L13.5 13.5' : 'M10 8C10 9.1 9.1 10 8 10C6.9 10 6 9.1 6 8C6 6.9 6.9 6 8 6C9.1 6 10 6.9 10 8Z'));
    const [field] = all(tree, node => node.type === (visible ? 'textarea' : 'input'));
    assert.equal(field.props['aria-label'], 'Value: TOKEN');
  }
});

test('hidden multi-line paste stages LF instead of letting the input strip it', async () => {
  const { EnvironmentSection, react } = await compile();
  let saved;
  const { createEditor } = await import('../client/editor-state.js');
  const call = async (op, payload) => {
    if (op === 'save') saved = payload;
    return { ok: true, value: { revision: 'r', rows: [] } };
  };
  const editor = createEditor({ call });
  await editor.load();
  const id = editor.add();
  editor.setKey(id, 'PASTED');
  react.snapshot = editor.getSnapshot();
  react.editor = editor;
  const tree = EnvironmentSection({ call, t: key => key, locale: 'en' });
  const [field] = all(tree, node => node.type === 'input' && node.props.type === 'password');
  let intercepted = false;
  field.props.onPaste({ clipboardData: { getData: () => 'a\nb' }, currentTarget: { value: '', selectionStart: 0, selectionEnd: 0 }, preventDefault() { intercepted = true; } });
  assert.equal(intercepted, true);
  await editor.save();
  assert.deepEqual(saved.changes, [{ key: 'PASTED', value: 'a\nb' }]);
});

for (const attempt of ['second paste', 'direct input']) {
  test(`hidden multiline draft survives ${attempt} and can be edited after reveal`, async () => {
    const { EnvironmentSection, react } = await compile();
    const { createEditor } = await import('../client/editor-state.js');
    let saved;
    const call = async (op, payload) => {
      if (op === 'save') saved = payload;
      return { ok: true, value: { revision: 'r', rows: [
        { key: 'A', editable: true, updatedAt: null },
        { key: 'LOCKED', editable: false, updatedAt: null },
      ] } };
    };
    const editor = createEditor({ call });
    react.editor = editor;
    await editor.load();
    const { copy } = await import('../client/copy.js');
    const render = () => EnvironmentSection({ call, t: key => copy.en[key], locale: 'en' });
    const input = key => all(render(), node => node.type === 'input' && node.props['aria-label'] === `Value: ${key}`)[0];
    const eye = () => all(render(), node => node.type === 'button' && node.props['aria-label'] === 'Show value')[0];
    const paste = (field, text) => field.props.onPaste?.({
      clipboardData: { getData: () => text }, currentTarget: { value: '', selectionStart: 0, selectionEnd: 0 }, preventDefault() {},
    });
    assert.equal(input('LOCKED').props.readOnly, true);
    assert.equal(input('A').props.readOnly, false);
    input('A').props.onChange({ currentTarget: { value: 'replacement' } });
    assert.equal(input('A').props.value, 'replacement');
    paste(input('A'), 'a\nb');
    const renderHidden = render();
    const masked = input('A');
    if (attempt === 'second paste') paste(masked, 'c\nd');
    else masked.props.onChange?.({ currentTarget: { value: 'typed' } });
    const show = eye();
    assert.equal(show.props.disabled, false);
    await show.props.onClick();
    const textarea = () => all(render(), node => node.type === 'textarea')[0];
    assert.equal(textarea().props.value, 'a\nb');
    assert.equal(masked.props.readOnly, true);
    const describedBy = masked.props['aria-describedby'];
    assert.match(all(renderHidden, node => node.props.id === describedBy)[0]?.props.children ?? '', /multiline draft.*show value.*edit/i);
    assert.equal(textarea().props.readOnly, false);
    textarea().props.onChange({ currentTarget: { value: 'a\nedited' } });
    await editor.save();
    assert.deepEqual(saved.changes, [{ key: 'A', value: 'a\nedited' }]);
  });
}

test('read failure is not rendered as an empty editable list', async () => {
  const { EnvironmentSection, react } = await compile();
  const render = snapshot => {
    react.snapshot = snapshot;
    return EnvironmentSection({ call() {}, t: key => key, locale: 'en' });
  };
  assert.equal(all(render({ status: 'read-error', rows: [], error: 'unreadable' }), node => node.props.role === 'alert').length, 1);
  assert.equal(all(render({ status: 'ready', rows: [] }), node => node.props.role === 'alert').length, 0);
});

test('deleting selected revealed text keeps the textarea and eye available for replacement', async () => {
  const { EnvironmentSection, react } = await compile();
  const { createEditor } = await import('../client/editor-state.js');
  const editor = createEditor({ call: async op => ({ ok: true, value: op === 'list'
    ? { revision: 'r', rows: [{ key: 'A', updatedAt: null, editable: true }] } : { value: 'synthetic' } }) });
  react.editor = editor;
  await editor.load();
  const [{ id }] = editor.getSnapshot().rows;
  await editor.toggleReveal(id);
  const render = () => EnvironmentSection({ call() {}, t: key => key, locale: 'en' });
  const textarea = () => all(render(), node => node.type === 'textarea')[0];
  const change = value => textarea().props.onChange({ currentTarget: { value } });
  const originalId = textarea().props.id;
  change('');
  assert.equal(textarea()?.props.id, originalId);
  assert.equal(textarea().props.value, '');
  assert.equal(all(render(), node => node.type === 'button' && node.props['aria-pressed'] === true).length, 1);
  change('replacement');
  assert.equal(textarea().props.value, 'replacement');
});


test('saved row shows a trash button which becomes Undo before save', async () => {
  const { EnvironmentSection, react } = await compile();
  const { createEditor } = await import('../client/editor-state.js');
  const call = async () => ({ok:true,value:{revision:'r',rows:[{key:'TOKEN',editable:true,updatedAt:null},{key:'LEGACY',editable:false,updatedAt:null}]}});
  const editor = createEditor({call});
  react.editor = editor;
  await editor.load();
  const render = () => EnvironmentSection({call, t:key=>key, locale:'en'});
  const button = (tree, label) => all(tree, node => node.type === 'button' && node.props['aria-label'] === label)[0];
  const trash = button(render(), 'deleteVariable: TOKEN');
  assert.ok(trash);
  assert.equal(all(trash, node => node.type === 'svg').length, 1);
  assert.equal(button(render(), 'deleteVariable: LEGACY'), undefined);
  trash.props.onClick();
  const pending = render();
  assert.equal(all(pending, node => node.type === 'input' && node.props['aria-label'] === 'value: TOKEN').length, 0);
  const undo = button(pending, 'undoDelete: TOKEN');
  assert.ok(undo);
  undo.props.onClick();
  assert.ok(button(render(), 'deleteVariable: TOKEN'));
  assert.equal(editor.getSnapshot().canSave, false);
});


test('saved keys show a launch dot with an accessible tooltip separately from the age dot', async () => {
  const { EnvironmentSection, react } = await compile();
  const { createEditor } = await import('../client/editor-state.js');
  const statuses = ['loaded','overridden-process','overridden-project','restart-required',undefined];
  const call = async () => ({ok:true,value:{revision:'r',rows:statuses.map((launchStatus,i) => ({key:`KEY_${i}`,editable:true,updatedAt:null,launchStatus}))}});
  const editor = createEditor({call});
  react.editor = editor;
  await editor.load();
  editor.add();
  const tree = EnvironmentSection({call, t:key=>key, locale:'en'});
  const dots = all(tree, node => node.props.className === 'env-dot env-launch-dot');
  assert.deepEqual(dots.map(dot => [dot.props['data-tone'],dot.props['aria-label'],dot.props.tabIndex]), [
    ['green','launchLoaded',0], ['yellow','launchProcess',0],
    ['yellow','launchProject',0], ['red','launchRestart',0],
  ]);
  const keyCells = all(tree, node => node.props.className === 'env-key-cell');
  for (const [i, dot] of dots.entries()) {
    assert.deepEqual(keyCells[i].props.children.map(child => child.props.className), [dot.props.className, 'env-name']);
    assert.equal(keyCells[i].props.children[1].props.children, `KEY_${i}`);
  }
  assert.equal(all(tree, node => node.props.className === 'env-dot').length, 5);
});
