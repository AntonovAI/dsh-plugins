window.__ModuleLoader__.load({
 id: 'dsh-file-work-rename',
 factory(require) {
  const {createElement:h,useEffect,useRef,useState,useSyncExternalStore}=require('react');
  const ns='fileWorkRename';
  const en={title:'Rename…',file:'File',directory:'Folder',submit:'Rename',pending:'Renaming…',cancel:'Cancel',close:'Close',failure:'Could not rename this item.',occupied:'That name is already taken.',
   'invalid-request':'Enter a valid single file or folder name.', 'invalid-token':'Confirmation expired. Open Rename again.',changed:'The item or its location changed. Open Rename again.',
   'case-only':'This volume cannot safely change only the letter case. Use a different name.', 'outcome-unknown':'The outcome is unknown. Close this dialog and check or refresh the file tree before starting a new rename.'};
  const ru={title:'Переименовать…',file:'Файл',directory:'Папка',submit:'Переименовать',pending:'Переименование…',cancel:'Отмена',close:'Закрыть',failure:'Не удалось переименовать элемент.',occupied:'Это имя уже занято.',
   'invalid-request':'Введите допустимое имя файла или папки без пути.', 'invalid-token':'Подтверждение устарело. Откройте диалог снова.',changed:'Элемент или его расположение изменились. Откройте диалог снова.',
   'case-only':'На этом томе нельзя безопасно изменить только регистр букв. Укажите другое имя.', 'outcome-unknown':'Результат неизвестен. Закройте диалог и проверьте или обновите дерево файлов, прежде чем начать новое переименование.'};
  // Adapted from Edit’s rc.5 shell; inline for the standalone Client artifact.
  const dialogCss=`
.file-work-rename-dialog{box-sizing:border-box;position:fixed;inset:0;margin:auto;max-width:none;width:min(380px,calc(100vw - 48px));max-height:calc(100dvh - 2 * max(24px,var(--dsh-frame-overlay-top,24px)));padding:0 0 24px;overflow:hidden;border:0;border-radius:var(--dsw-radius-panel);color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent);font:inherit;font-size:14px;line-height:22px;}
.file-work-rename-dialog[open]{display:flex;flex-direction:column;}
.file-work-rename-dialog::backdrop{inset:var(--dsh-frame-chrome-top,0px) 0 0;background:var(--dsw-alias-bg-mask-1);backdrop-filter:var(--dsw-mask-blur);}
.file-work-rename-header{display:flex;flex:none;align-items:center;justify-content:space-between;gap:8px;padding:22px 14px 0 24px;}
.file-work-rename-header h2{margin:0;min-width:0;overflow-wrap:anywhere;font-size:16px;line-height:24px;font-weight:500;}
.file-work-rename-body{min-width:0;min-height:0;overflow:auto;padding:0 24px;}
.file-work-rename-body p{margin:0 0 8px;}
.file-work-rename-body p:last-child{margin-bottom:0;}
.file-work-rename-footer{display:flex;flex:none;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px;padding:0 24px;}
.file-work-rename-dialog button{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;min-height:36px;max-width:100%;overflow-wrap:anywhere;padding:0 14px;border:.5px solid transparent;border-radius:var(--dsw-radius-md);box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsh-button-outline-color,var(--dsw-alias-border-l3));background:transparent;color:inherit;font:inherit;cursor:pointer;}
.file-work-rename-dialog button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);}
.file-work-rename-dialog button:disabled{cursor:not-allowed;opacity:.4;}
.file-work-rename-dialog button.file-work-rename-primary{border:0;box-shadow:none;background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);}
.file-work-rename-dialog button.file-work-rename-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover);}
.file-work-rename-dialog button.file-work-rename-close{flex:none;width:28px;height:28px;min-height:0;padding:0;border:0;border-radius:var(--dsw-radius-sm);box-shadow:none;color:var(--dsw-alias-label-secondary);}
.file-work-rename-dialog input{box-sizing:border-box;width:100%;height:44px;padding:7px 14px;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-lg);background:transparent;color:inherit;font:inherit;font-weight:400;}
.file-work-rename-dialog input:disabled{color:var(--dsw-alias-label-dimmed);}
.file-work-rename-dialog :focus-visible{outline:2px solid currentColor;outline-offset:-2px;}
.file-work-rename-dialog form{display:flex;flex-direction:column;gap:20px;min-height:0;margin:0;}
.file-work-rename-dialog [role=alert]{color:var(--dsw-alias-state-error-primary);}
.file-work-rename-dialog [role=status]{color:var(--dsw-alias-label-secondary);}
.file-work-rename-dialog [role=status]:empty{display:none;}
.file-work-rename-body .file-work-rename-path { margin-top: 8px; color: var(--dsw-alias-label-secondary); }
.file-work-rename-body label { display: grid; gap: 6px; }
 @media (pointer: coarse) { .file-work-rename-dialog input { font-size: 16px; } }
`;
  const dialogHeader=(title,closeLabel,onClick,disabled)=>h('header',{className:'file-work-rename-header'},
   h('h2',{style:{unicodeBidi:'isolate'}},title),
   h('button',{type:'button',className:'file-work-rename-close','aria-label':closeLabel,onClick,disabled},
    h('svg',{'aria-hidden':true,width:14,height:14,viewBox:'0 0 16 16',fill:'none',stroke:'currentColor',strokeWidth:1},
     h('path',{d:'M2.5 2.5L13.5 13.5M13.5 2.5L2.5 13.5'}))));
  function dialogKeys(event) {
   if(event.key!=='Tab'&&event.key!=='Escape') return;
   event.stopPropagation();
   if(event.key==='Tab') {
    const node=event.currentTarget, stops=[...node.querySelectorAll('button:not(:disabled), input:not(:disabled), [tabindex="0"]')];
    const active=stops.indexOf(node.ownerDocument.activeElement);
    if(active<0||(event.shiftKey?active===0:active===stops.length-1)) {
     event.preventDefault();(stops[event.shiftKey?stops.length-1:0]??node).focus();
    }
   }
  }
  function apply(ctx) {
   const lifetime=new AbortController();let request=null,prepareSequence=0;
   const listeners=new Set();
   const get=()=>request;
   const subscribe=fn=>{listeners.add(fn);return ()=>listeners.delete(fn);};
   const show=next=>{request=next;for(const listener of listeners) listener();};
   ctx.effect(()=>()=>{lifetime.abort();show(null);},'rename Client lifetime');
   ctx.effect(()=>ctx.locale.register(ns,{en,ru}),'rename dictionaries');
   const t=ctx.locale.bind(ns);
   async function rpc(action,data) {
    const signal=lifetime.signal;
    signal.throwIfAborted();let result;
    try {result=await ctx.connection.rpc.call('/api',`file-work/rename-${action}`,data,signal);}
    catch(e){if(action==='commit') throw Object.assign(new Error('Uncertain operation'),{code:'outcome-unknown'});throw e;}
    signal.throwIfAborted();
    if(!result?.ok) throw Object.assign(new Error('Rename request failed'),{code:result?.error?.code?.replace(/^file-work\//,'')});
    return result.value;
   }
   for(const kind of ['file','directory']) ctx.effect(()=>ctx.contextMenus.register({id:`file-work-rename.${kind}`,target:kind,order:290,
    resolve:({sessionId,path})=>[{id:'rename',label:t('title'),icon:{key:'workspace.rename'},failureLabel:t('failure'),async run(){
     const sequence=++prepareSequence;
     const target=await rpc('prepare',{sessionId,path,kind});
     if(sequence===prepareSequence) show(target);
    }}],
   }),`rename menu: ${kind}`);
   function Confirm({target}) {
    const modal=useRef(null),input=useRef(null),busy=useRef(false),terminal=useRef(false);
    const [name,setName]=useState(target.oldName),[pending,setPending]=useState(false),[failure,setFailure]=useState('');
    useEffect(()=>{
     const node=modal.current,prior=document.activeElement;
     node.showModal();input.current?.focus();input.current?.select();
     return ()=>{node.close();if(prior?.isConnected) prior.focus();};
    },[]);
    function close(){if(!busy.current&&get()===target) show(null);}
    async function submit(event) {
     event.preventDefault();if(busy.current||terminal.current||get()!==target) return;
     busy.current=true;setPending(true);setFailure('');
     try {await rpc('commit',{token:target.token,newName:name});if(get()===target) show(null);}
     catch(e){
      if(e?.code==='outcome-unknown') terminal.current=true;
      if(!lifetime.signal.aborted&&get()===target) setFailure(t(Object.hasOwn(en,e?.code)?e.code:'failure'));
     }
     finally {busy.current=false;if(!lifetime.signal.aborted&&get()===target) setPending(false);}
    }
    return h('dialog',{className:'file-work-rename-dialog',ref:modal,onCancel:e=>{e.preventDefault();close();},onKeyDown:dialogKeys,'aria-label':t('title')},
     h('style',null,dialogCss),
     h('form',{onSubmit:submit},dialogHeader(t('title'),t('close'),close,pending),
       h('div',{className:'file-work-rename-body',tabIndex:0},
      h('label',null,t(target.kind),h('input',{ref:input,value:name,onChange:e=>setName(e.target.value),disabled:pending,readOnly:terminal.current})),
       h('p',{className:'file-work-rename-path',style:{whiteSpace:'break-spaces',overflowWrap:'anywhere',unicodeBidi:'isolate'}},target.absolutePath),
      h('p',{role:'status'},pending?t('pending'):''),failure&&h('p',{role:'alert'},failure)),
      h('footer',{className:'file-work-rename-footer','aria-busy':pending},h('button',{type:'button',onClick:close,disabled:pending},t('cancel')),h('button',{type:'submit',className:'file-work-rename-primary',disabled:pending||terminal.current},t('submit')))));
   }
   function Overlay() {
    const target=useSyncExternalStore(subscribe,get);
    return target?h(Confirm,{key:target.token,target}):null;
   }
   ctx.slots.inject('shell.overlay',()=>ctx.slots.register({name:'shell.overlay',id:'file-work-rename.confirm',locale:ns},Overlay));
  }
  return {inject:['connection','contextMenus','locale','slots'],apply};
 },
});
