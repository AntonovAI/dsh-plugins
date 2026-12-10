import { HooksIssue, MAX_SCRIPT_BYTES } from './format.js';
import { runHookIO } from './io.js';

// Private stdin/stdout framing: bounded JSON header, then exact byte payload.
let result;
try {
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    if ((length += chunk.length) > MAX_SCRIPT_BYTES + 32 * 1024) throw new Error('oversize');
    chunks.push(chunk);
  }
  const body = Buffer.concat(chunks, length);
  const end = body.indexOf(10);
  if (end < 0 || end >= 32 * 1024) throw new Error('invalid header');
  result = runHookIO(JSON.parse(body.subarray(0, end).toString('utf8')), body.subarray(end + 1));
} catch (error) {
  result = { error: error instanceof HooksIssue ? error.code
    : ['EACCES', 'EPERM', 'EROFS'].includes(error.code) ? 'access-denied' : 'unavailable' };
}
const { payload = [], ...metadata } = result;
process.stdout.write(`${JSON.stringify(metadata)}\n`);
for (const bytes of payload) process.stdout.write(bytes);
