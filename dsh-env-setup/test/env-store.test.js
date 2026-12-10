import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseEnv } from 'node:util';
import { createEnvStore } from '../host/env-store.js';

const lock = '.env.dsh-env-setup.lock';
const date = '2026-01-02T03:04:05.000Z';
const denied = () => { throw Object.assign(new Error('synthetic private detail'), { code: 'EACCES' }); };
const save = (store, revision, value) => store.save({ revision, changes: [{ key: 'TOKEN', value }] });

async function directory(t) {
  const dir = await fs.mkdtemp(join(tmpdir(), 'dsh-env-store-'));
  // Only remove the absolute directory allocated by this test.
  assert.equal(dir.startsWith(join(tmpdir(), 'dsh-env-store-')), true);
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}

test('missing file is never created by list/reveal/no-op', async t => {
  const home = await directory(t);
  const target = join(home, '.env');
  let renames = 0;
  let now = date;
  const store = createEnvStore({ home, clock: () => new Date(now), fs: { ...fs, async rename(...args) {
    renames++;
    await fs.rename(...args);
  } } });
  const { revision, rows } = await store.list();
  assert.deepEqual(rows, []);
  await assert.rejects(store.reveal({ key: 'TOKEN', revision }), { code: 'not-found' });
  assert.deepEqual(await store.save({ revision, changes: [] }), { revision, rows: [], changed: false });
  await assert.rejects(fs.stat(target), { code: 'ENOENT' });
  const changes = [{ key: 'TOKEN', value: 'space # text' }, { key: 'EMPTY', value: '' }];
  const saved = await store.save({ revision, changes });
  assert.equal(saved.changed, true);
  assert.notEqual(saved.revision, revision);
  assert.equal(renames, 1);
  if (process.platform !== 'win32') assert.equal((await fs.stat(target)).mode & 0o777, 0o600);
  const bytes = await fs.readFile(target);
  assert.deepEqual({ ...parseEnv(bytes.toString()) }, { TOKEN: 'space # text', EMPTY: '' });
  assert.deepEqual(await store.list(), { revision: saved.revision, rows: [
    { key: 'TOKEN', updatedAt: date, editable: true }, { key: 'EMPTY', updatedAt: date, editable: true },
  ] });
  await assert.rejects(store.reveal({ key: 'TOKEN', revision }), { code: 'conflict' });
  assert.deepEqual(await store.reveal({ key: 'TOKEN', revision: saved.revision }), { value: 'space # text' });
  now = '2026-02-02T03:04:05.000Z';
  assert.deepEqual(await store.save({ revision: saved.revision, changes }), { ...saved, changed: false });
  assert.deepEqual(await fs.readFile(target), bytes);
  assert.equal(renames, 1);
  assert.deepEqual(await fs.readdir(home), ['.env']);
});

test('cross-process race commits exactly once', { timeout: 10000 }, async t => {
  const dir = await directory(t);
  const home = join(dir, 'home');
  const alias = join(dir, 'alias');
  await fs.mkdir(home);
  await fs.symlink(home, alias, 'dir');
  await fs.writeFile(join(home, '.env'), 'TOKEN=before\n');
  const workers = ['first', 'second'].map((value, i) => {
    const child = fork(new URL('./fixtures/save-worker.mjs', import.meta.url), [i ? alias : home, value], { execArgv: [] });
    const exited = once(child, 'exit');
    t.after(async () => { if (child.exitCode === null && child.signalCode === null) child.kill(); await exited; });
    return { child, value, exited };
  });
  function message({ child, exited }) {
    return Promise.race([once(child, 'message').then(([data]) => data), exited.then(([code]) => {
      throw new Error(`worker exited before IPC message: ${code}`);
    })]);
  }
  assert.deepEqual(await Promise.all(workers.map(message)), ['ready', 'ready']);
  const replies = workers.map(message);
  for (const { child } of workers) child.send('save');
  const results = await Promise.all(replies);
  assert.equal(results.filter(r => r.changed === true).length, 1);
  assert.equal(results.filter(r => r.code === 'conflict').length, 1);
  const winner = workers[results.findIndex(r => r.changed === true)].value;
  assert.deepEqual({ ...parseEnv(await fs.readFile(join(home, '.env'), 'utf8')) }, { TOKEN: winner });
  assert.deepEqual(await Promise.all(workers.map(({ exited }) => exited)), [[0, null], [0, null]]);
  assert.deepEqual(await fs.readdir(home), ['.env']);
});

