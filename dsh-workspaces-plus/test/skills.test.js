import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { link, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { Readable } from 'node:stream';
import test from 'node:test';
import { crc32 } from 'node:zlib';
import { apply } from '../components/workspace-instructions/index.js';
import { readSkillZip } from '../components/workspace-instructions/skills-zip.js';
import { MAX_ARCHIVE_BYTES, MAX_ENTRIES, MAX_SKILL_BYTES, parseSkill, skillWithFlag } from '../components/workspace-instructions/skills-format.js';

const API = '/workspaces-plus/api/skills';
const skillName = 'fixture-skill';
const skillText = (fields = '', tail = 'Instructions.\n') => `---\nname: ${skillName}\ndescription: Fixture skill\n${fields}---\n${tail}`;
const definition = (text = skillText()) => ['SKILL.md', text];

// A deterministic ZIP fixture writer: no external executable or test dependency.
function zip(entries) {
  const local = [], central = [];
  let offset = 0;
  for (const [path, content = '', mode = path.endsWith('/') ? 0o040755 : 0o100644] of entries) {
    const name = Buffer.from(path), bytes = Buffer.from(content), crc = crc32(bytes);
    const a = Buffer.alloc(30), b = Buffer.alloc(46);
    a.writeUInt32LE(0x04034b50); a.writeUInt16LE(20, 4); a.writeUInt16LE(0x800, 6);
    a.writeUInt32LE(crc, 14); a.writeUInt32LE(bytes.length, 18); a.writeUInt32LE(bytes.length, 22); a.writeUInt16LE(name.length, 26);
    b.writeUInt32LE(0x02014b50); b.writeUInt16LE(0x314, 4); b.writeUInt16LE(20, 6); b.writeUInt16LE(0x800, 8);
    b.writeUInt32LE(crc, 16); b.writeUInt32LE(bytes.length, 20); b.writeUInt32LE(bytes.length, 24);
    b.writeUInt16LE(name.length, 28); b.writeUInt32LE((mode << 16) >>> 0, 38); b.writeUInt32LE(offset, 42);
    local.push(a, name, bytes); central.push(b, name);
    offset += a.length + name.length + bytes.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(central.reduce((n, item) => n + item.length, 0), 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, ...central, end]);
}

async function fixture(t) {
  const parent = await realpath(tmpdir());
  const prefix = join(parent, 'dsh-skills-test-');
  const root = await mkdtemp(prefix);
  const paths = { a: join(root, 'a'), b: join(root, 'b') };
  await Promise.all(Object.values(paths).map((path) => mkdir(path)));
  const skills = (id = 'a') => join(paths[id], '.agents', 'skills');
  const routes = new Map(), cleanups = [];
  let allowed = true, resolved = 0, snapshotOverride;
  const scope = {};
  const services = {
    agentPresets: { async acquireScope() { return { key: scope, async [Symbol.asyncDispose]() {} }; } },
    skills: { async snapshot({ cwd, scope: key }) {
      assert.equal(key, scope);
      assert.ok(Object.values(paths).includes(cwd));
      if (snapshotOverride) return snapshotOverride();
      const directory = join(cwd, '.agents', 'skills');
      const stats = await lstat(directory).catch((error) => { if (error.code !== 'ENOENT') throw error; });
      const entries = stats?.isDirectory() ? await readdir(directory, { withFileTypes: true }) : [];
      const winners = new Map();
      for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
        if (!entry.isDirectory() && !(entry.isFile() && entry.name.endsWith('.md'))) continue;
        const path = entry.isDirectory() ? join(directory, entry.name, 'SKILL.md') : join(directory, entry.name);
        try {
          const { meta } = parseSkill(await readFile(path));
          if (!winners.has(meta.name)) winners.set(meta.name, {
            name: meta.name, description: meta.description, path, source: 'project-agents', provider: 'filesystem',
            resourceBase: { kind: 'directory', path: dirname(path) },
            invocation: { modelInvocable: !meta.disableModelInvocation, userInvocable: meta.userInvocable },
          });
        } catch (error) { if (!['ENOENT', 'invalid-skill'].includes(error.code ?? error.skillCode)) throw error; }
      }
      return { complete: true, skills: [...winners.values()] };
    } },
  };
  apply({
    get: (name) => services[name],
    workspaceRegistry: {
      get(id) { resolved++; return Object.hasOwn(paths, id) ? { id, path: paths[id], title: id } : undefined; },
      list: () => Object.entries(paths).map(([id, path]) => ({ id, path, title: id })),
    },
    inject() { /* No skill registry in this HTTP-only fixture. */ },
    connection: { admit: () => allowed ? { peer: { principal: { kind: 'owner' } } } : { rejection: 403 } },
    logger: { warn: assert.fail },
    webServer: { register(route) { routes.set(route.path, route.handler); return () => routes.delete(route.path); } },
    effect(setup) { cleanups.push(setup()); },
  });
  t.after(async () => {
    await Promise.all(cleanups.map((cleanup) => cleanup()));
    assert.ok(root.startsWith(prefix) && dirname(root) === parent && resolve(root) === root);
    await rm(root, { recursive: true, force: true });
  });
  async function send(method, url, body) {
    const data = body === undefined ? undefined : Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
    const req = Object.assign(Readable.from(data ? [data] : []), { method, url, headers: !data ? {} : {
      'content-type': Buffer.isBuffer(body) ? 'application/zip' : 'application/json', 'content-length': String(data.length),
    } });
    const res = new EventEmitter();
    let answer;
    res.writeHead = (status) => { res.status = status; };
    res.end = (json) => { res.writableEnded = true; answer = { status: res.status, data: JSON.parse(json) }; };
    const route = routes.get(new URL(url, 'http://localhost').pathname);
    if (!route) return { status: 404, data: null };
    await route(req, res);
    assert.ok(answer);
    return answer;
  }
  return {
    root, paths, skills, send, overrideSnapshot: (snapshot) => { snapshotOverride = snapshot; }, deny: () => { allowed = false; }, reads: () => resolved,
    list: (id = 'a') => send('GET', `${API}?workspaceId=${id}`),
    import: (bytes, id = 'a') => send('POST', `${API}/import?workspaceId=${id}`, bytes),
    answer: (token, method = 'POST', id = 'a') => send(method, `${API}/replace`, { workspaceId: id, replacementToken: token }),
    toggle: (skill, flags, id = 'a') => send('PATCH', API, { workspaceId: id, id: skill.id, revision: skill.revision, ...flags }),
    delete: (skill, id = 'a') => send('DELETE', API, { workspaceId: id, id: skill.id, revision: skill.revision }),
  };
}

