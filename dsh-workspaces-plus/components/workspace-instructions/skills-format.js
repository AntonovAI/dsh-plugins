import { isDeepStrictEqual } from 'node:util';
import { parseDocument, isMap } from 'yaml';

export const MAX_ARCHIVE_BYTES = 20 * 1024 * 1024;
export const MAX_EXPANDED_BYTES = 100 * 1024 * 1024;
export const MAX_SKILL_BYTES = 1024 * 1024;
export const MAX_ENTRIES = 1000;
export const MAX_SEGMENTS = 32;

const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const flags = { disableModelInvocation: 'disable-model-invocation', userInvocable: 'user-invocable' };
const legacy = ['disableModelInvocation', 'modelInvocable', 'userInvocable'];
const newline = /\r?\n/;

export function fail(code) {
  throw Object.assign(new Error(code), { skillCode: code });
}

export function isSkillName(name) {
  return typeof name === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name);
}

function displayMetadata(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const metadata = {};
  for (const [key, limit] of [['author', 120], ['version', 64]]) {
    if (!Object.hasOwn(input, key) || typeof input[key] !== 'string') continue;
    const text = input[key].replace(/\s+/gu, ' ').replace(/[\p{Cc}\p{Bidi_Control}]/gu, '').trim();
    const value = Array.from(text.toWellFormed()).slice(0, limit).join('').trimEnd();
    if (value) metadata[key] = value;
  }
  return Object.keys(metadata).length ? { metadata } : {};
}

function flag(data, key, fallback) {
  if (!Object.hasOwn(data, key)) return fallback;
  const value = data[key];
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === 0) return value === 1;
  if (typeof value === 'string') {
    const normalized = value.toLowerCase();
    if (['true', 'yes', 'on', '1'].includes(normalized)) return true;
    if (['false', 'no', 'off', '0'].includes(normalized)) return false;
  }
  fail('invalid-skill');
}

/** Mirror installed DSH's delimiter, string and flag grammar. Keep the Markdown tail untouched. */
export function parseSkill(bytes) {
  if (bytes.length > MAX_SKILL_BYTES) fail('archive-too-large');
  let raw;
  try { raw = decoder.decode(bytes); } catch { fail('invalid-skill'); }
  const start = raw.indexOf('\n') + 1;
  if (start === 0 || raw.slice(0, start).replace(newline, '') !== '---') fail('invalid-skill');
  const eol = raw[start - 2] === '\r' ? '\r\n' : '\n';
  const closing = /^---(?=\r?\n|$)/gm;
  closing.lastIndex = start;
  const match = closing.exec(raw);
  if (!match || (match.index !== start && raw[match.index - 1] !== '\n')) fail('invalid-skill');
  const frontmatter = raw.slice(start, match.index);
  let doc;
  let data;
  try {
    doc = parseDocument(frontmatter, { keepSourceTokens: true });
    if (doc.errors.length || !isMap(doc.contents)) fail('invalid-skill');
    data = doc.toJS({ maxAliasCount: 100 });
  } catch { fail('invalid-skill'); }
  if (!isSkillName(data?.name) || typeof data?.description !== 'string' || !data.description.length
    || legacy.some((key) => Object.hasOwn(data, key))) fail('invalid-skill');
  return {
    raw, start, end: match.index, eol, doc, data,
    meta: {
      name: data.name, description: data.description,
      ...displayMetadata(data.metadata),
      disableModelInvocation: flag(data, flags.disableModelInvocation, false),
      userInvocable: flag(data, flags.userInvocable, true),
    },
  };
}

export function skillWithFlag(parsed, key, value) {
  const flagName = flags[key];
  if (!flagName || typeof value !== 'boolean') fail('invalid-request');
  if (parsed.meta[key] === value) return Buffer.from(parsed.raw);
  const yamlNode = parsed.doc.get(flagName, true);
  let text;
  if (yamlNode?.range) {
    // Replace only the selected scalar's source range. Preserve the rest of
    // the document verbatim, including anchors, tags, and Markdown bytes.
    const [rangeStart, rangeEnd] = yamlNode.range;
    const source = parsed.raw.slice(parsed.start + rangeStart, parsed.start + rangeEnd);
    const terminal = source.endsWith('\n') ? (source.endsWith('\r\n') ? '\r\n' : '\n') : '';
    const blockComment = yamlNode.srcToken?.type === 'block-scalar'
      ? yamlNode.srcToken.props.find(({ type }) => type === 'comment')?.source : null;
    const valueText = `${value}${blockComment ? ` ${blockComment}` : ''}${terminal}`;
    text = parsed.raw.slice(0, parsed.start + rangeStart) + valueText + parsed.raw.slice(parsed.start + rangeEnd);
  } else if (parsed.doc.contents.flow) {
    // Insert at the start of the flow map, so trailing commas and comments do
    // not affect placement or force rewriting the original fields.
    const insertion = parsed.start + parsed.doc.contents.srcToken.start.offset + 1;
    text = `${parsed.raw.slice(0, insertion)}${flagName}: ${value}, ${parsed.raw.slice(insertion)}`;
  } else {
    const first = parsed.start + parsed.doc.contents.items[0].key.range[0];
    const lineStart = parsed.raw.lastIndexOf('\n', first - 1) + 1;
    const indent = /^ */.exec(parsed.raw.slice(lineStart, first))[0];
    text = `${parsed.raw.slice(0, parsed.end)}${indent}${flagName}: ${value}${parsed.eol}${parsed.raw.slice(parsed.end)}`;
  }
  const bytes = Buffer.from(text);
  const check = parseSkill(bytes);
  if (check.meta[key] !== value) fail('invalid-skill');
  // An anchored scalar could be part of other YAML fields. Reject such a
  // toggle if replacing it would silently alter another field's value.
  const priorData = Object.fromEntries(Object.entries(parsed.data).filter(([field]) => field !== flagName));
  const nextData = Object.fromEntries(Object.entries(check.data).filter(([field]) => field !== flagName));
  if (!isDeepStrictEqual(priorData, nextData)) fail('invalid-skill');
  return bytes;
}

// One cross-platform namespace for archive entry collisions and install targets.
export const folded = (s) => s.normalize('NFKC').toUpperCase().toLowerCase().normalize('NFC');
export function safeSegment(s) {
  return Boolean(s && s !== '.' && s !== '..' && s.isWellFormed() && !s.includes('\ufffd')
    && Buffer.byteLength(s) <= 255 && !/[\\/:*?"<>|\x00-\x1f\x7f]/.test(s) && !/[. ]$/.test(s)
    && !/^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(s));
}
