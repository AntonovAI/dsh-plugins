import { parseEnv } from 'node:util';

// Installed dsh-app-boot rc.5, src/index.ts:133–226. This is the home layer only.
const bootstrapNames = new Set(`
  PATH HOME USERPROFILE SHELL NODE_OPTIONS NODE_PATH NODE_EXTRA_CA_CERTS
  LD_PRELOAD LD_LIBRARY_PATH LD_AUDIT BASH_ENV ENV SHELLOPTS BASHOPTS
  PERL5OPT PERL5LIB PYTHONSTARTUP PYTHONPATH RUBYOPT RUBYLIB
  JAVA_TOOL_OPTIONS _JAVA_OPTIONS JDK_JAVA_OPTIONS PYTHONHOME
  GIT_SSH GIT_SSH_COMMAND GIT_EXTERNAL_DIFF GIT_PAGER GIT_EDITOR
  GIT_ASKPASS SSH_ASKPASS GIT_CONFIG_GLOBAL GIT_CONFIG_SYSTEM GIT_CONFIG_COUNT
  EDITOR VISUAL PAGER BROWSER DEEPSEEK_BASE_URL DEEPSEEK_SEARCH_BASE_URL
  SSL_CERT_FILE SSL_CERT_DIR HTTP_PROXY HTTPS_PROXY ALL_PROXY NO_PROXY
  REQUESTS_CA_BUNDLE CURL_CA_BUNDLE NODE_TLS_REJECT_UNAUTHORIZED
`.trim().split(/\s+/));
const bootstrapPrefixes = ['DSH_', 'XDG_', 'DYLD_', 'BASH_FUNC_'];
const proxyNames = new Set(['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY']);
const endpointNames = new Set(['DEEPSEEK_BASE_URL', 'DEEPSEEK_SEARCH_BASE_URL']);
const keyPattern = /^[A-Za-z_][A-Za-z0-9_]*$/;
const marker = '# dsh-env-setup:v1 updated-at=';

function fail(code, key) {
  throw Object.assign(new Error(code), { code }, keyPattern.test(key ?? '') ? { key } : {});
}

function bootstrapOnly(key) {
  const upper = key.toUpperCase();
  return !proxyNames.has(upper) && !endpointNames.has(key)
    && (bootstrapNames.has(upper) || bootstrapPrefixes.some(prefix => upper.startsWith(prefix)));
}

export function validateKey(key) {
  if (typeof key !== 'string' || !keyPattern.test(key) || bootstrapOnly(key)) fail('invalid-key');
}

function dateMarker(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(date)) return false;
  const time = Date.parse(date);
  return Number.isFinite(time) && new Date(time).toISOString() === date.replace(/(?<=:\d\d)Z$/, '.000Z');
}

const nativeValues = (text) => new Map(Object.entries(parseEnv(text)));
const sameValues = (a, b) => a.size === b.size && [...a].every(([key, value]) => b.get(key) === value);
const lineEnd = (text, start) => {
  const lf = text.indexOf('\n', start);
  return lf < 0 ? text.length : lf;
};

// Collect physical declarations, not values. Native parsing attests each proposed
// declaration and the whole scan; ambiguous fragments never become rewrite spans.
function inspect(text) {
  const values = nativeValues(text);
  const scanned = new Map();
  const spans = new Map();
  const ambiguous = new Set();
  let previous;
  for (let line = 0; line < text.length;) {
    const end = lineEnd(text, line);
    const content = text.slice(line, end).replace(/\r$/, '');
    const before = previous;
    previous = { line, content };
    let next = end + 1;
    const equals = content.indexOf('=');
    if (equals >= 0 && !/^[ \t\r]*#/.test(content)) {
      let start = line + equals + 1;
      while (/[ \t\r]/.test(text[start] ?? '')) start++;
      let stop = start;
      let safe = true;
      // A horizontal whitespace run after '=' lets native dotenv consume the
      // following physical line(s). Such an assignment cannot be safely edited.
      if (start > line + equals + 1 && start === end && text[end] === '\n'
          && /[ \t]/.test(text.slice(line + equals + 1, start))) {
        safe = false;
        while (/[ \t\r\n]/.test(text[start] ?? '')) start++;
      }
      const quote = text[start];
      const quoted = quote === '"' || quote === "'" || quote === '`';
      const closing = quoted ? text.indexOf(quote, start + 1) : -1;
      if (closing >= 0) {
        stop = closing + 1;
        next = lineEnd(text, stop) + 1;
        const tail = text.slice(stop, next - 1).replace(/^[ \t\r]+/, '');
        if (tail && !tail.startsWith('#')) {
          safe = false;
          // Native parsing does not expose offsets or duplicates. Do not treat
          // assignment-looking quoted tails as attested declarations, but do
          // withhold edits and dates on the names they could implicate.
          const beforeComment = tail.split('#', 1)[0].replaceAll('\r', '');
          for (const match of beforeComment.matchAll(/([A-Za-z_][A-Za-z0-9_]*)[ \t]*=/g)) {
            ambiguous.add(match[1]);
          }
        }
      } else {
        if (quoted) safe = false;
        const valueEnd = lineEnd(text, start);
        const hash = text.indexOf('#', start);
        stop = hash >= 0 && hash < valueEnd ? hash : valueEnd;
        while (stop > start && /[ \t\r]/.test(text[stop - 1])) stop--;
        if (start > end && quote !== '#') next = valueEnd + 1;
      }
      // For an empty CRLF value, insert before the CR, not between CR and LF.
      if (safe && start === end && content.length < end - line) {
        start = stop = end - 1;
      }
      const entries = nativeValues(text.slice(line, next));
      if (entries.size === 1) {
        const [[key, value]] = entries;
        scanned.set(key, value);
        const prefix = text.slice(line, line + equals + 1);
        const expected = /^[ \t]*(?:export +)?([A-Za-z_][A-Za-z0-9_]*)[ \t]*=$/.exec(prefix)?.[1];
        const date = before?.content.startsWith(marker) ? before.content.slice(marker.length) : null;
        const updatedAt = dateMarker(date) ? date : null;
        const span = { line, start, stop, safe: safe && expected === key, updatedAt, markerLine: before?.line };
        if (!spans.has(key)) spans.set(key, []);
        spans.get(key).push(span);
      }
      if (next !== end + 1) previous = undefined;
    }
    line = next;
  }
  const reliable = sameValues(scanned, values);
  const keys = new Set([...scanned.keys(), ...values.keys()]);
  const rows = [];
  for (const key of keys) {
    if (!values.has(key)) continue;
    const matches = spans.get(key);
    const span = matches?.length === 1 ? matches[0] : null;
    const editable = Boolean(reliable && span?.safe && !ambiguous.has(key) && !bootstrapOnly(key));
    rows.push({ key, editable, updatedAt: editable ? span.updatedAt : null });
  }
  return { rows, values, spans, reliable, ambiguous };
}

