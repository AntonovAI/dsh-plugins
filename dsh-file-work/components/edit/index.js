import {randomBytes} from 'node:crypto';
import path from 'node:path';
import {registerOwnerRpc,rpcError} from '../../shared/rpc.js';
import {resolveSessionRoot,validateName} from '../../shared/paths.js';
import {absoluteDirectory,captureDirectory,editorHome,editorScope,listFolders,protectWorkspaceFile} from './directories.js';
import {encode,inspectFile,MAX_EDIT_JSON_BYTES,MAX_TEXT_BYTES,rawDigest,readDocument} from './documents.js';

export const inject=['connection','sessions','profileContext','fs'];
const CONTEXT_TTL=30*60_000,TOKEN_TTL=90_000,MAX_CONTEXTS=256,MAX_VISITED=32;
const CONTINUATION_TTL=8*60*60_000,MAX_CONTINUATIONS=256;
const idOf=()=>randomBytes(32).toString('base64url');
const missing=p=>({status:'missing',path:p});
const success=(p,version)=>({path:p,version});
const bounded=(text,n)=>text.length>0&&text.length<=n&&text.isWellFormed()&&!text.includes('\0')&&Buffer.byteLength(text)<=n;

export function apply(ctx) {
 ctx.effect(()=>{
  const states=new Map(),continuations=new Map(),pending=new Set(),lifetime=new AbortController();
  const prune=()=>{
   const now=Date.now();
   for(const state of states.values())if(now>=state.until||state.peer.signal?.aborted)revoke(state);
   for(const [key,c] of continuations)if(now>=c.until||c.peer.signal?.aborted)continuations.delete(key);
  };
  function revoke(state){states.delete(state.id);state.controller.abort();}
  const combined=(state,signal)=>AbortSignal.any([signal,state.controller.signal,lifetime.signal,...(state.peer.signal?[state.peer.signal]:[])]);
  async function rootCheck(state,signal){
   if(await resolveSessionRoot(ctx,state.sessionId,signal)!==state.scope.root)throw rpcError('unsafe-path');
   const fresh=await editorScope(ctx,state.scope.root);
   if(editorHome(fresh)!==editorHome(state.scope)||fresh.rootIdentity.dev!==state.scope.rootIdentity.dev||fresh.rootIdentity.ino!==state.scope.rootIdentity.ino||fresh.reserved.some((p,i)=>p!==state.scope.reserved[i]))throw rpcError('unsafe-path');
  }
  const withEditor=(handler,{close=false}={})=>async(payload,requestSignal,peer)=>{
   prune();const state=states.get(payload.id);
   if(!state||state.peer!==peer||lifetime.signal.aborted)throw rpcError('invalid-token');
   if(close){revoke(state);return null;}
   if(state.running)throw rpcError('unavailable');
   const signal=combined(state,requestSignal);signal.throwIfAborted();state.until=Date.now()+CONTEXT_TTL;
   const running=(async()=>{
    await rootCheck(state,signal);signal.throwIfAborted();
    return handler(payload,state,signal);
   })();state.running=running;pending.add(running);
   try {const result=await running;signal.throwIfAborted();return result;}
   finally {pending.delete(running);state.running=null;if(signal.aborted)revoke(state);}
  };
  function conflict(state,kind,p,parent,doc){
   state.confirmation=null;
   if(doc.replacementUnavailable)return {status:kind,path:p,replacementUnavailable:doc.replacementUnavailable};
   const token=idOf();state.confirmation=Object.freeze({token,kind,p,parent,version:doc.version,digest:doc.digest,until:Date.now()+TOKEN_TTL});
   return {status:kind,path:p,version:doc.version,overwriteToken:token};
  }
  function consume(state,token,kind,p,parent){
   const c=state.confirmation;state.confirmation=null;
   if(token===undefined)return null;
   if(!c||token!==c.token||Date.now()>=c.until||c.kind!==kind||c.p!==p||c.parent.identity!==parent.identity)throw rpcError(kind==='occupied'?'confirmation-expired':'invalid-token');
   return c;
  }
  async function publish(state,p,parent,raw,current,kind,signal,workspaceRoot){
   // Recheck the exact selected path immediately before crossing the stock fs seam.
   const before=await inspectFile(ctx.fs,state.scope,parent,p,signal,true);
   const reread=async()=>readDocument(ctx.fs,state.scope,parent,p,signal);
   const latest=async()=>{const doc=await reread();return doc?conflict(state,kind,p,parent,doc):missing(p);};
   if(before.info?.version!==current?.version)return latest();
   if(current?.digest===rawDigest(raw))return success(p,current.version);
   const intent=current?{kind:'replaceIfVersion',version:current.version}:{kind:'createIfAbsent'};
   const policy=Object.freeze({mode:'workspace-write',workspaceRoot});
   signal.throwIfAborted();
   let outcome;
   try {outcome=await ctx.fs.writeText(before.target,raw,intent,signal,policy);}
   catch(e){
    if(!signal.aborted&&['FS_STALE_VERSION','FS_NOT_OBSERVED','FS_NOT_REGULAR_FILE'].includes(e?.code))return latest();
    if(!signal.aborted&&e?.code==='FS_SANDBOX_DENIED')throw rpcError('unsafe-path');
    // The provider may fail after publication (e.g. post-write probe); never blindly retry.
    revoke(state);throw rpcError('outcome-unknown');
   }
   try {
    const after=await reread();
    if(outcome.operation!==(current?'update':'create')||!after||after.version!==outcome.version||after.digest!==rawDigest(raw))throw new Error();
    return success(p,after.version);
   } catch {revoke(state);throw rpcError('outcome-unknown');}
  }
  function openState(peer,sessionId,scope,target,doc){
   if(states.size>=MAX_CONTEXTS)throw rpcError('unavailable');
   const id=idOf(), controller=new AbortController();
   states.set(id,{id,peer,controller,sessionId,scope,until:Date.now()+CONTEXT_TTL,visited:new Map(),target,
    style:doc.style,version:doc.version,digest:doc.digest});
   return {id,path:target.path,text:doc.text,version:doc.version};
  }
  async function prepareSource(sessionId,input,signal,peer,write=false){
   if(!bounded(sessionId,512)||!bounded(input,4096)||!peer?.id)throw rpcError('invalid-request');
   const root=await resolveSessionRoot(ctx,sessionId,signal),scope=await editorScope(ctx,root);
   const p=path.resolve(root,input);
   if((path.isAbsolute(input)&&input!==p)||input.split(path.sep).some(segment=>segment==='..'||segment==='.'))throw rpcError('unsafe-path');
   protectWorkspaceFile(scope,p);
   const parent=await captureDirectory(scope,path.dirname(p),signal);
   const before=await inspectFile(ctx.fs,scope,parent,p,signal,write);
   return {root,scope,p,parent,before};
  }
  const editWrite={optionalFields:{overwriteToken:'string'},maxBytes:MAX_EDIT_JSON_BYTES};
  const unregister=registerOwnerRpc(ctx,'edit',{
   'file-work/edit-eligibility':{fields:{sessionId:'string',path:'string'},async handler({sessionId,path:input},signal,peer){
    signal=AbortSignal.any([signal,lifetime.signal,...(peer.signal?[peer.signal]:[])]);
    if(!bounded(sessionId,512)||!bounded(input,4096)||!peer?.id)throw rpcError('invalid-request');
    // Eligibility is advisory; the actual open repeats all checks and reads bytes.
    try {
     const {before}=await prepareSource(sessionId,input,signal,peer,true);
     return {eligible:!!before.info&&before.info.size<=MAX_TEXT_BYTES};
    } catch(error) {
     signal.throwIfAborted();
     return {eligible:false};
    }
   }},
   'file-work/edit-open':{fields:{sessionId:'string',path:'string'},async handler({sessionId,path:input},signal,peer){
    signal=AbortSignal.any([signal,lifetime.signal,...(peer.signal?[peer.signal]:[])]);
    const {root,scope,p,parent,before}=await prepareSource(sessionId,input,signal,peer,true);
    const doc=await readDocument(ctx.fs,scope,parent,p,signal,before);
    if(!doc) return missing(p);
    if(doc.replacementUnavailable)throw rpcError(doc.replacementUnavailable);
    signal.throwIfAborted();prune();
    return openState(peer,sessionId,scope,Object.freeze({path:p,parent,workspaceRoot:root}),doc);
   }},
   'file-work/edit-reopen':{fields:{sessionId:'string',path:'string',continuation:'string'},async handler({sessionId,path:p,continuation},signal,peer){
    prune();const c=continuations.get(continuation);
    if(!c||c.peer!==peer||c.sessionId!==sessionId||c.target.path!==p)throw rpcError('invalid-token');
    signal=AbortSignal.any([signal,lifetime.signal,...(peer.signal?[peer.signal]:[])]);
    await rootCheck(c,signal);
    await captureDirectory(c.scope,c.target.parent.path,signal,c.target.parent,true);
    const doc=await readDocument(ctx.fs,c.scope,c.target.parent,p,signal);
    signal.throwIfAborted();prune();
    if(continuations.get(continuation)!==c)throw rpcError('invalid-token');
    const prior=states.get(c.id);
    if(prior?.running)throw rpcError('unavailable');
    if(!doc)return missing(p);
    if(doc.replacementUnavailable)throw rpcError(doc.replacementUnavailable);
    if(prior)revoke(prior);
    const opened=openState(peer,sessionId,c.scope,c.target,doc);
    states.get(opened.id).continuation=continuation;
    continuations.set(continuation,{...c,id:opened.id});
    return opened;
   }},
   'file-work/edit-reload':{fields:{id:'string'},handler:withEditor(async(_payload,state,signal)=>{
    const {path:p,parent}=state.target;
    state.confirmation=null;
    const doc=await readDocument(ctx.fs,state.scope,parent,p,signal);
    if(!doc)return missing(p);
    if(doc.replacementUnavailable)throw rpcError(doc.replacementUnavailable);
    state.version=doc.version;state.digest=doc.digest;state.style=doc.style;
    return {path:p,text:doc.text,version:doc.version};
   })},
   'file-work/edit-release':{fields:{continuation:'string'},async handler({continuation},_signal,peer){
    prune();const c=continuations.get(continuation);
    if(c?.peer===peer){continuations.delete(continuation);const state=states.get(c.id);if(state)revoke(state);}
    return null;
   }},
   'file-work/edit-save':{...editWrite,fields:{id:'string',text:'string',baseVersion:'string'},handler:withEditor(async({text,baseVersion,overwriteToken},state,signal)=>{
    if(!bounded(baseVersion,1024))throw rpcError('invalid-request');
    const {path:p,parent,workspaceRoot}=state.target;
    const c=consume(state,overwriteToken,'changed',p,parent);
    const raw=encode(text,state.style);
    const current=await readDocument(ctx.fs,state.scope,parent,p,signal);
    if(!current)return missing(p);
    const expected=c??state;
    if(current.replacementUnavailable||baseVersion!==state.version||current.version!==expected.version||current.digest!==expected.digest)return conflict(state,'changed',p,parent,current);
    const result=await publish(state,p,parent,raw,current,'changed',signal,workspaceRoot);
    if(!result.status){state.version=result.version;state.digest=rawDigest(raw);}
    return result;
   })},
   'file-work/edit-list-folders':{fields:{id:'string'},optionalFields:{path:'string',useSessionRoot:'boolean'},handler:withEditor(async({path:p,useSessionRoot},state,signal)=>{
     if(useSessionRoot!==undefined&&(useSessionRoot!==true||p!==undefined))throw rpcError('invalid-request');
     p??=useSessionRoot?state.scope.root:state.target.parent.path;
    const sealed=state.confirmation;
    const prior=(p===state.target.parent.path?state.target.parent:undefined)??
     (sealed?.parent.path===p&&Date.now()<sealed.until?sealed.parent:undefined)??state.visited.get(p);
    if(prior)await captureDirectory(state.scope,p,signal,prior);
    const {folder,listing}=await listFolders(ctx,state.scope,p,signal);
    if(prior&&prior.identity!==folder.identity)throw rpcError('unsafe-path');
    state.visited.delete(p);state.visited.set(p,folder);
    if(state.visited.size>MAX_VISITED)state.visited.delete(state.visited.keys().next().value);
    return listing;
   })},
   'file-work/edit-save-as':{...editWrite,fields:{id:'string',directory:'string',name:'string',text:'string'},handler:withEditor(async({directory,name,text,overwriteToken},state,signal)=>{
    absoluteDirectory(directory);
    try {if(!bounded(name,180)||!name.trim()||/[\x00-\x1f<>:"|?*]|[. ]$/.test(name))throw new Error();validateName(name);} catch {throw rpcError('invalid-request');}
    const p=path.join(directory,name);
    const old=state.target;
    const sealed=state.confirmation;
    const prior=(directory===old.parent.path?old.parent:undefined)??
     (sealed?.parent.path===directory&&Date.now()<sealed.until?sealed.parent:undefined)??state.visited.get(directory);
    const parent=await captureDirectory(state.scope,directory,signal,prior,true);
    const raw=encode(text,state.style),c=consume(state,overwriteToken,'occupied',p,parent);
    const current=await readDocument(ctx.fs,state.scope,parent,p,signal);
    if(c&&!current)return missing(p);
    if(current&&(current.replacementUnavailable||!c||current.version!==c.version||current.digest!==c.digest))return conflict(state,'occupied',p,parent,current);
    const result=await publish(state,p,parent,raw,current,'occupied',signal,parent.path);
    if(result.status)return result;
    signal.throwIfAborted();
    state.target=Object.freeze({path:p,parent,workspaceRoot:parent.path});state.version=result.version;state.digest=rawDigest(raw);
    // Mint only after publication. This capability never leaves process memory or the editor occurrence.
    prune();continuations.delete(state.continuation);
    if(continuations.size>=MAX_CONTINUATIONS)continuations.delete(continuations.keys().next().value);
    const continuation=idOf();state.continuation=continuation;
    continuations.set(continuation,{id:state.id,peer:state.peer,sessionId:state.sessionId,
     scope:state.scope,target:state.target,until:Date.now()+CONTINUATION_TTL});
    return {...result,continuation};
   })},
   'file-work/edit-close':{fields:{id:'string'},handler:withEditor(null,{close:true})},
  });
  const timer=setInterval(prune,60_000);timer.unref?.();
  return async()=>{
   lifetime.abort();clearInterval(timer);continuations.clear();for(const state of states.values())revoke(state);
   try {await unregister();}finally{await Promise.allSettled(pending);}
  };
 },'file-work: editor Host lifetime');
}
