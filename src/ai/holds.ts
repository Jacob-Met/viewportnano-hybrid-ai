import type { ParamKey, ScenePatch } from '../contracts';
import {directionClauses,heldDirection,namedControls} from './material';

const geometry=/\b(?:geometry|structures?|meshes|mesh|objects?|rings?|torus|arch(?:es)?|pillars?|columns?|cathedral|mech|spheres?|orbs?|towers?|spires?)\b/;
const shader=/\b(?:shader|glsl|code)\b/;
const bareTargets=/^(?:(?:the|my|our|existing|current|all|these|those)\s+)*(?:(?:geometry|structures?|meshes|mesh|objects?|rings?|shaders?|glsl|lighting|lights?|materials?|surface|parameters?|exposure|fog|bloom|roughness|wetness|metalness|warmth|scene)(?:\s+(?:intact|unchanged|as is))?)$/i;

export function requestedHolds(prompt:string) {
  const params=new Set<ParamKey>();
  const skipped=new Set<number>();
  let scene=false,structures=false,source=false,previousHeld=false;
  const clauses=directionClauses(prompt);
  clauses.forEach((text,i)=>{
    const clause=text.toLowerCase();
    const held=heldDirection(clause) || previousHeld && bareTargets.test(clause);
    previousHeld=held;
    if(!held) return;
    skipped.add(i);
    for(const target of clause.split(/\s+(?:or|nor)\s+/)) {
      const subject=target.split(/\b(?:on|around|beside|inside)\b/,1)[0];
      scene ||= /\bscene\b/.test(subject);
      structures ||= geometry.test(subject);
      source ||= shader.test(subject);
      if(/\b(?:lights?|lighting)\b/.test(subject)) for(const key of ['lightWarmth','exposure','bloom'] as const) params.add(key);
      if(/\b(?:materials?|surface|specimens?|samples?)\b/.test(subject) && !namedControls(subject).length) for(const key of ['roughness','wetness','metalness'] as const) params.add(key);
      if(/\b(?:all parameters|all controls)\b/.test(subject)) for(const key of ['lightWarmth','exposure','bloom','roughness','wetness','metalness','fog'] as const) params.add(key);
      // A material descriptor in “keep the fog shader” identifies the authored
      // program. It is not an instruction to freeze the independent fog rail.
      if(!geometry.test(subject) && !shader.test(subject)) for(const key of namedControls(subject)) params.add(key);
    }
  });
  return {clauses,skipped,scene,structures,shader:source,params};
}

export function respectHolds(patch:ScenePatch,holds:ReturnType<typeof requestedHolds>):ScenePatch|null {
  if(!holds.skipped.size) return patch;
  const result:ScenePatch={summary:patch.summary};
  let removed=false;
  if(patch.scene!==undefined) {if(holds.scene) removed=true;else result.scene=patch.scene;}
  if(patch.structures!==undefined) {if(holds.structures) removed=true;else result.structures=patch.structures;}
  if(patch.shader!==undefined) {if(holds.shader) removed=true;else result.shader=patch.shader;}
  if(patch.materials) {
    const materials=patch.materials.map(edit=>{
      const kept={...edit};
      for(const key of ['roughness','metalness'] as const) {
        if(holds.params.has(key) && key in kept) {delete kept[key];removed=true;}
      }
      return kept;
    }).filter(edit=>edit.roughness!==undefined || edit.metalness!==undefined);
    if(materials.length) result.materials=materials;
  }
  if(patch.params) {
    const params:ScenePatch['params']={};
    for(const key of Object.keys(patch.params) as ParamKey[]) {
      if(holds.params.has(key)) removed=true;
      else params[key]=patch.params[key];
    }
    if(Object.keys(params).length) result.params=params;
  }
  if(Object.keys(result).length===1) return null;
  if(removed) result.summary=['Edited',...Object.keys(result.params??{}),result.scene&&'scene',result.structures&&'geometry',result.shader&&'shader',result.materials&&'specimen material'].filter(Boolean).join(' · ');
  return result;
}
