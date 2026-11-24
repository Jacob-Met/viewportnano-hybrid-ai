import { localShader, usableShader } from './shader';
import { localStructure } from './structure';
import type { ParamKey, ScenePatch, SceneState, StructurePart } from '../contracts';

export const LIMITS = { exposure: [0.2, 2.5], roughness: [0, 1], metalness: [0, 1], wetness: [0, 1], lightWarmth: [0, 1], fog: [0, 1], bloom: [0, 1] } as const;
const scenes = ['torii', 'reactor', 'alpine', 'lab'];
const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const bounded = (n: unknown, low: number, high: number): n is number => typeof n === 'number' && Number.isFinite(n) && n >= low && n <= high;
const triple = (v: unknown, low: number, high: number) => Array.isArray(v) && v.length === 3 && [0,1,2].every(i => bounded(v[i], low, high));
const invalid = (): never => { throw new Error('The model returned an invalid scene edit.'); };
export function validatePatch(value: unknown): ScenePatch {
  if (!record(value) || typeof value.summary !== 'string' || !value.summary.trim() || value.summary.length > 240) return invalid();
  if (Object.keys(value).some(k => !['summary','scene','params','shader','structures'].includes(k))) return invalid();
  const patch: ScenePatch = {summary: value.summary.trim()};
  if ('scene' in value) {
    if (typeof value.scene!=='string' || !scenes.includes(value.scene)) return invalid();
    patch.scene = value.scene as SceneState['scene'];
  }
  if ('params' in value) {
    if (!record(value.params) || !Object.keys(value.params).length) return invalid();
    patch.params = {};
    for (const [name, val] of Object.entries(value.params)) {
      if (!Object.hasOwn(LIMITS, name)) return invalid();
      const key = name as ParamKey;
      if (!bounded(val, LIMITS[key][0], LIMITS[key][1])) return invalid();
      patch.params[key] = val;
    }
  }
  if ('shader' in value) {
    if (typeof value.shader !== 'string' || !usableShader(value.shader)) return invalid();
    patch.shader = value.shader;
  }
  if ('structures' in value) {
    if (!Array.isArray(value.structures) || value.structures.length > 96) return invalid();
    patch.structures = Array.from(value.structures,(p: unknown) => {
      if (!record(p) || typeof p.shape!=='string' || !['sphere','box','torus','cylinder'].includes(p.shape) || !triple(p.position,-64,64) || !triple(p.rotation,-32,32) || !triple(p.scale,0.01,32) || !triple(p.color,0,1)) return invalid();
      if (Object.keys(p).some(k => !['shape','position','rotation','scale','color','roughness','metalness'].includes(k))) return invalid();
      for (const k of ['roughness','metalness']) if (k in p && !bounded(p[k],0,1)) return invalid();
      return p as unknown as StructurePart;
    });
  }
  if (Object.keys(patch).length === 1) return invalid();
  return patch;
}

export const SAVED_SHADER_MAX_BYTES = 64 * 1024;
const utf8 = new TextEncoder();

// Restored editor source was submitted to the WebGL compiler when authored.
// Preserve its GLSL syntax; the renderer checks it against the current driver.
export function readSavedScene(value: unknown): SceneState | null {
  if (!record(value)) return null;
  const shader = value.shader;
  if (shader !== null && (
    typeof shader !== 'string' || shader.length > SAVED_SHADER_MAX_BYTES ||
    shader.includes('\0') || !/\bshadeMaterial\b/.test(shader) ||
    utf8.encode(shader).byteLength > SAVED_SHADER_MAX_BYTES
  )) return null;
  try {
    const patch = validatePatch({
      summary:'Restore scene', scene:value.scene, params:value.params,
      ...('structures' in value ? {structures:value.structures} : {})
    });
    if (!patch.scene || !patch.params || Object.keys(patch.params).length !== Object.keys(LIMITS).length) return null;
    return {
      scene:patch.scene, params:patch.params as SceneState['params'], shader,
      ...(patch.structures ? {structures:structuredClone(patch.structures)} : {})
    };
  } catch { return null; }
}

export function parsePatch(text: string): ScenePatch {
  if (text.length > 65536) return invalid();
  const raw = text.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,'');
  return validatePatch(JSON.parse(raw));
}

export function compileLocal(prompt: string, state: SceneState, preview = false): ScenePatch {
  const params: ScenePatch['params'] = {};
  const update = (key: ParamKey, delta: number) => {
    const [min,max] = LIMITS[key];
    params[key] = Math.round(100 * Math.max(min, Math.min(max, state.params[key] + delta))) / 100;
  };
  const s = prompt.toLowerCase();
  if (/warm|sunset|amber|gold|fire|volcan/.test(s)) update('lightWarmth',0.2);
  if (/cool|blue|moon|icy|steel/.test(s)) update('lightWarmth',-0.2);
  if (/rain|wet|puddle|slick/.test(s)) { update('wetness',0.23); update('roughness',-0.15); }
  if (/dry|dust/.test(s)) { update('wetness',-0.28); update('roughness',0.18); }
  if (/bright|expos|sunny/.test(s)) update('exposure',0.2);
  if (/dark|dim|night/.test(s)) update('exposure',-0.2);
  if (/fog|mist|haze|cloud|volumetric/.test(s)) update('fog',/less|clear|remove/.test(s) ? -0.2 : 0.2);
  if (/glow|bloom|emiss/.test(s)) update('bloom',/less|reduce|lower/.test(s) ? -0.2 : 0.2);
  if (/metal|chrome|steel/.test(s)) update('metalness',0.25);
  if (/rough|matte/.test(s)) update('roughness',0.2);
  if (/polish|smooth|mirror/.test(s)) update('roughness',-0.2);
  for (const k of Object.keys(LIMITS) as ParamKey[]) {
    const match = s.match(new RegExp('\\b'+k.toLowerCase()+'\\s*(?:to|=|at)?\\s*(-?\\d+(?:\\.\\d+)?)\\b'));
    if (match) update(k, Number(match[1]) - state.params[k]);
  }
  const patch: ScenePatch = {summary: 'Local material study'};
  const material = preview ? undefined : localShader(prompt,state.shader);
  if (material) patch.shader = material.shader;
  const structure = preview ? undefined : localStructure(prompt,state.structures ?? []);
  if (structure) patch.structures = structure.structures;
  if (!Object.keys(params).length && !patch.structures && !patch.shader) {
    if (!preview) throw new Error('Local Hybrid Demo understands material, light, fog, bloom, simple structures, and common shader typos. Try “warmer light” or “add two pillars”.');
    update('lightWarmth',state.params.lightWarmth < 0.8 ? 0.1 : -0.1);
  }
  if (Object.keys(params).length) patch.params = params;
  patch.summary = [preview ? 'Local preview' : 'Local edit', Object.keys(params).join(', '), structure?.description, material?.description].filter(Boolean).join(' · ');
  return validatePatch(patch);
}
