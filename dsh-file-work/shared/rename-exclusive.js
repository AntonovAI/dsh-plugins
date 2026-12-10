import koffi from 'koffi';
import {getSystemErrorName} from 'node:util';
import path from 'node:path';
import {fstatSync,constants} from 'node:fs';
import {copyAcross} from './move-copy.js';
import {isIncoming} from './destination-folders.js';
import {identityOf,sameIdentity} from './identity.js';
import {validateName,requireTarget,guardScopedPath,allowedScopePair,isDestinationOnly,captureDestinationParent} from './paths.js';
let native;
function adapter() {
 if(native) return native;
 try {
  const libc=koffi.load(null);
  if(process.platform==='darwin') { const fn=libc.func('int renamex_np(const char *from, const char *to, unsigned int flags)'); native=(from,to)=>fn(from,to,4); }
  else if(process.platform==='linux') { const fn=libc.func('int renameat2(int olddirfd, const char *oldpath, int newdirfd, const char *newpath, unsigned int flags)'); native=(from,to)=>fn(-100,from,-100,to,1); }
  else throw new Error('Unsupported platform');
  return native;
 } catch(cause) {throw new Error('Atomic exclusive rename unavailable', {cause});}
}
const nativeError=(code,message,cause)=>Object.assign(new Error(message,{cause}),{code});
const sameInode=(a,b)=>a.dev===b.dev&&a.ino===b.ino;