const status = (answer, code, error) => {
  assert.equal(answer.status, code, JSON.stringify(answer));
  if (error) assert.equal(answer.data.error, error);
  return answer.data;
};

const listedSkills = (answer) => {
  const { catalog } = status(answer, 200);
  assert.equal(catalog.status, 'ready');
  return catalog.skills;
};
const listedEditable = (answer) => listedSkills(answer).filter((skill) => skill.editable).map((skill) => ({
  id: skill.id, revision: skill.revision, name: skill.name, description: skill.description,
  disableModelInvocation: !skill.invocation.modelInvocable, userInvocable: skill.invocation.userInvocable,
  ...(skill.metadata ? { metadata: skill.metadata } : {}),
}));

test('installs a wrapped ZIP, skips Mac metadata, and scopes cards to the chosen workspace', async (t) => {
  const f = await fixture(t);
  assert.deepEqual(listedSkills(await f.list()), []);
  await assert.rejects(lstat(join(f.paths.a, '.agents')), { code: 'ENOENT' });
  const archive = zip([
    ['__MACOSX/._wrapped', 'metadata'], ['wrapped/'],
    ['wrapped/SKILL.md', skillText('disable-model-invocation: true\n')],
    ['wrapped/references/a.txt', 'reference'], ['wrapped/.DS_Store', 'metadata'],
    ['wrapped/script.sh', '#!/bin/sh\n', 0o104755],
  ]);
  const { skill } = status(await f.import(archive), 201);
  assert.equal(skill.name, skillName);
  assert.equal(skill.disableModelInvocation, true);
  assert.equal(skill.userInvocable, true);
  assert.deepEqual(listedEditable(await f.list()), [skill]);
  assert.deepEqual(listedSkills(await f.list('b')), []);
  assert.deepEqual(await readdir(join(f.skills(), skillName)), ['SKILL.md', 'references', 'script.sh']);
  assert.equal(await readFile(join(f.skills(), skillName, 'references', 'a.txt'), 'utf8'), 'reference');
  assert.equal((await lstat(join(f.skills(), skillName, 'script.sh'))).mode & 0o7777, 0o755);
});

