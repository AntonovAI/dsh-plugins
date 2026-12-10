const MAX_BYTES = 1_100_000;
const MAX_DURATION_MS = 30_000;
const ENVELOPE_HEADROOM = 1024;
const MAX_RPC_ID_LENGTH = 128;
const jsonDecoder = new TextDecoder('utf-8', {fatal:true});
const fail = (code, message) => ({ok:false,error:{code:`file-work/${code}`,message,details:{}}});
const safeErrors = new WeakMap();
const publicErrors = new Map(Object.entries({
 'confirmation-expired':'Overwrite confirmation expired or does not match',
 'invalid-token':'Confirmation expired or does not match', 'not-found':'Trash entry not found',
 expired:'Trash entry expired', occupied:'Original path is occupied', 'missing-parent':'Original folder is missing',
 'cross-device':'An atomic move between these volumes is unavailable', changed:'Target or parent changed',
 'invalid-request':'Invalid request', unavailable:'Operation unavailable',
 'case-only':'This volume requires a different name for an exclusive rename',
 'recovery-needed':'Trash payload is preserved; original location requires recovery',
 'outcome-unknown':'Check the filesystem before retrying',
 'invalid-text':'Only valid UTF-8 text without NUL is supported',
 'mixed-endings':'Mixed or bare CR line endings are not supported',
 'too-large':'Text exceeds the editor byte limit',
 'invalid-create-name':'Invalid entry name', 'invalid-name':'Invalid upload file name', incomplete:'Upload body incomplete or has a different length',
 busy:'Another file is being uploaded', cancelled:'Upload cancelled', 'no-space':'No space left for upload',
 'unsafe-path':'Path is protected, unavailable, aliased or not a regular file/folder',
}));
export function rpcError(code) {
 if(!publicErrors.has(code)) throw new TypeError('Unknown public error');
 const error=new Error(publicErrors.get(code));safeErrors.set(error,code);return error;
}
export const rpcErrorCode = error => safeErrors.get(error);
const endpointPattern = /^file-work\/(?:trash-prepare|trash-move|trash-list|trash-children|trash-restore|trash-purge-prepare|trash-purge|rename-prepare|rename-commit|edit-eligibility|edit-open|edit-reopen|edit-reload|edit-release|edit-save|edit-list-folders|edit-save-as|edit-close|move-prepare|move-list-folders|move-commit|move-close|upload-prepare|upload-close|create-list-folders|create-commit)(?![\s\S])/;

const oversize = Symbol('oversize');
const cancelled = () => fail('cancelled','Request cancelled');
const unknownOutcome = () => fail('outcome-unknown','Request cancelled or expired after dispatch; reconcile before retrying');
const reply = (rpcId,result) => Response.json({type:'server-response',rpcId,result}, {headers:{'cache-control':'no-store'}});
const isObject = value => value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;

async function readEnvelope(request, maxBytes, signal) {
 const length = request.headers.get('content-length');
 if (length !== null && /^\d+$/.test(length) && Number(length)>maxBytes) throw oversize;
 if (!request.body) throw new TypeError('Missing request body');
 signal.throwIfAborted();
 const reader=request.body.getReader();
 // Releasing a pending read interrupts it without destroying the carrier's
 // socket before it writes the rejection. The stock bridge closes unread bodies.
 const interrupt=()=>reader.releaseLock();
 signal.addEventListener('abort',interrupt,{once:true});
 let bytes=Buffer.alloc(0), used=0;
 try {
  for (;;) {
   const {value,done}=await reader.read();
   signal.throwIfAborted();
   if (done) break;
   if (value.byteLength>maxBytes-used) throw oversize;
   if (used+value.byteLength>bytes.length) {
    const next=Buffer.allocUnsafe(Math.min(maxBytes,Math.max(4096,bytes.length*2,used+value.byteLength)));
    bytes.copy(next,0,0,used); bytes=next;
   }
   bytes.set(value,used); used+=value.byteLength;
  }
  return JSON.parse(jsonDecoder.decode(bytes.subarray(0,used)));
 } finally {signal.removeEventListener('abort',interrupt);reader.releaseLock();}
}

