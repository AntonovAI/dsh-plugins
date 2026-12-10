import { isMap, isScalar, parseDocument } from 'yaml';

export const INDEX_NAME = 'MEMORY.md';
export const MEMORIES_DIR = 'memory';
export const MEMORY_TYPES = Object.freeze(['user', 'feedback', 'project', 'reference']);
const MAX_FRONTMATTER_BYTES = 8 * 1024;
const MAX_INDEX_LINE_BYTES = 4096;
export const MAX_NAME_BYTES = 128;
export const MAX_TITLE_BYTES = 200;
export const MAX_DESCRIPTION_BYTES = 500;
export const MAX_NOTE_BYTES = 64 * 1024;
export const MAX_NOTE_FILE_BYTES = MAX_NOTE_BYTES + MAX_FRONTMATTER_BYTES;
export const MAX_DIRECTORY_ENTRIES = 256;
export const MAX_INDEX_BYTES = 2 * 1024 * 1024;
// JSON can represent each ASCII control byte as a 6-byte escape.
export const MAX_WORKER_INPUT = 6 * MAX_NOTE_BYTES + 16 * 1024;
export const MAX_WORKER_OUTPUT = 4 * 1024 * 1024;
export const READ_ACTIONS = new Set(['list', 'read', 'snapshot']);
export const NOTE_MUTATIONS = new Set(['create', 'delete', 'set-enabled']);

const codes = new Map([
  ['invalid-request', 400], ['access-denied', 403], ['workspace-not-found', 404], ['memory-not-found', 404],
  ['directory-changed', 409], ['memory-conflict', 409], ['memory-exists', 409], ['index-conflict', 409],
  ['index-unmanaged', 409], ['memory-too-large', 413], ['index-too-large', 413],
  ['directory-unavailable', 422], ['unsupported-file', 422], ['invalid-encoding', 422], ['too-many-memories', 422],
  ['invalid-note', 422],
  ['busy', 503], ['unavailable', 503], ['commit-unknown', 503],
]);

export class MemoryIssue extends Error {
  constructor(code, status = codes.get(code)) {
    super(code);
    this.name = 'MemoryIssue';
    this.code = code;
    this.status = status;
  }
}

export function memoryIssue(code, status) { return new MemoryIssue(code, status); }
export const isMemoryIssueCode = (code) => codes.has(code);
const slug = /^[\p{L}\p{N}_][\p{L}\p{M}\p{N}_.-]*\.md(?![\s\S])/u;
export const memoryNameType = (name) => {
  if (typeof name !== 'string' || Buffer.byteLength(name) > MAX_NAME_BYTES) return;
  const dash = name.indexOf('-');
  const prefix = name.slice(0, dash);
  if (dash > 0 && MEMORY_TYPES.includes(prefix) && slug.test(name.slice(dash + 1))) return prefix;
};
export const isMemoryName = (name) => memoryNameType(name) !== undefined;
export const memoryRevision = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export const isWorkspaceId = (id) => typeof id === 'string' && id.length > 0 && id.length <= 256
  && id.isWellFormed() && !/[\x00-\x1f\x7f]/.test(id);
export const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

const actions = new Set([...READ_ACTIONS, ...NOTE_MUTATIONS, 'initialize', 'rebuild']);
const invalidLine = /[\p{Cc}\p{Zl}\p{Zp}]/u;
const metadata = (value, limit) => typeof value === 'string' && value.isWellFormed()
  && !invalidLine.test(value) && Buffer.byteLength(value.trim()) <= limit && value.trim().length > 0;

export function validateArgs(action, args) {
  if (!actions.has(action) || !isRecord(args)) throw memoryIssue('invalid-request');
  const scope = args.enabledOnly === true ? { enabledOnly: true } : {};
  if (action === 'list') return scope;
  if (!NOTE_MUTATIONS.has(action) && action !== 'read') return {};
  const { name, title, description, type, text, revision, enabled } = args;
  if (!isMemoryName(name) || (action !== 'read' && action !== 'create' && !memoryRevision(revision))) {
    throw memoryIssue('invalid-request');
  }
  if (action === 'read') return { name, ...scope };
  if (action === 'delete') return { name, revision, ...scope };
  if (action === 'set-enabled') {
    if (typeof enabled !== 'boolean') throw memoryIssue('invalid-request');
    return { name, revision, enabled };
  }
  if (typeof text !== 'string' || !text.isWellFormed() || text.includes('\0')) throw memoryIssue('invalid-request');
  if (Buffer.byteLength(text) > MAX_NOTE_BYTES) throw memoryIssue('memory-too-large');
  if (type !== memoryNameType(name) || !text.trim() || !metadata(title, MAX_TITLE_BYTES) || !metadata(description, MAX_DESCRIPTION_BYTES)) {
    throw memoryIssue('invalid-request');
  }
  return { name, title: title.trim(), description: description.trim(), type, text };
}

