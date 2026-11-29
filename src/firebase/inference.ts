import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAI, GoogleAIBackend, getGenerativeModel, InferenceMode, InferenceSource, type GenerativeModel } from 'firebase/ai';
import type { RoutingMode } from '../contracts';
import { abortable, browserReady, languageModel, type ModelOutput } from '../ai/model';

const modes = {prefer_on_device:InferenceMode.PREFER_ON_DEVICE, only_on_device:InferenceMode.ONLY_ON_DEVICE, only_in_cloud:InferenceMode.ONLY_IN_CLOUD};
interface ModelSlot {model:GenerativeModel; busy:boolean}
const deviceModels=new WeakMap<AbortSignal|FirebaseApp,Map<RoutingMode,ModelSlot>>();

function modelFor(config:Record<string,string>,app:FirebaseApp,mode:RoutingMode,lifetime?:AbortSignal):ModelSlot {
  const create=():ModelSlot=>({
    model:getGenerativeModel(getAI(app,{backend:new GoogleAIBackend()}),{
      mode:modes[mode],
      inCloudParams:{model:config.aiModel || 'gemini-3.5-flash-lite',generationConfig:{responseMimeType:'application/json',maxOutputTokens:4096}},
      onDeviceParams:{createOptions:{signal:lifetime}}
    },{timeout:30000}),
    busy:false
  });
  if(mode==='only_in_cloud' || !languageModel()) return create();
  // The SDK keeps a native session warm and explicitly destroys it on the
  // next call to the same GenerativeModel. Reuse the public model instance.
  const owner=lifetime??app;
  let models=deviceModels.get(owner);
  if(!models) {
    models=new Map();
    deviceModels.set(owner,models);
    lifetime?.addEventListener('abort',()=>deviceModels.delete(owner),{once:true});
  }
  let slot=models.get(mode);
  if(!slot) {slot=create();models.set(mode,slot);}
  return slot;
}

export async function infer(config: Record<string,string>, cloudApp: FirebaseApp | undefined, mode: RoutingMode, prompt: string, signal: AbortSignal, lifetime?:AbortSignal): Promise<ModelOutput> {
  const timeout=AbortSignal.timeout(30000);
  const deadline=AbortSignal.any(lifetime?[signal,lifetime,timeout]:[signal,timeout]);
  return abortable(generate(config,cloudApp,mode,prompt,deadline,lifetime),deadline);
}

async function generate(config: Record<string,string>, cloudApp: FirebaseApp | undefined, mode: RoutingMode, prompt: string, signal: AbortSignal,lifetime?:AbortSignal): Promise<ModelOutput> {
  if (mode === 'only_on_device' && (!globalThis.window || !(await browserReady(signal)))) throw new Error('A resident browser model is required for device inference.');
  signal.throwIfAborted();
  if (mode !== 'only_on_device' && !cloudApp) throw new Error('Cloud inference is unavailable.');
  const app = cloudApp ?? (getApps().find(a=>a.name==='viewportnano-device') ?? initializeApp(config,'viewportnano-device'));
  // The SDK otherwise omits its Chrome adapter and can dispatch to cloud.
  if (mode === 'only_on_device' && !languageModel()) throw new Error('Browser model missing.');
  const slot=modelFor(config,app,mode,lifetime);
  // A native implementation may keep streaming after the caller cancels.
  // Keep the slot occupied until that actual SDK operation settles so a
  // delayed session cannot supersede or destroy a newer session.
  if(slot.busy) throw new Error('The previous device operation is still finishing.');
  slot.busy=true;
  try {try {
      const output = await readStream(slot.model,prompt,signal);
      if ((mode === 'only_on_device' && output.backend !== 'firebase-device') || (mode === 'only_in_cloud' && output.backend !== 'firebase-cloud')) throw new Error('Firebase returned an unexpected inference source.');
      return output;
    }
    catch(error) {
      // Some proxies interrupt SSE after a successful attestation. Retry only
      // an unreadable stream, once, on the same attested cloud model.
      if(mode!=='only_in_cloud' || !(error instanceof Error) || !/parse.failed|parse stream/i.test(error.message)) throw error;
      signal.throwIfAborted();
      const {response}=await slot.model.generateContent(prompt,{signal});
      if(response.inferenceSource!==InferenceSource.IN_CLOUD) throw new Error('Firebase omitted cloud inference source.');
      return {text:response.text(),backend:'firebase-cloud',inputTokens:response.usageMetadata?.promptTokenCount??null,outputTokens:response.usageMetadata?.candidatesTokenCount??null};
    }
  }
  finally {slot.busy=false;}
}

async function readStream(model:GenerativeModel,prompt:string,signal:AbortSignal):Promise<ModelOutput> {
  const stream = await model.generateContentStream(prompt,{signal});
  let inputTokens: number | null = null;
  let outputTokens: number | null = null;
  // The SDK's aggregated stream response can omit usage present in the final chunk.
  const usage = (async () => {
    for await (const chunk of stream.stream) {
      if (chunk.usageMetadata) {
        inputTokens = chunk.usageMetadata.promptTokenCount ?? inputTokens;
        outputTokens = chunk.usageMetadata.candidatesTokenCount ?? outputTokens;
      }
    }
  })();
  const [response] = await Promise.all([stream.response,usage]);
  signal.throwIfAborted();
  const source = response.inferenceSource;
  if (source !== InferenceSource.ON_DEVICE && source !== InferenceSource.IN_CLOUD) throw new Error('Firebase omitted the inference source.');
  return {text:response.text(),backend:source === InferenceSource.ON_DEVICE ? 'firebase-device' : 'firebase-cloud',inputTokens:response.usageMetadata?.promptTokenCount ?? inputTokens,outputTokens:response.usageMetadata?.candidatesTokenCount ?? outputTokens};
}
