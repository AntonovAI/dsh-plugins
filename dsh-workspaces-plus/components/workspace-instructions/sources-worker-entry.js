import { MAX_SOURCE_BYTES } from './sources-format.js';
import { runSourceOperation } from './sources-worker.js';

// Internal JSON header + optional binary payload in either direction.
let result;
try {
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    if ((length += chunk.length) > MAX_SOURCE_BYTES + 8192) throw new Error('oversize');
    chunks.push(chunk);
  }
  const body = Buffer.concat(chunks, length);
  const end = body.indexOf(10);
  if (end < 0 || end >= 8192) throw new Error('invalid header');
  result = runSourceOperation(JSON.parse(body.subarray(0, end).toString('utf8')), body.subarray(end + 1));
} catch { result = { error: 'unavailable' }; }
const { bytes, ...metadata } = result;
process.stdout.write(`${JSON.stringify(metadata)}\n`);
if (bytes) process.stdout.write(bytes);
