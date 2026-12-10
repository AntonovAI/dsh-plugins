import { readFileSync } from 'node:fs';
import { runFileOperation } from './file-worker.js';

let result;
try { result = runFileOperation(JSON.parse(readFileSync(0, 'utf8'))); }
catch { result = { error: 'unavailable' }; }
process.stdout.write(JSON.stringify(result));
