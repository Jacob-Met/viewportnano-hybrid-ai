import type { ParamKey, SceneState } from '../contracts';
import { requestedHolds } from './holds';
import { LIMITS } from './material';

const aliases=new Map<string,ParamKey>([
  ['warmer light','lightWarmth'],['cooler light','lightWarmth'],
  ['wetter stone','wetness'],['drier stone','wetness']
]);
const control='exposure|roughness|metalness|wetness|warmth|lightwarmth|fog|bloom';
const numeric=new RegExp('^(set|increase|reduce) (?:the )?('+control+') (to|by) (\\d+(?:\\.\\d+)?|\\.\\d+) ?(%)?$');
const holdTarget='(?:'+control+'|lighting|shader|geometry)';
const hold=new RegExp('^(?:keep (?:the )?'+holdTarget+' unchanged|without changing (?:the )?'+holdTarget+')$');

function numericControl(clause:string,state:SceneState):ParamKey|undefined {
  const match=numeric.exec(clause);
  if(!match) return;
  const [,verb,word,relation,number,percent]=match;
  const key=word==='warmth'||word==='lightwarmth' ? 'lightWarmth' : word as ParamKey;
  const absolute=verb==='set';
  if(absolute!==(relation==='to')) return;
  const amount=Number(number)/(percent?100:1);
  if(!Number.isFinite(amount) || (!absolute && amount<=0)) return;
  const current=state.params[key];
  const delta=percent ? current*amount : amount;
  const target=absolute ? amount : current+(verb==='reduce'?-delta:delta);
  const [min,max]=LIMITS[key];
  if(target<min || target>max) return;
  return key;
}

// This only recognizes complete commands. The existing scene compiler owns
// parameter values, rounding, wetness/roughness coupling and preservation.
export function isExactSceneControl(prompt:string,state:SceneState):boolean {
  const text=prompt.toLowerCase().replace(/[ \t]+/g,' ');
  const clauses=text.split(/ *[,;] *| and | (?=without changing )/);
  const actions=new Set<ParamKey>();
  let hasHold=false;
  for(const clause of clauses) {
    if(hold.test(clause)) {hasHold=true;continue;}
    const key=aliases.get(clause)??numericControl(clause,state);
    if(!key || actions.has(key)) return false;
    actions.add(key);
  }
  if(!actions.size) return false;
  if(hasHold) {
    const held=requestedHolds(prompt).params;
    for(const key of actions) if(held.has(key)) return false;
  }
  return true;
}
