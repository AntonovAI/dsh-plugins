import {randomBytes} from 'node:crypto';
import {registerOwnerRpc,rpcError} from '../../shared/rpc.js';
import {captureTarget,createHostScopePair,resolveSessionRoot} from '../../shared/paths.js';
import {createTrash} from './store.js';

export const inject=['connection','sessions','profileContext'];
const period=60*60*1000;
const tokenLife=90*1000;
const resultLife=5*60*1000;
const maxTokens=2048;
const publicCodes=new Set(['not-found','expired','occupied','missing-parent','cross-device','changed','invalid-request','unavailable','outcome-unknown','recovery-needed']);
const endpoint=(fields,handler)=>({fields,async handler(...args){
 try{return await handler(...args);}catch(e){if(publicCodes.has(e?.code)) throw rpcError(e.code);throw e;}
}});

export function apply(ctx) {
 ctx.effect(()=>{
  const log=e=>ctx.logger?.warn('Trash background operation failed',e);
  const store=createTrash({ctx,log}).catch(e=>{log(e);return null;});
  const ready=async()=>{const result=await store;if(!result) throw rpcError('unavailable');return result;};
  const tokens=new Map();
  const active=new Set();
  let closing=false;
  function prune() {for(const [token,state] of tokens) if(!state.running&&Date.now()>=state.until) tokens.delete(token);}
  function mint(action,sessionId,peer,target) {
   if(closing) throw rpcError('unavailable');
   if(!peer?.id) throw rpcError('invalid-token');
   prune();if(tokens.size>=maxTokens) throw rpcError('unavailable');
   const token=randomBytes(32).toString('base64url');
   tokens.set(token,{action,sessionId,peerId:peer.id,target,until:Date.now()+tokenLife});return token;
  }
  function commit({token,action,sessionId,peer,signal},mutate) {
   if(closing) throw rpcError('unavailable');
   prune();
   const state=tokens.get(token);
   if(!state||state.peerId!==peer?.id||state.action!==action||state.sessionId!==sessionId) throw rpcError('invalid-token');
   if(state.result) return state.result; // same outcome, never another effect
   signal.throwIfAborted();
   state.running=true;
   state.result=Promise.resolve().then(()=>mutate(state.target)).finally(()=>{
    state.running=false;state.target=null;state.until=Date.now()+resultLife;
   });
   active.add(state.result);state.result.then(()=>active.delete(state.result),()=>active.delete(state.result));
   return state.result;
  }
  const unregister=registerOwnerRpc(ctx,'trash',{
   'file-work/trash-prepare':endpoint({sessionId:'string',path:'string',kind:'string'},async ({sessionId,path,kind},signal,peer)=>{
    if(!['file','directory'].includes(kind)||!path||path.length>4096||!sessionId||sessionId.length>512) throw rpcError('invalid-request');
    await ready();
    const root=await resolveSessionRoot(ctx,sessionId,signal);
    const scopes=await createHostScopePair(ctx,root);
    const target=await captureTarget(scopes.workspace,path,kind,signal);
    return {token:mint('move',sessionId,peer,target),originalPath:target.absolutePath,kind};
   }),
   'file-work/trash-move':endpoint({sessionId:'string',token:'string'},({sessionId,token},signal,peer)=>commit({action:'move',sessionId,token,signal,peer},async target=>{
    if(await resolveSessionRoot(ctx,sessionId,signal)!==target.root) throw rpcError('changed');
    return (await ready()).move(target,signal);
   })),
   'file-work/trash-list':endpoint({},async()=> (await ready()).list()),
   'file-work/trash-children':endpoint({id:'string',relativeDirectory:'string'},async ({id,relativeDirectory})=> (await ready()).children(id,relativeDirectory)),
   'file-work/trash-restore':endpoint({id:'string'},async ({id},signal)=> (await ready()).restore(id,signal)),
   'file-work/trash-purge-prepare':endpoint({id:'string'},async ({id},_signal,peer)=>{
    const {row,origin}=await (await ready()).preparePurge(id);
    // Inventory is Host-wide and has no current session. Bind this confirmation
    // to the entry's immutable origin and to the inventory owner's peer instead.
    return {...row,token:mint('purge',undefined,peer,{id,origin})};
   }),
   'file-work/trash-purge':endpoint({token:'string'},({token},signal,peer)=>commit({action:'purge',token,signal,peer},async target=> (await ready()).purge(target.id,signal,target.origin))),
  });
  const timer=setInterval(()=>{
   prune(); void ready().then(value=>{if(!closing) return value.sweep();}).catch(log);
  },period);timer.unref?.();
  let dispose;
  return ()=>dispose??=(async()=>{
   closing=true;clearInterval(timer);
   try {await unregister();}
   finally {await Promise.allSettled([...active]);tokens.clear();await (await store)?.drain();}
  })();
 },'file-work: trash Host lifetime');
}