// Both parent descriptors are anchored to the trusted root. POSIX does not
// provide a compare-identity-and-rename syscall; an external actor can still
// replace an entry or relocate a parent in the final interval.
export async function moveCapturedExclusive(target,destinationParent,newName,signal) {
 return moveAnchored(target,destinationParent,newName,null,signal);
}
export async function moveCapturedReplacing(target,destinationParent,expected,signal) {
 requireTarget(target); requireTarget(destinationParent); requireTarget(expected);
 const name=path.basename(target.absolutePath);
 if(target.kind!=='file'||expected.kind!=='file'||target.scope!==destinationParent.scope||expected.scope!==target.scope||
    expected.absolutePath!==path.join(destinationParent.absolutePath,name)||!sameInode(expected.parentIdentity,destinationParent.identity)||
    sameInode(target.parentIdentity,destinationParent.identity)||sameInode(target.identity,expected.identity)) throw new Error('Invalid replacement capture');
 if(target.identity.dev!==destinationParent.identity.dev||expected.identity.dev!==target.identity.dev) throw nativeError('EXDEV','Replacement crosses volumes');
 return moveAnchored(target,destinationParent,name,expected,signal);
}
export async function moveToIncoming(target,parent,expected,signal,validate){
 requireTarget(target);
 if(!isIncoming(parent)||parent.scope!==target.scope||target.kind!=='file'||parent.name!==path.basename(target.absolutePath)||sameInode(parent.identity,target.parentIdentity))throw new Error('Invalid Move capture');
 return moveAnchored(target,parent,parent.name,expected,signal,validate);
}
async function moveAnchored(target,destinationParent,newName,expected,signal,validate) {
 const incoming=isIncoming(destinationParent);
 requireTarget(target); if(!incoming)requireTarget(destinationParent);
 if(isDestinationOnly(target) || (!incoming&&!allowedScopePair(target.scope,destinationParent.scope)) || destinationParent.kind!=='directory') throw new Error('Scopes or destination do not match');
 validateName(newName); signal?.throwIfAborted();
 guardScopedPath(target.scope,target.absolutePath);
 if(!incoming)guardScopedPath(destinationParent.scope,path.join(destinationParent.absolutePath,newName));
 const darwin=process.platform==='darwin';
 let lib,open,openat,close,statat,rename;
 try {
  if(!darwin&&process.platform!=='linux') throw new Error('Unsupported platform');
  lib=koffi.load(null);
  open=lib.func('int open(const char *path, int flags)');
  openat=lib.func('int openat(int fd, const char *path, int flags)');
  close=lib.func('int close(int fd)');
  // Reuse Darwin's existing type-only guard before an IO-capable open.
  statat=darwin?lib.func(process.arch==='x64'?'fstatat$INODE64':'fstatat','int',['int','str',koffi.out(koffi.pointer('void')),'int']):null;
  rename=lib.func(expected?'int renameat(int oldfd, const char *oldpath, int newfd, const char *newpath)':darwin?'int renameatx_np(int oldfd, const char *oldpath, int newfd, const char *newpath, unsigned int flags)':'int renameat2(int oldfd, const char *oldpath, int newfd, const char *newpath, unsigned int flags)');
 } catch(cause) {throw nativeError('ENOSYS','Atomic rename unavailable',cause);}
 const flags=constants.O_DIRECTORY|constants.O_NOFOLLOW|constants.O_NONBLOCK;
 const fds=[]; const requireFd=fd=>{if(fd<0) throw new Error('Unable to anchor path without following links');fds.push(fd);return fd;};
 const checkId=(fd,id)=>{if(!sameInode(identityOf(fstatSync(fd,{bigint:true})),id)) throw new Error('Directory changed');};
 const openEntry=(parent,name,captured,code)=>{
  try {
   if(darwin) {
    const buffer=Buffer.alloc(512);
    if(statat(parent,name,buffer,0x20)!==0) throw new Error('Entry unavailable');
    const type=buffer.readUInt16LE(4)&0o170000;
    if(type!==(captured.kind==='file'?0o100000:0o040000)) throw new Error('Unexpected entry type');
   }
   // Linux O_PATH never opens the underlying device or FIFO for IO.
   const entryFlags=darwin ? constants.O_NOFOLLOW|constants.O_NONBLOCK|(captured.kind==='directory'?constants.O_DIRECTORY:0) : 0o10000000|constants.O_NOFOLLOW;
   const fd=requireFd(openat(parent,name,entryFlags));
   checkEntry(fd,captured,code);
   return fd;
  } catch(cause) {throw nativeError(code,'Entry changed or unavailable',cause);}
 };
 function checkEntry(fd,captured,code) {
  const opened=fstatSync(fd,{bigint:true});
  if(!(captured.kind==='file'?opened.isFile()&&(!incoming||code!=='DESTINATION_CHANGED'||opened.nlink===1n):opened.isDirectory())||!sameIdentity(captured.identity,identityOf(opened))) throw nativeError(code,'Entry changed');
 }
 try {
  const roots=new Map();const getRoot=scope=>{if(!roots.has(scope)){const fd=requireFd(open(scope.root,flags));checkId(fd,scope.rootIdentity);roots.set(scope,fd);}return roots.get(scope);};
  const traverse=(scope,absolute)=>{let fd=getRoot(scope); const relative=path.relative(scope.root,absolute);if(relative) for(const segment of relative.split(path.sep)) fd=requireFd(openat(fd,segment,flags));return fd;};
  const sourceParent=traverse(target.scope,path.dirname(target.absolutePath));checkId(sourceParent,target.parentIdentity);
  let destParent;
  if(incoming){
   const root=path.parse(destinationParent.absolutePath).root;
   destParent=requireFd(open(root,flags));
   for(const segment of path.relative(root,destinationParent.absolutePath).split(path.sep).filter(Boolean)){
    const next=requireFd(openat(destParent,segment,flags));
    fds.splice(fds.indexOf(destParent),1);try {close(destParent);}catch {}
    destParent=next;
   }
  }else destParent=traverse(destinationParent.scope,destinationParent.absolutePath);
  if(expected||incoming) checkId(destParent,destinationParent.identity);
  else if(!sameIdentity(destinationParent.identity,identityOf(fstatSync(destParent,{bigint:true})))) throw new Error('Destination parent changed');
  const oldName=path.basename(target.absolutePath);
  const source=openEntry(sourceParent,oldName,target,'SOURCE_CHANGED');
  if(expected) {
   openEntry(destParent,newName,incoming?{kind:'file',identity:expected}:expected,'DESTINATION_CHANGED');
   checkEntry(source,target,'SOURCE_CHANGED');
  }
  signal?.throwIfAborted();
  function errno(){
   try {
    const value=koffi.errno();
    const name=darwin&&value===102?'EOPNOTSUPP':getSystemErrorName(-value);
    if(/^E[A-Z0-9]+$/.test(name))return name;
   }catch {}
   return 'UNKNOWN';
  }
  function publish(from,old,to,name){
   let result;
   try {result=expected?rename(from,old,to,name):rename(from,old,to,name,darwin?4:1);}
   catch(cause) {throw nativeError('UNKNOWN','Atomic rename outcome unknown',cause);}
   if(result!==0){const code=result===-1?errno():'UNKNOWN';throw nativeError(code,`Atomic rename failed: ${code}`);}
  }
  try {publish(sourceParent,oldName,destParent,newName);}
  catch(error){
   if(!incoming||error.code!=='EXDEV')throw error;
   return await copyAcross({lib,darwin,sourceParent,oldName,target,destParent,newName,expected,signal,
    openat,close,openEntry,checkEntry,publish,validate,errno});
  }
 } finally {
  // Closing an FD cannot undo a syscall or justify retrying it. Do not retry
  // close either: the descriptor may already have been released.
  for(const fd of fds.reverse())try {close(fd);}catch { /* continue cleanup */ }
 }
}
export async function renameCapturedExclusive(target,newName,signal) {
 requireTarget(target);
 const parentPath=path.dirname(target.absolutePath);
 const parent=await captureDestinationParent(target.scope,parentPath,signal);
 return moveCapturedExclusive(target,parent,newName,signal);
}
export async function renameExclusive(from,to) {
 if(typeof from!=='string'||typeof to!=='string'||from.includes('\0')||to.includes('\0')) throw new TypeError('Invalid paths');
 const result=adapter()(from,to); if(result!==0) { const errno=koffi.errno(); let code; try {code=getSystemErrorName(-errno);} catch {code='UNKNOWN';} const err=new Error(`Atomic exclusive rename failed: ${code}`); err.code=code; err.errno=errno; throw err; }
}
