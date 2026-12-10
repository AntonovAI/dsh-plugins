import {constants} from 'node:fs';
import {rpcError} from './rpc.js';

// Darwin SDK sys/fcntl.h: O_SEARCH = O_EXEC | O_DIRECTORY (0x40000000).
// Linux UAPI asm-generic/fcntl.h: O_PATH = 1 << 21. Restrict its use to
// the architectures whose UAPI is known here; fail closed elsewhere.
export function searchDirectoryFlags(){
 let search;
 if(process.platform==='darwin'&&['arm64','x64'].includes(process.arch))search=0x40000000;
 else if(process.platform==='linux'&&['arm64','x64'].includes(process.arch))search=0x200000;
 else throw rpcError('unavailable');
 return search|constants.O_DIRECTORY|constants.O_NOFOLLOW;
}
