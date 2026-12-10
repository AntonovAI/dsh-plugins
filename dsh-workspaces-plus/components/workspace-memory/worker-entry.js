import { writeSync } from 'node:fs';
import { MAX_WORKER_INPUT } from './format.js';
import { runMemoryOperation } from './worker.js';

// A flushed progress frame records a known note commit before index I/O.
// This also gives the parent a useful partial result if the worker times out.
function send(kind, value) {
  const frame = Buffer.from(`${JSON.stringify({ kind, value })}\n`);
  for (let at = 0; at < frame.length; ) at += writeSync(1, frame, at, frame.length - at);
}

let input;
try {
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    if ((length += chunk.length) > MAX_WORKER_INPUT) throw new Error('oversize');
    chunks.push(chunk);
  }
  input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, length)));
} catch { /* malformed internal request */ }

const result = input && typeof input === 'object'
  ? runMemoryOperation(input, { progress: (value) => send('partial', value) })
  : { error: 'invalid-request' };
send('result', result);
