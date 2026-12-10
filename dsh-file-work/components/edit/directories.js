import {lstat,realpath,opendir,access} from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {createHostPathScope,guardScopedPath} from '../../shared/paths.js';
import {rpcError} from '../../shared/rpc.js';

const MAX_FOLDERS=1000, MAX_SCANNED=10_000;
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
function visible(scope,p,write=false){
 const home=homes.get(scope),projects=home&&path.join(home,'workspaces');
 if(scope.reserved.some(root=>within(root,p)))return false;
 if(home&&within(home,p)) {
  if(exactWithin(projects,p))return !reservedNames(path.relative(projects,p));
  if(exactWithin(p,projects))return !write;
  return false;
 }
 // Ancestors remain ordinary destinations; the final path is checked separately.
 if(home&&exactWithin(p,home))return true;
 const segments=within(scope.root,p)?path.relative(scope.root,p):within(p,scope.root)?'':p;
 return !reservedNames(segments);
}
export function protectFile(scope,p) {
 if(!visible(scope,p)||scope.reserved.some(root=>within(p,root))) throw rpcError('unsafe-path');
}
export function protectWorkspaceFile(scope,p) {
 protectFile(scope,p);
 try {guardScopedPath(scope,p);} catch {throw rpcError('unsafe-path');}
}
export const identity=s=>`${s.dev}:${s.ino}`;
export async function captureDirectory(scope,p,signal,expected,write=false) {
 absoluteDirectory(p);
 if(!visible(scope,p,write)) throw rpcError('unsafe-path');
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
  if(write) await access(p,constants.W_OK|constants.X_OK);
  signal.throwIfAborted();
  return Object.freeze({path:p,identity:identity(s)});
 } catch {signal.throwIfAborted();throw rpcError('unsafe-path');}
}
const entry=p=>({name:path.basename(p)||p,path:p,hidden:path.basename(p).startsWith('.')});
function crumbs(p){const result=[];for(;;){result.unshift(entry(p));const parent=path.dirname(p);if(parent===p)return result;p=parent;}}

export async function listFolders(ctx,scope,p,signal) {
 const folder=await captureDirectory(scope,p,signal);
 const capability=(typeof ctx.get==='function'?ctx.get('directoryPicker'):ctx.directoryPicker)?.capability();
 const entries=[];let truncated=false;
 if(capability?.kind==='browse') {
  const listing=await capability.list(p,signal);
  if(listing.path!==p)throw rpcError('unsafe-path');
  truncated=listing.truncated||listing.entries.length>MAX_FOLDERS;
  for(const child of listing.entries.slice(0,MAX_FOLDERS)) {
   if(path.dirname(child.path)!==p||!visible(scope,child.path))continue;
   try {await captureDirectory(scope,child.path,signal);entries.push(entry(child.path));} catch {signal.throwIfAborted();}
  }
 } else {
  let scanned=0;
  for await(const child of await opendir(p)) {
   signal.throwIfAborted();
   if(++scanned>MAX_SCANNED){truncated=true;break;}
   if(!child.isDirectory()||child.isSymbolicLink()||!child.name.isWellFormed()||child.name.includes('\ufffd'))continue;
   const candidate=path.join(p,child.name);if(!visible(scope,candidate))continue;
   if(entries.length===MAX_FOLDERS){truncated=true;break;}
   entries.push(entry(candidate));
  }
 }
 await captureDirectory(scope,p,signal,folder);
 entries.sort((a,b)=>a.name.localeCompare(b.name));
 return {folder,listing:{path:p,crumbs:crumbs(p),entries,truncated,...(p===homes.get(scope)?{browseOnly:true}:{})}};
}