test('toggles flags independently and rejects stale or malformed patches', async (t) => {
  const f = await fixture(t);
  const initial = skillText('metadata: {author: alice}\n', '\nBody\n').replaceAll('\n', '\r\n');
  const original = status(await f.import(zip([definition(initial)])), 201).skill;
  const one = status(await f.toggle(original, { disableModelInvocation: true }), 200).skill;
  assert.equal(one.userInvocable, true);
  status(await f.toggle(original, { userInvocable: false }), 409, 'skill-conflict');
  status(await f.toggle(one, { disableModelInvocation: true, userInvocable: false }), 400, 'invalid-request');
  const two = status(await f.toggle(one, { userInvocable: false }), 200).skill;
  assert.equal(two.disableModelInvocation, true);
  assert.equal(two.userInvocable, false);
  assert.equal(await readFile(join(f.skills(), skillName, 'SKILL.md'), 'utf8'),
    initial.replace('\r\n---\r\n', '\r\ndisable-model-invocation: true\r\nuser-invocable: false\r\n---\r\n'));
});

test('requires confirmation, binds it to the old tree and workspace, and replaces resources instead of merging', async (t) => {
  const f = await fixture(t);
  const old = zip([definition(skillText('disable-model-invocation: true\nuser-invocable: false\n')), ['old.txt', 'stale']]);
  const newer = zip([definition(), ['new.txt', 'new']]);
  const prior = status(await f.import(old), 201).skill;
  const first = status(await f.import(newer), 409, 'skill-exists').replacementToken;
  status(await f.answer(first, 'POST', 'b'), 409, 'replacement-expired');
  status(await f.answer(first, 'DELETE'), 200);
  status(await f.answer(first), 409, 'replacement-expired');
  assert.deepEqual(listedEditable(await f.list()), [prior]);
  const stale = status(await f.import(newer), 409, 'skill-exists').replacementToken;
  await writeFile(join(f.skills(), skillName, 'old.txt'), 'changed externally');
  status(await f.answer(stale), 409, 'skill-conflict');
  assert.equal(await readFile(join(f.skills(), skillName, 'old.txt'), 'utf8'), 'changed externally');
  const valid = status(await f.import(newer), 409, 'skill-exists').replacementToken;
  const { skill } = status(await f.answer(valid), 200);
  assert.equal(skill.disableModelInvocation, false);
  assert.equal(skill.userInvocable, true);
  status(await f.answer(valid), 409, 'replacement-expired');
  assert.deepEqual(await readdir(join(f.skills(), skillName)), ['SKILL.md', 'new.txt']);
  assert.deepEqual(await readdir(f.skills()), [skillName]);
});

