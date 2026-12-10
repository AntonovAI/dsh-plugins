import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {constants, fstatSync, fsyncSync, writeFileSync, realpathSync, lstatSync} from 'node:fs';
import {captureDestinationParent, captureTarget, createHostScopePair, requireTarget, guardScopedPath} from '../../shared/paths.js';
import {moveCapturedExclusive} from '../../shared/rename-exclusive.js';
import {tree} from './private-tree.js';

const retention=30*24*60*60*1000;
const idPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const numberString=/^\d+$/;
const idOf=s=>({dev:String(s.dev),ino:String(s.ino)});
const matches=(a,b)=>a?.dev===b?.dev && a?.ino===b?.ino && !!a;
const kindOf=s=>s.isFile()?'file':s.isDirectory()?'directory':null;
const error=code=>Object.assign(new Error(`Trash: ${code}`),{code});
export const JOURNAL_LIMIT=16*1024;
export function encodeJournal(record) {
 const bytes=Buffer.from(JSON.stringify(record));
 if(bytes.length>JOURNAL_LIMIT) throw error('invalid-request');
 return bytes;
}
const origin=m=>JSON.stringify([m.id,m.workspaceRoot,m.originalPath,m.kind,m.removedAt,m.identity.dev,m.identity.ino,m.workspaceIdentity.dev,m.workspaceIdentity.ino,m.parentIdentity.dev,m.parentIdentity.ino]);
const absent=(run)=>{try{return run();}catch(e){if(e.code!=='ENOENT') throw e;}};
const item=m=>({id:m.id,name:path.basename(m.originalPath),kind:m.kind,originalPath:m.originalPath,workspaceRoot:m.workspaceRoot,removedAt:m.removedAt,expiresAt:m.expiresAt,...(m.recoveryNeeded?{status:'recovery-needed'}:{})});
const trustedDirectory=s=>{if(typeof process.getuid!=='function'||s.uid!==BigInt(process.getuid())||(s.mode&0o077n)!==0n) throw error('unsafe-storage');};

