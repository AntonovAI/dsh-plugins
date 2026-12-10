import koffi from 'koffi';
import {constants, fstatSync, fsyncSync, closeSync, readFileSync} from 'node:fs';
import {getSystemErrorName} from 'node:util';

// Darwin's readdir uses the 64-bit struct dirent; Linux uses readdir64.
// Only the packaged little-endian 64-bit targets are supported here.
const darwin=process.platform==='darwin';
const flags=constants.O_DIRECTORY|constants.O_NOFOLLOW|constants.O_NONBLOCK;
let native;
export function tree() {
 if(native) return native;
 if(!['darwin','linux'].includes(process.platform)||!['arm64','x64'].includes(process.arch)) throw new Error('Unsupported private tree platform');
 const lib=koffi.load(null);
 const openat=lib.func('int openat(int fd, const char *name, int flags, ...)');
 const open=(fd,name,flags,mode)=>openat(fd,name,flags,'unsigned int',mode);
 const fstatat=darwin?lib.func(process.arch==='x64'?'fstatat$INODE64':'fstatat','int',['int','str',koffi.out(koffi.pointer('void')),'int']):null;
 const mkdir=lib.func('int mkdirat(int fd, const char *name, unsigned int mode)');
 const unlink=lib.func('int unlinkat(int fd, const char *name, int flags)');
 const rename=lib.func('int renameat(int from, const char *oldName, int to, const char *newName)');
 const fdopendir=lib.func('void *fdopendir(int fd)');
 const read=lib.func(darwin?(process.arch==='x64'?'readdir$INODE64':'readdir'):'readdir64','void *',['void *']);
 const closedir=lib.func('int closedir(void *dir)');
 const checked=result=>{
  if(result>=0) return result;
  const code=getSystemErrorName(-koffi.errno()); throw Object.assign(new Error(`Private tree: ${code}`),{code});
 };
 function directory(fd,name,run) {
  const child=checked(open(fd,name,flags,0));
  try {return run(child,fstatSync(child,{bigint:true}));} finally {closeSync(child);}
 }
 function entries(fd) {
  const duplicate=checked(open(fd,'.',flags,0));
  const dir=fdopendir(duplicate);
  if(!dir) {const errno=koffi.errno(); closeSync(duplicate); koffi.errno(errno); checked(-1);}
  try {
   const result=[];
   for(;;) {
    koffi.errno(0);
    const ptr=read(dir); if(!ptr) {if(koffi.errno()) checked(-1); return result;}
    const offset=darwin?21:19;
    const header=Buffer.from(koffi.decode(ptr,'uint8_t',offset));
    const len=darwin?header.readUInt16LE(18):header.readUInt16LE(16)-offset;
    if(len<1 || len>1024) throw new Error('Invalid directory entry');
    const bytes=Buffer.from(koffi.decode(ptr,'uint8_t',offset+len)).subarray(offset);
    const end=bytes.indexOf(0), raw=bytes.subarray(0,end<0?undefined:end), name=raw.toString('utf8');
    if(!name||name.includes('/')) throw new Error('Invalid directory component');
    if(name==='.'||name==='..') continue;
    result.push({name, raw:Buffer.concat([raw,Buffer.alloc(1)]), valid:raw.equals(Buffer.from(name)), type:header[offset-1]});
   }
  } finally {closedir(dir);}
 }
 function removeContents(fd,dev,depth=0) {
  if(depth>128) throw new Error('Private tree is too deep');
  for(const entry of entries(fd)) {
   // Try unlinking first: unlinkat without flags never follows a link or removes a directory.
   try {checked(unlink(fd,entry.raw,0)); continue;} catch(e) {if(!['EPERM','EISDIR'].includes(e.code)) throw e;}
   directory(fd,entry.raw,(child,s)=>{
    if(s.dev!==dev) throw new Error('Refusing to cross a mounted device');
    removeContents(child,dev,depth+1);
    fsyncSync(child);
   });
   checked(unlink(fd,entry.raw,darwin?0x80:0x200));
  }
 }
 function stat(fd,name) {
  // Darwin fstatat reads a link itself, never its referent. Linux O_PATH
  // serves the same purpose without ABI-specific struct stat decoding.
  if(darwin) {
   const buf=Buffer.alloc(512);checked(fstatat(fd,name,buf,0x20));
   const mode=buf.readUInt16LE(4)&0o170000;
   return {dev:BigInt(buf.readInt32LE(0)),ino:buf.readBigUInt64LE(8),isFile:()=>mode===0o100000,isDirectory:()=>mode===0o040000};
  }
  const child=checked(open(fd,name,0o10000000|constants.O_NOFOLLOW,0));
  try {return fstatSync(child,{bigint:true});} finally {closeSync(child);}
 }
 native={directory, entries, removeContents, stat,
  file(fd,name,flags,run) {const child=checked(open(fd,name,flags|constants.O_NOFOLLOW|constants.O_NONBLOCK,0o600)); try {return run(child,fstatSync(child,{bigint:true}));} finally {closeSync(child);}},
  mkdir:(fd,name)=>checked(mkdir(fd,name,0o700)),
  unlink:(fd,name,dir=false)=>checked(unlink(fd,name,dir?(darwin?0x80:0x200):0)),
  replaceJournal:(fd,from)=>checked(rename(fd,from,fd,'metadata.json')),
  readFile:readFileSync,
 };
 return native;
}
