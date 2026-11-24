import {enforceSelection,selectedEdit} from './selected';
import {materialDefaults} from '../materials';
import { requestedHolds, respectHolds } from './holds';
import { needsRefinement } from './complexity';
import type { AIRouter, AIResult, AITelemetry, RoutingMode, SceneState } from '../contracts';
import type { CloudSession } from '../firebase/channel';
import { compileLocal } from './patch';
import { browserReady, languageModel, browserInfer, modelPrompt, generatePatch } from './model';
import { ledger } from './ledger';
export { validatePatch, parsePatch, compileLocal, readSavedScene, SAVED_SHADER_MAX_BYTES } from './patch';

const labels: Record<AITelemetry['backend'],string> = {
  local:'Local Hybrid Demo', browser:'Browser LanguageModel', 'firebase-device':'Firebase AI · on device', 'firebase-cloud':'Firebase AI · cloud'
};
const networkAvailable = () => globalThis.navigator?.onLine !== false;
export function createAIRouter(): AIRouter & {setMode(value:RoutingMode):void} {
  const config = globalThis.__FIREBASE_CONFIG__ ?? {};
  const configured = Boolean(config.apiKey && config.projectId && config.appId && (config.appCheckSiteKey || config.appCheckDebugToken));
  const revisions = ledger(configured ? config.projectId+'/'+config.appId : 'local');
  let offline = false;
  let disposed = false;
  let mode: RoutingMode = 'prefer_on_device';
  let threshold = 150;
  let browserProven = false;
  let pending: AbortController | undefined;
  const deviceLifetime=new AbortController();
  let services: CloudSession | undefined;
  let opening: Promise<CloudSession> | undefined;
  let closing: Promise<void> = Promise.resolve();
  let syncing = false;
  let flushRequested = false;
  let networkEpoch = 0;
  const online = () => !disposed && !offline && networkAvailable();
  const cloudAllowed = () => configured && online() && mode !== 'only_on_device';
  const cancel = () => { pending?.abort(); pending = undefined; };
  const suspend = () => {
    ++networkEpoch;
    cancel();
    opening = undefined;
    const old = services;
    services = undefined;
    if (old) closing = old.close().catch(()=>{});
  };
  function connect() {
    if (!cloudAllowed()) return Promise.reject(new Error('Cloud unavailable. Check Firebase and App Check configuration or Airplane Mode.'));
    if (services) return Promise.resolve(services);
    if (!opening) {
      const epoch = networkEpoch;
      const task = (async () => {
        await closing;
        const sdk = await import('../firebase/frame');
        if (!cloudAllowed() || epoch !== networkEpoch) throw new Error('Cloud connection cancelled.');
        const frame = sdk.createCloudFrame(config,n=>{threshold=n;},()=>{
          if(services===frame) services=undefined;
        });
        services=frame;
        return frame;
      })();
      opening = task;
      void task.finally(()=>{if(opening===task) opening=undefined;}).catch(()=>{});
    }
    return opening;
  }
  async function flush() {
    if (!cloudAllowed() || !revisions.next()) return;
    if (syncing) {flushRequested=true;return;}
    syncing = true;
    try {
      const cloud = await connect();
      for (let revision = revisions.next(); revision && cloudAllowed() && services === cloud; revision = revisions.next()) {
        await cloud.sync(revision);
        revisions.synced(revision.id);
      }
    } catch { /* Keep the local queue for the next write or reconnect. */ }
    finally {
      syncing=false;
      if(flushRequested) {flushRequested=false;queueMicrotask(onOnline);}
    }
  }
  function setMode(value:RoutingMode) {
    if(value===mode) return;
    mode=value;
    if(value==='only_on_device') suspend();
    else {cancel();void flush();}
  }
  const onOnline = () => { void flush(); };
  globalThis.addEventListener?.('offline',suspend);
  globalThis.addEventListener?.('online',onOnline);
  queueMicrotask(onOnline);
  function local(patch:AIResult['patch'],start:number,speculative=false,label=labels.local,cloudAttempted=false): AIResult {
    return {patch,telemetry:{backend:'local',label,latencyMs:performance.now()-start,inputTokens:null,outputTokens:null,costUSD:cloudAttempted ? null : 0,offline:!online(),speculative}};
  }
  return {
    async capabilities() {
      const resident = await browserReady();
      // A resident model is eligible for a request. Only completed inference establishes the displayed backend.
      return {browser:browserProven && resident,firebase:configured,label:browserProven && resident ? labels.browser : configured ? 'Firebase configured' : labels.local,
        detail: [configured ? 'Firebase AI Logic with App Check' : 'Deterministic scene compiler',resident ? 'Browser model reports ready' : 'No resident browser model',!online() && 'Offline'].filter(Boolean).join(' · ')};
    },
    async run(raw,state,requested,onPreview,selection) {
      cancel();
      if (disposed) throw new Error('AI router closed.');
      const prompt = raw.trim();
      if (!prompt || prompt.length>4000) throw new Error('Enter a prompt of 1–4000 characters.');
      if (!Object.hasOwn({prefer_on_device:1,only_on_device:1,only_in_cloud:1},requested)) throw new Error('Unknown routing mode.');
      const start=performance.now();
      const target=selectedEdit(prompt,state,selection);
      setMode(requested);
      if(target && requested!=='only_in_cloud') {
        return local({summary:materialDefaults(target.id).label+' · '+Object.keys(target).filter(k=>k!=='id').join(', '),materials:[target]},start);
      }
      const controller = new AbortController();
      pending = controller;
      const signal = controller.signal;
      const heavy = !target && needsRefinement(prompt,threshold);
      if (requested === 'only_in_cloud' && !cloudAllowed()) throw new Error('Cloud unavailable. Check Firebase and App Check configuration or Airplane Mode.');
      const effective: RoutingMode = !online() || requested === 'only_on_device' ? 'only_on_device' : heavy && configured ? 'only_in_cloud' : requested;
      const resident = effective !== 'only_in_cloud' && !!languageModel() && await browserReady(signal);
      signal.throwIfAborted();
      let cloudAttempted = false;
      try {
        if (!resident && (!configured || effective==='only_on_device')) return local(compileLocal(prompt,state),start);
        if(requested==='prefer_on_device' && heavy && onPreview) {
          const preview=compileLocal(prompt,state,true);
          if(preview) onPreview(local(preview,start,true));
        }
        const input = modelPrompt(prompt,state,target);
        const result = await generatePatch(input,signal,async text=>{
          if (!configured) return browserInfer(text,signal);
          if (effective==='only_on_device') {
            const sdk = await import('../firebase/inference');
            signal.throwIfAborted();
            return sdk.infer(config,undefined,effective,text,signal,deviceLifetime.signal);
          }
          const cloud = await connect();
          signal.throwIfAborted();
          if (!cloudAllowed()) throw new Error('Cloud connection cancelled.');
          cloudAttempted = true;
          return cloud.infer(effective,text,signal);
        },patch=>enforceSelection(patch,target));
        signal.throwIfAborted();
        const output = result.output;
        browserProven ||= output.backend==='browser' || output.backend==='firebase-device';
        const patch=respectHolds(result.patch,requestedHolds(prompt));
        if(!patch) throw new Error('The model proposed changes only to controls you asked to preserve.');
        return {patch,telemetry:{backend:output.backend,label:labels[output.backend],latencyMs:performance.now()-start,inputTokens:output.inputTokens,outputTokens:output.outputTokens,costUSD:result.cloudUsed || output.backend==='firebase-cloud' ? null : 0,offline:!online(),speculative:false}};
      } catch (error) {
        signal.throwIfAborted();
        if (requested==='only_in_cloud') throw error;
        return local(compileLocal(prompt,state),start,false,labels.local+' · model unavailable',cloudAttempted);
      } finally { if(pending===controller) pending=undefined; }
    },
    setMode,
    setOffline(value) {
      if (offline===value) return;
      offline=value;
      if (value) suspend();
      else { mode='prefer_on_device'; void flush(); }
    },
    cancel,
    async persistRevision(state,prompt,telemetry) {
      revisions.append(state,prompt,telemetry,configured);
      void flush();
    },
    dispose() {
      disposed=true;
      deviceLifetime.abort();
      suspend();
      revisions.dispose();
      globalThis.removeEventListener?.('offline',suspend);
      globalThis.removeEventListener?.('online',onOnline);
    }
  };
}