// Only the trusted profile determines the storage location, including in tests.
export async function createTrash({root,ctx,clock=Date.now,renameExclusive=moveCapturedExclusive,log=()=>{}}) {
 const io=tree(), profile=realpathSync(ctx.profileContext.dir), fixed=path.join(profile,'file-work','trash');
 if(root!==undefined && path.resolve(root)!==fixed) throw error('unsafe-storage');
 root=fixed;
 const anchor=(create,run)=>io.directory(process.platform==='darwin'?-2:-100,profile,(profileFd,profileStat)=>{
  if(!matches(idOf(profileStat),profileId)) throw error('unsafe-storage');
  const ensure=(fd,name)=>{if(create) try {io.mkdir(fd,name);fsyncSync(fd);} catch(e){if(e.code!=='EEXIST') throw e;}};
  ensure(profileFd,'file-work');
  return io.directory(profileFd,'file-work',(workFd,workStat)=>{
   trustedDirectory(workStat);
   ensure(workFd,'trash');
   return io.directory(workFd,'trash',(rootFd,rootStat)=>{
    trustedDirectory(rootStat);
    if(storageId && !matches(idOf(rootStat),storageId)) throw error('unsafe-storage');
    return run(rootFd,rootStat);
   });
  });
 });
 const profileId=idOf(lstatSync(profile,{bigint:true})); let storageId;
 anchor(true,(_fd,s)=>{storageId=idOf(s);});
 const pair=async workspace=>{
  const scopes=await createHostScopePair(ctx,workspace);
  if(scopes.workspace.root!==workspace||scopes.trash.root!==root||!matches(scopes.trash.rootIdentity,storageId)) throw error('unsafe-storage');
  return scopes;
 };
 // A single queue serializes entries AND source paths (including filesystem
 // aliases), and protects discovery from observing half-written transitions.
 let tail=Promise.resolve(), closed=false;
 const queue=run=>{if(closed) return Promise.reject(error('unavailable')); const op=tail.then(run); tail=op.catch(()=>{});return op;};
 const entry=(id,run)=>{
  if(typeof id!=='string'||!idPattern.test(id)) throw error('not-found');
  return anchor(false,rootFd=>io.directory(rootFd,id,(fd,s)=>{trustedDirectory(s);if(String(s.dev)!==storageId.dev) throw error('unsafe-storage');return run(fd,s); }));
 };
 const journal=(fd,m)=>{
  const bytes=encodeJournal(m);
  const temp=`journal-${randomUUID()}`;
  io.file(fd,temp,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL,(file)=>{writeFileSync(file,bytes);fsyncSync(file);});
  // Replaces only our own private journal, never a user path or payload.
  io.replaceJournal(fd,temp); fsyncSync(fd);
 };
 const read=(id,fd)=>{
  const m=io.file(fd,'metadata.json',constants.O_RDONLY,(file,s)=>{
   if(!s.isFile() || s.size>BigInt(JOURNAL_LIMIT) || s.nlink!==1n) throw error('unsafe-storage');
   trustedDirectory(s);return JSON.parse(io.readFile(file,'utf8'));
  });
  if(m?.v!==1||m.id!==id||!['moving','stored','restoring','restored','purging','purged','aborted'].includes(m.state)||!['file','directory'].includes(m.kind)||
    ![m.workspaceRoot,m.originalPath].every(p=>typeof p==='string'&&path.isAbsolute(p)&&path.normalize(p)===p&&!p.includes('\0'))||
    ![m.identity,m.workspaceIdentity,m.parentIdentity].every(i=>numberString.test(i?.dev)&&numberString.test(i?.ino))||
    !Number.isSafeInteger(m.removedAt)||m.expiresAt!==m.removedAt+retention) throw error('unsafe-storage');
  return m;
 };
 const persist=m=>entry(m.id,fd=>journal(fd,m));
 const transition=(m,state)=>{const next={...m,state};persist(next);return next;};
 const ids=()=>anchor(false,fd=>io.entries(fd).map(x=>x.name).filter(id=>idPattern.test(id)));
 // Inspect payloads relative to the open private entry directory. The
 // captured-parent guards independently gate both transfer directions.
 const payloadPath=id=>path.join(root,id,'payload');
 const payloadStat=m=>entry(m.id,fd=>absent(()=>io.stat(fd,'payload')));
 const owns=(m,s)=>s&&kindOf(s)===m.kind&&matches(idOf(s),m.identity);
 async function originalParent(m,workspace,signal) {
  if(!matches(workspace.rootIdentity,m.workspaceIdentity)) throw error('changed');
  guardScopedPath(workspace,m.originalPath);
  let captured;
  try {captured=await captureDestinationParent(workspace,path.dirname(m.originalPath),signal);} catch(e){if(e.code==='ENOENT') throw error('missing-parent'); throw e;}
  if(!matches(captured.identity,m.parentIdentity)) throw error('changed');
  return captured;
 }
 function syncEntry(id) {entry(id,fd=>fsyncSync(fd));}
 function withCapturedParent(parent,run) {
  // Traverse from the identity-pinned workspace root, no-follow at every layer.
  const open=(fd,segments,index)=>{
   if(index===segments.length) {
    if(!matches(idOf(fstatSync(fd,{bigint:true})),parent.identity)) throw error('changed');
    return run(fd);
   }
   io.directory(fd,segments[index],child=>open(child,segments,index+1));
  };
  return io.directory(process.platform==='darwin'?-2:-100,parent.scope.root,(fd,s)=>{
   if(!matches(idOf(s),parent.scope.rootIdentity)) throw error('changed');
   const rel=path.relative(parent.scope.root,parent.absolutePath); return open(fd,rel?rel.split(path.sep):[],0);
  });
 }
 const syncCapturedParent=parent=>withCapturedParent(parent,fsyncSync);
 async function reconcile(m) {
  if(!['moving','restoring'].includes(m.state)) return m;
  const payload=payloadStat(m);
  if(payload&&!owns(m,payload)) throw error('changed');
  try {
   const scopes=await pair(m.workspaceRoot);
   const parent=await originalParent(m,scopes.workspace);
   const original=withCapturedParent(parent,fd=>absent(()=>io.stat(fd,path.basename(m.originalPath))));
   if(payload&&owns(m,original)) throw error('outcome-unknown'); // includes a possible hard link
   let state;
   if(payload) state='stored'; // a new, unrelated original occupant is allowed
   else if(owns(m,original)) state=m.state==='moving'?'aborted':'restored';
   else throw error('outcome-unknown');
   syncCapturedParent(parent);syncEntry(m.id);
   return transition(m,state);
  } catch(e) {
   if(!payload||!owns(m,payloadStat(m))) throw e;
   log(e);
   // Preserve the original journal and try reconciliation again next scan.
   return {...m,recoveryNeeded:true};
  }
 }
 const lookup=async id=>{
  let m;
  try {m=entry(id,fd=>read(id,fd));}catch(e){if(e.code==='ENOENT') throw error('not-found');throw e;}
  return reconcile(m);
 };
 // Inspect metadata independently so one broken/ambiguous record cannot
 // block startup or an otherwise healthy entry. Keep it for manual recovery.
 const scan=async run=>{for(const id of ids()) try {await run(await lookup(id));}catch(e){log(e);}};
 async function purgeRecord(m,signal) {
  if(m.recoveryNeeded) throw error('recovery-needed');
  if(m.state==='purged') return item(m);
  if(!['stored','purging'].includes(m.state)) throw error('not-found');
  const payload=payloadStat(m);
  if(payload&&!owns(m,payload)||!payload&&m.state==='stored') throw error('changed');
  signal?.throwIfAborted();
  if(m.state!=='purging') m=transition(m,'purging');
  if(payload) entry(m.id,fd=>{
   if(!owns(m,io.stat(fd,'payload'))) throw error('changed');
   if(m.kind==='directory') io.directory(fd,'payload',(child,s)=>{
    if(!owns(m,s)||String(s.dev)!==storageId.dev) throw error('changed');
    io.removeContents(child,s.dev);fsyncSync(child);
   });
   io.unlink(fd,'payload',m.kind==='directory');fsyncSync(fd);
  });
  transition(m,'purged');return item(m);
 }
 const sweep=()=>queue(()=>scan(async m=>{if(m.state==='purging'||m.state==='stored'&&clock()>=m.expiresAt) await purgeRecord(m);}));
 await sweep();
 return {
  move:(target,signal)=>queue(async()=>{
   requireTarget(target);
   const scopes=await pair(target.root);
   if(!matches(scopes.workspace.rootIdentity,target.scope.rootIdentity)) throw error('changed');
   const current=await captureTarget(scopes.workspace,target.absolutePath,target.kind,signal);
   if(Object.keys(current.identity).some(key=>current.identity[key]!==target.identity[key])||!matches(current.parentIdentity,target.parentIdentity)) throw error('changed');
   const id=randomUUID(),removedAt=clock(); if(!Number.isSafeInteger(removedAt+retention)) throw error('operation-failed');
   const m={v:1,state:'moving',id,kind:current.kind,originalPath:current.absolutePath,workspaceRoot:current.root,workspaceIdentity:scopes.workspace.rootIdentity,identity:idOf(current.identity),parentIdentity:current.parentIdentity,removedAt,expiresAt:removedAt+retention};
   for(const state of ['moving','stored','restoring','restored','purging','purged','aborted']) encodeJournal({...m,state});
   const sourceParent=await originalParent(m,scopes.workspace,signal);
   signal?.throwIfAborted();
   anchor(false,fd=>{io.mkdir(fd,id);fsyncSync(fd);});persist(m);
   const dest=await captureDestinationParent(scopes.trash,id,signal);
   withCapturedParent(sourceParent,fd=>{
    const name=path.basename(m.originalPath);
    if(!owns(m,io.stat(fd,name))) throw error('changed');
    if(m.kind==='file') io.file(fd,name,constants.O_RDONLY,(file,s)=>{
     if(!owns(m,s)) throw error('changed');
     fsyncSync(file);
    });
    else io.directory(fd,name,(dir,s)=>{if(!owns(m,s)) throw error('changed');fsyncSync(dir);});
    fsyncSync(fd);
   });
   try {await renameExclusive(current,dest,'payload',signal);}catch(e){if(e.code==='EXDEV') throw error('cross-device');throw e;}
   if(!owns(m,payloadStat(m))) throw error('outcome-unknown');
   syncCapturedParent(sourceParent);syncEntry(id);
   return item(transition(m,'stored'));
  }),
  list:()=>queue(async()=>{const result=[];await scan(m=>{if((m.state==='stored'||m.recoveryNeeded)&&owns(m,payloadStat(m))) result.push(item(m));});return result.sort((a,b)=>b.removedAt-a.removedAt||a.id.localeCompare(b.id));}),
  children:(id,relativeDirectory)=>queue(async()=>{
   const m=await lookup(id);
   if((m.state!=='stored'&&!m.recoveryNeeded)||m.kind!=='directory') throw error('not-found');
   if(typeof relativeDirectory!=='string'||relativeDirectory.includes('\0')||relativeDirectory.length>4096) throw error('invalid-request');
   const names=relativeDirectory?relativeDirectory.split('/'):[];
   if(names.length>128||names.some(n=>!n||n==='.'||n==='..')) throw error('invalid-request');
   return entry(id,fd=>io.directory(fd,'payload',(payload,s)=>{
    if(!owns(m,s)||String(s.dev)!==storageId.dev) throw error('changed');
    const visit=(dir,index)=>{
     if(index===names.length) return io.entries(dir).filter(x=>x.valid).map(x=>({name:x.name,kind:({4:'directory',8:'file',10:'symlink'})[x.type]||'other',relativePath:[...names,x.name].join('/')})).sort((a,b)=>a.name.localeCompare(b.name));
     return io.directory(dir,names[index],(child,stat)=>{if(stat.dev!==s.dev) throw error('changed'); return visit(child,index+1);});
    };
    return visit(payload,0);
   }));
  }),
  restore:(id,signal,workspaceRoot)=>queue(async()=>{
   let m=await lookup(id);
   if(workspaceRoot!==undefined&&m.workspaceRoot!==workspaceRoot) throw error('not-found');
   if(m.recoveryNeeded) throw error('recovery-needed');
   if(m.state==='restored') return item(m);
   if(m.state!=='stored') throw error(m.state==='purged'&&clock()>=m.expiresAt?'expired':'not-found');
   if(clock()>=m.expiresAt) throw error('expired');
   const scopes=await pair(m.workspaceRoot);
   const destination=await originalParent(m,scopes.workspace,signal);
   const payload=await captureTarget(scopes.trash,payloadPath(id),m.kind,signal);
   if(!matches(payload.identity,m.identity)) throw error('changed');
   if(clock()>=m.expiresAt) throw error('expired');
   signal?.throwIfAborted();
   m=transition(m,'restoring');syncCapturedParent(destination);
   try {await renameExclusive(payload,destination,path.basename(m.originalPath),signal);} catch(e){
    if(['EEXIST','ENOTEMPTY'].includes(e.code)) {transition(m,'stored');throw error('occupied');}
    if(e.code==='EXDEV') throw error('cross-device');throw e;
   }
   const restored=await captureTarget(scopes.workspace,m.originalPath,m.kind);
   if(!matches(restored.identity,m.identity)||!matches(restored.parentIdentity,m.parentIdentity)) throw error('outcome-unknown');
   syncCapturedParent(destination);syncEntry(id);
   return item(transition(m,'restored'));
  }),
  preparePurge:id=>queue(async()=>{
   const m=await lookup(id);
   if(m.recoveryNeeded) throw error('recovery-needed');
   if(m.state!=='stored'||!owns(m,payloadStat(m))) throw error('not-found');
   return {row:item(m),origin:origin(m)};
  }),
  purge:(id,signal,confirmedOrigin)=>queue(async()=>{
   const m=await lookup(id);
   if(confirmedOrigin!==undefined&&origin(m)!==confirmedOrigin) throw error('changed');
   return purgeRecord(m,signal);
  }),
  sweep,
  drain:()=>{closed=true;return tail;},
 };
}
