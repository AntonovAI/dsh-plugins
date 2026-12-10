import assert from 'node:assert/strict';
import test from 'node:test';
import { applyWorkspaceSessionDefault } from '../components/workspace-instructions/session-defaults.js';

const setting = 'read-only';
function fixture({ mode = 'workspace-write', requested = setting, source = 'startup', header = {}, extra = [], explicit,
  signal, registered = true } = {}) {
  const preset = 'profile-default';
  const events = explicit ?? [
    { type: 'permission/preset', data: { preset } },
    { type: 'sandbox/mode', data: { mode } },
    { type: 'approval/policy', data: { policy: 'ask' } },
  ];
  const appended = [];
  const session = {
    header: { cwd: '/root/project', isSeeded: false, ...header },
    ownEvents: () => [...events, ...extra],
    append: (type, data) => appended.push({ type, data }),
  };
  applyWorkspaceSessionDefault({ agent: { session }, source, signal }, {
    registry: { list: () => (registered ? [{ id: 'one', path: '/root/project' }] : []) },
    preferences: { read(id) { assert.equal(id, 'one'); return { permissionPreset: requested }; } },
    permissionPresets: { catalog: () => ({ defaultPreset: preset }), resolve(name) {
      assert.equal(name, preset); return { sandbox: mode, approval: 'ask' };
    } },
  });
  return appended;
}

const update = (mode) => [{ type: 'sandbox/mode', data: { mode } }];

test('narrows only the sandbox of a fresh workspace session and leaves approval unchanged', () => {
  assert.deepEqual(fixture(), update(setting));
  assert.deepEqual(fixture({ mode: 'danger-full-access', requested: 'workspace-write' }), update('workspace-write'));
});

test('does not broaden the native baseline or change inherited, equal or unknown settings', () => {
  for (const overrides of [
    { requested: null }, { requested: 'danger-full-access' }, { requested: 'custom' },
    { requested: 'workspace-write' }, { mode: 'read-only', requested: 'workspace-write' },
    { mode: 'unknown' }, { mode: 'danger-full-access', requested: 'danger-full-access' },
  ]) assert.deepEqual(fixture(overrides), []);
});

test('skips resumed, seeded, child, started, cancelled and non-workspace sessions', () => {
  for (const overrides of [
    { source: 'resume' }, { source: 'clear' }, { source: 'compact' }, { header: { isSeeded: true } },
    { header: { parentSession: 'parent' } }, { header: { origin: 'subagent' } }, { header: { cwd: '/root/project/child' } },
    { registered: false }, { extra: [{ type: 'turn/start' }] }, { signal: AbortSignal.abort() },
  ]) assert.deepEqual(fixture(overrides), []);
});

test('does not replace explicit sandbox selections or non-stock initialization', () => {
  assert.deepEqual(fixture({ extra: [{ type: 'sandbox/mode', data: { mode: 'danger-full-access' } }] }), []);
  assert.deepEqual(fixture({ explicit: [{ type: 'sandbox/mode', data: { mode: 'workspace-write' } }] }), []);
});