test('external writer before final check is not overwritten', async t => {
  const home = await directory(t);
  const target = join(home, '.env');
  for (const external of ['TOKEN=external\n', 'TOKEN=before\n']) {
    await fs.writeFile(target, 'TOKEN=before\n');
    const store = createEnvStore({ home, fs: { ...fs, async open(path, flags, mode) {
      const handle = await fs.open(path, flags, mode);
      if (flags !== 'wx') return handle;
      return { stat: handle.stat.bind(handle), writeFile: handle.writeFile.bind(handle), sync: handle.sync.bind(handle), async close() {
        await handle.close();
        await fs.writeFile(join(home, 'replacement'), external);
        await fs.rename(join(home, 'replacement'), target);
      } };
    } } });
    await assert.rejects(save(store, (await store.list()).revision, 'after'), { code: 'conflict' });
    assert.equal(await fs.readFile(target, 'utf8'), external);
    assert.deepEqual(await fs.readdir(home), ['.env']);
  }
});

test('unsafe target and failure leave no partial writes', async t => {
  const home = await directory(t);
  const target = join(home, '.env');
  const store = createEnvStore({ home });
  const { revision } = await store.list();
  await fs.mkdir(target);
  await assert.rejects(store.list(), { code: 'unsafe-file' });
  await assert.rejects(save(store, revision, 'after'), { code: 'unsafe-file' });
  await fs.rmdir(target);
  const sentinel = join(home, 'sentinel');
  await fs.writeFile(sentinel, 'TOKEN=untouched\n');
  for (const link of [sentinel, join(home, 'absent')]) {
    await fs.symlink(link, target);
    await assert.rejects(store.list(), { code: 'unsafe-file' });
    await assert.rejects(save(store, revision, 'after'), { code: 'unsafe-file' });
    await fs.unlink(target);
  }
  assert.equal(await fs.readFile(sentinel, 'utf8'), 'TOKEN=untouched\n');
  const bytes = 'TOKEN=before\n';
  await fs.writeFile(target, bytes);
  const unreadable = createEnvStore({ home, fs: { ...fs, open: denied } });
  await assert.rejects(unreadable.list(), { code: 'unreadable', message: 'unreadable' });
  for (const override of [
    { rename: denied },
    { async open(path, ...args) {
      const handle = await fs.open(path, ...args);
      if (args[0] !== 'wx') return handle;
      return { ...handle, stat: handle.stat.bind(handle), writeFile: denied, close: handle.close.bind(handle) };
    } },
  ]) {
    const broken = createEnvStore({ home, fs: { ...fs, ...override } });
    await assert.rejects(save(broken, (await broken.list()).revision, 'after'), { code: 'write-failed', message: 'write-failed' });
    assert.equal(await fs.readFile(target, 'utf8'), bytes);
    assert.deepEqual((await fs.readdir(home)).sort(), ['.env', 'sentinel']);
  }
});

test('busy does not remove a lock held by another writer', { timeout: 5000 }, async t => {
  const home = await directory(t);
  const store = createEnvStore({ home });
  const { revision } = await store.list();
  await fs.mkdir(join(home, lock));
  await assert.rejects(save(store, revision, 'after'), { code: 'busy' });
  assert.deepEqual(await fs.readdir(home), [lock]);
});

test('store pins the canonical home and revisions are scoped to a store', async t => {
  const dir = await directory(t);
  const home = join(dir, 'home');
  const other = join(dir, 'other');
  const alias = join(dir, 'alias');
  await fs.mkdir(home);
  await fs.mkdir(other);
  await fs.symlink(home, alias, 'dir');
  const store = createEnvStore({ home: alias });
  const { revision } = await store.list();
  await fs.unlink(alias);
  await fs.symlink(other, alias, 'dir');
  await save(store, revision, 'after');
  assert.equal(parseEnv(await fs.readFile(join(home, '.env'), 'utf8')).TOKEN, 'after');
  assert.deepEqual(await fs.readdir(other), []);
  const restarted = createEnvStore({ home });
  await assert.rejects(restarted.reveal({ key: 'TOKEN', revision: (await store.list()).revision }), { code: 'conflict' });
});

test('cleanup leaves a replacement lock and temporary file alone', async t => {
  const home = await directory(t);
  const lockPath = join(home, lock);
  let replacement;
  const store = createEnvStore({ home, fs: { ...fs, async rename(temp) {
    // Keep the original inodes live so their identities cannot be reused.
    await fs.rename(lockPath, join(home, 'original-lock'));
    await fs.mkdir(lockPath);
    await fs.rename(temp, join(home, 'original-temp'));
    await fs.writeFile(temp, 'foreign temp');
    replacement = temp;
    denied();
  } } });
  await assert.rejects(save(store, (await store.list()).revision, 'after'), { code: 'write-failed' });
  assert.equal((await fs.stat(lockPath)).isDirectory(), true);
  assert.equal(await fs.readFile(replacement, 'utf8'), 'foreign temp');
});

