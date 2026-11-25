import { isOwnerUid } from './owner';
import type { AITelemetry, SceneState } from '../contracts';
import { readSavedScene } from './patch';

export interface RevisionEntry { id:string; time:number; state:SceneState; prompt:string; telemetry:AITelemetry; pending:boolean; ownerUid?:string; }
const oldKey = 'viewportnano.revisions.v2';
const limit = 40;
const object = (v:unknown):v is Record<string,unknown>=>v!==null && typeof v==='object' && !Array.isArray(v);
const nonnegative = (v:unknown):v is number=>typeof v==='number' && Number.isFinite(v) && v>=0;
const nullableCount = (v:unknown)=>v===null || nonnegative(v) && Number.isSafeInteger(v);
function readEntry(value: unknown): RevisionEntry | null {
  if(!object(value)) return null;
  const {id,time,prompt,state,telemetry,pending,ownerUid}=value;
  if(Object.hasOwn(value,'ownerUid') && !isOwnerUid(ownerUid)) return null;
  if(typeof id!=='string' || !/^[a-z\d-]{8,80}$/i.test(id) || !nonnegative(time) || !Number.isSafeInteger(time) ||
    typeof prompt!=='string' || prompt.length>4000 || typeof pending!=='boolean' || !object(telemetry) || !object(state)) return null;
  const {backend,label,latencyMs,inputTokens,outputTokens,costUSD,offline,speculative}=telemetry;
  if(backend!=='local' && backend!=='browser' && backend!=='firebase-device' && backend!=='firebase-cloud') return null;
  if(typeof label!=='string' || !label.length || label.length>160 || !nonnegative(latencyMs) ||
    !nullableCount(inputTokens) || !nullableCount(outputTokens) || !(costUSD===null || nonnegative(costUSD)) ||
    typeof offline!=='boolean' || typeof speculative!=='boolean') return null;
  const restored=readSavedScene(state);
  if(!restored) return null;
  return {id,time,prompt,pending,...(isOwnerUid(ownerUid)?{ownerUid}:{}),state:restored,
    telemetry:{backend,label,latencyMs,inputTokens:inputTokens as number|null,outputTokens:outputTokens as number|null,costUSD,offline,speculative}};
}
export function ledger(project='local') {
  const prefix='viewportnano.revisions.v3.'+encodeURIComponent(project)+'.';
  const entries=new Map<string,RevisionEntry>();
  const volatile=new Set<string>(); // Newly appended records whose first storage write failed.
  const compare=(a:RevisionEntry,b:RevisionEntry)=>a.time-b.time || a.id.localeCompare(b.id);
  function read(id:string):RevisionEntry|null|undefined {
    const raw=localStorage.getItem(prefix+id);
    if(raw===null) return undefined;
    try {
      const entry=readEntry(JSON.parse(raw));
      return entry?.id===id ? entry : null;
    } catch {return null;}
  }
  function remember(entry:RevisionEntry) {entries.set(entry.id,entry);volatile.delete(entry.id);}
  function forget(id:string) {entries.delete(id);volatile.delete(id);}
  function acknowledged() {return [...entries.values()].filter(e=>!e.pending).sort(compare);}
  function removeAcknowledged(entry:RevisionEntry) {
    const latest=read(entry.id);
    if(latest?.pending) {remember(latest);return;}
    if(latest) localStorage.removeItem(prefix+entry.id);
    forget(entry.id);
  }
  function trim() {
    if(entries.size<=limit) return;
    const history=acknowledged();
    for(const entry of history.slice(0,Math.max(0,history.length-limit))) {
      try {removeAcknowledged(entry);} catch {forget(entry.id);}
    }
  }
  function persist(entry:RevisionEntry):boolean {
    const value=JSON.stringify(entry);
    const write=()=>{localStorage.setItem(prefix+entry.id,value);return localStorage.getItem(prefix+entry.id)===value;};
    try {return write();} catch(error) {
      if(!(error instanceof DOMException && error.name==='QuotaExceededError')) return false;
      const oldest=acknowledged().find(e=>e.id!==entry.id);
      if(!oldest) return false;
      try {removeAcknowledged(oldest);return write();} catch {return false;}
    }
  }
  function locks() {
    try {return globalThis.navigator?.locks;} catch {return undefined;}
  }
  // A suspended tab can miss storage events. Discover durable keys before a
  // queue decision. Known rows only transition from pending to acknowledged
  // and from unbound to an immutable owner, so reread just potential candidates.
  function refreshKeys() {
    const present=new Set<string>();
    for(let i=0;i<localStorage.length;i++) {
      const key=localStorage.key(i);
      if(!key?.startsWith(prefix)) continue;
      const id=key.slice(prefix.length);
      present.add(id);
      if(!entries.has(id) || volatile.has(id)) {
        const latest=read(id);
        if(latest) remember(latest);
        else if(latest===null) forget(id);
      }
    }
    for(const id of entries.keys()) if(!present.has(id) && !volatile.has(id)) forget(id);
  }
  function freshEntry(observed:RevisionEntry) {
    const latest=read(observed.id);
    if(latest) {remember(latest);return latest;}
    if(latest===undefined && volatile.has(observed.id)) return observed;
    forget(observed.id);
  }
  try {refreshKeys();trim();} catch { /* Storage may be unavailable. */ }

  function migrate() {
    const raw=localStorage.getItem(oldKey);
    if(!raw) return;
    const old:unknown=JSON.parse(raw);
    if(!Array.isArray(old)) return;
    const remaining=[];
    for(const row of old) {
      const entry=readEntry(row);
      if(!entry) {
        if(object(row) && row.pending===true && Object.hasOwn(row,'ownerUid')) remaining.push(row);
        continue;
      }
      if(entry.pending!==(project!=='local')) {remaining.push(row);continue;}
      const latest=read(entry.id);
      if(latest) remember(latest);
      else if(latest===undefined && persist(entry)) remember(entry);
      else remaining.push(row);
    }
    if(remaining.length) localStorage.setItem(oldKey,JSON.stringify(remaining));
    else localStorage.removeItem(oldKey);
    trim();
  }
  // The old array belongs to the origin. Only one project may migrate a pending
  // entry; use the project lock too so migration cannot overwrite a new binding.
  // Without locks, leave the legacy array untouched for a later initialization.
  let ready:Promise<void>=Promise.resolve();
  try {
    const manager=locks();
    if(manager && localStorage.getItem(oldKey)) {
      ready=manager.request(oldKey,()=>manager.request(prefix,migrate)).catch(()=>{});
    }
  } catch { /* Leave legacy rows available for a later successful migration. */ }
  function changed(event:StorageEvent) {
    if(event.key===null) {
      try {refreshKeys();} catch { /* Keep memory-only edits. */ }
      return;
    }
    if(!event.key.startsWith(prefix)) return;
    const id=event.key.slice(prefix.length);
    try {
      const latest=read(id);
      if(latest) remember(latest);
      else if(latest===null || !volatile.has(id)) forget(id);
    } catch { /* Preserve the in-memory view if storage is inaccessible. */ }
  }
  globalThis.addEventListener?.('storage',changed);
  return {
    ready,
    canClaim:()=>Boolean(locks()),
    next(){
      try {
        refreshKeys();
        for(const entry of entries.values()) if(entry.pending) {
          const latest=freshEntry(entry);
          if(latest?.pending) return latest;
        }
      } catch { /* An inaccessible store cannot establish a durable claim. */ }
    },
    append(state:SceneState,prompt:string,telemetry:AITelemetry,pending:boolean) {
      const id=globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
      const entry=readEntry({id,time:Date.now(),state:structuredClone(state),prompt,telemetry,pending});
      if(!entry) throw new Error('Invalid revision history entry.');
      entries.set(id,entry);
      if(!persist(entry)) volatile.add(id);
      if(!pending) trim();
    },
    async claimNext(uid:string,allowed:()=>boolean=()=>true):Promise<RevisionEntry|undefined> {
      if(!isOwnerUid(uid)) throw new Error('Invalid revision owner.');
      await ready;
      return locks()?.request(prefix,()=>{
        if(!allowed()) return;
        refreshKeys();
        const eligible=[...entries.values()].filter(e=>e.pending && (!e.ownerUid || e.ownerUid===uid)).sort(compare);
        for(const observed of eligible) {
          const fresh=freshEntry(observed);
          if(!fresh?.pending || (fresh.ownerUid && fresh.ownerUid!==uid)) continue;
          if(fresh.ownerUid===uid && !volatile.has(fresh.id)) return fresh;
          const bound={...fresh,ownerUid:uid};
          if(!persist(bound)) return;
          remember(bound);
          return bound;
        }
      });
    },
    async synced(id:string,uid:string):Promise<boolean> {
      if(!isOwnerUid(uid)) return false;
      return await locks()?.request(prefix,()=>{
        const fresh=read(id);
        if(!fresh || fresh.ownerUid!==uid) return false;
        if(!fresh.pending) {remember(fresh);return true;}
        const done={...fresh,pending:false};
        if(!persist(done)) return false;
        remember(done);trim();return true;
      }) ?? false;
    },
    dispose() {globalThis.removeEventListener?.('storage',changed);}
  };
}
