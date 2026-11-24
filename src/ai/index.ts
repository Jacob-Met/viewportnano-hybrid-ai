import type { AIRouter, AIResult } from '../contracts';
import { compileLocal } from './patch';
export { validatePatch, parsePatch, compileLocal } from './patch';

export function createAIRouter(): AIRouter {
  let offline = false;
  return {
    async capabilities() { return { browser:false, firebase:false, label:'Local Hybrid Demo', detail:'Deterministic scene compiler' }; },
    async run(prompt,state,mode) {
      if (!prompt.trim() || prompt.length > 4000) throw new Error('Enter a prompt of 1–4000 characters.');
      if (mode === 'only_in_cloud') throw new Error(offline ? 'Cloud unavailable in Airplane Mode.' : 'Firebase cloud inference is unavailable.');
      const start = performance.now();
      const patch = compileLocal(prompt,state);
      return {patch,telemetry:{backend:'local',label:'Local Hybrid Demo',latencyMs:performance.now()-start,inputTokens:null,outputTokens:null,costUSD:0,offline,speculative:false}} satisfies AIResult;
    },
    setOffline(value) { offline = value; }, cancel() {}, dispose() {},
    async persistRevision(state,prompt,telemetry) {
      try {
        const key = 'viewportnano.revisions.v1';
        const history: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
        const entries = Array.isArray(history) ? history.slice(-39) : [];
        localStorage.setItem(key,JSON.stringify([...entries,{state,prompt,telemetry,time:Date.now()}]));
      } catch { /* Storage may be disabled by the user. */ }
    }
  };
}