test('rolls back the previous directory when final promotion fails', async (t) => {
  const f = await fixture(t);
  const old = zip([definition(), ['keep.txt', 'original resource']]);
  const prior = status(await f.import(old), 201).skill;
  const replacement = zip([definition(skillText('', 'New instructions.\n')), ['new.txt', 'new resource']]);
  const workerUrl = new URL('../components/workspace-instructions/skills-worker.js', import.meta.url).href;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { lstatSync, readFileSync, renameSync } from 'node:fs';
    import { runSkillOperation } from ${JSON.stringify(workerUrl)};
    const root = process.cwd();
    const st = lstatSync(root, { bigint: true });
    const zip = readFileSync(0);
    const target = { root, rootId: st.dev + ':' + st.ino, workspaceId: 'a' };
    const staged = await runSkillOperation({ ...target, operation: 'import' }, zip);
    process.chdir(root);
    const old = staged.collision;
    const outcome = await runSkillOperation({ ...target, operation: 'replace',
      target: { id: old.row.id, revision: old.row.revision, treeVersion: old.treeVersion },
    }, zip, { rename(from, to) {
      if (from.endsWith('/payload')) throw Object.assign(new Error('simulated publish failure'), { code: 'EIO' });
      renameSync(from, to);
    } });
    process.stdout.write(JSON.stringify(outcome));
  `], { cwd: f.paths.a, input: replacement, timeout: 5000, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { error: 'unavailable' });
  const [after] = listedEditable(await f.list());
  assert.equal(after.id, prior.id);
  assert.equal(await readFile(join(f.skills(), skillName, 'SKILL.md'), 'utf8'), skillText());
  assert.equal(await readFile(join(f.skills(), skillName, 'keep.txt'), 'utf8'), 'original resource');
  assert.deepEqual(await readdir(f.skills()), [skillName]);
});

for (const [mode, title] of [
  ['cleanup', 'keeps a confirmed replacement when staging cleanup fails'],
  ['occupied', 'preserves the backup when rollback cannot confirm an empty target'],
  ['unverified', 'preserves the backup when the installed definition cannot be verified'],
]) {
  test(title, async (t) => {
    const f = await fixture(t);
    status(await f.import(zip([definition(), ['keep.txt', 'original resource']])), 201);
    const replacement = zip([definition(skillText('', 'New instructions.\n')), ['new.txt', 'new resource']]);
    const workerUrl = new URL('../components/workspace-instructions/skills-worker.js', import.meta.url).href;
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
      import { lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
      import { runSkillOperation } from ${JSON.stringify(workerUrl)};
      const root = process.cwd();
      const st = lstatSync(root, { bigint: true });
      const zip = readFileSync(0);
      const target = { root, rootId: st.dev + ':' + st.ino, workspaceId: 'a' };
      const { collision } = await runSkillOperation({ ...target, operation: 'import' }, zip);
      process.chdir(root);
      let cleanupCalls = 0;
      const outcome = await runSkillOperation({ ...target, operation: 'replace',
        target: { id: collision.row.id, revision: collision.row.revision, treeVersion: collision.treeVersion },
      }, zip, {
        removeStage() { cleanupCalls++; throw Object.assign(new Error('simulated cleanup failure'), { code: 'EACCES' }); },
        rename(from, to) {
          if (from.endsWith('/payload') && ${JSON.stringify(mode)} === 'occupied') {
            mkdirSync(to);
            throw Object.assign(new Error('simulated publish failure'), { code: 'EIO' });
          }
          renameSync(from, to);
          if (from.endsWith('/payload') && ${JSON.stringify(mode)} === 'unverified') writeFileSync(to + '/SKILL.md', 'invalid metadata');
        },
      });
      process.stdout.write(JSON.stringify({ outcome, cleanupCalls }));
    `], { cwd: f.paths.a, input: replacement, timeout: 5000, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const { outcome, cleanupCalls } = JSON.parse(result.stdout);
    if (mode === 'cleanup') {
      assert.equal(outcome.skill.name, skillName);
      assert.equal(outcome.cleanupPending, true);
      assert.equal(cleanupCalls, 1);
      assert.match(await readFile(join(f.skills(), skillName, 'SKILL.md'), 'utf8'), /New instructions/);
    } else {
      assert.deepEqual(outcome, { error: 'unavailable' });
      assert.equal(cleanupCalls, 0);
    }
    const wrappers = (await readdir(f.skills())).filter((leaf) => leaf.startsWith('.wpi-skills-'));
    assert.equal(wrappers.length, 1);
    assert.equal(await readFile(join(f.skills(), wrappers[0], 'backup', 'keep.txt'), 'utf8'), 'original resource');
  });
}

