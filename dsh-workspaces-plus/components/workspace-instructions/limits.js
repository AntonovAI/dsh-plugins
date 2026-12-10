export const MAX_TEXT_BYTES = 1024 * 1024;
// JSON can represent one byte of text with a six-byte escape. Leave room for metadata.
export const MAX_JSON_BYTES = MAX_TEXT_BYTES * 6 + 16 * 1024;