export function parseDocument(text) {
  const { rows, values } = inspect(text);
  return { rows, values };
}

function spellings(key, value) {
  // Ask the native parser rather than assuming any escaping convention.
  return [...new Set([value, `'${value}'`, `"${value}"`, `\`${value}\``])]
    .filter(spelling => sameValues(nativeValues(`${key}=${spelling}\n`), new Map([[key, value]])));
}

function preservesOtherRows(before, after, key) {
  const rows = new Map(after.rows.map(row => [row.key, row]));
  return before.rows.every(row => {
    if (row.key === key) return true;
    const other = rows.get(row.key);
    return (before.spans.get(row.key)?.length ?? 0) === (after.spans.get(row.key)?.length ?? 0)
      && other?.editable === row.editable && other.updatedAt === row.updatedAt;
  });
}

export function applyChanges(text, changes, updatedAt) {
  const seen = new Set();
  for (const { key, value, remove } of changes) {
    validateKey(key);
    if (seen.has(key)) fail('duplicate-key', key);
    seen.add(key);
    if (remove === true ? value !== undefined : remove !== undefined || typeof value !== 'string' || value.includes('\0') || !value.isWellFormed()) fail('invalid-value', key);
  }
  const original = text;
  let document = inspect(text);
  for (const { key, value, remove } of changes) {
    const matches = document.spans.get(key);
    if (matches?.length > 1) fail('duplicate-key', key);
    const span = matches?.[0];
    if (!document.reliable || document.ambiguous.has(key) || (document.values.has(key) && !span?.safe)) fail('unsafe-file', key);
    if (remove) {
      if (!span) fail('not-found', key);
      const end = lineEnd(text, span.stop);
      const suffix = text.slice(span.stop, end);
      const keepComment = /^[ \t\r]*#/.test(suffix);
      const at = span.updatedAt ? span.markerLine : span.line;
      const before = text.slice(0, at);
      const after = text.slice(keepComment ? span.stop : Math.min(end + 1, text.length));
      const expected = new Map(document.values);
      expected.delete(key);
      const valid = parsed => sameValues(parsed.values, expected) && preservesOtherRows(document, parsed, key);
      let candidate = before + after;
      let parsed = inspect(candidate);
      if (!valid(parsed) && !keepComment && end < text.length) {
        // Removing the whole line can put an orphaned date marker immediately
        // above the next key. Keep the removed line's ending as a separator.
        const separator = text.slice(text[end - 1] === '\r' ? end - 1 : end, end + 1);
        candidate = before + separator + after;
        parsed = inspect(candidate);
      }
      if (!valid(parsed)) fail('unsafe-file', key);
      text = candidate;
      document = parsed;
      continue;
    }
    if (document.values.get(key) === value) continue;
    if (!dateMarker(updatedAt)) fail('invalid-value', key);
    const expected = new Map(document.values).set(key, value);
    const eol = (span ? /\r?\n/.exec(text.slice(span.line)) : null)?.[0]
      ?? /\r?\n/.exec(text)?.[0] ?? '\n';
    let accepted = false;
    for (const spelling of spellings(key, value)) {
      let candidate;
      if (span) {
        const at = span.updatedAt ? span.markerLine : span.line;
        const markerEol = span.updatedAt ? text.slice(at + marker.length + span.updatedAt.length, span.line) : eol;
        candidate = text.slice(0, at) + marker + updatedAt + markerEol + text.slice(span.line, span.start)
          + spelling + text.slice(span.stop);
      } else {
        const separator = text.length && !text.endsWith('\n') ? eol : '';
        candidate = text + separator + marker + updatedAt + eol + key + '=' + spelling + eol;
      }
      const parsed = inspect(candidate);
      if (!sameValues(parsed.values, expected) || !parsed.rows.some(row => row.key === key && row.editable && row.updatedAt === updatedAt)) continue;
      // A spelling must not absorb declarations even if duplicate values hide the
      // difference in the last-wins map.
      if (!preservesOtherRows(document, parsed, key)) continue;
      document = parsed;
      text = candidate;
      accepted = true;
      break;
    }
    if (!accepted) fail('invalid-value', key);
  }
  if (text !== original) {
    for (const key of document.values.keys()) if (bootstrapOnly(key)) fail('invalid-key', key);
  }
  return { text, changed: text !== original };
}