test('replaces by metadata name and refuses ambiguous or occupied names', async (t) => {
  const f = await fixture(t);
  await mkdir(f.skills(), { recursive: true });
  const flat = join(f.skills(), 'custom.md');
  await writeFile(flat, skillText());
  await writeFile(join(f.skills(), 'duplicate.md'), skillText());
  status(await f.import(zip([definition()])), 409, 'skill-conflict');
  const [winner] = listedSkills(await f.list());
  assert.equal(winner.name, skillName);
  assert.equal(winner.editable, false);
  await writeFile(join(f.skills(), 'duplicate.md'), 'invalid');
  await mkdir(join(f.skills(), skillName));
  status(await f.import(zip([definition()])), 409, 'skill-conflict');
  assert.equal(await readFile(flat, 'utf8'), skillText());
  const outcome = await f.import(zip([definition()]), 'b');
  status(outcome, 201);
});

test('rejects invalid archives without touching existing skills', async (t) => {
  const f = await fixture(t);
  const good = zip([definition()]);
  const original = status(await f.import(good), 201);
  status(await f.import(Buffer.from('not a zip')), 422, 'invalid-archive');
  status(await f.import(zip([definition('no frontmatter')])), 422, 'invalid-skill');
  status(await f.import(zip([definition(skillText('user-invocable: maybe\n'))])), 422, 'invalid-skill');
  status(await f.import(zip([definition(), ['../outside.txt', 'no']])), 422, 'invalid-archive');
  status(await f.import(zip([definition(), ['link', 'outside.txt', 0o120777]])), 422, 'unsupported-file');
  assert.deepEqual(listedEditable(await f.list()), [original.skill]);
  await assert.rejects(lstat(join(f.paths.a, 'outside.txt')), { code: 'ENOENT' });
});

test('applies archive size, entry, expansion and integrity checks', async () => {
  const reject = (bytes, code) => assert.rejects(readSkillZip(bytes), { skillCode: code });
  await reject(Buffer.alloc(MAX_ARCHIVE_BYTES + 1), 'archive-too-large');
  await reject(zip([definition(), ['SKILL.md', 'duplicate']]), 'invalid-archive');
  await reject(zip([definition(), ['Ref.txt', 'a'], ['ref.txt', 'b']]), 'invalid-archive');
  await reject(zip([definition(), ['é.txt', 'a'], ['e\u0301.txt', 'b']]), 'invalid-archive');
  await reject(zip([definition(), ...Array.from({ length: MAX_ENTRIES }, (_, i) => [`r${i}`, 'x'])]), 'archive-too-large');
  await reject(zip([definition(Buffer.alloc(MAX_SKILL_BYTES + 1))]), 'archive-too-large');
  const corrupt = zip([definition()]);
  corrupt[30 + 'SKILL.md'.length] ^= 0x01;
  await reject(corrupt, 'invalid-archive');
});

test('denies non-owner requests and does not follow a linked .agents/skills root', async (t) => {
  const f = await fixture(t);
  await mkdir(join(f.paths.a, '.agents'));
  await symlink(f.paths.b, f.skills(), 'dir');
  assert.deepEqual(listedSkills(await f.list()), []);
  status(await f.import(zip([definition()])), 422, 'unsupported-file');
  assert.deepEqual(await readdir(f.paths.b), []);
  f.deny();
  const before = f.reads();
  status(await f.list(), 403, 'access-denied');
  status(await f.import(zip([definition()])), 403, 'access-denied');
  assert.equal(f.reads(), before);
});

