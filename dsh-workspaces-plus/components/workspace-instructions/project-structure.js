import { spawn } from 'node:child_process';
import { lstat, realpath } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const worker = fileURLToPath(new URL('./project-structure-worker.js', import.meta.url));

export async function scanProjectStructure(root, signal) {
  signal.throwIfAborted();
  const st = await lstat(root, { bigint: true });
  if (!st.isDirectory() || await realpath(root) !== root) throw new Error('Invalid project structure root');
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [worker, root, `${st.dev}:${st.ino}`], {
      cwd: root, signal, stdio: ['ignore', 'pipe', 'ignore'],
      env: process.versions.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {},
    });
    const chunks = [];
    let failure;
    child.stdout.on('data', chunk => chunks.push(chunk));
    child.stdout.on('error', error => { failure ??= error; });
    child.on('error', error => { failure ??= error; });
    child.once('close', code => {
      if (signal.aborted || failure || code !== 0) {
        return reject(signal.aborted ? signal.reason : failure ?? new Error('Project structure scan failed'));
      }
      try { resolve(Buffer.concat(chunks).toString('utf8')); }
      catch (error) { reject(error); }
    });
  });
}
