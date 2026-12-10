import { createHmac, randomBytes } from 'node:crypto';
import { constants } from 'node:fs';
import * as defaultFs from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { applyChanges, parseDocument } from './env-document.js';

const statOptions = { bigint: true };
const sameIdentity = (a, b) => a && b && a.dev === b.dev && a.ino === b.ino;
const sameVersion = (a, b) => sameIdentity(a, b) && a.size === b.size
  && a.mtimeNs === b.mtimeNs && a.ctimeNs === b.ctimeNs;
const fail = code => { throw Object.assign(new Error(code), { code }); };

export function createEnvStore({ home, launchEnvironment, clock = () => new Date(), fs = defaultFs }) {
  const requestedHome = resolve(home);
  const homeEnvPath = join(requestedHome, '.env');

  function describeRows(text) {
    const { rows, values } = parseDocument(text);
    if (!launchEnvironment) return rows;
    return rows.map(row => {
      const entry = launchEnvironment.get(row.key);
      // When DSH starts in its own home, the loader reads that single file
      // as the project layer. It is still the file edited here.
      let launchStatus = 'restart-required';
      if (entry?.source === 'process') launchStatus = 'overridden-process';
      else if (entry?.source === 'project-env' && entry.path !== homeEnvPath) launchStatus = 'overridden-project';
      else if (entry?.value === values.get(row.key)) launchStatus = 'loaded';
      return { ...row, launchStatus };
    });
  }
  const secret = randomBytes(32);
  let canonicalHome;

  async function statOrMissing(path) {
    try {
      return await fs.lstat(path, statOptions);
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }

  async function checkHome({ dir, identity }) {
    let current;
    try {
      current = await statOrMissing(dir);
    } catch {
      fail('unreadable');
    }
    if (!current?.isDirectory() || !sameIdentity(current, identity)) fail('unsafe-file');
  }

  async function paths() {
    canonicalHome ??= (async () => {
      let dir, identity;
      try {
        dir = await fs.realpath(requestedHome);
        identity = await statOrMissing(dir);
      } catch {
        fail('unreadable');
      }
      if (!identity?.isDirectory()) fail('unsafe-file');
      return { dir, identity, target: join(dir, '.env'), lock: join(dir, '.env.dsh-env-setup.lock') };
    })();
    const pinned = await canonicalHome;
    await checkHome(pinned);
    return pinned;
  }

  function revisionOf(bytes) {
    const mac = createHmac('sha256', secret).update(bytes === null ? '\x00' : '\x01');
    if (bytes !== null) mac.update(bytes);
    return mac.digest('hex');
  }

  async function read(pinned) {
    await checkHome(pinned);
    const { target } = pinned;
    let before, opened, afterRead, after, bytes = null;
    try {
      before = await statOrMissing(target);
      if (before?.isFile()) {
        const handle = await fs.open(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
        try {
          opened = await handle.stat(statOptions);
          if (opened.isFile() && sameVersion(before, opened)) {
            bytes = await handle.readFile();
            afterRead = await handle.stat(statOptions);
          }
        } finally {
          await handle.close();
        }
        after = await statOrMissing(target);
      }
    } catch (error) {
      if (error.code === 'ELOOP') fail('unsafe-file');
      if (before && error.code === 'ENOENT') fail('conflict');
      fail('unreadable');
    }
    await checkHome(pinned);
    if (before && (!before.isFile() || !opened?.isFile() || (after && !after.isFile()))) fail('unsafe-file');
    if (before && (!sameVersion(before, afterRead) || !sameVersion(before, after))) fail('conflict');
    const text = bytes?.toString('utf8') ?? '';
    if (bytes && !Buffer.from(text, 'utf8').equals(bytes)) fail('unsafe-file');
    return { text, identity: before, revision: revisionOf(bytes) };
  }

  async function acquire(pinned) {
    const { lock } = pinned;
    const deadline = performance.now() + 1000;
    while (true) {
      try {
        await fs.mkdir(lock, { mode: 0o700 });
        break;
      } catch (error) {
        if (error.code !== 'EEXIST') fail('write-failed');
        const remaining = deadline - performance.now();
        if (remaining <= 0) fail('busy');
        await delay(Math.min(25, remaining));
      }
    }
    let owned;
    try {
      const handle = await fs.open(lock, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
      try {
        try {
          owned = await handle.stat(statOptions);
        } catch {
          owned = await handle.stat(statOptions);
          fail('write-failed');
        }
      } finally {
        await handle.close();
      }
      if (!owned.isDirectory() || !sameIdentity(owned, await statOrMissing(lock))) fail('write-failed');
      return owned;
    } catch {
      await cleanup(pinned, lock, owned?.isDirectory() ? owned : null, fs.rmdir);
      fail('write-failed');
    }
  }

  async function cleanup(pinned, path, owned, remove) {
    // Never use recursive removal or remove a name we did not create.
    if (!owned) return;
    try {
      await checkHome(pinned);
      if (sameIdentity(owned, await statOrMissing(path))) await remove(path);
    } catch {
      // Do not leak paths or turn an already committed save into a failed save.
    }
  }

  async function replace(pinned, current, bytes) {
    const temp = join(pinned.dir, `.env.dsh-env-setup.${randomBytes(16).toString('hex')}.tmp`);
    let owned;
    try {
      try {
        const handle = await fs.open(temp, 'wx', 0o600);
        try {
          try {
            owned = await handle.stat(statOptions);
          } catch {
            // Retry on the same descriptor solely to identify the file for cleanup.
            owned = await handle.stat(statOptions);
            fail('write-failed');
          }
          await handle.writeFile(bytes);
          await handle.sync();
        } finally {
          await handle.close();
        }
      } catch {
        fail('write-failed');
      }
      const final = await read(pinned);
      if (current.revision !== final.revision || (current.identity && !sameVersion(current.identity, final.identity))) {
        fail('conflict');
      }
      try {
        if (!sameIdentity(owned, await statOrMissing(temp))) fail('write-failed');
        await fs.rename(temp, pinned.target);
        owned = undefined;
      } catch {
        fail('write-failed');
      }
    } finally {
      await cleanup(pinned, temp, owned, fs.unlink);
    }
  }

  function match(state, revision) {
    if (revision !== state.revision) fail('conflict');
  }

  return {
    async list() {
      const { text, revision } = await read(await paths());
      return { revision, rows: describeRows(text) };
    },
    async reveal({ key, revision }) {
      const current = await read(await paths());
      match(current, revision);
      const { values } = parseDocument(current.text);
      if (!values.has(key)) fail('not-found');
      return { value: values.get(key) };
    },
    async save({ revision, changes }) {
      const pinned = await paths();
      const owned = await acquire(pinned);
      try {
        const current = await read(pinned);
        match(current, revision);
        const { text, changed } = applyChanges(current.text, changes, clock().toISOString());
        const rows = describeRows(text);
        if (!changed) return { revision, rows, changed };
        const bytes = Buffer.from(text, 'utf8');
        await replace(pinned, current, bytes);
        return { revision: revisionOf(bytes), rows, changed };
      } finally {
        await cleanup(pinned, pinned.lock, owned, fs.rmdir);
      }
    },
  };
}
