import { once } from 'node:events';
import { SOURCE_CHUNK_BYTES } from './sources-format.js';
import { runSourceOperation, sourceErrorResult } from './sources-worker.js';

// A newline-delimited control frame followed by bounded length-prefixed upload frames.
// A zero-length frame means the request completed; a bare EOF must never commit a file.
async function readInput(stream) {
  const iterator = stream[Symbol.asyncIterator]();
  let pending = Buffer.alloc(0);
  async function fill(length) {
    while (pending.length < length) {
      const next = await iterator.next();
      if (next.done) throw new Error('incomplete source request');
      pending = Buffer.concat([pending, next.value]);
    }
  }
  await fill(1);
  let end = pending.indexOf(10);
  while (end < 0 && pending.length < 8192) {
    await fill(pending.length + 1);
    end = pending.indexOf(10);
  }
  if (end < 0 || end >= 8192) throw new Error('invalid header');
  const input = JSON.parse(pending.subarray(0, end).toString('utf8'));
  pending = pending.subarray(end + 1);
  return { input, acknowledge: async () => {
    await fill(1);
    if (pending[0] !== 1) throw new Error('incomplete staging handshake');
    pending = pending.subarray(1);
  }, chunks: (async function* () {
    while (true) {
      await fill(4);
      const bytes = pending.readUInt32BE();
      pending = pending.subarray(4);
      if (!bytes) return;
      if (bytes > SOURCE_CHUNK_BYTES) throw new Error('invalid upload frame');
      await fill(bytes);
      const chunk = pending.subarray(0, bytes);
      pending = pending.subarray(bytes);
      yield chunk;
    }
  })() };
}

async function output(bytes) {
  if (!process.stdout.write(bytes)) await once(process.stdout, 'drain');
}

let sent = false;
try {
  const { input, chunks, acknowledge } = await readInput(process.stdin);
  const { stream, ...metadata } = await runSourceOperation(input, chunks, { async stageReady(stage) {
    await output(`${JSON.stringify({ stage })}\n`);
    await acknowledge();
  } });
  if (!stream) {
    // Large bodies need not be consumed if preflight rejected the upload.
    process.stdin.destroy();
    await output(`${JSON.stringify(metadata)}\n`);
  } else {
    await output(`${JSON.stringify(metadata)}\n`);
    sent = true;
    for (const chunk of stream) await output(chunk);
  }
} catch (error) {
  if (!sent) await output(`${JSON.stringify(sourceErrorResult(error))}\n`);
  else process.exitCode = 1;
}
