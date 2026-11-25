import { isExactSceneControl } from './scene-controls';
import { RunTrace, type TraceObserver } from './trace';
export type { AIRunTrace } from './trace';
import {enforceSelection,selectedEdit,selectedPatch} from './selected';
import { requestedHolds, respectHolds } from './holds';
import { needsRefinement } from './complexity';
import type { AIRouter, AIResult, AITelemetry, EditSelection, ParamKey, RoutingMode, SceneState } from '../contracts';
import type { CloudSession } from '../firebase/channel';
import { compileLocal } from './patch';
import { browserReady, languageModel, browserInfer, modelPrompt, generatePatch } from './model';
import { ledger } from './ledger';
export { validatePatch, parsePatch, compileLocal, readSavedScene, SAVED_SHADER_MAX_BYTES } from './patch';

const labels: Record<AITelemetry['backend'],string> = {
  local:'Local Hybrid Demo', browser:'Browser LanguageModel', 'firebase-device':'Firebase AI · on device', 'firebase-cloud':'Firebase AI · cloud'
};
const networkAvailable = () => globalThis.navigator?.onLine !== false;
export function createAIRouter(options: {onTrace?:TraceObserver} = {}): AIRouter & {setMode(value:RoutingMode):void} {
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
  let identityVersion=0;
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
        },()=>{if(services===frame) {++identityVersion;onOnline();}});
        services=frame;
        return frame;
      })();
      opening = task;
      void task.finally(()=>{if(opening===task) opening=undefined;}).catch(()=>{});
    }
    return opening;
  }
  async function flush() {
    if (!cloudAllowed() || !revisions.canClaim()) return;
    await revisions.ready;
    if (!cloudAllowed() || !revisions.next()) return;
    if (syncing) {flushRequested=true;return;}
    syncing = true;
    try {
      const cloud = await connect();
      const active=()=>cloudAllowed() && services===cloud;
      while(active() && revisions.next()) {
        const version=identityVersion;
        const sameOwner=()=>active() && identityVersion===version;
        const uid=await cloud.currentUid();
        if(!sameOwner()) continue;
        const revision=await revisions.claimNext(uid,sameOwner);
        if(!sameOwner()) continue;
        if(!revision) break;
        await cloud.sync(revision);
        if(!await revisions.synced(revision.id,uid)) break;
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
  async function execute(raw:string,state:SceneState,requested:RoutingMode,onPreview?: (result:AIResult)=>void,selection?:EditSelection,trace?:RunTrace):Promise<AIResult> {
    cancel();
    if (disposed) throw new Error('AI router closed.');
    const prompt = raw.trim();
    if (!prompt || prompt.length>4000) throw new Error('Enter a prompt of 1–4000 characters.');
    if (!Object.hasOwn({prefer_on_device:1,only_on_device:1,only_in_cloud:1},requested)) throw new Error('Unknown routing mode.');
    const start=performance.now();
    if(trace) {trace.start=start;trace.begin('selection');}
    const target=selectedEdit(prompt,state,selection);
    trace?.end();
    setMode(requested);
    if(target && requested!=='only_in_cloud') {
      trace?.begin('selected-patch');
      const patch=selectedPatch(target);
      trace?.end();
      return local(patch,start);
    }
    if(requested!=='only_in_cloud' && isExactSceneControl(prompt,state)) {
      trace?.begin('local-compile');
      const patch=compileLocal(prompt,state);
      trace?.end();
      const onlyParams=Object.keys(patch).every(key=>key==='summary' || key==='params');
      if(onlyParams && patch.params && Object.entries(patch.params).some(([key,value])=>value!==state.params[key as ParamKey])) {
        return local(patch,start);
      }
    }
    const controller = new AbortController();
    pending = controller;
    const signal = controller.signal;
    if(trace) trace.signal=signal;
    const classify=requested==='prefer_on_device' && !target;
    if(classify) trace?.begin('classification');
    const heavy = classify && needsRefinement(prompt,threshold);
    if(classify) trace?.end();
    if (requested === 'only_in_cloud' && !cloudAllowed()) throw new Error('Cloud unavailable. Check Firebase and App Check configuration or Airplane Mode.');
    const physicallyOffline = !networkAvailable();
    const effective: RoutingMode = offline || physicallyOffline || requested === 'only_on_device' ? 'only_on_device' : heavy && configured ? 'only_in_cloud' : requested;
    const canProbe=effective!=='only_in_cloud' && !!languageModel();
    if(trace && effective!=='only_in_cloud') {
      if(canProbe) trace.begin('readiness');
      else trace.readiness='absent';
    }
    const resident=canProbe && await browserReady(signal,trace);
    if(canProbe && trace) trace.end(trace.resident===null && trace.readiness!=='absent' ? 'failed' : 'completed');
    signal.throwIfAborted();
    let cloudAttempted = false;
    try {
      if (!resident && (!configured || effective==='only_on_device')) {
        trace?.begin('local-compile');
        const patch=compileLocal(prompt,state);
        trace?.end();
        return local(patch,start);
      }
      if(requested==='prefer_on_device' && heavy && onPreview) {
        trace?.begin('preview-compile');
        const preview=compileLocal(prompt,state,true);
        trace?.end();
        if(preview) onPreview(local(preview,start,true));
      }
      const input = modelPrompt(prompt,state,target);
      // Keep the provider choice for any schema repair, including across reconnect.
      let directNative = !configured || (physicallyOffline && effective==='only_on_device' && resident);
      const result = await generatePatch(input,signal,async text=>{
        if (directNative) return browserInfer(text,signal);
        if (effective==='only_on_device') {
          // An online device request can still lose its optional adapter chunk.
          const sdk = await import('../firebase/inference').catch(()=>null);
          signal.throwIfAborted();
          if(!sdk) {
            directNative=true;
            return browserInfer(text,signal);
          }
          return sdk.infer(config,undefined,effective,text,signal,deviceLifetime.signal);
        }
        const cloud = await connect();
        signal.throwIfAborted();
        if (!cloudAllowed()) throw new Error('Cloud connection cancelled.');
        cloudAttempted = true;
        return cloud.infer(effective,text,signal);
      },patch=>enforceSelection(patch,target),trace);
      signal.throwIfAborted();
      const output = result.output;
      browserProven ||= output.backend==='browser' || output.backend==='firebase-device';
      trace?.begin('holds');
      const patch=respectHolds(result.patch,requestedHolds(prompt));
      if(!patch) throw new Error('The model proposed changes only to controls you asked to preserve.');
      trace?.end();
      return {patch,telemetry:{backend:output.backend,label:labels[output.backend],latencyMs:performance.now()-start,inputTokens:output.inputTokens,outputTokens:output.outputTokens,costUSD:result.cloudUsed || output.backend==='firebase-cloud' ? null : 0,offline:!online(),speculative:false}};
    } catch (error) {
      trace?.end(signal.aborted?'cancelled':'failed');
      signal.throwIfAborted();
      if (requested==='only_in_cloud') throw error;
      trace?.begin('fallback-compile');
      const patch=compileLocal(prompt,state);
      trace?.end();
      return local(patch,start,false,labels.local+' · model unavailable',cloudAttempted);
    } finally { if(pending===controller) pending=undefined; }
  }
  const observer=options.onTrace;
  let nextId=0;
  const run:AIRouter['run']=observer ? async (raw,state,requested,onPreview,selection)=>{
    const trace=new RunTrace(++nextId,observer);
    try {
      const result=await execute(raw,state,requested,onPreview,selection,trace);
      trace.finish(result.telemetry);
      return result;
    } catch(error) {
      trace.finish(undefined,error);
      throw error;
    }
  } : execute;
  return {
    async capabilities() {
      const resident = await browserReady();
      // A resident model is eligible for a request. Only completed inference establishes the displayed backend.
      return {browser:browserProven && resident,firebase:configured,label:browserProven && resident ? labels.browser : configured ? 'Firebase configured' : labels.local,
        detail: [configured ? 'Firebase AI Logic with App Check' : 'Deterministic scene compiler',resident ? 'Browser model reports ready' : 'No resident browser model',!online() && 'Offline'].filter(Boolean).join(' · ')};
    },
    run,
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