test('missing file and an empty file have different revisions', async t => {
  const home = await directory(t);
  const store = createEnvStore({ home });
  const missing = await store.list();
  await fs.writeFile(join(home, '.env'), '');
  assert.notEqual((await store.list()).revision, missing.revision);
  await assert.rejects(save(store, missing.revision, 'after'), { code: 'conflict' });
});

for (const artifact of ['lock', 'temp']) {
  test(`transient ${artifact} identity failure does not strand an artifact`, async t => {
    const home = await directory(t);
    let injected = false;
    const store = createEnvStore({ home, fs: { ...fs,
      async lstat(path, ...args) {
        if (artifact === 'lock' && path.endsWith(`/${lock}`) && !injected) {
          injected = true;
          denied();
        }
        return fs.lstat(path, ...args);
      },
      async open(path, ...args) {
        const handle = await fs.open(path, ...args);
        if (artifact !== 'temp' || args[0] !== 'wx') return handle;
        return { async stat(...statArgs) {
          if (!injected) { injected = true; denied(); }
          return handle.stat(...statArgs);
        }, writeFile: handle.writeFile.bind(handle), sync: handle.sync.bind(handle), close: handle.close.bind(handle) };
      },
    } });
    const { revision } = await store.list();
    await assert.rejects(save(store, revision, 'after'), { code: 'write-failed' });
    assert.equal(injected, true);
    assert.deepEqual(await fs.readdir(home), []);
    assert.equal((await save(store, revision, 'after')).changed, true);
  });
}

test('temporary file substituted during final target reread is not committed or removed', async t => {
  const home = await directory(t);
  const target = join(home, '.env');
  await fs.writeFile(target, 'TOKEN=before\n');
  let temp, injected = false;
  const store = createEnvStore({ home, fs: { ...fs, async open(path, ...args) {
    if (args[0] === 'wx') temp = path;
    else if (temp && !injected) {
      injected = true;
      await fs.rename(temp, join(home, 'original-temp'));
      await fs.writeFile(temp, 'TOKEN=foreign\n');
    }
    return fs.open(path, ...args);
  } } });
  await assert.rejects(save(store, (await store.list()).revision, 'after'), { code: 'write-failed' });
  assert.equal(await fs.readFile(target, 'utf8'), 'TOKEN=before\n');
  assert.equal(await fs.readFile(temp, 'utf8'), 'TOKEN=foreign\n');
});


test('list and save compare saved values with the launch snapshot without exposing its contents', async t => {
  const home = await directory(t);
  const local = join(home, '.env');
  await fs.writeFile(local, 'MATCH=synthetic-home\nEMPTY=\nPROCESS=synthetic-file\nPROJECT=synthetic-file\nDIFFERENT=synthetic-new\nMISSING=synthetic-new\nHOME_CWD=synthetic-home\n');
  const data = new Map([
    ['MATCH', {value:'synthetic-home', source:'user-env', path:local}],
    ['EMPTY', {value:'', source:'user-env', path:local}],
    ['PROCESS', {value:'', source:'process'}],
    ['PROJECT', {value:'synthetic-file', source:'project-env', path:join(home,'elsewhere','.env')}],
    ['DIFFERENT', {value:'synthetic-old', source:'user-env', path:local}],
    ['HOME_CWD', {value:'synthetic-home', source:'project-env', path:local}],
  ]);
  const store = createEnvStore({home, launchEnvironment:{get: key => data.get(key)}});
  const list = await store.list();
  assert.deepEqual(Object.fromEntries(list.rows.map(row => [row.key,row.launchStatus])), {
    MATCH:'loaded', EMPTY:'loaded', PROCESS:'overridden-process', PROJECT:'overridden-project',
    DIFFERENT:'restart-required', MISSING:'restart-required', HOME_CWD:'loaded',
  });
  assert.doesNotMatch(JSON.stringify(list), /synthetic-(home|file|old|new)|elsewhere/);
  const save = await store.save({revision:list.revision,changes:[{key:'MATCH',value:'synthetic-changed'}]});
  assert.equal(save.rows[0].launchStatus, 'restart-required');
  assert.deepEqual(await store.list(), {revision:save.revision,rows:save.rows});
  const unchanged = await store.save({revision:save.revision,changes:[{key:'MATCH',value:'synthetic-changed'}]});
  assert.deepEqual(unchanged, {...save,changed:false});
});
