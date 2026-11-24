import {readMaterialEntries,selectedEdit,selectedPatch} from './selected';
import { requestedHolds, respectHolds } from './holds';
import { LIMITS, boundParam, editMaterial, namesRoughness } from './material';
import { localShader, usableShader } from './shader';
import { localStructure, wantsStructure } from './structure';
import type { EditSelection, ParamKey, ScenePatch, SceneState, StructurePart } from '../contracts';

export { LIMITS } from './material';
const scenes = ['torii', 'reactor', 'alpine', 'lab'];
const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const bounded = (n: unknown, low: number, high: number): n is number => typeof n === 'number' && Number.isFinite(n) && n >= low && n <= high;
const triple = (v: unknown, low: number, high: number) => Array.isArray(v) && v.length === 3 && [0,1,2].every(i => bounded(v[i], low, high));
const invalid = (): never => { throw new Error('The model returned an invalid scene edit.'); };
export function validatePatch(value: unknown): ScenePatch {
  if (!record(value) || typeof value.summary !== 'string' || !value.summary.trim() || value.summary.length > 240) return invalid();
  if (Object.keys(value).some(k => !['summary','scene','params','shader','structures','materials'].includes(k))) return invalid();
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
  if ('materials' in value) {
    if(patch.scene && patch.scene!=='lab') return invalid();
    patch.materials=readMaterialEntries(value.materials,true);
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
    const overrides='materialOverrides' in value ? readMaterialEntries(value.materialOverrides,false) : undefined;
    if(overrides && patch.scene!=='lab') return null;
    return {
      ...(overrides?.length ? {materialOverrides:overrides} : {}),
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

export function compileLocal(prompt:string,state:SceneState,preview?:false,selection?:EditSelection):ScenePatch;
export function compileLocal(prompt:string,state:SceneState,preview:true,selection?:EditSelection):ScenePatch|null;
export function compileLocal(prompt:string,state:SceneState,preview=false,selection?:EditSelection):ScenePatch|null {
  const target=selectedEdit(prompt,state,selection);
  if(target) return preview ? null : selectedPatch(target);
  const params: ScenePatch['params'] = {};
  const patch: ScenePatch = {summary:'Local material study'};
  const authored:string[]=[];
  const holds=requestedHolds(prompt);
  const {clauses}=holds;
  const explicitRoughness=clauses.some(c=>namesRoughness(c.toLowerCase()));
  for(const [i,raw] of clauses.entries()) {
    const clause=raw.toLowerCase();
    if(holds.skipped.has(i) || (preview || holds.structures) && wantsStructure(clause)) continue;
    const structure=localStructure(clause,patch.structures??state.structures??[]);
    if(structure) {
      if(!preview){patch.structures=structure.structures;authored.push(structure.description);}
      continue;
    }
    const material=localShader(raw,patch.shader??state.shader);
    if(material) {
      if(!preview && !holds.shader){patch.shader=material.shader;authored.push(material.description);}
      continue;
    }
    editMaterial(clause,state.params,params,explicitRoughness,holds.params);
  }
  if (!Object.keys(params).length && !patch.structures && !patch.shader) {
    if (!preview) throw new Error('Local Hybrid Demo understands material, light, fog, bloom, simple structures, and common shader typos. Try “warmer light” or “add two pillars”.');
    if(holds.skipped.size) return null;
    params.lightWarmth=boundParam('lightWarmth',state.params.lightWarmth+(state.params.lightWarmth<0.8?0.1:-0.1));
  }
  if (Object.keys(params).length) patch.params = params;
  patch.summary = [preview ? 'Local preview' : 'Local edit', Object.keys(params).join(', '), ...authored].filter(Boolean).join(' · ');
  const allowed=respectHolds(validatePatch(patch),holds);
  if(!allowed && !preview) throw new Error('The requested changes affect only controls you asked to preserve.');
  if(preview && allowed?.params && Object.entries(allowed.params).every(([key,v])=>v===state.params[key as ParamKey])) return null;
  return allowed;
}
