import type { MaterialEdit, MaterialId, MaterialKey, MaterialOverride, SceneState } from './contracts';

// Recipe-versioned IDs belong to authored specimens, never to a GPU batch or display label.
export const LAB_MATERIALS = [
 {id:'lab.v1/specimen/1',label:'BRDF sample 1',roughness:.20,metalness:.02},
 {id:'lab.v1/specimen/2',label:'BRDF sample 2',roughness:.11,metalness:.13},
 {id:'lab.v1/specimen/3',label:'BRDF sample 3',roughness:.23,metalness:.95},
 {id:'lab.v1/specimen/4',label:'BRDF sample 4',roughness:.43,metalness:.88},
 {id:'lab.v1/specimen/5',label:'BRDF sample 5',roughness:.83,metalness:.16},
] as const;

export function isMaterialId(value:unknown):value is MaterialId {
 return typeof value==='string' && LAB_MATERIALS.some(material=>material.id===value);
}

export function materialDefaults(id:MaterialId) {
 const material=LAB_MATERIALS.find(material=>material.id===id);
 if(!material)throw new Error('Unknown material specimen.');
 return material;
}

export function materialValue(state:SceneState,id:MaterialId,key:MaterialKey):number {
 return state.materialOverrides?.find(material=>material.id===id)?.[key]??materialDefaults(id)[key];
}

// Edit-time immutable data only. The renderer keeps its frame loop allocation-free.
// Missing fields preserve existing factors; null restores that one authored default.
export function applyMaterialEdits(state:SceneState,edits:readonly MaterialEdit[]):MaterialOverride[]|undefined {
 if(state.scene!=='lab')throw new Error('Material specimens belong to the Lab scene.');
 if(edits.length>LAB_MATERIALS.length)throw new Error('Too many material edits.');
 const values=new Map<MaterialId,MaterialOverride>();
 for(const current of state.materialOverrides??[])values.set(current.id,{...current});
 const seen=new Set<MaterialId>();
 for(const edit of edits){
  if(!isMaterialId(edit.id)||seen.has(edit.id))throw new Error('Unknown or repeated material specimen.');
  seen.add(edit.id);
  if(edit.roughness===undefined&&edit.metalness===undefined)throw new Error('A material edit needs a factor.');
  const next=values.get(edit.id)??{id:edit.id};
  const defaults=materialDefaults(edit.id);
  for(const key of ['roughness','metalness'] as const){
   const value=edit[key];if(value===undefined)continue;
   if(value!==null&&(!Number.isFinite(value)||value<0||value>1))throw new Error('Material factors must be between zero and one.');
   if(value===null||value===defaults[key])delete next[key];else next[key]=value;
  }
  if(next.roughness===undefined&&next.metalness===undefined)values.delete(edit.id);else values.set(edit.id,next);
 }
 const result:MaterialOverride[]=[];
 for(const material of LAB_MATERIALS){const value=values.get(material.id);if(value)result.push(value);}
 return result.length?result:undefined;
}