test('projects only bounded plain-text author and version metadata into ZIP and list rows', async (t) => {
  const f = await fixture(t);
  const raw = skillText('metadata:\n  author: "  Team\\u202e   Name\\t "\n  version: "2.4.0"\n  ignored: secret\n');
  const { skill } = status(await f.import(zip([definition(raw)])), 201);
  assert.deepEqual(skill.metadata, { author: 'Team Name', version: '2.4.0' });
  assert.deepEqual(listedEditable(await f.list())[0].metadata, skill.metadata);
  assert.equal(await readFile(join(f.skills(), skillName, 'SKILL.md'), 'utf8'), raw);
  const conflict = status(await f.import(zip([definition(skillText('metadata: {author: [no], version: "  "}\n'))])), 409, 'skill-exists');
  assert.deepEqual(conflict.skill.metadata, skill.metadata);
  assert.equal(status(await f.answer(conflict.replacementToken), 200).skill.metadata, undefined);
  const parse = (fields) => parseSkill(Buffer.from(skillText(fields))).meta.metadata;
  assert.equal(parse('metadata: [author, version]\n'), undefined);
  assert.deepEqual(parse(`metadata: {author: "${'😀'.repeat(140)}", version: {bad: yes}}\n`), { author: '😀'.repeat(120) });
  assert.deepEqual(parse(`metadata: {version: "${'a'.repeat(80)}"}\n`), { version: 'a'.repeat(64) });
});

test('deletes only the selected directory and unlinks nested symlinks without touching targets', async (t) => {
  const f = await fixture(t);
  await writeFile(join(f.paths.b, 'external.txt'), 'target');
  const { skill } = status(await f.import(zip([definition(), ['nested/notes.txt', 'notes']])), 201);
  const dir = join(f.skills(), skillName);
  await symlink(f.paths.b, join(dir, 'nested', 'elsewhere'), 'dir');
  await writeFile(join(f.skills(), 'sibling.txt'), 'keep');
  assert.equal(status(await f.delete(skill), 409, 'skill-conflict').error, 'skill-conflict');
  const [revised] = listedEditable(await f.list());
  assert.notEqual(revised.revision, skill.revision);
  assert.deepEqual(status(await f.delete(revised), 200), { deleted: true });
  status(await f.delete(revised), 404, 'skill-not-found');
  assert.deepEqual(await readdir(f.skills()), ['sibling.txt']);
  assert.equal(await readFile(join(f.paths.b, 'external.txt'), 'utf8'), 'target');
});

test('refuses deletion when a nested hard link could affect another entry', async (t) => {
  const f = await fixture(t);
  await f.import(zip([definition()]));
  const shared = join(f.paths.b, 'external.txt');
  await writeFile(shared, 'outside');
  await link(shared, join(f.skills(), skillName, 'linked.txt'));
  const [skill] = listedEditable(await f.list());
  status(await f.delete(skill), 422, 'unsupported-file');
  assert.equal((await lstat(shared)).nlink, 2);
  assert.equal(await readFile(join(f.skills(), skillName, 'SKILL.md'), 'utf8'), skillText());
});

test('does not delete a directory after a nested resource is modified in place', async (t) => {
  const f = await fixture(t);
  const { skill } = status(await f.import(zip([definition(), ['nested/notes.txt', 'v1']])), 201);
  const notes = join(f.skills(), skillName, 'nested', 'notes.txt');
  await writeFile(notes, 'v2');
  status(await f.delete(skill), 409, 'skill-conflict');
  assert.equal(await readFile(notes, 'utf8'), 'v2');
});

