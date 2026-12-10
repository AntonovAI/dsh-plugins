import React, {useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react';
import {createEditorState} from './editor-state.js';
import {Editor} from './Editor.jsx';
import {Modal} from './DialogShell.jsx';
import {editIcon} from './toolbar-icons.jsx';
import en from './locale/editor.en.json';
import ru from './locale/editor.ru.json';
import css from './editor.css';

const id='dsh-file-work-edit', kind='file-work-editor', ns='fileWorkEdit';
const action='sidebar.right.tab.document.action', body='sidebar.right.pane.tab', title=`${body}.title`;
const preview='@deepseek-ai/dsh-client-ui-sidebar-documentpreview/';
const treeName='sidebar.files.tree';
const prefix='dsh-resource://file/session/';
// Session subset of the rc.5 file address grammar; do not normalize decoded paths with URL.
function parse(address){
 if(!address?.startsWith(prefix))return;
 try {
  const [session,...segments]=address.slice(prefix.length).split(/[?#]/,1)[0].split('/');
  if(session&&segments.length&&segments.join('/'))return {sessionId:decodeURIComponent(session),path:segments.map(decodeURIComponent).join('/')};
 } catch { /* malformed resource; no edit action */ }
}
const segment=value=>encodeURIComponent(value).replace(/%3A/gi,':');
const addressOf=(session,path)=>`${prefix}${segment(session)}/${path.split('/').map(segment).join('/')}`;
// rc.5 also uses getRandomValues because randomUUID requires a secure context.
const newDraftKey=()=>Array.from(globalThis.crypto.getRandomValues(new Uint8Array(32)),
 byte=>byte.toString(16).padStart(2,'0')).join('');
const veto=new Error('File Work: finish closing the editor in its pane.');
export const inject=['connection','locale','slots','sidebarRight','sidebarRightTabs'];

export function apply(ctx){
 const drafts=new Map(), bySignal=new WeakMap(), opening=new Map();
 const generation=ctx.connection.generation;
 let generationId=generation.getSnapshot()?.id, unloaded=false;
 const t=ctx.locale.bind(ns);
 const keyOf=(session,tabId)=>JSON.stringify([session,tabId]);
 async function rpc(op,data,signal){
  const result=await ctx.connection.rpc.call('/api',`file-work/edit-${op}`,data,signal);
  if(!result?.ok)throw Object.assign(new Error('File Work editor request failed'),{code:result?.error?.code?.replace(/^file-work\//,'')});
  return result.value;
 }
 function release(entry){
  if(!drafts.delete(entry.key))return;
  if(entry.occurrence) bySignal.delete(entry.occurrence);
  entry.occurrence?.removeEventListener('abort',entry.abort);
  entry.stopWatch?.();
  entry.state.dispose();
 }
 ctx.effect(()=>{
  const stop=generation.subscribe(()=>{
   generationId=generation.getSnapshot()?.id;
   for(const entry of drafts.values())entry.state.connectionChanged(generationId);
  });
  return ()=>{unloaded=true;stop();for(const entry of drafts.values())release(entry);opening.clear();};
 },'File Work editor drafts');
 ctx.effect(()=>ctx.locale.register(ns,{en,ru}),'File Work editor copy');
 ctx.effect(()=>ctx.sidebarRightTabs.register({id,kind,multiple:true,keepMounted:true,title:()=>t('editor')}),'File Work editor kind');
 ctx.effect(()=>ctx.sidebarRight.registerCloseHandler(kind,(session,tab)=>{
  const entry=[...drafts.values()].find(d=>d.session===session&&d.tabId===tab.id);
  if(entry&&!entry.finishing&&!entry.state.attemptClose('native')){
   if(ctx.sidebarRight.mounted.getSnapshot()===session)ctx.sidebarRight.focus?.(tab.id);
   throw veto;
  }
 }),'File Work editor close guard');

 function Action({useTabInfo,sessionId}){
  const {tab}=useTabInfo(), file=parse(tab.contentId);
  const [busy,setBusy]=useState(false),[error,setError]=useState(undefined),[eligible,setEligible]=useState(undefined);
  const connected=useSyncExternalStore(generation.subscribe,generation.getSnapshot);
  const currentGeneration=connected?.id, revision=tab.navigation?.revision;
  const identity={sessionId,contentId:tab.contentId,revision,signal:tab.signal,id:tab.id,generation:currentGeneration,visible:tab.visible};
  const active=useRef(undefined);
  const live=useRef({identity,epoch:0});
  const prior=live.current.identity;
  if(prior.signal!==identity.signal||prior.id!==identity.id||prior.sessionId!==identity.sessionId||prior.contentId!==identity.contentId||prior.revision!==identity.revision||prior.generation!==identity.generation||prior.visible!==identity.visible)live.current={identity,epoch:live.current.epoch+1};
  const epoch=live.current.epoch;
  const same=token=>!!token&&active.current===token&&!unloaded&&!identity.signal.aborted&&live.current.epoch===epoch&&generationId===identity.generation&&identity.visible!==false;
  useLayoutEffect(()=>{
   setEligible(undefined);setError(undefined);setBusy(false);
   if(!file||currentGeneration===undefined||tab.visible===false||tab.signal.aborted)return;
   const token={};active.current=token;
   const controller=new AbortController();
   const abort=()=>controller.abort();tab.signal.addEventListener('abort',abort,{once:true});
   rpc('eligibility',file,controller.signal).then(result=>{
    if(!controller.signal.aborted&&same(token))setEligible({identity,epoch,token,allowed:result?.eligible===true});
   }).catch(()=>{});
   return ()=>{if(active.current===token)active.current=undefined;controller.abort();tab.signal.removeEventListener('abort',abort);const openingKey=keyOf(sessionId,tab.id),entry=opening.get(openingKey);if(entry&&!entry.replacing){opening.delete(openingKey);release(entry);}};
  },[sessionId,tab.id,tab.contentId,revision,tab.signal,currentGeneration,tab.visible]);
  const allowed=eligible?.allowed&&eligible.epoch===epoch&&eligible.identity.sessionId===sessionId&&eligible.identity.contentId===tab.contentId&&eligible.identity.revision===revision&&eligible.identity.signal===tab.signal&&eligible.identity.id===tab.id&&eligible.identity.generation===currentGeneration&&tab.visible!==false;
  const token=eligible?.token;
  if(!file||!allowed||!same(token))return null;
  async function open(){
   const openingKey=keyOf(sessionId,tab.id);
   if(!same(token)||opening.has(openingKey))return;
   setError(undefined);setBusy(true);
   let entry, cancel;
   try {
    const key=newDraftKey();
    const state=createEditorState({file,rpc,generation:generationId});
    entry={key,state,file,session:sessionId};
    drafts.set(key,entry);opening.set(openingKey,entry);
    cancel=()=>{if(!entry.replacing)release(entry);};
    tab.signal.addEventListener('abort',cancel,{once:true});
    const ok=await state.reopen();
    if(!same(token))return;
    if(!ok||!state.getSnapshot().hasContext){setError(state.getSnapshot().error??'missing');return;}
    entry.replacing=true;
    tab.actions.openTab(kind,{replaceTab:true,params:{draftKey:key}});
    // Navigation is synchronous. If no tab was replaced, this draft has no owner.
    if(!tab.signal.aborted)release(entry);
    else if(ctx.sidebarRight.tabsIn&&ctx.sidebarRight.tabDomain){
     for(const candidate of ctx.sidebarRight.tabsIn(sessionId)){
      if(candidate.kind!==kind)continue;
      const occurrence=ctx.sidebarRight.tabDomain.occurrence(sessionId,candidate);
      if(occurrence.navigation.getSnapshot().params?.draftKey===key){bindOccurrence(entry,candidate.id,occurrence.signal);break;}
     }
     if(!entry.occurrence)release(entry);
    }
   } catch {if(same(token))setError('failure');if(entry)release(entry);}
   finally {
    if(cancel)tab.signal.removeEventListener('abort',cancel);
    if(opening.get(openingKey)===entry)opening.delete(openingKey);
    if(entry&&!entry.replacing)release(entry);
    if(same(token))setBusy(false);
   }
  }
  return <><button type="button" className="file-work-edit-action" aria-label={t('edit')} title={t('edit')} disabled={busy} onClick={open}>{editIcon()}</button>
   {error&&<Modal label={t('openError')} closeLabel={t('close')} restoreFocus={()=>same(token)} onCancel={()=>setError(undefined)}
    footer={<button type="button" data-initial-focus onClick={()=>setError(undefined)}>{t('close')}</button>}>
    <p role="alert">{copyError(t,error)}</p></Modal>}</>;
 }
 function watchCurrentFile(entry){
  let watchedPath,watchedGeneration,watchedRevision,unsubscribe,releaseState,lastFrame,epoch=0;
  const state=entry.state;
  function sync(){
   const {path,connected,watchRevision}=state.getSnapshot(),g=generationId;
   if(watchedPath===path&&watchedGeneration===g&&watchedRevision===watchRevision)return;
   const ticket=++epoch;unsubscribe?.();unsubscribe=undefined;
   watchedPath=path;watchedGeneration=g;watchedRevision=watchRevision;
   if(!connected||g===undefined)return;
   const address=addressOf(entry.file.sessionId,path);
   // The stock parser ignores the query; use two address keys to request a fresh stat after an ambiguous commit.
   const source=ctx.get?.('resources')?.source(watchRevision===undefined?address:`${address}?file-work-observe=${watchRevision%2}`);
   if(!source){state.observeFile({path,generation:g,result:{kind:'unavailable'}});return;}
   const initial=source.getSnapshot();
   const receive=()=>{
    const frame=source.getSnapshot();
    if(ticket!==epoch||entry.occurrence?.aborted||frame===lastFrame)return;
    lastFrame=frame;
    const result=frame.status==='live'&&frame.value?.absolutePath===path&&typeof frame.value.version==='string'?{kind:'present',version:frame.value.version}:
     frame.status==='failed'&&frame.failure?.code==='workspace-file/not-found'?{kind:'missing'}:
     frame.status==='none'||frame.status==='failed'||frame.status==='live'?{kind:'unavailable'}:undefined;
    if(result)state.observeFile({path,generation:g,result});
   };
   lastFrame=initial.status==='live'||initial.status==='failed'?initial:undefined;
   unsubscribe=source.subscribe(receive);
   receive();
  }
  releaseState=state.subscribe(sync);sync();
  return ()=>{++epoch;releaseState();unsubscribe?.();};
 }

 function bindOccurrence(entry,tabId,signal){
  if(entry.occurrence||signal.aborted)return;
  entry.tabId=tabId;entry.occurrence=signal;entry.abort=()=>release(entry);
  bySignal.set(signal,entry);entry.stopWatch=watchCurrentFile(entry);signal.addEventListener('abort',entry.abort,{once:true});
 }
 function lookup(tab,session){
  const entry=bySignal.get(tab.signal)??drafts.get(tab.navigation.params?.draftKey);
  return entry?.session===session&&(!entry.occurrence||entry.occurrence===tab.signal)?entry:undefined;
 }
 // Read the public declaration snapshot, not renderer function truthiness.
 function hasFolderTree(){
  try {return ctx.slots.snapshot(`factory:${treeName}`).some(node=>node.type==='factory'&&node.name===treeName);}
  catch {return false;}
 }
 function Body({useTabInfo,sessionId,renderFactorySlot}){
  const {tab}=useTabInfo();
  const entry=lookup(tab,sessionId);
  useEffect(()=>{
   if(!entry||entry.occurrence||tab.signal.aborted)return;
   bindOccurrence(entry,tab.id,tab.signal);
   // The occurrence's signal, not React unmount or visibility, owns the draft.
  },[entry,tab.id,tab.signal]);
  useEffect(()=>{
   if(!entry||!tab.actions?.bindCommands)return;
   return tab.actions.bindCommands({refresh:()=>{if(!tab.signal.aborted&&tab.visible!==false)void entry.state.reload();}});
  },[entry,tab.actions,tab.signal,tab.visible]);
  if(!entry)return <section className="file-work-editor"><p>{t('lostDraft')}</p><button type="button" onClick={()=>tab.actions.close()}>{t('exit')}</button></section>;
  function finish(source){
   if(tab.signal.aborted||ctx.sidebarRight.mounted.getSnapshot()!==sessionId)return;
   entry.finishing=true;
   try {
    const {path,exists}=entry.state.getSnapshot();
    if(source!=='native'&&exists===true)ctx.sidebarRight.openResource(addressOf(entry.file.sessionId,path),{kind:'text',replaceTab:tab.id,revealIfOpened:false});
    else tab.actions.close();
   } finally {entry.finishing=false;}
  }
  return <Editor state={entry.state} visible={tab.visible} t={t} copyError={copyError} finish={finish}
    renderFactorySlot={renderFactorySlot} hasFolderTree={hasFolderTree} refreshShortcut={tab.refreshShortcut}
   navigatorTabInfo={()=>{const info=useTabInfo();return {...info,tab:{...info.tab,contentId:addressOf(entry.file.sessionId,entry.state.getSnapshot().path)}};}}
   openFromNavigator={address=>{if(!tab.signal.aborted&&tab.visible!==false)tab.actions?.openResource?.(address,{replaceTab:false,revealIfOpened:true});}}/>;
 }
 function Chip({useTabInfo,sessionId}){
  const {tab}=useTabInfo();const entry=lookup(tab,sessionId);
  return entry?<DraftTitle state={entry.state}/>:t('editor');
 }
 function DraftTitle({state}){
  const {name,tabMarker}=useSyncExternalStore(state.subscribe,state.getSnapshot);
  return <span className="file-work-tab-name" title={name}>{tabMarker&&<span className="file-work-tab-dot" data-marker={tabMarker} role="img" title={t(tabMarker==='changed'?'diskChanged':tabMarker)} aria-label={t(tabMarker==='changed'?'diskChanged':tabMarker)}/>}<span>{name}</span></span>;
 }
 for(const name of ['text','code','markdown','html']){
  ctx.effect(()=>ctx.slots.inject(action,()=>ctx.slots.register({name:action,key:preview+name},Action)));
 }
 for(const [name,component] of [[body,Body],[title,Chip]]){
  ctx.effect(()=>ctx.slots.inject(name,()=>ctx.slots.register({name,key:id},component)));
 }
 ctx.effect(()=>ctx.slots.inject('shell.overlay',()=>ctx.slots.register({name:'shell.overlay',id:`${id}.styles`},()=> <style>{css}</style>)));
}

export function copyError(t,error){return t(typeof error==='string'&&Object.hasOwn(en,error)?error:'failure');}
