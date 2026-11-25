import type { RunTrace } from './trace';
import type {MaterialEdit,ScenePatch} from '../contracts';
import {materialDefaults,materialValue} from '../materials';
import type { AITelemetry, SceneState } from '../contracts';
import { parsePatch } from './patch';

interface Session {
  prompt(input: string, options: {signal: AbortSignal}): Promise<string>;
  destroy(): void;
}
interface ModelAPI {
  availability(): Promise<string>;
  create(options: {signal: AbortSignal}): Promise<Session>;
}
export function languageModel(): ModelAPI | undefined {
  return (globalThis as typeof globalThis & {LanguageModel?: ModelAPI}).LanguageModel;
}
export function abortable<T>(work:Promise<T>,signal:AbortSignal):Promise<T> {
  return new Promise((resolve,reject)=>{
    const abort=()=>reject(signal.reason);
    if(signal.aborted) abort();
    else signal.addEventListener('abort',abort,{once:true});
    void work.then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
  });
}
let probe:{api:ModelAPI; result:Promise<boolean|null>}|undefined;
let unavailable:{api:ModelAPI; until:number}|undefined;
export async function browserReady(signal?:AbortSignal,trace?:RunTrace) {
  signal?.throwIfAborted();
  const api=languageModel();
  if(!api) {if(trace) trace.readiness='absent';return false;}
  if(unavailable?.api===api && performance.now()<unavailable.until) {
    if(trace) {trace.readiness='cached-unavailable';trace.resident=false;}
    return false;
  }
  if(trace) trace.readiness=probe?.api===api ? 'joined' : 'started';
  if(probe?.api!==api) {
    const result=(async()=>{
      try {
        const status=await abortable(api.availability(),AbortSignal.timeout(1200));
        // Only cache an explicit negative report. Download progress, timeouts
        // and errors must remain eligible for a fresh check on the next edit.
        if(status==='unavailable') unavailable={api,until:performance.now()+1000};
        if(status==='available') return true;
        if(status==='unavailable' || status==='downloadable' || status==='downloading') return false;
        return null;
      } catch {return null;}
    })();
    probe={api,result};
    void result.finally(()=>{if(probe?.result===result) probe=undefined;});
  }
  const observed=await (signal ? abortable(probe.result,signal) : probe.result);
  if(trace) trace.resident=observed;
  return observed===true;
}
export function modelPrompt(command: string, state: SceneState,target?:MaterialEdit) {
  if(target) {
    const {id,...resolvedFactors}=target;
    const current={roughness:materialValue(state,id,'roughness'),metalness:materialValue(state,id,'metalness')};
    return [
      'Edit only the captured Lab specimen. Return JSON with summary (1–240 characters) and materials, an array containing exactly one edit with this id. Copy the resolvedFactors keys and values exactly. Numbers are absolute values in [0,1]; null resets a factor. No other fields or text.',
      JSON.stringify({command,id,current,defaults:materialDefaults(id),resolvedFactors})
    ].join('\n');
  }
  return [
    'Edit this 3D scene. Return only a JSON object containing a short summary (max 240 characters) and at least one change.',
    'Optional keys: params (exposure 0.2–2.5; roughness, metalness, wetness, lightWarmth, fog, bloom in [0,1]); scene (torii, reactor, alpine, lab); structures (complete array, at most 96); shader.',
    'Each structure requires shape (box, cylinder, sphere, torus), position xyz [-64,64], rotation xyz radians [-32,32], scale xyz [0.01,32], color rgb [0,1], optional roughness/metalness [0,1]. All xyz/rgb fields are arrays of three numbers.',
    'Shader must be a complete GLSL ES 3.0 function vec3 shadeMaterial(vec3 color, vec3 normal, vec3 world, float time) returning surface albedo. No #version, uniforms or main. Maximum 8192 characters.',
    'Preserve unrelated state. Emit just the changed fields. No explanations outside JSON.',
    'This is a scene-wide request. Preserve all existing specimen overrides; do not emit materials.',
    JSON.stringify({state,command})
  ].join('\n');
}
export interface ModelOutput {
  text: string;
  backend: Exclude<AITelemetry['backend'],'local'>;
  inputTokens: number | null;
  outputTokens: number | null;
}
export async function browserInfer(input: string, signal: AbortSignal): Promise<ModelOutput> {
  const api = languageModel();
  if (!api || !(await browserReady(signal))) throw new Error('Browser model is unavailable.');
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(30000)]);
  deadline.throwIfAborted();
  const opening=api.create({signal:deadline}).then(session=>{
    if(deadline.aborted) {session.destroy();deadline.throwIfAborted();}
    return session;
  });
  const session = await abortable(opening,deadline);
  try {
    deadline.throwIfAborted();
    const text = await abortable(session.prompt(input,{signal:deadline}),deadline);
    return {text, backend:'browser', inputTokens:null, outputTokens:null};
  } finally { session.destroy(); }
}
export async function generatePatch(input: string, signal: AbortSignal, infer: (text: string) => Promise<ModelOutput>,check:(patch:ScenePatch)=>ScenePatch=patch=>patch,trace?:RunTrace) {
  trace?.begin('adapter-request');
  const first = await infer(input);
  trace?.end();
  signal.throwIfAborted();
  trace?.begin('response-validation');
  try {
    const patch=check(parsePatch(first.text));
    trace?.end();
    return {patch,output:first};
  }
  catch {
    trace?.end('failed');
    trace?.begin('repair-request');
    const repair = await infer(input + '\nYour previous output did not match the schema. Repair it as JSON:\n' + first.text.slice(0,10000));
    trace?.end();
    signal.throwIfAborted();
    const sameBackend = first.backend === repair.backend;
    const sum = (a: number|null,b: number|null) => sameBackend && a !== null && b !== null ? a+b : null;
    const output: ModelOutput = {...repair,inputTokens:sum(first.inputTokens,repair.inputTokens),outputTokens:sum(first.outputTokens,repair.outputTokens)};
    trace?.begin('repair-validation');
    const patch=check(parsePatch(repair.text));
    trace?.end();
    return {patch, output, cloudUsed:first.backend === 'firebase-cloud' || repair.backend === 'firebase-cloud'};
  }
}