test('flat skill deletion preserves siblings; mismatched workspace, query, and payload are rejected', async (t) => {
  const f = await fixture(t);
  for (const id of ['a', 'b']) {
    await mkdir(f.skills(id), { recursive: true });
    await writeFile(join(f.skills(id), 'custom.md'), skillText());
  }
  await writeFile(join(f.skills(), 'resource.txt'), 'sibling');
  const [skill] = listedEditable(await f.list());
  assert.equal(skill.id, 'file/custom.md');
  status(await f.delete(skill, 'b'), 409, 'skill-conflict');
  const data = { workspaceId: 'a', id: skill.id, revision: skill.revision };
  status(await f.send('DELETE', `${API}?workspaceId=a`, data), 400, 'invalid-request');
  status(await f.send('DELETE', API, { ...data, id: 'file/../custom.md' }), 400, 'invalid-request');
  status(await f.send('DELETE', API, { ...data, id: 'dir/.wpi-skills-staging' }), 400, 'invalid-request');
  status(await f.send('DELETE', API, { ...data, revision: 'invalid' }), 400, 'invalid-request');
  status(await f.send('DELETE', API, { ...data, extra: true }), 400, 'invalid-request');
  assert.deepEqual(status(await f.delete(skill), 200), { deleted: true });
  assert.equal(await readFile(join(f.skills('b'), 'custom.md'), 'utf8'), skillText());
  assert.equal(await readFile(join(f.skills(), 'resource.txt'), 'utf8'), 'sibling');
  assert.deepEqual(await readdir(f.skills()), ['resource.txt']);
});

