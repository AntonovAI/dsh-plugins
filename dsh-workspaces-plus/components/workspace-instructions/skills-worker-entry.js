import { MAX_ARCHIVE_BYTES } from './skills-format.js';
import { runSkillOperation } from './skills-worker.js';

// Header line is internal JSON; uploads remain binary across the worker pipe.
let result;
try {
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    if ((length += chunk.length) > MAX_ARCHIVE_BYTES + 8192) throw new Error('oversize');
    chunks.push(chunk);
  }
  const body = Buffer.concat(chunks, length);
  const end = body.indexOf(10);
  if (end < 0 || end > 8191) throw new Error('invalid header');
  result = await runSkillOperation(JSON.parse(body.subarray(0, end).toString('utf8')), body.subarray(end + 1));
} catch { result = { error: 'unavailable' }; }
process.stdout.write(JSON.stringify(result));
