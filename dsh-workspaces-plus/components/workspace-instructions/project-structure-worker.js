// One scan per process: cwd pins the directory being enumerated.
import { lstatSync, realpathSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const statOptions = { bigint: true };
const idOf = stat => `${stat.dev}:${stat.ino}`;
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const display = name => name.replace(/[\\<>\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,
  char => [...char].map(c => c.codePointAt(0) <= 0xffff
    ? `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`
    : `\\u{${c.codePointAt(0).toString(16)}}`).join(''));

const stampOf = stat => `${stat.mtimeNs}:${stat.ctimeNs}`;
const directoryChanged = () => new Error('Project directory changed');

function verify({ path, id, stamp }) {
  const entry = lstatSync(path, statOptions);
  const current = statSync('.', statOptions);
  if (!entry.isDirectory() || idOf(entry) !== id || idOf(current) !== id || realpathSync('.') !== path
    || (stamp !== undefined && (stampOf(current) !== stamp || stampOf(entry) !== stamp))) {
    throw directoryChanged();
  }
  return current;
}

const hasReadme = entries => entries.some(entry => entry.name === 'README.md' && entry.isFile());
const readEntries = () => readdirSync('.', { withFileTypes: true });

export function collectProjectStructure(root, rootId) {
  const project = { path: root, id: rootId };
  project.stamp = stampOf(verify(project));
  const entries = readEntries();
  const dirs = entries.filter(entry => entry.isDirectory()).map(({ name }) => {
    const child = lstatSync(name, statOptions);
    if (!child.isDirectory()) throw directoryChanged();
    return { name, id: idOf(child) };
  }).sort((a, b) => compare(a.name, b.name));
  // Detect changes between enumeration and pinning the identity of each child.
  verify(project);

  const lines = ['Текущая структура проекта'];
  if (hasReadme(entries)) lines.push(`${dirs.length ? '├──' : '└──'} README.md`);
  for (const [index, { name, id }] of dirs.entries()) {
    const child = lstatSync(name, statOptions);
    if (!child.isDirectory() || idOf(child) !== id || id === rootId) throw directoryChanged();
    process.chdir(name);
    const directory = { path: join(root, name), id };
    directory.stamp = stampOf(verify(directory));
    const includeReadme = hasReadme(readEntries());
    verify(directory);
    process.chdir('..');
    verify(project);

    const last = index === dirs.length - 1;
    lines.push(`${last ? '└──' : '├──'} ${display(name)}/`);
    if (includeReadme) lines.push(`${last ? '    ' : '│   '}└── README.md`);
  }
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(collectProjectStructure(process.argv[2], process.argv[3]));
}
