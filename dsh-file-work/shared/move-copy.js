import {constants,fchmod,fstatSync,fsync,read,write} from 'node:fs';
import {createHash,randomBytes} from 'node:crypto';
import {promisify} from 'node:util';
import {identityOf,sameIdentity} from './identity.js';

const readAt=promisify(read), writeAt=promisify(write), sync=promisify(fsync), chmod=promisify(fchmod);
const fail=code=>Object.assign(new Error(`Cross-volume move: ${code}`),{code});
const sameInode=(a,b)=>a.dev===b.dev&&a.ino===b.ino;
const limit=Number.MAX_SAFE_INTEGER;

async function hashFile(fd,buffer,size,signal,copyTo){
 const hash=createHash('sha256');let position=0;
 while(position<size){
  signal?.throwIfAborted();
  const {bytesRead}=await readAt(fd,buffer,0,Math.min(buffer.length,size-position),position);
  if(!bytesRead)throw fail('SOURCE_CHANGED');
  hash.update(buffer.subarray(0,bytesRead));
  if(copyTo!==undefined)for(let written=0;written<bytesRead;){
   signal?.throwIfAborted();
   const {bytesWritten}=await writeAt(copyTo,buffer,written,bytesRead-written,position+written);
   if(!bytesWritten)throw fail('EIO');
   written+=bytesWritten;
  }
  position+=bytesRead;
 }
 return hash.digest('hex');
}

