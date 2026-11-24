import type { AITelemetry, SceneState } from '../contracts';
import { validatePatch } from './patch';

export interface RevisionEntry { id:string; time:number; state:SceneState; prompt:string; telemetry:AITelemetry; pending:boolean; }
const key = 'viewportnano.revisions.v2';
function isEntry(x: unknown): x is RevisionEntry {
  if (!x || typeof x !== 'object') return false;
  const e = x as RevisionEntry;
  if (typeof e.id !== 'string' || !/^[a-z\d-]{8,80}$/i.test(e.id) || !Number.isFinite(e.time) || typeof e.prompt !== 'string' || e.prompt.length>4000 || typeof e.pending !== 'boolean' || !e.state || !e.telemetry || !['local','browser','firebase-device','firebase-cloud'].includes(e.telemetry.backend)) return false;
  try { validatePatch({summary:'revision',scene:e.state.scene,params:e.state.params,...(e.state.shader===null?{}:{shader:e.state.shader}),...(e.state.structures?{structures:e.state.structures}:{})}); return true; }
  catch { return false; }
}
export function ledger() {
  let entries: RevisionEntry[] = [];
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (Array.isArray(data)) entries = data.slice(-40).filter(isEntry);
  } catch { /* Memory-only session. */ }
  const save = () => { try { localStorage.setItem(key,JSON.stringify(entries)); } catch { /* Quota or private browsing. */ } };
  return {
    next:()=>entries.find(e=>e.pending),
    append(state: SceneState,prompt:string,telemetry:AITelemetry,pending:boolean) {
      const id = globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
      entries = [...entries.slice(-39),{id,time:Date.now(),state:structuredClone(state),prompt,telemetry:{...telemetry},pending}];
      save();
    },
    synced(id:string) { const e=entries.find(e=>e.id===id); if(e) { e.pending=false; save(); } }
  };
}
