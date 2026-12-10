import {randomBytes} from 'node:crypto';
import {lstat} from 'node:fs/promises';
import path from 'node:path';
import {sameIdentity} from '../../shared/identity.js';
import {captureTarget,createHostPathScope,guardScopedPath,resolveSessionRoot,validateName} from '../../shared/paths.js';
import {renameCapturedExclusive} from '../../shared/rename-exclusive.js';
import {registerOwnerRpc,rpcError} from '../../shared/rpc.js';

export const inject=['connection','sessions','profileContext'];
const lifetime=90_000, limit=2048;
const correctable=new WeakSet();
function retryable(code) {
 const error=rpcError(code);correctable.add(error);return error;
}

async function rename(ctx,{target,sessionId,oldName},newName,signal) {
 const absolutePath=path.join(path.dirname(target.absolutePath),newName);
 try {guardScopedPath(target.scope,absolutePath);} catch {throw retryable('invalid-request');}
 try {
  if(await resolveSessionRoot(ctx,sessionId,signal)!==target.root) throw new Error();
  const now=await captureTarget(target.scope,target.absolutePath,target.kind,signal);
  if(!sameIdentity(now.identity,target.identity)||!sameIdentity(now.parentIdentity,target.parentIdentity)) throw new Error();
 } catch {throw rpcError('changed');}
 signal.throwIfAborted();
 if(newName!==oldName) {
  try {await renameCapturedExclusive(target,newName,signal);}
  catch(e) {
   if(['EEXIST','ENOTEMPTY'].includes(e?.code)) {
    if(newName.toLowerCase()===oldName.toLowerCase()) {
     const stat=await lstat(absolutePath,{bigint:true}).catch(()=>null);
     if(stat&&String(stat.dev)===target.identity.dev&&String(stat.ino)===target.identity.ino) throw retryable('case-only');
    }
    throw retryable('occupied');
   }
   if(['ENOENT','ENOTDIR','ELOOP'].includes(e?.code)) throw rpcError('changed');
   throw e;
  }
 }
 return {absolutePath};
}

export function apply(ctx) {
 ctx.effect(()=>{
  const tokens=new Map();let closing=false;
  const prune=()=>{for(const [token,state] of tokens) if(!state.running&&Date.now()>=state.until) tokens.delete(token);};
  const unregister=registerOwnerRpc(ctx,'rename',{
   'file-work/rename-prepare':{fields:{sessionId:'string',path:'string',kind:'string'},async handler({sessionId,path:source,kind},signal,peer){
    if(!sessionId||sessionId.length>512||!source||source.length>4096||!['file','directory'].includes(kind)) throw rpcError('invalid-request');
    const root=await resolveSessionRoot(ctx,sessionId,signal);
    const scope=await createHostPathScope(ctx,root);
    const target=await captureTarget(scope,source,kind,signal);
    signal.throwIfAborted();prune();
    if(closing||tokens.size>=limit) throw rpcError('unavailable');
    if(!peer?.id) throw rpcError('invalid-token');
    const token=randomBytes(32).toString('base64url'),oldName=path.basename(target.absolutePath);
    tokens.set(token,{target,oldName,sessionId,peerId:peer.id,until:Date.now()+lifetime});
    return {token,oldName,absolutePath:target.absolutePath,kind};
   }},
   'file-work/rename-commit':{fields:{token:'string',newName:'string'},async handler({token,newName},signal,peer){
    if(closing) throw rpcError('unavailable');
    prune();const state=tokens.get(token);
    if(!state||state.peerId!==peer?.id) throw rpcError('invalid-token');
    if(state.attempt) {
     if(state.attempt.name!==newName) throw rpcError('invalid-token');
     return state.attempt.result;
    }
    try {if(Buffer.byteLength(newName)>1024) throw new Error();validateName(newName);} catch {throw rpcError('invalid-request');}
    signal.throwIfAborted();state.running=true;
    let retry=false;
    const result=rename(ctx,state,newName,signal).catch(error=>{
     // Only known no-effect failures allow a different submission with this token.
     retry=correctable.has(error);
     throw error;
    }).finally(()=>{
     if(retry) state.attempt=null;
     else state.target=null;
     state.running=false;
    });
    state.attempt={name:newName,result};
    return result;
   }},
  });
  return async()=>{
   closing=true;
   try {await unregister();}
   finally {await Promise.allSettled([...tokens.values()].filter(state=>state.running).map(state=>state.attempt.result));tokens.clear();}
  };
 },'file-work: rename Host lifetime');
}