// Called only after a definite EXDEV; parent descriptors remain open throughout.
export async function copyAcross({lib,darwin,sourceParent,oldName,target,destParent,newName,expected,signal,
 openat,close,openEntry,checkEntry,publish,validate,errno}){
 const create=lib.func('int openat(int fd, const char *path, int flags, ...)');
 const mkdir=lib.func('int mkdirat(int fd, const char *path, unsigned int mode)');
 const unlink=lib.func('int unlinkat(int fd, const char *path, int flags)');
 const listAttrs=lib.func(darwin?'long flistxattr(int fd, void *names, size_t size, int options)':'long flistxattr(int fd, void *names, size_t size)');
 const acl=darwin?lib.func('void *acl_get_fd_np(int fd, int type)'):null;
 const freeAcl=darwin?lib.func('int acl_free(void *acl)'):null;
 const nextAcl=darwin?lib.func('int acl_get_entry(void *acl, int entry_id, _Out_ void **entry)'):null;
 const name=`.file-work-move-${randomBytes(18).toString('hex')}`, leaf='payload';
 const safeClose=fd=>{try {close(fd);}catch { /* no retry on uncertain FD close */ }};
 const dirFlags=constants.O_DIRECTORY|constants.O_NOFOLLOW|constants.O_NONBLOCK;
 let input=-1,stage=-1,output=-1,stageId,outputId,placed=false;
 function confirmedUnlink(fd,file,flags){
  try {const result=unlink(fd,file,flags);if(result===0)return true;if(result!==-1)throw fail('UNKNOWN');
   if(['UNKNOWN','EIO','ESTALE','ETIMEDOUT','EREMOTEIO','EINTR'].includes(errno()))throw fail('UNKNOWN');
   return false;
  }catch {throw fail('UNKNOWN');}
 }
 function unchanged(held,name,parent,captured,code){
  const current=openEntry(parent,name,captured,code);
  // openEntry is managed by the caller; close its short-lived checks at return.
  checkEntry(held,captured,code);
  return current;
 }
 function hasUncopiedMetadata(fd,stat){
  if((stat.mode&0o7000n)!==0n||stat.uid!==BigInt(process.getuid())||stat.gid!==fstatSync(output,{bigint:true}).gid)return true;
  const list=(buffer,size)=>darwin?listAttrs(fd,buffer,size,0):listAttrs(fd,buffer,size);
  const count=list(null,0);
  if(count<0&&!['ENOTSUP','EOPNOTSUPP'].includes(errno()))return true;
  if(count>0){
   // macOS may add its own provenance to every new file. Do not ignore
   // user metadata (including resource forks) or remove a source carrying it.
   if(!darwin||count>4096)return true;
   const names=Buffer.alloc(count);
   if(list(names,count)!==count||names.toString('utf8')!=='com.apple.provenance\0')return true;
  }
  if(!darwin)return false;
  const a=acl(fd,0x100);
  if(!a)return !['ENOENT','ENOTSUP','EOPNOTSUPP'].includes(errno());
  try {return nextAcl(a,0,[null])!==-1;}finally {freeAcl(a);}
 }
 try {
  // Read only the already verified file type. A substituted symlink is never followed.
  openEntry(sourceParent,oldName,target,'SOURCE_CHANGED');
  input=openat(sourceParent,oldName,constants.O_NOFOLLOW|constants.O_NONBLOCK);
  if(input<0)throw fail('SOURCE_CHANGED');
  checkEntry(input,target,'SOURCE_CHANGED');
  const prior=fstatSync(input,{bigint:true}),size=Number(prior.size);
  if(!Number.isSafeInteger(size)||size<0||size>limit)throw fail('unavailable');
  if(mkdir(destParent,name,0o700)!==0)throw fail(errno());
  stage=openat(destParent,name,dirFlags);
  if(stage<0)throw fail('changed');
  stageId=identityOf(fstatSync(stage,{bigint:true}));
  output=create(stage,leaf,constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW|constants.O_RDWR,'int',0o600);
  if(output<0)throw fail(errno());
  outputId=identityOf(fstatSync(output,{bigint:true}));
  const buffer=Buffer.allocUnsafe(256*1024);
  const digest=await hashFile(input,buffer,size,signal,output);
  if(fstatSync(output,{bigint:true}).size!==prior.size||await hashFile(output,buffer,size,signal)!==digest)throw fail('changed');
  const retain=hasUncopiedMetadata(input,prior);
  // Copy ordinary modes only. Keep the staging directory private even after chmod.
  await chmod(output,Number(prior.mode&0o777n));
  await sync(output);
  const staged={kind:'file',identity:identityOf(fstatSync(output,{bigint:true}))};
  await validate.source(false);
  await validate.destination();signal?.throwIfAborted();
  unchanged(input,oldName,sourceParent,target,'SOURCE_CHANGED');
  unchanged(output,leaf,stage,staged,'changed');
  if(expected)openEntry(destParent,newName,{kind:'file',identity:expected},'DESTINATION_CHANGED');
  publish(stage,leaf,destParent,newName);placed=true;
  const published={kind:'file',identity:identityOf(fstatSync(output,{bigint:true}))};
  if(!sameInode(published.identity,staged.identity)||published.identity.size!==staged.identity.size)throw fail('UNKNOWN');
  try {
   unchanged(output,newName,destParent,published,'DESTINATION_CHANGED');
   await sync(destParent);

   if(await hashFile(output,buffer,size,signal)!==digest)throw fail('UNKNOWN');
   await validate.destination();
   unchanged(output,newName,destParent,published,'DESTINATION_CHANGED');
  }catch {throw fail('UNKNOWN');}
  if(signal?.aborted||retain)return {sourceRetained:true};
  try {await validate.source(true);} catch {return {sourceRetained:true};}
  try {
   await validate.destination();
   unchanged(output,newName,destParent,published,'DESTINATION_CHANGED');
  }catch {throw fail('UNKNOWN');}
  // POSIX unlinkat is name based: recheck the held file/name immediately
  // before unlink, but no syscall can atomically compare the expected inode.
  try {unchanged(input,oldName,sourceParent,target,'SOURCE_CHANGED');}catch {return {sourceRetained:true};}
  if(signal?.aborted)return {sourceRetained:true};
  return {sourceRetained:!confirmedUnlink(sourceParent,oldName,0)};
 } finally {
  if(stage>=0){
   if(!placed&&outputId){
    const fd=openat(stage,leaf,constants.O_NOFOLLOW|constants.O_NONBLOCK);
    if(fd>=0)try {if(sameInode(identityOf(fstatSync(fd,{bigint:true})),outputId))unlink(stage,leaf,0);}catch {}finally {safeClose(fd);}
   }
   const fd=openat(destParent,name,dirFlags);
   if(fd>=0)try {if(stageId&&sameInode(identityOf(fstatSync(fd,{bigint:true})),stageId))unlink(destParent,name,darwin?0x80:0x200);}catch {}finally {safeClose(fd);}
  }
  for(const fd of [output,stage,input])if(fd>=0)safeClose(fd);
 }
}
