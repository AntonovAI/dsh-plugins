export const SOURCES_RELATIVE_DIR = 'sources';
export const MAX_SOURCE_BYTES = 16 * 1024 * 1024;
export const SOURCE_TEMP_PREFIX = '.wpi-source-';
export const MAX_SOURCE_ENTRIES = 1024;

export function isSourceName(value) {
  return typeof value === 'string' && value.length > 0 && value.isWellFormed()
    && Buffer.byteLength(value) <= 255 && value !== '.' && value !== '..'
    && !/[\\/\x00-\x1f\x7f\ufffd]/.test(value) && !value.toLowerCase().startsWith(SOURCE_TEMP_PREFIX);
}

export const sourceRevision = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export function sourceIssue(code, status) {
  return Object.assign(new Error(code), { sourceCode: code, ...(status ? { status } : {}) });
}
