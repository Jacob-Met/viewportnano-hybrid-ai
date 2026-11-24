import type { AITelemetry, SceneState } from '../contracts';
import { LIMITS, validatePatch } from './patch';

export interface RevisionEntry { id:string; time:number; state:SceneState; prompt:string; telemetry:AITelemetry; pending:boolean; }
const oldKey = 'viewportnano.revisions.v2';
const limit = 40;
const object = (v:unknown):v is Record<string,unknown>=>v!==null && typeof v==='object' && !Array.isArray(v);
const nonnegative = (v:unknown):v is number=>typeof v==='number' && Number.isFinite(v) && v>=0;
const nullableCount = (v:unknown)=>v===null || nonnegative(v) && Number.isSafeInteger(v);
function readEntry(value: unknown): RevisionEntry | null {
  if(!object(value)) return null;
  const {id,time,prompt,state,telemetry,pending}=value;
  if(typeof id!=='string' || !/^[a-z\d-]{8,80}$/i.test(id) || !nonnegative(time) || !Number.isSafeInteger(time) ||
    typeof prompt!=='string' || prompt.length>4000 || typeof pending!=='boolean' || !object(telemetry) || !object(state)) return null;
  const {backend,label,latencyMs,inputTokens,outputTokens,costUSD,offline,speculative}=telemetry;
  if(backend!=='local' && backend!=='browser' && backend!=='firebase-device' && backend!=='firebase-cloud') return null;
  if(typeof label!=='string' || !label.length || label.length>160 || !nonnegative(latencyMs) ||
    !nullableCount(inputTokens) || !nullableCount(outputTokens) || !(costUSD===null || nonnegative(costUSD)) ||
    typeof offline!=='boolean' || typeof speculative!=='boolean') return null;
  try {
    const patch=validatePatch({summary:'Revision',scene:state.scene,params:state.params,
      ...(state.shader===null?{}:{shader:state.shader}),...('structures' in state?{structures:state.structures}:{})});
    if(!patch.params || Object.keys(patch.params).length!==Object.keys(LIMITS).length) return null;
    return {id,time,prompt,pending,state:{scene:patch.scene!,params:patch.params as SceneState['params'],
      shader:patch.shader??null,...(patch.structures?{structures:patch.structures}:{})},
      telemetry:{backend,label,latencyMs,inputTokens:inputTokens as number|null,outputTokens:outputTokens as number|null,costUSD,offline,speculative}};
  } catch {return null;}
}
export function ledger(project='local') {
  const prefix='viewportnano.revisions.v3.'+encodeURIComponent(project)+'.';
  const entries=new Map<string,RevisionEntry>();
  function store(entry:RevisionEntry) {
    entries.set(entry.id,entry);
    try {localStorage.setItem(prefix+entry.id,JSON.stringify(entry));} catch { /* Memory-only session. */ }
  }
  function trim() {
    if(entries.size<=limit) return;
    const ordered=[...entries.values()].sort((a,b)=>b.time-a.time || b.id.localeCompare(a.id));
    for(const entry of ordered.slice(limit)) {
      entries.delete(entry.id);
      try {localStorage.removeItem(prefix+entry.id);} catch { /* Optional persistence. */ }
    }
  }
  try {
    for(let i=0;i<localStorage.length;i++) {
      const key=localStorage.key(i);
      if(!key?.startsWith(prefix)) continue;
      try {
        const entry=readEntry(JSON.parse(localStorage.getItem(key)??'null'));
        if(entry && key===prefix+entry.id) entries.set(entry.id,entry);
      } catch { /* An invalid entry cannot prevent restoration of other revisions. */ }
    }
    const old=JSON.parse(localStorage.getItem(oldKey)??'null');
    if(Array.isArray(old)) {
      // Retain previously queued revisions for their first configured project.
      // Locally authored, unconfigured history stays in the local namespace.
      const remaining=[];
      for(const raw of old.slice(-limit)) {
        const entry=readEntry(raw);
        if(!entry) continue;
        if(entry.pending===(project!=='local')) {
          if(!entries.has(entry.id)) store(entry);
          if(localStorage.getItem(prefix+entry.id)===null) remaining.push(raw);
        } else remaining.push(raw);
      }
      if(remaining.length) localStorage.setItem(oldKey,JSON.stringify(remaining));
      else localStorage.removeItem(oldKey);
    }
    trim();
  } catch { /* Storage may be unavailable. */ }
  function changed(event:StorageEvent) {
    if(event.key===null) {entries.clear();return;}
    if(!event.key.startsWith(prefix)) return;
    const id=event.key.slice(prefix.length);
    if(event.newValue===null) {entries.delete(id);return;}
    try {
      const entry=readEntry(JSON.parse(event.newValue));
      if(entry && entry.id===id) {entries.set(id,entry);trim();}
    } catch { /* Ignore invalid data from other tabs. */ }
  }
  globalThis.addEventListener?.('storage',changed);
  return {
    next:()=>[...entries.values()].find(e=>e.pending),
    append(state:SceneState,prompt:string,telemetry:AITelemetry,pending:boolean) {
      const id=globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
      const entry=readEntry({id,time:Date.now(),state:structuredClone(state),prompt,telemetry,pending});
      if(!entry) throw new Error('Invalid revision history entry.');
      store(entry);trim();
    },
    synced(id:string) {const entry=entries.get(id);if(entry?.pending) store({...entry,pending:false});},
    dispose() {globalThis.removeEventListener?.('storage',changed);}
  };
}
