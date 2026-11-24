import { getApps, initializeApp } from 'firebase/app';
import { getAI, GoogleAIBackend, getGenerativeModel, InferenceMode, InferenceSource } from 'firebase/ai';
import type { FirebaseApp } from 'firebase/app';
import type { RoutingMode } from '../contracts';
import { browserReady, languageModel, type ModelOutput } from '../ai/model';

const modes = {prefer_on_device:InferenceMode.PREFER_ON_DEVICE, only_on_device:InferenceMode.ONLY_ON_DEVICE, only_in_cloud:InferenceMode.ONLY_IN_CLOUD};
export async function infer(config: Record<string,string>, cloudApp: FirebaseApp | undefined, mode: RoutingMode, prompt: string, signal: AbortSignal): Promise<ModelOutput> {
  if (mode === 'only_on_device' && (!globalThis.window || !(await browserReady()))) throw new Error('A resident browser model is required for device inference.');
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
  const response = await stream.response;
  signal.throwIfAborted();
  const source = response.inferenceSource;
  if (source !== InferenceSource.ON_DEVICE && source !== InferenceSource.IN_CLOUD) throw new Error('Firebase omitted the inference source.');
  return {text:response.text(),backend:source === InferenceSource.ON_DEVICE ? 'firebase-device' : 'firebase-cloud',inputTokens:response.usageMetadata?.promptTokenCount ?? null,outputTokens:response.usageMetadata?.candidatesTokenCount ?? null};
}
