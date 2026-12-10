import {createHash} from 'node:crypto';
import {lstat} from 'node:fs/promises';
import path from 'node:path';
import {rpcError} from '../../shared/rpc.js';
import {captureDirectory,protectFile,identity} from './directories.js';

export const MAX_TEXT_BYTES=1_048_576;
export const MAX_EDIT_JSON_BYTES=6*MAX_TEXT_BYTES+16_384;
const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
const digest=text=>createHash('sha256').update(text).digest('hex');
const signature=s=>`${identity(s)}:${s.ctimeNs}:${s.mtimeNs}:${s.size}:${s.nlink}`;
const sizeCheck=text=>{if(Buffer.byteLength(text)>MAX_TEXT_BYTES)throw rpcError('too-large');};
const unsupported=reason=>({replacementUnavailable:reason});

function decode(bytes){
 let raw;
 try {raw=decoder.decode(bytes);} catch {return unsupported('invalid-text');}
 if(raw.includes('\0'))return unsupported('invalid-text');
 const bom=raw.startsWith('\ufeff');const clean=bom?raw.slice(1):raw;
 const text=clean.replaceAll('\r\n','\n'), crlf=text!==clean;
 if(text.includes('\r')||(crlf&&clean.replaceAll('\r\n','').includes('\n')))return unsupported('mixed-endings');
 return {text,style:Object.freeze({bom,crlf}),digest:digest(raw)};
}
export function encode(text,{bom,crlf}){
 if(text.length>MAX_TEXT_BYTES) throw rpcError('too-large');
 if(!text.isWellFormed()||text.includes('\0'))throw rpcError('invalid-text');
 if(text.includes('\r'))throw rpcError('mixed-endings');
 const raw=(bom?'\ufeff':'')+(crlf?text.replaceAll('\n','\r\n'):text);
 sizeCheck(raw);return raw;
}

// Native metadata is used only to reject aliases and pin directory identity;
// all content I/O and guarded publication go through the Host fs service.
export async function inspectFile(fs,scope,parent,p,signal,write=false){
 if(path.dirname(p)!==parent.path)throw rpcError('unsafe-path');
 protectFile(scope,p);
 await captureDirectory(scope,parent.path,signal,parent,write);
 const native=async()=>{
  let stat;
  try {stat=await lstat(p,{bigint:true});}catch(e){if(e.code!=='ENOENT')throw e;}
  if(stat&&(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1n))throw rpcError('unsafe-path');
  return stat;
 };
 const a=await native(), target=await fs.resolve(p,{signal});
 if(fs.processPath(target)!==p||target.displayPath!==p)throw rpcError('unsafe-path');
 const info=await fs.stat(target,signal),b=await native();
 if(Boolean(info)!==Boolean(b)||Boolean(a)!==Boolean(b)||a&&signature(a)!==signature(b))throw rpcError('changed');
 if(b&&(info.type!=='file'||info.size!==Number(b.size)||typeof info.version!=='string'||!info.version))throw rpcError('changed');
 signal.throwIfAborted();
 return {target,info,native:b&&signature(b)};
}

export async function readDocument(fs,scope,parent,p,signal,before){
 before??=await inspectFile(fs,scope,parent,p,signal);
 if(!before.info)return null;
 if(before.info.size>MAX_TEXT_BYTES)return unsupported('too-large');
 let bytes;
 try {bytes=await fs.readBytes(before.target,signal,MAX_TEXT_BYTES);} catch(e){
  if(e.code==='FS_TOO_LARGE')return unsupported('too-large');throw e;
 }
 if(!(bytes instanceof Uint8Array)||bytes.byteLength!==before.info.size)throw rpcError('changed');
 const after=await inspectFile(fs,scope,parent,p,signal);
 if(after.native!==before.native||after.info?.version!==before.info.version)throw rpcError('changed');
 return {...decode(bytes),version:before.info.version};
}

export const rawDigest=digest;