export function renderNote({ title, description, type, text }) {
  // JSON double-quoted string scalars are valid YAML 1.2; quoting also keeps
  // colons, #, and YAML-special scalar spellings in user text unambiguous.
  return Buffer.from(`---\nname: ${JSON.stringify(title)}\ndescription: ${JSON.stringify(description)}\ntype: ${type}\n---\n${text}`);
}

function splitNote(contents, keepSourceTokens = false) {
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(contents.slice(0, MAX_FRONTMATTER_BYTES + 1));
  if (!frontmatter || Buffer.byteLength(frontmatter[0]) > MAX_FRONTMATTER_BYTES) throw memoryIssue('invalid-note');
  return { frontmatter, text: contents.slice(frontmatter[0].length), doc: parseDocument(frontmatter[1], { keepSourceTokens }) };
}

export function noteFields(name, contents) {
  const { text, doc } = splitNote(contents);
  const fields = new Map();
  if (doc.errors.length || doc.warnings.length || !isMap(doc.contents) || doc.contents.tag) throw memoryIssue('invalid-note');
  for (const { key, value } of doc.contents.items) {
    if (!isScalar(key) || key.tag || !isScalar(value) || value.tag || value.anchor || fields.has(key.value)
      || !['name', 'description', 'type', 'enabled'].includes(key.value)) throw memoryIssue('invalid-note');
    fields.set(key.value, value.value);
  }
  const title = fields.get('name');
  const description = fields.get('description');
  const type = fields.get('type');
  const enabled = fields.has('enabled') ? fields.get('enabled') : true;
  if (typeof enabled !== 'boolean') throw memoryIssue('invalid-note');
  if (Buffer.byteLength(text) > MAX_NOTE_BYTES) throw memoryIssue('memory-too-large');
  if (type !== memoryNameType(name) || !type || !metadata(title, MAX_TITLE_BYTES)
    || !metadata(description, MAX_DESCRIPTION_BYTES) || !text.trim()) throw memoryIssue('invalid-note');
  return { title: title.trim(), description: description.trim(), type, text, enabled };
}

export function setNoteEnabled(name, contents, enabled) {
  if (noteFields(name, contents).enabled === enabled) return Buffer.from(contents);
  const { frontmatter, doc } = splitNote(contents, true);
  const eol = frontmatter[0].startsWith('---\r\n') ? '\r\n' : '\n';
  const header = frontmatter[1];
  const offset = 3 + eol.length;
  const flag = doc.contents.items.find(({ key }) => key.value === 'enabled');
  let start, end, replacement;
  if (flag) {
    [start, end] = flag.value.range;
    replacement = String(enabled);
  } else if (doc.contents.flow) {
    const token = doc.contents.srcToken;
    const last = doc.contents.items.at(-1).value.range[1];
    start = end = last;
    replacement = ', enabled: false';
    // Insert at the scalar's end, preserving any later trailing comma/comment.
    if (token.type !== 'flow-collection') throw memoryIssue('invalid-note');
  } else {
    const indent = doc.contents.srcToken.indent;
    start = end = header.length;
    replacement = `${eol}${' '.repeat(indent)}enabled: false`;
  }
  const updated = contents.slice(0, offset + start) + replacement + contents.slice(offset + end);
  noteFields(name, updated);
  return Buffer.from(updated);
}

const compare = (left, right) => left < right ? -1 : left > right ? 1 : 0;
export const compareMemoryRows = (a, b) => MEMORY_TYPES.indexOf(a.type) - MEMORY_TYPES.indexOf(b.type)
  || compare(a.title, b.title) || compare(a.name, b.name);

const escapeMarkdown = (text) => text.replace(/[\\`\[\]*_~]/g, '\\$&')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function renderIndex(rows) {
  const index = rows.filter(row => row.enabled !== false).sort(compareMemoryRows).map(({ name, title, description }) =>
    `- [${escapeMarkdown(title)}](${name}) — ${escapeMarkdown(description)}\n`).join('');
  if (Buffer.byteLength(index) > MAX_INDEX_BYTES) throw memoryIssue('index-too-large');
  return index;
}

// A plain canonical list is the new managed format. Refuse to take over
// hand-written prose, markdown headings, unsafe destinations or broken lines.
export function isManagedIndex(index) { return parseManagedIndex(index) !== null; }

export function parseManagedIndex(index) {
  if (!index) return [];
  const lines = index.replace(/\r?\n$/, '').split(/\r?\n/);
  if (lines.length > MAX_DIRECTORY_ENTRIES) return null;
  const names = new Set();
  const rows = [];
  for (const line of lines) {
    if (Buffer.byteLength(line) > MAX_INDEX_LINE_BYTES || invalidLine.test(line)) return null;
    const parts = /^- \[((?:\\[\\`\[\]*_~]|[^\\\[\]<>])+)]\(([^)]+)\) — (.+)$/.exec(line);
    if (!parts || !parts[1].trim() || !parts[3].trim() || /[<>]/.test(parts[3])) return null;
    const name = parts[2];
    if (!isMemoryName(name) || names.has(name)) return null;
    names.add(name);
    rows.push({ name, line });
  }
  return rows;
}