async function dispatch(entry,payload,signal,peer,maxBytes) {
 if (!isObject(payload)) return fail('invalid-request','Invalid request');
 const fields=entry.fields, optional=entry.optionalFields??{}, keys=Object.keys(payload);
 if (keys.some(key=>!Object.hasOwn(fields,key)&&!Object.hasOwn(optional,key)) ||
     Object.keys(fields).some(key=>!Object.hasOwn(payload,key)||typeof payload[key]!==fields[key]) ||
     Object.keys(optional).some(key=>Object.hasOwn(payload,key)&&typeof payload[key]!==optional[key])) return fail('invalid-request','Unexpected or invalid fields');
 if(keys.some(key=>typeof payload[key]==='string'&&payload[key].length>maxBytes)||Buffer.byteLength(JSON.stringify(payload),'utf8')>maxBytes) return fail('invalid-request','Oversized request');
 if (signal.aborted) return cancelled();
 try {
  // Once dispatched, only the operation can establish that it did not commit.
  // Handlers must check this signal immediately before every commit.
  const result=await entry.handler(payload,signal,peer);
  return signal.aborted?unknownOutcome():{ok:true,value:result};
 } catch(error) {
  if(signal.aborted) return unknownOutcome();
  const code=safeErrors.get(error);return code?fail(code,publicErrors.get(code)):fail('operation-failed','Request failed');
 }
}

// Register on the stock /api carrier, not Connection's standalone Web RPC
// channel. Exact Fetch routes coexist with the Gateway's /api interceptor.
export function registerOwnerRpc(ctx, component, endpointHandlers) {
 if(!['trash','rename','edit','move','upload','create'].includes(component))throw new TypeError('Invalid RPC component');
 const entries = Object.entries(endpointHandlers);
 for (const [name, descriptor] of entries) if (!name.startsWith(`file-work/${component}-`) || !endpointPattern.test(name) || !descriptor || typeof descriptor.handler !== 'function' || !descriptor.fields || typeof descriptor.fields !== 'object') throw new TypeError('Invalid endpoint descriptor');
 const lifetime=new AbortController();
 const disposers=entries.map(([method,entry])=>ctx.connection.fetch.register({
  path:`/api/${method}`, methods:['POST'], requestBody:'streaming',
  async fetch(request) {
   // Exact dispatch already gates owner calls. Its callback gets only Request;
   // use stock admission against forwarded headers to obtain the real Peer.
   const {peer,rejection}=ctx.connection.admit({headers:request.headers});
   if (!peer || peer.principal?.kind!=='owner') return new Response(null,{status:rejection??403});
   const mediaType=request.headers.get('content-type')?.split(';',1)[0].trim().toLowerCase();
   if (mediaType!=='application/json') return new Response(null,{status:415});
   const signal=AbortSignal.any([request.signal,lifetime.signal,AbortSignal.timeout(MAX_DURATION_MS),...(peer.signal?[peer.signal]:[])]);
   const maxBytes=entry.maxBytes??MAX_BYTES;
   let message;
   try {message=await readEnvelope(request,maxBytes+ENVELOPE_HEADROOM,signal);}
   catch(error) {return new Response(null,{status:error===oversize?413:signal.aborted?408:400});}
   const rpcId=message?.rpcId;
   if (typeof rpcId!=='string' || !rpcId.length || rpcId.length>MAX_RPC_ID_LENGTH) return new Response(null,{status:400});
   if (!isObject(message)||Object.keys(message).length!==4||!Object.hasOwn(message,'payload')||message.type!=='client-request'||message.method!==method) {
    return reply(rpcId,fail('invalid-request','Invalid request envelope'));
   }
   return reply(rpcId,await dispatch(entry,message.payload,signal,peer,maxBytes));
  },
 }));
 return async()=>{lifetime.abort();await Promise.all(disposers.map(dispose=>dispose()));};
}
