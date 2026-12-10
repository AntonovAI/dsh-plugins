import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEditor, updateAge } from '../client/editor-state.js';

const ok = value => ({ ok: true, value });
const fail = code => ({ ok: false, error: { code } });
const snapshot = { revision: 'r1', rows: ['A', 'B'].map(key => ({ key, updatedAt: null, editable: true })) };
function fixture(handlers = {}) {
  const calls = [];
  const editor = createEditor({ call(op, payload, signal) {
    calls.push({ op, payload, signal });
    return handlers[op]?.(payload) ?? Promise.resolve(ok(op === 'list' ? snapshot : { value: 'a\nb' }));
  } });
  return { editor, calls, rows: () => editor.getSnapshot().rows };
}

test('staged editor sends just the intended keys', async () => {
  const pending = Promise.withResolvers();
  const { editor, calls, rows } = fixture({ save: () => pending.promise });
  await editor.load();
  const [a, b] = rows();
  assert.equal(a.value, '');
  assert.equal(b.value, '');
  await editor.save();
  await editor.toggleReveal(b.id);
  await editor.toggleReveal(b.id);
  assert.equal(calls.filter(call => call.op === 'save').length, 0);
  editor.setValue(a.id, 'x');
  const empty = editor.add();
  editor.setKey(empty, 'EMPTY');
  const blank = editor.add();
  editor.setValue(blank, 'needs a key');
  await editor.save();
  editor.setKey(blank, 'A');
  await editor.save();
  editor.setKey(blank, '');
  editor.setValue(blank, '');
  assert.equal(calls.filter(call => call.op === 'save').length, 0);
  const saving = editor.save();
  await editor.save();
  assert.deepEqual(calls.filter(call => call.op === 'save').map(call => call.payload), [
    { revision: 'r1', changes: [{ key: 'A', value: 'x' }, { key: 'EMPTY', value: '' }] },
  ]);
  pending.resolve(ok({ ...snapshot, changed: true }));
  await saving;
  assert.equal(editor.getSnapshot().restart, true);
  assert.equal(rows()[0].value, '');
});

for (const action of ['input', 'hide', 'dispose', 'reset']) {
  test(`stale reveal cannot restore a secret after ${action}`, async () => {
    const pending = Promise.withResolvers();
    const { editor, calls, rows } = fixture({ reveal: () => pending.promise });
    await editor.load();
    const id = rows()[0].id;
    const revealing = editor.toggleReveal(id);
    if (action === 'input') editor.setValue(id, 'replacement');
    if (action === 'hide') await editor.toggleReveal(id);
    if (action === 'dispose') editor.dispose();
    if (action === 'reset') editor.reset();
    assert.equal(calls.at(-1).signal.aborted, true);
    pending.resolve(ok({ value: 'stale synthetic secret' }));
    await revealing;
    assert.equal(rows()[0]?.value, action === 'input' ? 'replacement' : action === 'hide' ? '' : undefined);
    assert.equal(rows()[0]?.visible ?? false, false);
    const next = fixture();
    await next.editor.load();
    assert.deepEqual(next.calls.map(call => call.op), ['list']);
    assert.equal(next.rows()[0].value, '');
  });
}

test('multi-line drafts survive hiding and are submitted verbatim', async () => {
  const { editor, rows, calls } = fixture({ save: async () => ok({ ...snapshot, changed: true }) });
  await editor.load();
  const id = rows()[0].id;
  await editor.toggleReveal(id);
  assert.equal(rows()[0].value, 'a\nb');
  editor.setValue(id, 'new\nline');
  await editor.toggleReveal(id);
  assert.equal(rows()[0].value, '');
  await editor.toggleReveal(id);
  assert.equal(rows()[0].value, 'new\nline');
  await editor.toggleReveal(id);
  await editor.save();
  assert.deepEqual(calls.at(-1).payload.changes, [{ key: 'A', value: 'new\nline' }]);
});

