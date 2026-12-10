import React,{useEffect,useRef,useState} from 'react';
import {Modal} from './DialogShell.jsx';

// The native outlet subscribes to its definition. Its documented fallback wakes
// the outer dialog when the provider disappears (or comes back) independently.
function MissingTree({notify}){
 useEffect(()=>{notify(true);return ()=>notify(false);},[notify]);
 return null;
}

export function SaveAsDialog({state,s,t,error,visible,renderFactorySlot,hasFolderTree,onSaved,onDismiss}){
 const [name,setName]=useState(s.name), nameNow=useRef(s.name);
 const [view,setView]=useState(null), viewNow=useRef(null), active=useRef(false), lastListing=useRef(null);
 const [missing,setMissing]=useState(false), options=useRef(null);
 options.current??={fallback:<MissingTree notify={setMissing}/>};
 const conflict=s.conflict;
 const available=()=>typeof renderFactorySlot==='function'&&hasFolderTree?.()===true;
 function show(next){viewNow.current=next;setView(next);}
 async function browse(path,levels=[],keys=[],sessionRoot=false){
  const current=state.getSnapshot();
  if(!active.current||current.status!=='save-as'||current.busy)return;
  const pending={path,levels,keys,sessionRoot};
  show(pending);
  state.clearSaveAsConflict();
  const ok=await (sessionRoot?state.listSessionFolders():state.listFolders(path));
  if(!active.current||viewNow.current!==pending)return;
  const live=state.getSnapshot(), folders=live.folders;
  if(live.status!=='save-as')return;
  if(ok&&folders&&(path===undefined||folders.path===path)){
   lastListing.current=folders;
   show({path:folders.path,levels:[...levels,folders],keys,listed:folders});
  }else show({...pending,failed:true});
 }
 useEffect(()=>{
  active.current=true;
  if(!viewNow.current)void browse();
  return ()=>{active.current=false;};
 },[state]);
 const folders=view?.listed;
 const declared=available();
 const ready=Boolean(visible&&declared&&!missing&&!s.busy&&!s.folderError&&folders&&!folders.browseOnly&&s.folders===folders&&name);
 async function save(token){
  const live=state.getSnapshot();
  if(!ready||!active.current||!available()||viewNow.current!==view||nameNow.current!==name||
   live.status!=='save-as'||live.busy||live.folderError||live.folders!==folders||live.conflict!==conflict)return;
  if(await state.saveAs(folders.path,name,token))onSaved?.();
 }
 const cancel=()=>{if(active.current&&state.getSnapshot().status==='save-as'&&!state.getSnapshot().busy){state.dismiss();onDismiss?.();}};
 const canRenderTree=typeof renderFactorySlot==='function';
 const entries=[], directories={}, targets=new Map();
 const levels=view?.levels??[],keys=view?.keys??[];
 // Only the visible branch is retained. The Factory sees synthetic slash keys,
 // never Host paths (which may have different separators or a volume root).
 for(const [index,level] of levels.entries()){
  const root=index===0?'':keys[index-1];
  if(level.truncated)directories[root]={truncated:true};
  for(const entry of level.entries){
   if(entry.kind!==undefined&&entry.kind!=='directory')continue;
   const path=(root?`${root}/`:'')+entry.name.replaceAll('%','%25').replaceAll('/','%2F');
   entries.push({path,name:entry.name,meta:{kind:'directory',hidden:entry.hidden}});
   targets.set(path,{entry,index});
  }
 }
 if(!folders){
  const key=keys.at(-1)??'';
  directories[key]=s.busy?{loading:true}:{omitted:'unmatched'};
 }
 const treeInput={root:'',entries,expanded:keys,directories,onOpen:()=>{},onToggle(entry,expanded){
  const target=targets.get(entry.path);
  if(!visible||!target||!active.current||!available()||viewNow.current!==view||state.getSnapshot().busy)return;
  const {entry:folder,index}=target;
  if(expanded)void browse(folder.path,levels.slice(0,index+1),[...keys.slice(0,index),entry.path]);
  else show({...view,levels:levels.slice(0,index+1),keys:keys.slice(0,index)});
 }};
 const parent=lastListing.current?.crumbs.at(-2)?.path;
 function navigate(path){
  if(visible&&viewNow.current===view)void browse(path);
 }
 return <Modal label={t('saveAs')} closeLabel={t('close')} onCancel={cancel} closeDisabled={s.busy} active={visible}
  footer={<>
   <button type="button" onClick={cancel} disabled={s.busy}>{t('cancel')}</button>
   {conflict?<>
    {conflict.status==='missing'&&<button type="button" disabled={s.busy} onClick={()=>state.clearSaveAsConflict()}>{t('reviewTarget')}</button>}
     {conflict.overwriteToken&&<button type="button" className="file-work-dialog-danger" disabled={!ready} onClick={()=>save(conflict.overwriteToken)}>{t('overwrite')}</button>}</>:
    <button type="button" className="file-work-dialog-primary" disabled={!ready} onClick={()=>save()}>{t('save')}</button>}
  </>}>
  {/* No form: neither Enter in the name field nor native tree keys imply Save. */}
  <div className="file-work-save-fields">
   <label>{t('fileName')} <input data-initial-focus value={name} onChange={event=>{
    nameNow.current=event.target.value;setName(nameNow.current);state.clearSaveAsConflict();
   }} maxLength={180} readOnly={Boolean(s.writing)}/></label>
   <div>
     {s.path&&<p className="file-work-path file-work-selected-folder">{view?.path??(s.path.slice(0,s.path.lastIndexOf('/'))||'/')}</p>}
     {folders?.browseOnly&&<p>{t('chooseFolder')}</p>}
     <div className="file-work-folder-tree" aria-busy={Boolean(s.busy)}>
      <button type="button" className="file-work-folder-up" disabled={s.busy||parent===undefined} onClick={()=>navigate(parent)}>{t('up')}</button>
     {canRenderTree&&renderFactorySlot('sidebar.files.tree',treeInput,options.current)}
     {(!declared||missing)&&<p role="alert">{t('folderTreeUnavailable')}</p>}
    </div>
    {folders?.truncated&&<p>{t('truncated')}</p>}
   </div>
   {s.busy&&<p role="status">{t('working')}</p>}
   {(s.folderError||view?.failed)&&<p role="alert">{error(t,s.folderError)} <button type="button" disabled={s.busy} onClick={()=>view?.sessionRoot?void browse(undefined,[],[],true):navigate(view?.path)}>{t('retryFolder')}</button> {!lastListing.current&&!view?.sessionRoot&&<button type="button" disabled={s.busy} onClick={()=>void browse(undefined,[],[],true)}>{t('sessionFolder')}</button>} {lastListing.current&&<button type="button" disabled={s.busy} onClick={()=>navigate(lastListing.current.path)}>{t('returnFolder')}</button>}</p>}
   {s.error&&<p role="alert">{error(t,s.error)}</p>}
   {conflict&&<div role="alert"><p>{t(conflict.replacementUnavailable?'cannotReplace':conflict.status==='missing'?'targetMissing':'occupied')}</p></div>}
  </div>
 </Modal>;
}
