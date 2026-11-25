import type {EditSelection, MaterialEdit, MaterialKey, MaterialOverride, ScenePatch, SceneState} from '../contracts';
import {isMaterialId, LAB_MATERIALS, materialDefaults, materialValue} from '../materials';
import {requestedHolds} from './holds';
import {editMaterial,namedControls} from './material';

const factors=['roughness','metalness'] as const;
const materialValueTolerance=1e-6;
const selectedReference=/\b(?:selected|selection|picked|highlighted)\b|\bthis\s+(?:specimen|sample|object|material|surface|one|roughness|metalness)\b|\b(?:roughness|metalness)\s+(?:of|on|for)\s+this\b|\b(?:make|turn)\s+this\s+(?:(?:slightly|more|less|a little|a bit|much)\s+)*(?:rough\w*|matte|smooth\w*|gloss\w*|metal\w*|polish\w*)\b|\bpolish\s+this\b/i;

// “This” can also modify the name of a scene asset (e.g. “this mech”).
// Match a direct predicate separately so unsupported specimen properties
// cannot fall through to a global scene edit.
const directProperty=/\b(?:make|turn)\s+this\s+(?:(?:slightly|gently|much|more|less|a bit|a little)\s+)*(?:bright(?:er)?|light(?:er)?|dark(?:er)?|dim(?:mer)?|warm(?:er)?|cool(?:er)?|wet(?:ter)?|dry|drier|foggier|shinier|shiny|reflective|transparent|translucent|glow(?:ing)?)\b(?=\s*(?:$|[,;.!]|(?:by|to|than|and|but|without|while)\b))/i;
const directValue=/\b(?:set|adjust|reset|restore)\s+this\s+(?:to|at|by|back to)\b/i;
function refersToSelection(text:string) {
  return selectedReference.test(text) || directProperty.test(text) || directValue.test(text);
}

const sceneSubject=/\b(?:scene|environment|reactor|torii|alpine|lab|mech|cathedral|arch(?:es)?|pillars?|columns?|rings?|torus|towers?|spires?|orbs?|spheres?)\b/i;

// A comparison or spatial reference describes another asset. Keep subsequent
// modifiers and edit clauses, so "near the rings by 20%" retains its amount.
const referencePhrase=/\b(?:than|compared (?:to|with)|next to|near|beside|alongside|behind|above|below|in front of)\s+[^,;.!?\n]*?(?=[,;.!?\n]|\s+(?:and|but|then|while|without|by|to|at)\b|$)/gi;

function bindPronouns(text:string) {
  return text.replace(/\b(make|turn|polish|set|adjust|reset|restore)\s+it\b/gi,'$1 this')
    .replace(/\bits\s+(?=(?:roughness|metalness|metallicity|material|exposure|brightness|warmth|wetness|fog|bloom)\b)/gi,'selected ');
}

// A named scene can supply the pronoun's subject ("for the reactor, reduce
// its metalness"). Independent active instructions have separate subjects.
function resolvePronouns(text:string,selection?:EditSelection) {
  if(!selection || !/\b(?:it|its)\b/i.test(text)) return text;
  const subject=text.replace(referencePhrase,phrase=>sceneSubject.test(phrase)?' ':phrase);
  const {clauses,skipped}=requestedHolds(subject);
  const active=clauses.filter((_,i)=>!skipped.has(i));
  if(active.some(clause=>sceneSubject.test(clause))) {
    const lead=active[0];
    const namesContext=/^(?:for|in|on)\s+/i.test(lead) && sceneSubject.test(lead);
    if(!namesContext && active.some(clause=>!sceneSubject.test(clause) && refersToSelection(bindPronouns(clause)))) {
      throw new Error('Edit the selected specimen and the named scene or asset in separate requests.');
    }
    return text;
  }
  return bindPronouns(subject);
}

export function readMaterialEntries(value:unknown,allowReset:true):MaterialEdit[];
export function readMaterialEntries(value:unknown,allowReset:false):MaterialOverride[];
export function readMaterialEntries(value:unknown,allowReset:boolean):MaterialEdit[] {
  const invalid=()=>{throw new Error('Invalid material specimen or factor.');};
  if(!Array.isArray(value) || value.length>LAB_MATERIALS.length || (allowReset && !value.length)) return invalid();
  const seen=new Set<string>();
  return Array.from(value,(entry:unknown)=>{
    if(!entry || typeof entry!=='object' || Array.isArray(entry)) return invalid();
    const record=entry as Record<string,unknown>;
    if(!isMaterialId(record.id) || seen.has(record.id) || Object.keys(record).some(k=>k!=='id' && k!=='roughness' && k!=='metalness')) return invalid();
    seen.add(record.id);
    const edit:MaterialEdit={id:record.id};
    for(const key of factors) {
      if(!Object.hasOwn(record,key)) continue;
      const val=record[key];
      if(val===null && allowReset) edit[key]=null;
      else if(typeof val==='number' && Number.isFinite(val) && val>=0 && val<=1) edit[key]=val;
      else return invalid();
    }
    if(edit.roughness===undefined && edit.metalness===undefined) return invalid();
    return edit;
  });
}

