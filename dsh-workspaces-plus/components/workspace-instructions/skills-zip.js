import { crc32 } from 'node:zlib';
import yauzl from 'yauzl';
import { fail, folded, MAX_ARCHIVE_BYTES, MAX_ENTRIES, MAX_EXPANDED_BYTES, MAX_SEGMENTS,
  MAX_SKILL_BYTES, parseSkill, safeSegment } from './skills-format.js';

// Symlink types live in the Unix mode, not the filename. Reject extra attributes
// capable of carrying links or overriding file type. Keep only regular executable bits.
const unsafeExtras = new Set([0x000d, 0x756e, 0x5855]); // Unix, ASi Unix, legacy Info-ZIP Unix
function classify(entry) {
  const path = entry.fileName;
  const directory = path.endsWith('/');
  const parts = (directory ? path.slice(0, -1) : path).split('/');
  if (parts.length > MAX_SEGMENTS || Buffer.byteLength(path) > 1024 || !parts.every(safeSegment)) fail('invalid-archive');
  const modeType = (entry.externalFileAttributes >>> 16) & 0o170000;
  const dos = entry.externalFileAttributes & 0xffff;
  if ((modeType !== 0 && modeType !== (directory ? 0o040000 : 0o100000))
    || (dos & (0x0400 | 0x0040 | 0x0008)) || ((dos & 0x0010) && !directory)) fail('unsupported-file');
  if (entry.isEncrypted() || ![0, 8].includes(entry.compressionMethod)
    || entry.extraFields.some(({ id }) => unsafeExtras.has(id))) fail('unsupported-file');
  const executable = !directory && modeType === 0o100000 ? (entry.externalFileAttributes >>> 16) & 0o111 : 0;
  return { parts, directory, executable, ignored: parts[0] === '__MACOSX' || (!directory && parts.at(-1) === '.DS_Store') };
}

function remember(root, parts, directory) {
  let children = root;
  for (const [index, part] of parts.entries()) {
    const last = index === parts.length - 1;
    const key = folded(part);
    let node = children.get(key);
    if (!node) {
      node = { part, children: new Map(), directory: !last || directory, explicit: last };
      children.set(key, node);
    } else {
      if (node.part !== part || (!node.directory && !last) || (last && (node.explicit || !directory))) fail('invalid-archive');
      if (last) node.explicit = true;
    }
    children = node.children;
  }
}

async function consume(zip, entry, collect, charge) {
  const stream = await zip.openReadStreamPromise(entry);
  let hash = 0;
  let count = 0;
  const chunks = [];
  try {
    for await (const chunk of stream) {
      count += chunk.length;
      charge(chunk.length);
      if (count > entry.uncompressedSize) fail('invalid-archive');
      hash = crc32(chunk, hash);
      if (collect) chunks.push(chunk);
    }
  } finally { if (!stream.readableEnded && !stream.destroyed) stream.destroy(); }
  if (count !== entry.uncompressedSize || hash !== entry.crc32) fail('invalid-archive');
  return collect ? Buffer.concat(chunks, count) : undefined;
}

/** Validate every header and byte (including nuisance metadata) before publication. */
export async function readSkillZip(bytes) {
  if (!Buffer.isBuffer(bytes) || !bytes.length) fail('invalid-archive');
  if (bytes.length > MAX_ARCHIVE_BYTES) fail('archive-too-large');
  let zip;
  try {
    zip = await yauzl.fromBufferPromise(bytes, { autoClose: false, validateEntrySizes: true, strictFileNames: true });
    if (zip.entryCount > MAX_ENTRIES) fail('archive-too-large');
    const entries = [];
    const partsSeen = new Map();
    const intervals = [];
    let advertised = 0;
    let expanded = 0;
    for await (const entry of zip.eachEntry()) {
      const details = classify(entry);
      remember(partsSeen, details.parts, details.directory);
      if (!Number.isSafeInteger(entry.uncompressedSize) || (advertised += entry.uncompressedSize) > MAX_EXPANDED_BYTES) fail('archive-too-large');
      if (details.directory && entry.uncompressedSize !== 0) fail('invalid-archive');
      if (!details.directory && details.parts.at(-1) === 'SKILL.md' && entry.uncompressedSize > MAX_SKILL_BYTES) fail('archive-too-large');
      const local = await zip.readLocalFileHeaderPromise(entry);
      if (!entry.fileNameRaw.equals(local.fileName) || local.compressionMethod !== entry.compressionMethod
        || local.generalPurposeBitFlag !== entry.generalPurposeBitFlag
        || yauzl.parseExtraFields(local.extraField).some(({ id }) => unsafeExtras.has(id))) fail('invalid-archive');
      if (!(entry.generalPurposeBitFlag & 8) && (local.crc32 !== entry.crc32
        || (local.compressedSize !== entry.compressedSize && local.compressedSize !== 0xffffffff)
        || (local.uncompressedSize !== entry.uncompressedSize && local.uncompressedSize !== 0xffffffff))) fail('invalid-archive');
      const end = local.fileDataStart + entry.compressedSize;
      if (end > zip.centralDirectoryOffset || intervals.some(([a, b]) => entry.relativeOffsetOfLocalHeader < b && end > a)) fail('invalid-archive');
      intervals.push([entry.relativeOffsetOfLocalHeader, end]);
      const content = await consume(zip, entry, !details.directory && !details.ignored, (n) => {
        if ((expanded += n) > MAX_EXPANDED_BYTES) fail('archive-too-large');
      });
      if (!details.ignored) entries.push({ ...details, content });
    }
    const definitions = entries.filter(({ directory, parts }) => !directory && folded(parts.at(-1)) === 'skill.md');
    if (definitions.length !== 1) fail('invalid-skill');
    const definition = definitions[0];
    const depth = definition.parts.length;
    if (![1, 2].includes(depth) || definition.parts.at(-1) !== 'SKILL.md') fail('invalid-skill');
    if (depth === 2) {
      const wrapper = definition.parts[0];
      if (!entries.every(({ parts }) => parts[0] === wrapper)) fail('invalid-archive');
      for (const entry of entries) entry.parts = entry.parts.slice(1);
    }
    const parsed = parseSkill(definition.content);
    if (!safeSegment(parsed.meta.name)) fail('invalid-skill');
    return { meta: parsed.meta, entries: entries.filter(({ parts }) => parts.length) };
  } catch (error) {
    if (error.skillCode) throw error;
    fail('invalid-archive');
  } finally { zip?.close(); }
}
