import { getApps, initializeApp } from 'firebase/app';
import { getAI, GoogleAIBackend, getGenerativeModel, InferenceMode, InferenceSource } from 'firebase/ai';
import type { FirebaseApp } from 'firebase/app';
import type { RoutingMode } from '../contracts';
import { abortable, browserReady, languageModel, type ModelOutput } from '../ai/model';

const modes = {prefer_on_device:InferenceMode.PREFER_ON_DEVICE, only_on_device:InferenceMode.ONLY_ON_DEVICE, only_in_cloud:InferenceMode.ONLY_IN_CLOUD};
export async function infer(config: Record<string,string>, cloudApp: FirebaseApp | undefined, mode: RoutingMode, prompt: string, signal: AbortSignal): Promise<ModelOutput> {
  const lifecycle=new AbortController();
  const deadline=AbortSignal.any([signal,lifecycle.signal,AbortSignal.timeout(30000)]);
  try {return await abortable(generate(config,cloudApp,mode,prompt,deadline),deadline);}
  finally {lifecycle.abort();}
}
async function generate(config: Record<string,string>, cloudApp: FirebaseApp | undefined, mode: RoutingMode, prompt: string, signal: AbortSignal): Promise<ModelOutput> {
  if (mode === 'only_on_device' && (!globalThis.window || !(await browserReady(signal)))) throw new Error('A resident browser model is required for device inference.');
  signal.throwIfAborted();
  if (mode !== 'only_on_device' && !cloudApp) throw new Error('Cloud inference is unavailable.');
  const app = cloudApp ?? (getApps().find(a=>a.name==='viewportnano-device') ?? initializeApp(config,'viewportnano-device'));
  const ai = getAI(app,{backend:new GoogleAIBackend()});
  // The SDK otherwise omits its Chrome adapter and can dispatch to cloud.
  if (mode === 'only_on_device' && !languageModel()) throw new Error('Browser model missing.');
  const model = getGenerativeModel(ai,{
    mode:modes[mode],
    inCloudParams:{model:config.aiModel || 'gemini-2.5-flash',generationConfig:{responseMimeType:'application/json',maxOutputTokens:4096}},
    onDeviceParams:{createOptions:{signal}}
  },{timeout:30000});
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