// Inspect the original instruction before resolving asset references. A held
// comparison describes a constraint and does not request a comparative edit.
const comparisonGuidance='Choose a roughness or metalness value, or specify a change such as “increase its roughness by 20%”.';

function requestsMaterialComparison(text:string,implicitOnly:boolean) {
  const comparison=/\b(?:than|compared to)\b/i;
  if(!comparison.test(text)) return false;
  const {clauses,skipped}=requestedHolds(text);
  if(implicitOnly) {
    const lead=clauses.find((_,i)=>!skipped.has(i))??'';
    if(/^(?:for|in|on)\s+/i.test(lead) && sceneSubject.test(lead)) return false;
  }
  const appliesToFactor=(value:string)=>(!implicitOnly || !sceneSubject.test(value)) &&
    namedControls(value.toLowerCase()).some(key=>key==='roughness' || key==='metalness');
  return clauses.some((clause,i)=>{
    const marker=comparison.exec(clause);
    if(!marker || skipped.has(i)) return false;
    const subject=clause.slice(0,marker.index).trim();
    if(subject) return appliesToFactor(subject);
    // A comma can separate a comparison from its edit in either order.
    return [i-1,i+1].some(j=>clauses[j] && !skipped.has(j) && appliesToFactor(clauses[j]));
  });
}

export function selectedEdit(prompt:string,state:SceneState,selection?:EditSelection):MaterialEdit|undefined {
  const instructions=prompt.replace(/\x60\x60\x60[\s\S]*?(?:\x60\x60\x60|$)/g,' submitted source ');
  // Keep “compared with” in one clause when the parser splits other uses of “with”.
  const text=selection ? instructions.replace(/\bcompared with\b/gi,'compared to') : instructions;
  const directives=resolvePronouns(text,selection);
  const original=refersToSelection(directives) ? requestedHolds(directives) : undefined;
  const explicit=original?.clauses.some((clause,i)=>!original.skipped.has(i) && refersToSelection(clause));
  const comparative=selection && requestsMaterialComparison(text,!explicit);
  if(!explicit) {
    if(comparative) throw new Error(comparisonGuidance);
    return;
  }
  const holds=requestedHolds(directives.replace(/\b(?:the\s+)?(?:selected|picked|highlighted)\s+(?=(?:roughness|metalness)\b)/gi,''));
  const active=holds.clauses.filter((_,i)=>!holds.skipped.has(i));
  if(state.scene!=='lab' || selection?.side!=='after' || !isMaterialId(selection.id)) {
    throw new Error('Select a current BRDF specimen in the Material Lab to edit its material.');
  }
  if(comparative) throw new Error(comparisonGuidance);
  const id=selection.id;
  const edit:MaterialEdit={id};
  const base={...state.params,roughness:materialValue(state,id,'roughness'),metalness:materialValue(state,id,'metalness')};
  for(const raw of active) {
    const clause=raw.toLowerCase().replace(/\b(to|at)\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+)\s*(?:percent(?:age)?|%)?)\s+(roughness|metalness)\b/g,'$3 $1 $2');
    const keys=namedControls(clause);
    if(!keys.length && /\b(?:reset|restore)\b/.test(clause) && /\b(?:material|specimen|sample)\b/.test(clause)) keys.push(...factors);
    if(!keys.length || keys.some(k=>k!=='roughness' && k!=='metalness')) throw new Error('Selected specimens support roughness and metalness edits.');
    if(/\b(?:reset|restore)\b/.test(clause)) {
      for(const key of keys as MaterialKey[]) if(!holds.params.has(key)) {
        edit[key]=null;
        base[key]=materialDefaults(id)[key];
      }
    } else {
      const values:Partial<typeof base>={};
      editMaterial(clause,base,values,true,holds.params);
      for(const key of factors) if(values[key]!==undefined) {edit[key]=values[key];base[key]=values[key];}
    }
  }
  if(edit.roughness===undefined && edit.metalness===undefined) throw new Error('The selected factors are held unchanged.');
  return edit;
}

export function selectedPatch(edit:MaterialEdit):ScenePatch {
  const label=materialDefaults(edit.id).label;
  const changed=factors.filter(key=>edit[key]!==undefined).map(key=>edit[key]===null ? key+' reset' : key);
  return {summary:label+' · '+changed.join(', '),materials:[edit]};
}

export function enforceSelection(patch:ScenePatch,target:MaterialEdit|undefined):ScenePatch {
  if(!target) {
    if(patch.materials) throw new Error('This request did not authorize a specimen edit.');
    return patch;
  }
  const edits=patch.materials;
  if(Object.keys(patch).some(k=>k!=='summary' && k!=='materials') || edits?.length!==1 || edits[0].id!==target.id) {
    throw new Error('Return only the requested factors on the captured specimen.');
  }
  for(const key of factors) {
    const actual=edits[0][key],expected=target[key];
    if((actual===undefined)!==(expected===undefined) || (actual===null)!==(expected===null)) throw new Error('Preserve unrelated specimen factors and reset only requested factors.');
    if(typeof actual==='number' && typeof expected==='number' && Math.abs(actual-expected)>materialValueTolerance) {
      throw new Error('Use the resolved numeric value for selected '+key+'.');
    }
  }
  return patch;
}