for (const failure of ['conflict', 'transport']) {
  test(`${failure} preserves unconfirmed drafts until explicit reload`, async () => {
    const { editor, rows, calls } = fixture({ save: async () => {
      if (failure === 'transport') throw new Error('do not show details');
      return fail('conflict');
    } });
    await editor.load();
    editor.setValue(rows()[0].id, 'draft');
    await editor.save();
    assert.equal(rows()[0].value, 'draft');
    assert.equal(rows()[0].updatedAt, null);
    assert.equal(editor.getSnapshot().restart, false);
    assert.equal(editor.getSnapshot().error, failure === 'transport' ? 'save-unconfirmed' : 'conflict');
    assert.deepEqual(calls.map(call => call.op), ['list', 'save']);
    await editor.load();
    assert.equal(rows()[0].value, '');
  });
}

test('connection reset during save never confirms or replays it', async () => {
  const pending = Promise.withResolvers();
  const { editor, rows, calls } = fixture({ save: () => pending.promise });
  await editor.load();
  editor.setValue(rows()[0].id, 'draft');
  const saving = editor.save();
  editor.reset();
  assert.equal(calls.at(-1).signal.aborted, true);
  pending.resolve(ok({ ...snapshot, changed: true }));
  await saving;
  assert.equal(editor.getSnapshot().error, 'save-unconfirmed');
  assert.equal(editor.getSnapshot().restart, false);
  assert.deepEqual(rows(), []);
  assert.deepEqual(calls.map(call => call.op), ['list', 'save']);
});

test('date boundaries count full days and clamp future dates', () => {
  const now = Date.UTC(2026, 11, 8);
  for (const [days, tone] of [[-1, 'green'], [0, 'green'], [60, 'green'], [61, 'yellow'], [90, 'yellow'], [91, 'red']]) {
    assert.deepEqual(updateAge(new Date(now - days * 86_400_000 - 1000).toISOString(), now), { days: Math.max(0, days), tone });
  }
  assert.deepEqual(updateAge(null, now), { days: null, tone: 'red' });
});

test('preflight blocks NUL and lone surrogates but allows valid Unicode', async () => {
  const { editor, rows, calls } = fixture({ save: async () => ok({ ...snapshot, changed: true }) });
  await editor.load();
  const id = rows()[0].id;
  for (const invalid of ['a\0b', 'a\ud800b', '\udc00']) {
    editor.setValue(id, invalid);
    assert.equal(rows()[0].error, 'invalid-value');
    assert.equal(editor.getSnapshot().canSave, false);
    await editor.save();
  }
  assert.deepEqual(calls.map(call => call.op), ['list']);
  editor.setValue(id, '🙂');
  await editor.save();
  assert.deepEqual(calls.at(-1).payload.changes, [{ key: 'A', value: '🙂' }]);
});


test('marks removal without a write, restores the draft on undo, and saves once', async () => {
  const { editor, calls, rows } = fixture({save: () => Promise.resolve(ok({revision:'r2', rows:snapshot.rows.slice(1), changed:true}))});
  await editor.load();
  const [a] = rows();
  editor.setValue(a.id, 'draft');
  editor.toggleRemove(a.id);
  assert.equal(rows()[0].pendingRemoval, true);
  assert.equal(rows()[0].value, '');
  assert.equal(calls.length, 1);
  editor.toggleRemove(a.id);
  assert.equal(rows()[0].value, 'draft');
  editor.toggleRemove(a.id);
  await editor.save();
  assert.deepEqual(calls.at(-1).payload, {revision:'r1', changes:[{key:'A',remove:true}]});
  assert.deepEqual(rows().map(row => row.key), ['B']);
  assert.equal(editor.getSnapshot().restart, true);
});

test('marking removal aborts stale reveal and disposal never saves', async () => {
  const pending = Promise.withResolvers();
  const { editor, calls, rows } = fixture({reveal: () => pending.promise});
  await editor.load();
  const [a] = rows();
  const revealing = editor.toggleReveal(a.id);
  editor.toggleRemove(a.id);
  assert.equal(calls.at(-1).signal.aborted, true);
  pending.resolve(ok({ value: 'synthetic secret' }));
  await revealing;
  assert.equal(rows()[0].value, '');
  editor.dispose();
  assert.equal(calls.some(call => call.op === 'save'), false);
});
