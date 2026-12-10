import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';

const id = 'dsh-env-setup';
const archive = fileURLToPath(new URL('../dist/dsh-env-setup-0.1.3.tgz', import.meta.url));
const json = async file => JSON.parse(await readFile(file, 'utf8'));

async function extract(t) {
  assert.ok(existsSync(archive), 'build and pack the archive first');
  const home = await mkdtemp(join(await realpath(tmpdir()), 'env-setup-archive-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  execFileSync('tar', ['-xzf', archive, '-C', home]);
  return { home, bundle: join(home, 'package') };
}

function loadClient(source) {
  const registrations = [];
  runInNewContext(source, { window: { __ModuleLoader__: { load: module => registrations.push(module) } } });
  assert.equal(registrations.length, 1);
  assert.equal(registrations[0].id, id);
  return registrations[0];
}

test('archive is a single installable DSH bundle', async t => {
  const { bundle } = await extract(t);
  assert.deepEqual(execFileSync('tar', ['-tzf', archive], {encoding: 'utf8'}).trim().split('\n').sort(), [
    'README.md', 'client.js', 'cordis.patch.yml', 'host/connection.js', 'host/env-document.js',
    'host/env-store.js', 'index.js', 'locale/en.json', 'locale/ru.json', 'package.json', 'shared/contract.js',
  ].map(file => `package/${file}`).sort());
  const manifest = join(bundle, 'package.json');
  const pkg = await json(manifest);
  assert.equal(pkg.name, id);
  assert.equal(pkg.version, '0.1.3');
  assert.deepEqual(pkg.engines, { dsh: '0.2.2-rc.5' });
  for (const key of ['scripts', 'dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies', 'bundleDependencies']) {
    assert.equal(pkg[key], undefined, key);
  }
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml');
  assert.equal(pkg.dsh.client.platform, 'web');
  assert.deepEqual(pkg.dsh.client.inject, [
    '@deepseek-ai/dsh-client-connection', '@deepseek-ai/dsh-client-locale', '@deepseek-ai/dsh-client-ui-settings',
  ]);
  assert.equal(pkg.dsh.client.external, undefined);
  assert.match(await readFile(join(bundle, pkg.dsh.bundle.patch), 'utf8'), /^- insert:\n    - id: dsh-env-setup\n      name: dsh-env-setup\n(?:      config: \{\}\n)?$/);
  const resolve = createRequire(manifest).resolve;
  const host = await import(pathToFileURL(resolve(id)));
  assert.equal(typeof host.apply, 'function');
  assert.deepEqual(host.inject, ['connection', 'profileContext']);
  const clientSource = await readFile(resolve(`${id}/client`), 'utf8');
  const imports = [];
  const client = loadClient(clientSource).factory(name => {
    imports.push(name);
    assert.ok(['react', 'react/jsx-runtime'].includes(name), name);
    return {};
  });
  assert.deepEqual(imports.sort(), ['react', 'react/jsx-runtime']);
  assert.match(clientSource, /\.dsh-env-editor\s*\{/);
  assert.equal(typeof client.apply, 'function');
  assert.deepEqual(Array.from(client.inject), ['connection', 'locale', 'slots']);
  for (const lang of ['en', 'ru']) {
    const { meta } = await json(resolve(`${id}/locale/${lang}.json`));
    assert.ok(meta.title && meta.description);
  }
});

const installDir = process.versions.electron && process.env.DSH_INSTALL_DIR;
test('stock rc.5 composes extracted bundle and enforces owner RPC across its lifetime', { skip: !installDir }, async t => {
  const { home, bundle } = await extract(t);
  const profile = join(home, 'profiles', 'synthetic');
  const pkgDir = join(profile, 'node_modules', id);
  await mkdir(join(profile, 'node_modules'), { recursive: true });
  await rename(bundle, pkgDir);
  await writeFile(join(profile, 'package.json'), JSON.stringify({
    name: 'synthetic-fixture', private: true, dependencies: { [id]: `file:${archive}` }, dsh: { profile: { bundles: [id] } },
  }));
  const env = join(home, '.env');
  await writeFile(env, '# synthetic\nTEST_VALUE=fixture-before\n', { mode: 0o600 });
  const installAnchor = join(installDir, 'package.json');
  const require = createRequire(installAnchor);
  assert.equal(require(installAnchor).version, '0.2.2-rc.5');
  const boot = require('@deepseek-ai/dsh-app-boot');
  const loaded = boot.loadProfileDirectory('dsh', profile, installAnchor);
  assert.deepEqual(loaded.skippedBundles, []);
  assert.equal(loaded.layers[0].packageDir, pkgDir);
  const { patches } = loaded.layers[0];
  const rows = boot.composeEntries([patches]);
  assert.deepEqual(rows.map(row => [row.id, row.name]), [[id, id]]);
  await writeFile(loaded.patchPath, `- id: ${id}\n  disabled: true\n`);
  assert.deepEqual(boot.composeEntries([patches, boot.loadOptionalPatches('dsh', loaded.patchPath)])
    .filter(row => row.disabled).map(row => row.id), [id]);
  const base = pathToFileURL(loaded.patchPath).href;
  const resolved = boot.resolvePluginResource(id, base);
  assert.equal(await realpath(resolved), join(pkgDir, 'index.js'));
  for (const [specifier, file] of [['client', 'client.js'], ['locale/ru.json', 'locale/ru.json'], ['locale/en.json', 'locale/en.json']]) {
    assert.equal(await realpath(boot.resolvePluginResource(`${id}/${specifier}`, base)), join(pkgDir, file));
  }
  const { Context } = require('@deepseek-ai/cordis');
  const { Loader } = require('@deepseek-ai/cordis-plugin-loader');
  const connection = require('@deepseek-ai/dsh-client-connection');
  const host = new Context();
  const fibers = [];
  // No listener or DSH process: use only an in-memory carrier for stock Connection's registered handler.
  const routes = new Map();
  const add = async (plugin, config) => {
    const fiber = host.plugin(plugin, config);
    fibers.push(fiber);
    await fiber;
  };
  t.after(async () => { for (const fiber of fibers.reverse()) await fiber.dispose(); });
  await add(Loader, { baseUrl: base });
  await add(ctx => {
    ctx.provide('webServer', { host: '127.0.0.1', protocol: 'http:', register(route) {
      assert.ok(!routes.has(route.path));
      routes.set(route.path, route);
      return () => routes.delete(route.path);
    } });
    ctx.provide('credentials', { async modifyRecord(_key, modify) { return modify(undefined); } });
    ctx.provide('profileContext', { dir: profile, home });
    const { createLaunchEnvironmentSnapshot } = require('@deepseek-ai/dsh-launch-environment');
    ctx.provide('launchEnvironment', createLaunchEnvironmentSnapshot([
      { source: 'user-env', path: env, values: { TEST_VALUE: 'fixture-before' } },
    ]));
  });
  await add(connection);
  const module = await host.loader.import(pathToFileURL(resolved).href);
  assert.equal(module.apply, (await import(pathToFileURL(resolved))).apply);
  let cookie;
  const login = new URL(host.connection.authenticatedUrl('http://127.0.0.1/'));
  assert.equal(host.connection.authorizeIndex({ method: 'GET', url: login.href, headers: { host: login.host } }, {
    writeHead(status, headers) { assert.equal(status, 303); cookie = headers['set-cookie'].split(';')[0]; }, end() {},
  }), false);
  assert.ok(cookie);
  assert.ok(routes.has('/api'));
  const shared = host.connection.createSharedFetchHandler('/api');
  const carrier = async (url, { method = 'POST', body = '', headers = {} } = {}) => {
    assert.ok(typeof url === 'string' && url.startsWith('api/'), url);
    const req = Object.assign(Readable.from(body ? [Buffer.from(body)] : []), {
      method, url: `/${url}`, headers: { host: '127.0.0.1', cookie, ...headers },
    });
    const chunks = [];
    const res = Object.assign(new EventEmitter(), {
      writeHead(status, headers) { this.status = status; this.headers = headers; },
      write(chunk) { chunks.push(Buffer.from(chunk)); return true; },
      end(body) { if (body) chunks.push(Buffer.from(body)); this.writableEnded = true; },
    });
    await routes.get('/api').handler(req, res);
    return new Response(chunks.length ? Buffer.concat(chunks) : null, { status: res.status, headers: res.headers });
  };
  const client = new Context();
  const { installConnection } = require('@deepseek-ai/dsh-client-connection/client');
  const clientFiber = client.plugin(ctx => installConnection(ctx, { transport: { fetch: carrier } }));
  t.after(() => clientFiber.dispose());
  await clientFiber;
  const pathFor = action => `api/${id}/${action}`;
  const call = (action, payload) => client.connection.rpc.call('/api', `${id}/${action}`, payload);
  const unwrap = result => { assert.equal(result.ok, true); return result.value; };
  const mounted = host.plugin(module);
  fibers.push(mounted);
  await mounted;
  const guest = host.connection.createPeer({ principal: { kind: 'guest' } });
  try {
    for (const action of ['list', 'reveal', 'save']) {
      const url = new URL(`http://127.0.0.1/${pathFor(action)}`);
      const body = JSON.stringify({ type: 'client-request', method: `${id}/${action}`, rpcId: 'fixture', payload: {} });
      const headers = { 'content-type': 'application/json' };
      assert.equal(shared.requestBodyMode({ method: 'POST', url }), 'streaming');
      assert.equal((await carrier(pathFor(action), { headers: { ...headers, cookie: '' }, body })).status, 401);
      assert.equal((await shared.fetch(new Request(url, { method: 'POST', headers: { ...headers, cookie }, body }), guest)).status, 403);
    }
  } finally { await guest.dispose(); }
  const snapshot = unwrap(unwrap(await call('list', {})));
  assert.deepEqual(snapshot.rows, [{ key: 'TEST_VALUE', updatedAt: null, editable: true, launchStatus: 'loaded' }]);
  assert.doesNotMatch(JSON.stringify(snapshot), /fixture-before/);
  const reveal = revision => call('reveal', { key: 'TEST_VALUE', revision });
  assert.deepEqual(unwrap(unwrap(await reveal(snapshot.revision))), { value: 'fixture-before' });
  const saved = unwrap(unwrap(await call('save', {
    revision: snapshot.revision, changes: [{ key: 'TEST_VALUE', value: 'fixture-after' }],
  })));
  assert.equal(saved.changed, true);
  assert.equal(saved.rows[0].launchStatus, 'restart-required');
  assert.doesNotMatch(JSON.stringify(saved), /fixture-(before|after)/);
  assert.deepEqual(unwrap(unwrap(await reveal(saved.revision))), { value: 'fixture-after' });
  const edited = await readFile(env, 'utf8');
  assert.match(edited, /^# synthetic\n/);
  assert.match(edited, /fixture-after/);
  const removed = unwrap(unwrap(await call('save', {
    revision: saved.revision, changes: [{ key: 'TEST_VALUE', remove: true }],
  })));
  assert.deepEqual(removed.rows, []);
  assert.equal(removed.changed, true);
  assert.deepEqual(unwrap(await reveal(removed.revision)), { ok: false, error: { code: 'not-found' } });
  const after = await readFile(env, 'utf8');
  assert.equal(after, '# synthetic\n');
  await mounted.dispose();
  for (const action of ['list', 'reveal', 'save']) {
    const url = new URL(`http://127.0.0.1/${pathFor(action)}`);
    assert.equal(shared.requestBodyMode({ method: 'POST', url }), 'buffered');
    await assert.rejects(call(action, {}), /HTTP 404/);
  }
  assert.equal(await readFile(env, 'utf8'), after);
});
