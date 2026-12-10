import koffi from 'koffi';
import {constants,fstatSync} from 'node:fs';
import {opendir} from 'node:fs/promises';
import path from 'node:path';
import {captureDirectory,browseOnly,parentBrowseable} from './destination-folders.js';
import {rpcError} from './rpc.js';
import {searchDirectoryFlags} from './search-flags.js';

const MAX_FOLDERS=1000, MAX_SCANNED=10_000;
export const sameInode=(a,b)=>a.dev===b.dev&&a.ino===b.ino;
export function absolutePath(p) {
 if(typeof p!=='string'||!path.isAbsolute(p)||p!==path.resolve(p)||p.includes('\0')||!p.isWellFormed()||Buffer.byteLength(p)>4096) throw rpcError('unsafe-path');
 return p;
}
export async function captureFolder(scope,p,signal,expected) {
 absolutePath(p);
 try {return await captureDirectory(scope,p,signal,expected);}
 catch {signal.throwIfAborted();throw rpcError(expected?'changed':'unsafe-path');}
}
// A pathname recheck alone cannot identify the directory that was read.
// On Linux procfs opens the pinned FD; on Darwin fdopendir takes ownership
// of it. Do not fall back to opendir on the selected pathname.
async function* directoryNames(folder,signal) {
 const darwin=process.platform==='darwin';
 let open,openat,close,fdopendir,readdir,closedir;
 try {
  if(!darwin&&process.platform!=='linux')throw new Error();
  const lib=koffi.load(null);
  open=lib.func('int open(const char *path, int flags)');
  openat=lib.func('int openat(int fd, const char *path, int flags)');
  close=lib.func('int close(int fd)');
  if(darwin) {
   if(!['arm64','x64'].includes(process.arch))throw new Error();
   fdopendir=lib.func('void *fdopendir(int fd)');
   readdir=lib.func(process.arch==='x64'?'readdir$INODE64':'readdir','void *',['void *']);
   closedir=lib.func('int closedir(void *dir)');
  }
 } catch {throw rpcError('unavailable');}
 const flags=searchDirectoryFlags(),readFlags=constants.O_DIRECTORY|constants.O_NOFOLLOW|constants.O_NONBLOCK;
 const release=fd=>{try {close(fd);} catch { /* do not retry an uncertain close */ }};
 const check=(fd,identity)=>{
  if(fd<0)throw rpcError('unsafe-path');
  const stat=fstatSync(fd,{bigint:true});
  if(!stat.isDirectory()||(identity&&!sameInode({dev:String(stat.dev),ino:String(stat.ino)},identity)))throw rpcError('changed');
 };
 let fd=-1;
 try {
  const root=path.parse(folder.path).root;
  fd=open(root,flags);check(fd);
  const relative=path.relative(root,folder.path);
  if(relative)for(const component of relative.split(path.sep)) {
   const next=openat(fd,component,flags);
   try {check(next);} catch(error) {if(next>=0)release(next);throw error;}
   release(fd);fd=next;
  }
  check(fd,folder.inode);
  // Enumerate only through a separately opened readable descriptor pinned to
  // the searched inode; ancestor directories need search, not read permission.
  const readable=openat(fd,'.',readFlags);
  try {check(readable,folder.inode);} catch(error) {if(readable>=0)release(readable);throw error;}
  release(fd);fd=readable;
  if(!darwin) {
   let dir;try {dir=await opendir(`/proc/self/fd/${fd}`);}catch {throw rpcError('unavailable');}
   for await(const child of dir){signal.throwIfAborted();yield child.name;}
   return;
  }
  const dir=fdopendir(fd);
  if(!dir)throw rpcError('unsafe-path');
  fd=-1; // fdopendir owns it after success.
  try {
   const utf8=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
   for(;;) {
    signal.throwIfAborted();koffi.errno(0);
    const record=readdir(dir);
    if(!record){if(koffi.errno()!==0)throw rpcError('unavailable');return;}
    // Darwin inode64 struct dirent: ino64, seekoff64, reclen16,
    // namlen16, type8, then d_name. Only the name is consumed.
    const recordLength=koffi.decode(record,16,'uint16_t'), length=koffi.decode(record,18,'uint16_t');
    if(!length||length>1023||21+length>=recordLength)throw rpcError('unavailable');
    let name;try {name=utf8.decode(koffi.decode(record,21,'uint8_t',length));}catch {name=null;}
    yield name;
   }
  } finally {try {closedir(dir);} catch { /* do not mask listing result */ }}
 } finally {if(fd>=0)release(fd);}
}
const entry=p=>({name:path.basename(p)||p,path:p,hidden:path.basename(p).startsWith('.')});
export async function listFolders(scope,p,signal) {
 const before=await captureFolder(scope,p,signal);
 const entries=[],crumbs=[];let scanned=0,truncated=false;
 for await(const name of directoryNames(before,signal)) {
  signal.throwIfAborted();
  if(++scanned>MAX_SCANNED){truncated=true;break;}
  if(!name||name==='.'||name==='..'||name.includes('/')||name.includes('\0')||!name.isWellFormed()||name.includes('\ufffd'))continue;
  const candidate=path.join(p,name);
  try {await captureFolder(scope,candidate,signal);} catch {signal.throwIfAborted();continue;}
  if(entries.length===MAX_FOLDERS){truncated=true;break;}
  entries.push(entry(candidate));
 }
 for(let current=p;;current=path.dirname(current)) {
  crumbs.unshift(entry(current));if(current===path.dirname(current))break;
 }
 const folder=await captureFolder(scope,p,signal,before);
 entries.sort((a,b)=>a.name.localeCompare(b.name));
 return {folder,listing:{path:p,crumbs,entries,truncated,...(await parentBrowseable(scope,p,signal)?{}:{parentUnavailable:true}),...(browseOnly(scope,p)?{browseOnly:true}:{})}};
}
