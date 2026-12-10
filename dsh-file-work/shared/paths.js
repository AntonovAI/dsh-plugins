import * as fs from 'node:fs/promises';
import path from 'node:path';
import {identityOf,sameIdentity} from './identity.js';
const check = signal => signal?.throwIfAborted();
const scopes=new WeakSet(), targets=new WeakSet(), destinationOnly=new WeakSet(), pairs=new WeakMap();
export function isDestinationOnly(target) { return destinationOnly.has(target); }
export function allowedScopePair(a,b) { return a===b || pairs.get(a)===b && pairs.get(b)===a; }
export function requireScope(scope) { if(!scopes.has(scope)) throw new Error('Trusted path scope required'); }
export function requireTarget(target) { if(!targets.has(target)) throw new Error('Trusted captured target required'); requireScope(target.scope); }
// The name fence applies only to segments of the selected path, not to its contents.
// A whole-directory move carries nested .git/.dsh entries without selecting them.
// Trusted reserved trees are different: protect their ancestors as well as their
// contents, independent of names, on both sides of a scoped move.
export function guardScopedPath(scope, value) { requireScope(scope); const absolute=path.resolve(scope.root,value); if(!within(scope.root,absolute)) throw new Error('Outside workspace or root'); if(path.relative(scope.root,absolute).split(path.sep).some(p=>['.git','.dsh'].includes(p.toLowerCase()))) throw new Error('Protected service path'); if(scope.reserved.some(p=>{const a=absolute.toLowerCase(),b=p.toLowerCase();return a===b||within(a,b)||within(b,a);})) throw new Error('Protected service path'); return absolute; }
const within = (root,p) => {const rel=path.relative(root,p); return rel!=='' && rel!=='..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);};
export function validateName(name) { if(typeof name!=='string'||!name||name==='.'||name==='..'||name.includes('/')||name.includes('\\')||name.includes('\0')) throw new Error('Invalid name'); return name; }
export async function resolveSessionRoot(ctx, sessionId, signal) {
 check(signal);
 if(typeof sessionId!=='string'||!sessionId) throw new Error('Missing session');
 let header=ctx.sessions?.get(sessionId)?.header;
 if(header===undefined) {
  const persistence=typeof ctx.get==='function' ? ctx.get('sessionPersistence') : ctx.sessionPersistence;
  header=(await persistence?.stat(sessionId,{signal}))?.header;
 }
 check(signal);
 // A live header is authoritative even without cwd; never borrow another root for mutations.
 const cwd=header?.cwd;
 if(typeof cwd!=='string'||!path.isAbsolute(cwd)) throw new Error('Session has no working directory');
 const root=await fs.realpath(cwd);
 if(!(await fs.stat(root)).isDirectory()) throw new Error('Invalid workspace');
 check(signal);
 return root;
}
// profileDir is required: callers must obtain it from their trusted Host context.
export async function createPathScope(root,{profileDir,reservedPaths=[]}={}) {
 if(typeof profileDir!=='string'||!path.isAbsolute(profileDir)) throw new Error('Profile directory required');
 const canonical=async p=>{let current=p, suffix=[]; for(;;) {try {return path.join(await fs.realpath(current),...suffix);} catch(e) {if(e.code!=='ENOENT') throw e; try {await fs.lstat(current); throw new Error('Unresolvable protected path');} catch(check) {if(check.code!=='ENOENT') throw check;} const parent=path.dirname(current); if(parent===current) throw e; suffix.unshift(path.basename(current));current=parent;}}};
 const resolvedRoot=await fs.realpath(root); const rootStat=await fs.stat(resolvedRoot,{bigint:true}); const reserved=await Promise.all([profileDir,...reservedPaths].map(async p=>{if(typeof p!=='string'||!path.isAbsolute(p)) throw new Error('Invalid reserved path'); return canonical(p);})); const scope=Object.freeze({root:resolvedRoot,rootIdentity:Object.freeze({dev:String(rootStat.dev),ino:String(rootStat.ino)}),reserved:Object.freeze(reserved)}); scopes.add(scope); return scope;
}
export async function createHostPathScope(ctx,root,options={}) { return createPathScope(root,{profileDir:ctx?.profileContext?.dir,reservedPaths:options.reservedPaths||[]}); }
// Only the profile-owned private trash path is eligible for a cross-scope pair.
export async function createHostScopePair(ctx,workspaceRoot) {
 const profile=ctx?.profileContext?.dir; if(typeof profile!=='string'||!path.isAbsolute(profile)) throw new Error('Profile directory required');
 const profileReal=await fs.realpath(profile), trashPath=path.join(profileReal,'file-work','trash');
 // Reject aliases at any internal component; trash must already exist and be private.
 let p=profileReal; for(const segment of ['file-work','trash']) {p=path.join(p,segment); const s=await fs.lstat(p,{bigint:true}); if(!s.isDirectory()||s.isSymbolicLink()||(s.mode&0o077n)!==0n||typeof process.getuid!=='function'||s.uid!==BigInt(process.getuid())) throw new Error('Trash must be a private owner directory');}
 const workspace=await createHostPathScope(ctx,workspaceRoot); const trashRoot=await fs.realpath(trashPath);
 const a=workspace.root.toLowerCase(), b=trashRoot.toLowerCase(), profileKey=profileReal.toLowerCase(); if(a===b||within(a,b)||within(b,a)||a===profileKey||within(profileKey,a)) throw new Error('Workspace and trash must be disjoint from protected profile');
 const stat=await fs.stat(trashRoot,{bigint:true});const trash=Object.freeze({root:trashRoot,rootIdentity:Object.freeze({dev:String(stat.dev),ino:String(stat.ino)}),reserved:Object.freeze([])});scopes.add(trash);pairs.set(workspace,trash);pairs.set(trash,workspace);return Object.freeze({workspace,trash});
}
export async function captureDestinationParent(scope,value,signal) {
 requireScope(scope);check(signal); const absolute=path.resolve(scope.root,value);
 if(absolute!==scope.root) return captureTarget(scope,value,'directory',signal);
 if(scope.reserved.some(p=>{const a=scope.root.toLowerCase(),b=p.toLowerCase();return a===b||within(b,a);})) throw new Error('Protected root');
 const real=await fs.realpath(scope.root),stat=await fs.lstat(scope.root,{bigint:true});if(real!==scope.root||!stat.isDirectory()||stat.isSymbolicLink()||String(stat.dev)!==scope.rootIdentity.dev||String(stat.ino)!==scope.rootIdentity.ino) throw new Error('Workspace root changed');
 const target=Object.freeze({absolutePath:scope.root,kind:'directory',identity:Object.freeze(identityOf(stat)),root:scope.root,scope});targets.add(target);destinationOnly.add(target);return target;
}
export async function captureTarget(root, targetPath, kind, signal) {
 const scope=root; requireScope(scope); root=scope.root;
 check(signal); if(typeof root!=='string'||!path.isAbsolute(root)||typeof targetPath!=='string'||targetPath.includes('\0')||!['file','directory'].includes(kind)) throw new Error('Invalid target');
 const realRoot=await fs.realpath(root); if(realRoot!==root) throw new Error('Workspace root changed'); if(scope) {const s=await fs.stat(root,{bigint:true});if(String(s.dev)!==scope.rootIdentity.dev||String(s.ino)!==scope.rootIdentity.ino) throw new Error('Workspace root changed');}
 const absolutePath=guardScopedPath(scope,targetPath);
 const rel=path.relative(root,absolutePath); let current=root;
 for(const part of rel.split(path.sep)) { if(['.git','.dsh'].includes(part)) throw new Error('Protected service path'); current=path.join(current,part); const s=await fs.lstat(current,{bigint:true}); if(s.isSymbolicLink()) throw new Error('Symbolic links forbidden'); }
 if(!within(root,await fs.realpath(absolutePath))) throw new Error('Outside workspace');
 const stat=await fs.lstat(absolutePath,{bigint:true}); if(!(kind==='file'?stat.isFile():stat.isDirectory())) throw new Error('Unexpected type'); check(signal);
 const parentPath=path.dirname(absolutePath); const parentStat=await fs.stat(parentPath,{bigint:true}); const target=Object.freeze({absolutePath,kind,identity:Object.freeze(identityOf(stat)),parentIdentity:Object.freeze({dev:String(parentStat.dev),ino:String(parentStat.ino)}),root,scope}); targets.add(target); return target;
}
export async function assertTarget(target, signal) { requireTarget(target); check(signal); const now=await captureTarget(target.scope || target.root,target.absolutePath,target.kind,signal); if(!sameIdentity(target.identity,now.identity)) throw new Error('Target changed'); }
