// Run only in a disposable, offline Linux container with the local candidate installed.
import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import { access, mkdir, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

assert.equal(process.platform, 'linux');
assert.equal(process.arch, 'x64');
assert.notEqual(process.getuid(), 0);
const [cli, dir] = process.argv.slice(2);
assert.ok(cli && /^\/tmp\/builder-web\.[A-Za-z0-9]+$/.test(dir ?? ''), 'Use the DSH CLI path and a fresh /tmp/builder-web.* directory');
assert.equal(realpathSync(dir), dir);
assert.equal(process.env.DSH_HOME, join(dir, 'dsh'));
const fromCli = createRequire(realpathSync(cli));
assert.equal(fromCli('@deepseek-ai/dsh/package.json').version, '0.2.2-rc.5');
const { runProfile } = await import(pathToFileURL(fromCli.resolve('@deepseek-ai/dsh/profile-boot')));
const { loadLayeredEnv } = await import(pathToFileURL(fromCli.resolve('@deepseek-ai/dsh-app-boot')));
const requireInstalled = createRequire(join(process.env.DSH_HOME, 'profiles/web/package.json'));
assert.equal(requireInstalled('dsh-tools-builder/package.json').version, '0.1.13');
await access(requireInstalled.resolve('dsh-tools-builder/client'));
const workspacePath = join(dir, 'workspace');
await mkdir(workspacePath);

// A fresh loopback port and in-memory credential; never print the launch URL.
const previousWrite = process.stdout.write;
process.stdout.write = function (chunk, ...args) {
  const text = chunk.toString();
  return previousWrite.call(this, text.replace(/([?&]token=)[^\s&]+/g, '$1[redacted]'), ...args);
};
let runtime;
try {
  runtime = await runProfile({ environment: loadLayeredEnv('dsh'), profile: 'web', patchFiles: [],
    args: ['--no-open','--host','127.0.0.1','--port','0'] });
  const { ctx } = runtime;
  const entry = [...ctx.loader.entries()].find(item => item.options.id === 'tools-builder');
  assert.equal(entry?.options.name, 'dsh-tools-builder');
  assert.equal(entry.fiber?.state, 2);
  assert.ok(ctx.profileContext.startedBundles.includes('dsh-tools-builder'));
  const origin = ctx.webServer.getOrigin();
  const api = `${origin}/api/tool-workshop/v1`;
  const request = (body, cookie) => fetch(api, { method: 'POST', headers: {
    'content-type': 'application/json', origin, ...(cookie ? { cookie } : {}),
  }, body: JSON.stringify(body), signal: AbortSignal.timeout(5000) });
  assert.equal((await request({ action: 'status' })).status, 401);
  const login = await fetch(ctx.connection.authenticatedUrl(`${origin}/`), {
    redirect: 'manual', signal: AbortSignal.timeout(5000),
  });
  assert.equal(login.status, 303);
  const cookie = login.headers.getSetCookie()[0].split(';', 1)[0];
  const ok = async body => {
    const reply = await request(body, cookie);
    assert.equal(reply.status, 200);
    const payload = await reply.json();
    assert.equal(payload.ok, true, JSON.stringify(payload));
    return payload.value;
  };
  const before = await ok({ action: 'status' });
  assert.equal(before.sourceId, null);
  assert.equal(before.storageAvailable, true);
  const workspace = await ctx.workspaceRegistry.create(workspacePath, 'Synthetic Builder Workspace');
  const after = await ok({ action: 'connect', workspaceId: workspace.id, previousWorkspaceId: null });
  assert.equal(after.sourceId, workspace.id);
  for (const leaf of ['nodes', 'pipelines']) assert.ok((await stat(join(workspacePath, 'builder', leaf))).isDirectory());
  await entry.fiber.dispose();
  assert.equal((await request({ action: 'status' }, cookie)).status, 404);
  console.log('Builder 0.1.13: package activation, authenticated editor, source connection, anonymous rejection and teardown passed. This test does not execute Bash.');
} finally {
  try { await runtime?.shutdown.shutdown(0); }
  finally { process.stdout.write = previousWrite; }
}