test('restores a swapped directory without removing its new contents', async (t) => {
  const f = await fixture(t);
  const { skill } = status(await f.import(zip([definition()])), 201);
  const workerUrl = new URL('../components/workspace-instructions/skills-worker.js', import.meta.url).href;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { lstatSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
    import { runSkillOperation } from ${JSON.stringify(workerUrl)};
    const root = process.cwd();
    const st = lstatSync(root, { bigint: true });
    const input = { root, rootId: st.dev + ':' + st.ino, workspaceId: 'a',
      operation: 'delete', id: ${JSON.stringify(skill.id)}, revision: ${JSON.stringify(skill.revision)} };
    const outcome = await runSkillOperation(input, undefined, { rename(from, to) {
      if (from === ${JSON.stringify(skillName)}) {
        renameSync(from, 'saved-original');
        mkdirSync(from);
        writeFileSync(from + '/keep.txt', 'replacement');
      }
      renameSync(from, to);
    } });
    process.stdout.write(JSON.stringify(outcome));
  `], { cwd: f.paths.a, timeout: 5000, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { error: 'skill-conflict' });
  assert.equal(await readFile(join(f.skills(), skillName, 'keep.txt'), 'utf8'), 'replacement');
  assert.equal(await readFile(join(f.skills(), 'saved-original', 'SKILL.md'), 'utf8'), skillText());
});

test('refuses a stale revision after a directory skill is swapped with a symlink', async (t) => {
  const f = await fixture(t);
  const { skill } = status(await f.import(zip([definition()])), 201);
  const dir = join(f.skills(), skillName);
  const moved = join(f.root, 'saved-skill');
  await rename(dir, moved);
  await symlink(moved, dir, 'dir');
  status(await f.delete(skill), 409, 'skill-conflict');
  assert.equal((await lstat(dir)).isSymbolicLink(), true);
  assert.equal(await readFile(join(moved, 'SKILL.md'), 'utf8'), skillText());
  f.deny();
  const before = f.reads();
  status(await f.delete(skill), 403, 'access-denied');
  assert.equal(f.reads(), before);
});

test('preserves YAML text and rejects flag changes that alter another anchored field', () => {
  const raw = '---\n{name: fixture-skill, description: Test, metadata: {author: me},}\n---\nBody\n';
  const modified = skillWithFlag(parseSkill(Buffer.from(raw)), 'disableModelInvocation', true);
  assert.equal(modified.toString().replace('disable-model-invocation: true, ', ''), raw);
  const shared = parseSkill(Buffer.from(skillText('user-invocable: &allowed yes # keep\nmetadata: {other: *allowed}\n')));
  assert.throws(() => skillWithFlag(shared, 'userInvocable', false), { skillCode: 'invalid-skill' });
});


const branchURL = (key, dir = '', workspaceId = 'a') => `${API}/tree?${new URLSearchParams({ workspaceId, name: skillName, key, dir })}`;

test('loads one inherited skill branch at a time without listing its neighbors', async (t) => {
  const f = await fixture(t);
  const folder = join(f.skills('b'), skillName);
  await mkdir(join(folder, 'assets', 'empty'), { recursive: true });
  await writeFile(join(folder, 'SKILL.md'), skillText());
  await writeFile(join(folder, 'assets', 'note #1.txt'), 'body not projected');
  await writeFile(join(f.skills('b'), 'neighbor.md'), 'not part of skill');
  await symlink(f.skills('b'), join(folder, 'outside'));
  const path = join(folder, 'SKILL.md');
  const skill = { name: skillName, description: 'Inherited fixture', path, provider: 'workspaces-plus-inheritance', source: 'workspace-agents',
    resourceBase: { kind: 'directory', path: folder }, invocation: { modelInvocable: true, userInvocable: true } };
  f.overrideSnapshot(() => ({ complete: true, skills: [skill] }));
  const [{ tree }] = listedSkills(await f.list());
  const branch = (dir) => f.send('GET', branchURL(tree.key, dir));
  assert.deepEqual(status(await branch(), 200), { entries: [{ name: 'assets', type: 'directory' }, { name: 'SKILL.md', type: 'file' }], truncated: false });
  assert.deepEqual(status(await branch('assets'), 200), { entries: [{ name: 'empty', type: 'directory' }, { name: 'note #1.txt', type: 'file' }], truncated: false });
  assert.deepEqual(status(await branch('assets/empty'), 200), { entries: [], truncated: false });
  for (const dir of ['/assets', '../assets', 'assets//empty', 'x/'.repeat(32) + 'x']) status(await branch(dir), 400, 'invalid-request');
  status(await branch('outside'), 422, 'unsupported-file');
  status(await f.send('GET', branchURL(tree.key) + '&dir=etc'), 400, 'invalid-request');
  f.overrideSnapshot(() => ({ complete: false, skills: [skill] }));
  status(await branch(), 503, 'unavailable');
  f.overrideSnapshot(() => ({ complete: true, skills: [{ ...skill, provider: 'filesystem' }] }));
  status(await branch(), 409, 'skill-conflict');
  f.deny();
  const before = f.reads();
  status(await branch(), 403, 'access-denied');
  assert.equal(f.reads(), before);
});

test('flat skill trees contain only the definition and directory listings signal truncation', async (t) => {
  const f = await fixture(t);
  await mkdir(f.skills(), { recursive: true });
  await writeFile(join(f.skills(), 'flat.md'), skillText());
  await writeFile(join(f.skills(), 'other.txt'), 'not a resource of the flat skill');
  const [{ tree: flat }] = listedSkills(await f.list());
  assert.deepEqual(status(await f.send('GET', branchURL(flat.key)), 200), { entries: [{ name: 'flat.md', type: 'file' }], truncated: false });
  status(await f.send('GET', branchURL(flat.key, 'other')), 400, 'invalid-request');
  const folder = join(f.skills('b'), skillName);
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, 'SKILL.md'), skillText());
  for (let i = 0; i < 1024; i += 32) await Promise.all(Array.from({ length: 32 }, (_, j) => writeFile(join(folder, `file-${i + j}`), '')));
  const [{ tree: bundle }] = listedSkills(await f.list('b'));
  const result = status(await f.send('GET', branchURL(bundle.key, '', 'b')), 200);
  assert.equal(result.entries.length, 1024);
  assert.equal(result.truncated, true);
});
