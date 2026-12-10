import { cp, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = await realpath(fileURLToPath(new URL('../', import.meta.url)));
const stage = join(root, 'dist', 'package');
const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const { scripts, devDependencies, ...pkg } = manifest;
const { outputFiles } = await build({
  absWorkingDir: root,
  entryPoints: ['client/entry.js'],
  write: false,
  bundle: true,
  format: 'cjs',
  jsx: 'automatic',
  loader: { '.css': 'text' },
  external: ['react', 'react/jsx-runtime'],
});
const client = `window.__ModuleLoader__.load({
  id: ${JSON.stringify(pkg.name)},
  factory(require) {
    const module = { exports: {} };
${outputFiles[0].text}
    return module.exports;
  },
});\n`;

// Refuse a redirected output directory before cleaning the fixed staging path.
await mkdir(join(root, 'dist'), { recursive: true });
if (await realpath(join(root, 'dist')) !== join(root, 'dist')) throw new Error('dist must not be a symlink');
await rm(stage, { recursive: true, force: true });
for (const dir of ['host', 'shared', 'locale']) await mkdir(join(stage, dir), { recursive: true });
for (const file of [
  'README.md', 'cordis.patch.yml', 'index.js', 'host/connection.js', 'host/env-document.js',
  'host/env-store.js', 'shared/contract.js', 'locale/en.json', 'locale/ru.json',
]) await cp(join(root, file), join(stage, file));
await writeFile(join(stage, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
await writeFile(join(stage, 'client.js'), client);
