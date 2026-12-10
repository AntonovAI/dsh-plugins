import fs,{lstat,realpath} from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {createHostPathScope,guardScopedPath,requireScope,validateName} from './paths.js';
import {identityOf} from './identity.js';
import {rpcError} from './rpc.js';


const fold=p=>p.normalize('NFC').toLowerCase();
const within=(root,p)=>{const rel=path.relative(fold(root),fold(p));return rel===''||(!path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith(`..${path.sep}`));};
const reservedNames=p=>p.split(path.sep).some(segment=>['.git','.dsh'].includes(fold(segment)));
const homes=new WeakMap();
const exactWithin=(root,p)=>{const rel=path.relative(root,p);return rel===''||(!path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith(`..${path.sep}`));};
export const editorHome=scope=>homes.get(scope);
export function absoluteDirectory(p) {
 if(typeof p!=='string'||!path.isAbsolute(p)||p!==path.resolve(p)||p.includes('\0')||Buffer.byteLength(p)>4096) throw rpcError('unsafe-path');
 return p;
}
export async function editorScope(ctx,root) {
 const profile=ctx.profileContext?.dir;
 if(!profile||!path.isAbsolute(profile)) throw rpcError('unavailable');
 const scope=await createHostPathScope(ctx,root,{reservedPaths:[path.join(profile,'file-work','trash')]});
 const home=ctx.profileContext?.home;
 if(home!==undefined) {
  if(typeof home!=='string'||!path.isAbsolute(home)||path.resolve(home)!==home)throw rpcError('unavailable');
  try {const canonical=await realpath(home);if(!(await lstat(canonical)).isDirectory())throw new Error();homes.set(scope,canonical);}
  catch {throw rpcError('unavailable');}
 }
 return scope;
}
export function visibleFolder(scope,p,write=false){
 requireScope(scope);
 const home=homes.get(scope),projects=home&&path.join(home,'workspaces');
 if(scope.reserved.some(root=>within(root,p)))return false;
 if(home&&within(home,p)) {
  if(exactWithin(projects,p))return !reservedNames(path.relative(projects,p));
  if(exactWithin(p,projects))return !write;
  return false;
 }
 // Ancestors remain ordinary destinations; the final path is checked separately.
 if(home&&exactWithin(p,home))return true;
 return !reservedNames(p);
}
export function protectFile(scope,p) {
 if(!visibleFolder(scope,p)||scope.reserved.some(root=>within(p,root))) throw rpcError('unsafe-path');
}
export function protectWorkspaceFile(scope,p) {
 protectFile(scope,p);
 try {guardScopedPath(scope,p);} catch {throw rpcError('unsafe-path');}
}
export const identity=s=>`${s.dev}:${s.ino}`;
export async function captureDirectory(scope,p,signal,expected,write=false) {
 absoluteDirectory(p);
 if(!visibleFolder(scope,p,write)) throw rpcError('unsafe-path');
 try {
  const root=path.parse(p).root;
  let current=root;
  for(const name of p.slice(root.length).split(path.sep).filter(Boolean)) {
   signal.throwIfAborted();current=path.join(current,name);
   const s=await lstat(current,{bigint:true});if(!s.isDirectory()||s.isSymbolicLink())throw new Error();
  }
  if(await realpath(p)!==p)throw new Error();
  const s=await lstat(p,{bigint:true});
  if(!s.isDirectory()||s.isSymbolicLink()||(expected&&identity(s)!==expected.identity))throw new Error();
  if(write) await fs.access(p,constants.W_OK|constants.X_OK);
  signal.throwIfAborted();
  return Object.freeze({path:p,identity:identity(s),inode:Object.freeze(identityOf(s))});
 } catch {signal.throwIfAborted();throw rpcError('unsafe-path');}
}

export const browseOnly=(scope,p)=>p===homes.get(scope);

// A receive-only handle: it can never serve as a captured source or general scope.
const incoming=new WeakSet();
export const isIncoming=value=>incoming.has(value);
export async function captureIncoming(scope,folder,name,signal){
 validateName(name);const destination=path.join(folder.path,name);
 protectFile(scope,destination);
 const current=await captureDirectory(scope,folder.path,signal,folder,true);
 const result=Object.freeze({absolutePath:current.path,identity:current.inode,name,kind:'directory',scope});
 incoming.add(result);return result;
}

export async function parentBrowseable(scope,p,signal){
 const parent=path.dirname(p);
 if(parent===p)return false;
 try {
  const folder=await captureDirectory(scope,parent,signal);
  await fs.access(folder.path,constants.R_OK|constants.X_OK);
  signal.throwIfAborted();return true;
 }catch {signal.throwIfAborted();return false;}
}
