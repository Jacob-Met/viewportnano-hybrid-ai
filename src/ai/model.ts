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
export async function browserReady() {
  try { return await languageModel()?.availability() === 'available'; }
  catch { return false; }
}
export function modelPrompt(command: string, state: SceneState) {
  return [
    'Edit this 3D scene. Return only a JSON object containing a short summary (max 240 characters) and at least one change.',
    'Optional keys: params (exposure 0.2–2.5; roughness, metalness, wetness, lightWarmth, fog, bloom in [0,1]); scene (torii, reactor, alpine, lab); structures (complete array, at most 96); shader.',
    'Each structure requires shape (box, cylinder, sphere, torus), position xyz [-64,64], rotation xyz radians [-32,32], scale xyz [0.01,32], color rgb [0,1], optional roughness/metalness [0,1]. All xyz/rgb fields are arrays of three numbers.',
    'Shader must be a complete GLSL ES 3.0 function vec3 shadeMaterial(vec3 color, vec3 normal, vec3 world, float time) returning surface albedo. No #version, uniforms or main. Maximum 8192 characters.',
    'Preserve unrelated state. Emit just the changed fields. No explanations outside JSON.',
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
  if (!api || !(await browserReady())) throw new Error('Browser model is unavailable.');
  signal.throwIfAborted();
  const session = await api.create({signal});
  try {
    signal.throwIfAborted();
    const text = await session.prompt(input,{signal});
    return {text, backend:'browser', inputTokens:null, outputTokens:null};
  } finally { session.destroy(); }
}
export async function generatePatch(input: string, signal: AbortSignal, infer: (text: string) => Promise<ModelOutput>) {
  const first = await infer(input);
  signal.throwIfAborted();
  try { return {patch:parsePatch(first.text), output:first}; }
  catch {
    const repair = await infer(input + '\nYour previous output did not match the schema. Repair it as JSON:\n' + first.text.slice(0,10000));
    signal.throwIfAborted();
    const sameBackend = first.backend === repair.backend;
    const sum = (a: number|null,b: number|null) => sameBackend && a !== null && b !== null ? a+b : null;
    const output: ModelOutput = {...repair,inputTokens:sum(first.inputTokens,repair.inputTokens),outputTokens:sum(first.outputTokens,repair.outputTokens)};
    return {patch:parsePatch(repair.text), output, cloudUsed:first.backend === 'firebase-cloud' || repair.backend === 'firebase-cloud'};
  }
}
