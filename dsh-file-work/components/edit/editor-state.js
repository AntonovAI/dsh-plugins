const nameOf = path => path.slice(path.lastIndexOf('/') + 1);

/** An occurrence owns one draft and at most one Host context. No operation retries a write. */
export function createEditorState({file, rpc, generation}) {
 const listeners = new Set();
 let snapshot = {status:'failure', error:'reopenRequired', path:file.path, name:nameOf(file.path),
  text:'', uncertain:false, initialized:false, dirty:false, hasContext:false, connected:generation !== undefined};
 let observation,observationSerial=0;
  let base = '', observedVersion, version, id, continuation, operation, disposed = false, closeSource, resumeStatus, saveAsTarget;
 const update = patch => {
  snapshot = {...snapshot,...patch};
   snapshot.tabMarker=observation?.kind==='missing'?'removed':observation?.kind==='present'&&snapshot.acceptedVersion!==undefined&&observation.version!==snapshot.acceptedVersion?'changed':snapshot.dirty?'dirty':undefined;
  for (const listener of listeners) listener();
 };
 const idle = () => snapshot.dirty ? 'dirty' : 'clean';
 const forget = () => {operation?.controller.abort(); operation=undefined; id=undefined; version=undefined; saveAsTarget=undefined; closeSource=undefined;};
 const release = held => {
  if(held) try {void Promise.resolve(rpc('close',{id:held})).catch(()=>{});} catch { /* bounded Host lease */ }
 };
  function observeFile({path,generation:frameGeneration,result}){
   if(disposed||generation===undefined||generation!==frameGeneration||snapshot.path!==path||!snapshot.initialized)return;
   if(result.kind==='unavailable'){if(!snapshot.watchUnavailable)update({watchUnavailable:true});return;}
   observation=result;observationSerial++;
   const conflict=snapshot.conflict;
   const changed=conflict?.overwriteToken&&conflict.path===path&&(result.kind==='missing'||result.version!==conflict.version);
   if(changed)saveAsTarget=undefined;
   update({watchUnavailable:false,exists:result.kind!=='missing',...(result.kind==='present'&&snapshot.status==='missing'?{status:idle()}:{}),...(changed?{conflict:undefined,error:'confirmAgain'}:{})});
  }
  function connectionChanged(next) {
  if(disposed || next===generation) return;
  const interrupted=operation?.write===true;
  const attemptedPath=operation?.target??snapshot.attemptedPath;
  generation=next; forget();
  update({connected:generation!==undefined,hasContext:false,status:'failure',
   error:interrupted||snapshot.uncertain?'outcome-unknown':'reopenRequired',attemptedPath,closeSource:undefined,
   uncertain:interrupted||snapshot.uncertain,
   conflict:undefined,diskText:undefined,folders:undefined,busy:false,writing:false,folderError:undefined});
 }
 async function request(op, fields, success, failure, stale) {
  if(disposed||operation||generation===undefined) return false;
  const write=op==='save-as';
  const target=write?`${fields.directory.replace(/\/$/,'')}/${fields.name}`:undefined;
  const current={controller:new AbortController(),write,target};operation=current;
  update({busy:true,writing:write});
  try {
   const value=await rpc(op, fields, current.controller.signal);
   if(disposed||operation!==current){stale?.(value);return false;}
   return success(value);
  } catch(error) {
   if(disposed||operation!==current)return false;
   failure(error?.code);return false;
  } finally {
   if(operation===current){operation=undefined;update({busy:false,writing:false});}
  }
 }
  function applyRead(value,{checkVersion,context=false}={}){
   if(value.status==='missing'){observation={kind:'missing'};update({status:'missing',exists:false,error:undefined,diskText:undefined});return false;}
   if(context)id=value.id;
   observation={kind:'present',version:value.version};
   version=value.version;
   const text=snapshot.dirty?snapshot.text:value.text;
   const diverged=base!==value.text||(checkVersion&&observedVersion!==value.version);
   const diskText=snapshot.dirty&&diverged&&text!==value.text?value.text:undefined;
   if(diskText===undefined){base=value.text;observedVersion=value.version;}
   const dirty=text!==base;
   update({initialized:true,hasContext:true,path:value.path,name:nameOf(value.path),exists:true,text,diskText,
    acceptedVersion:observedVersion,dirty,status:diskText!==undefined?'changed':dirty?'dirty':'clean',error:undefined});
   return true;
  }
  function reopen() {
   if(id || operation || generation===undefined) return Promise.resolve(false);
   const readGeneration=generation;
   const fields={sessionId:file.sessionId,path:snapshot.path};
   return request(continuation?'reopen':'open',continuation?{...fields,continuation}:fields,
    value=>applyRead(value,{checkVersion:Boolean(continuation),context:true}),
    code=>update({status:'failure',error:code??'failure',exists:undefined}),value=>{
     if(generation===readGeneration)release(value?.id);
    });
  }
  function reload(){
   if(operation||['save-as','close-confirm'].includes(snapshot.status)||snapshot.diskText!==undefined)return Promise.resolve(false);
   if(!id)return reopen();
   return request('reload',{id},value=>applyRead(value,{checkVersion:true}),code=>{
    if(code==='invalid-token'){id=undefined;version=undefined;}
    update({status:'failure',hasContext:!!id,error:code??'failure'});
   });
  }
 function write(fields, token) {
  if(!id||operation||snapshot.uncertain||snapshot.diskText!==undefined)return Promise.resolve(false);
  const text=snapshot.text,held=id,atStart=observationSerial;
  update({error:undefined,conflict:undefined});
  return request('save-as',{id,text,...fields,...(token===undefined?{}:{overwriteToken:token})},value=>{
   const intervened=value.path===snapshot.path&&observationSerial!==atStart;
   const mismatched=intervened&&(observation?.kind!=='present'||observation.version!==value.version);
   if(value.status){
    if(value.overwriteToken&&mismatched){saveAsTarget=undefined;update({conflict:undefined,error:'confirmAgain'});}
    else update({conflict:value});
    return false;
   }
   continuation=value.continuation;
   if(!mismatched)observation={kind:'present',version:value.version};
   base=text;version=observedVersion=value.version;saveAsTarget=undefined;closeSource=undefined;
   update({status:'clean',dirty:false,path:value.path,name:nameOf(value.path),exists:observation?.kind!=='missing',folders:undefined,closeSource:undefined,acceptedVersion:value.version,watchRevision:mismatched?(snapshot.watchRevision??0)+1:snapshot.watchRevision});
   return true;
  },code=>{
   if(!code||code==='outcome-unknown'||code==='invalid-token') {
    id=undefined;version=undefined;saveAsTarget=undefined;closeSource=undefined;release(held);
    update({status:'failure',error:code??'outcome-unknown',hasContext:false,exists:undefined,folders:undefined,closeSource:undefined,
     uncertain:code!=='invalid-token',attemptedPath:code==='invalid-token'?undefined:operation.target});
   } else update({error:code});
  });
 }
 function listFolders(fields){
  if(!id||snapshot.status!=='save-as'||operation)return Promise.resolve(false);
  update({folderError:undefined});
  return request('list-folders',{id,...fields},folders=>{update({folders});return true;},code=>{
    if(code==='invalid-token'){
     id=undefined;version=undefined;saveAsTarget=undefined;closeSource=undefined;
     update({status:'failure',hasContext:false,error:code,closeSource:undefined,folders:undefined,conflict:undefined});
    }else update({folderError:code??'failure'});
   });
 }
 const api={
  getSnapshot:()=>snapshot,
  subscribe(listener){listeners.add(listener);return ()=>listeners.delete(listener);},
  connectionChanged,reopen,reload,observeFile,
  acknowledgeOutcome(){
   if(snapshot.uncertain&&!operation)update({uncertain:false,attemptedPath:undefined,
    error:snapshot.error==='outcome-unknown'?(id?undefined:'reopenRequired'):snapshot.error});
  },
  change(text){
   if(!snapshot.initialized||operation)return;
   update({text,dirty:text!==base,...(['clean','dirty'].includes(snapshot.status)?{status:text===base?'clean':'dirty'}:{})});
  },
  acceptReconcile(){if(snapshot.diskText!==undefined){base=snapshot.diskText;observedVersion=version;update({diskText:undefined,acceptedVersion:observedVersion,dirty:snapshot.text!==base,status:snapshot.text===base?'clean':'dirty'});}},
  beginSaveAs(source){
   if(!id||operation||snapshot.uncertain||snapshot.diskText!==undefined||snapshot.status==='save-as')return false;
   if(source!==undefined&&(snapshot.status!=='close-confirm'||source!==closeSource))return false;
   closeSource=source;saveAsTarget=undefined;
   update({status:'save-as',closeSource:source,conflict:undefined,error:undefined,folders:undefined,folderError:undefined});return true;
  },
  listFolders(path){return listFolders(path===undefined?{}:{path});},
  listSessionFolders(){return listFolders({useSessionRoot:true});},
  saveAs(directory,name,token){
   if(snapshot.status!=='save-as'||operation)return Promise.resolve(false);
   const conflict=snapshot.conflict;
   if(token===undefined ? conflict!==undefined : (!token||token!==conflict?.overwriteToken||
    directory!==saveAsTarget?.directory||name!==saveAsTarget?.name))return Promise.resolve(false);
   saveAsTarget={directory,name};
   return write({directory,name},token);
  },
  attemptClose(source){
   if(operation)return false;
   if(!snapshot.dirty)return true;
   if(snapshot.status!=='close-confirm'){resumeStatus=snapshot.status;closeSource=source;update({status:'close-confirm',closeSource});}
   return false;
  },
  cancelClose(){if(snapshot.status==='close-confirm'){closeSource=undefined;update({status:resumeStatus,closeSource:undefined});}},
  discard(){if(snapshot.status==='close-confirm'&&!operation)update({text:base,dirty:false,status:'clean',conflict:undefined,diskText:undefined});},
  dismiss(){
   if(operation)return;
   saveAsTarget=undefined;closeSource=undefined;
   update({closeSource:undefined,status:snapshot.diskText!==undefined?'changed':idle(),error:undefined,conflict:undefined,folders:undefined,folderError:undefined});
  },
  clearSaveAsConflict(){if(snapshot.status==='save-as'&&!operation){saveAsTarget=undefined;update({conflict:undefined,error:undefined});}},
  dispose(){
    if(disposed)return;disposed=true;const held=id,key=continuation;continuation=undefined;forget();release(held);
    if(key)try {void Promise.resolve(rpc('release',{continuation:key})).catch(()=>{});} catch { /* bounded Host continuation */ }
    listeners.clear();
   },
 };
 return api;
}
