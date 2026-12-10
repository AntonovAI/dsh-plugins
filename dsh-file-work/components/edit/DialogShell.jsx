import React,{useEffect,useRef} from 'react';

// Native dialog owns modality; all focus queries are scoped to this plugin's dialog.
export function Modal({label,closeLabel,onCancel,children,footer,active=true,closeDisabled=false,restoreFocus,focusClose=false}){
 const ref=useRef(null),restore=useRef(restoreFocus);restore.current=restoreFocus;
 useEffect(()=>{
  if(!active)return;
  const node=ref.current;
  const previous=node.ownerDocument.activeElement;
  node.showModal();
  (node.querySelector('[data-initial-focus]:not(:disabled)')??node).focus();
  return ()=>{node.close();if(previous?.isConnected&&(!restore.current||restore.current()))previous.focus();};
 },[active]);
 const cancel=()=>{if(!closeDisabled)onCancel();};
 return <dialog ref={ref} className="file-work-dialog" aria-label={label} onCancel={event=>{event.preventDefault();cancel();}}
  onKeyDown={event=>{
   if(event.key!=='Tab'&&event.key!=='Escape')return;
   event.stopPropagation();
   if(event.key==='Tab'){
    const nodes=[...event.currentTarget.querySelectorAll('button:not(:disabled), input:not(:disabled), [href], [tabindex="0"]')];
    const at=nodes.indexOf(event.currentTarget.ownerDocument.activeElement);
    if(at<0||(!event.shiftKey&&at===nodes.length-1)||(event.shiftKey&&at===0)){
     event.preventDefault();(nodes[event.shiftKey?nodes.length-1:0]??event.currentTarget).focus();
    }
   }
  }}>
  <header className="file-work-dialog-header"><h2>{label}</h2>
   <button type="button" className="file-work-dialog-close" aria-label={closeLabel} data-initial-focus={focusClose||undefined} disabled={closeDisabled} onClick={cancel}>
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1"><path d="M2.5 2.5L13.5 13.5M13.5 2.5L2.5 13.5"/></svg>
   </button>
  </header>
  {children&&<div className="file-work-dialog-body">{children}</div>}
  {footer&&<footer className="file-work-dialog-footer">{footer}</footer>}
 </dialog>;
}
