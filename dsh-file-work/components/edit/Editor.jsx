import React,{useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {basicSetup} from 'codemirror';
import {Annotation,Compartment,EditorState,Transaction} from '@codemirror/state';
import {EditorView} from '@codemirror/view';
import {javascript} from '@codemirror/lang-javascript';
import {json} from '@codemirror/lang-json';
import {markdown} from '@codemirror/lang-markdown';
import {SaveAsDialog} from './SaveAsDialog.jsx';
import {Modal} from './DialogShell.jsx';
import {saveIcon,toolIcon} from './toolbar-icons.jsx';

const language=name=>/\.json$/i.test(name)?json():/\.(md|markdown)$/i.test(name)?markdown():/\.(js|mjs|cjs|jsx)$/i.test(name)?javascript({jsx:true}):[];
const externalText=Annotation.define();
const theme=EditorView.theme({
 '&':{height:'100%',background:'transparent',color:'inherit'},
 '.cm-scroller':{overflow:'auto'},
 '.cm-gutters':{background:'var(--dsw-alias-bg-base)',color:'var(--dsw-alias-label-secondary)',borderColor:'var(--dsw-alias-border-l2)'},
 '.cm-panels':{background:'var(--dsw-alias-bg-base)',color:'inherit'},
 '.cm-activeLine,.cm-activeLineGutter':{background:'color-mix(in srgb, currentColor 7%, transparent)'},
 '.cm-cursor':{borderLeftColor:'currentColor'},
});
function Code({state,s,t,visible,wrap}){
 const mount=useRef(null),view=useRef(null),mode=useRef(null),readOnly=useRef(null),retry=useRef(null),wrapping=useRef(null);
 const [failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 useEffect(()=>{
  const parent=mount.current;
  if(!parent)return;
  const syntax=new Compartment(), lock=new Compartment(), dark=new Compartment(),lines=new Compartment();
  let editor;
  // Read only inherited theme values from our own editor mount.
  const syncTone=()=>{
   const darkMode=getComputedStyle(parent).colorScheme?.includes('dark')??false;
   if(editor.state.facet(EditorView.darkTheme)!==darkMode)editor.dispatch({effects:dark.reconfigure(EditorView.theme({}, {dark:darkMode}))});
  };
  try {
   const current=state.getSnapshot();
   editor=new EditorView({parent,state:EditorState.create({doc:current.text,extensions:[basicSetup,theme,
    syntax.of(language(current.name)),lock.of(EditorState.readOnly.of(current.busy??false)),dark.of([]),lines.of(wrap?EditorView.lineWrapping:[]),
    EditorView.contentAttributes.of({'aria-label':t('editor')}),
    EditorView.updateListener.of(update=>{if(update.docChanged&&!update.transactions.some(tr=>tr.annotation(externalText)))state.change(update.state.doc.toString());}),
    EditorState.transactionFilter.of(transaction=>transaction.docChanged&&state.getSnapshot().busy&&!transaction.annotation(externalText)?[]:transaction),
   ]})});
   syncTone();
   if(retry.current?.matches(':focus'))editor.focus();
  } catch {
   try {editor?.destroy();} catch { /* still show the draft if widget cleanup fails */ }
   parent.replaceChildren(); // Construction may have inserted DOM before throwing.
   setFailed(true);
   return;
  }
  mode.current=syntax;readOnly.current=lock;wrapping.current=lines;view.current=editor;
  setFailed(false);
  const timer=setInterval(syncTone,500);
  return ()=>{clearInterval(timer);view.current=null;editor.destroy();};
 },[state,t,attempt]);
 useEffect(()=>{
  const editor=view.current;
  if(editor&&editor.state.doc.toString()!==s.text)editor.dispatch({changes:{from:0,to:editor.state.doc.length,insert:s.text},
   annotations:[externalText.of(true),Transaction.addToHistory.of(false)]});
 },[s.text]);
 useEffect(()=>{view.current?.dispatch({effects:mode.current.reconfigure(language(s.name))});},[s.name]);
 useEffect(()=>{view.current?.dispatch({effects:readOnly.current.reconfigure(EditorState.readOnly.of(s.busy??false))});},[s.busy]);
 useEffect(()=>{if(visible)view.current?.requestMeasure();},[visible]);
 useEffect(()=>{view.current?.dispatch({effects:wrapping.current.reconfigure(wrap?EditorView.lineWrapping:[])});},[wrap]);
 return <>
  <div ref={mount} className="file-work-code"/>
  {failed&&<p role="alert">{t('unavailable')}</p>}
  {failed&&<button className="file-work-editor-action" type="button" ref={retry} onClick={()=>setAttempt(n=>n+1)}>{t('continue')}</button>}
  {failed&&<textarea className="file-work-code-fallback" aria-label={t('editor')} readOnly value={s.text}/>}
 </>;
}

export function Editor({state,visible,t,finish,copyError,renderFactorySlot,hasFolderTree,navigatorTabInfo,openFromNavigator,refreshShortcut}){
 const s=useSyncExternalStore(state.subscribe,state.getSnapshot),saveButton=useRef(null),[wrap,setWrap]=useState(false);
 const saveDisabled=s.busy||s.uncertain||!s.hasContext||s.diskText!==undefined;
 const close=()=>{if(state.attemptClose('button'))finish('button');};
 return <section className="file-work-editor">
  <header className="file-work-toolbar">
   <div className="file-work-path file-work-toolbar-path" title={s.path}>{s.path}</div>
   <div className="file-work-toolbar-tools">
    <button type="button" className="file-work-tool" aria-label={t('wrap')} aria-pressed={wrap} title={t(wrap?'wrapDisable':'wrapEnable')} onClick={()=>setWrap(v=>!v)}>{toolIcon(wrap?'nowrap-fill':'wrap-fill')}</button>
    <button type="button" className="file-work-tool" aria-label={t('reload')} title={t('reload')} aria-keyshortcuts={refreshShortcut?.aria} disabled={s.busy||!s.connected} onClick={()=>void state.reload()}>{toolIcon('refresh-outline')}</button>
    {navigatorTabInfo&&renderFactorySlot?.('sidebar.files.navigator.toggle',{useTabInfo:navigatorTabInfo})}
    <button type="button" className="file-work-tool" ref={saveButton} aria-label={t('saveAs')} title={t('saveAs')} disabled={saveDisabled} onClick={()=>state.beginSaveAs()}>{saveIcon()}</button>
    <button type="button" className="file-work-tool" aria-label={t('exit')} title={t('exit')} onClick={close} disabled={s.busy}>{toolIcon('close-outline')}</button>
   </div>
  </header>
  {s.busy&&<p role="status">{t('working')}</p>}
  {s.uncertain&&<div role="alert">
   <p>{t('checkOutcome')}</p><p className="file-work-path">{s.attemptedPath}</p>
   <button className="file-work-editor-action" type="button" disabled={s.busy} onClick={()=>state.acknowledgeOutcome()}>{t('checkedOutcome')}</button>
  </div>}
  {s.status==='failure'&&s.error!=='outcome-unknown'&&<p role="alert">{copyError(t,s.error)}</p>}
  {!s.hasContext&&s.connected&&<button className="file-work-editor-action" type="button" disabled={s.busy} onClick={()=>void state.reopen()}>{t('reopen')}</button>}
  {s.watchUnavailable&&s.connected&&<p role="status">{t('watchUnavailable')}</p>}
  {s.status==='missing'&&<p role="alert">{t('missing')}</p>}
  <div className="file-work-editor-row" data-files-navigator-row>
   <div className="file-work-editor-document">{s.initialized&&<Code state={state} s={s} t={t} visible={visible} wrap={wrap}/>}</div>
   {navigatorTabInfo&&renderFactorySlot?.('sidebar.files.navigator',{useTabInfo:navigatorTabInfo,page:false,onOpen:openFromNavigator})}
  </div>
  {s.status==='save-as'&&<SaveAsDialog s={s} state={state} t={t} error={copyError} visible={visible}
    renderFactorySlot={renderFactorySlot} hasFolderTree={hasFolderTree} onSaved={s.closeSource?()=>finish(s.closeSource):undefined}
     onDismiss={s.closeSource?()=>saveButton.current?.focus():undefined}/>}
   {visible&&s.status==='changed'&&s.diskText!==undefined&&<Modal label={t('warning')} closeLabel={t('close')}
    onCancel={()=>{}} closeDisabled footer={<button type="button" className="file-work-dialog-primary" data-initial-focus onClick={()=>state.acceptReconcile()}>{t('reviewed')}</button>}>
    <p role="alert">{t('reconcile')}</p><p className="file-work-path">{s.path}</p><pre className="file-work-disk">{s.diskText}</pre>
   </Modal>}
  {visible&&s.status==='close-confirm'&&<Modal label={t('unsaved')} closeLabel={t('close')} onCancel={()=>state.cancelClose()} closeDisabled={s.busy} focusClose
   footer={<><button type="button" className="file-work-dialog-danger" disabled={s.busy} onClick={()=>finish(s.closeSource)}>{t('discard')}</button>
    <button type="button" className="file-work-dialog-primary" disabled={saveDisabled} onClick={()=>state.beginSaveAs(s.closeSource)}>{t('save')}</button></>}>
   <p className="file-work-path">{s.path}</p>
  </Modal>}
 </section>;
}
