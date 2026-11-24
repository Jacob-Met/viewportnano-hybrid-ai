import {directionClauses,heldDirection,namesMaterialControl} from './material';
import {wantsStructure} from './structure';

const author=/\b(?:add|create|generate|build|rebuild|construct|design|assemble|implement|author|write|rewrite|replace|synthesize|model|make)\b/;
const heavyStructure=/\b(?:cathedral|mech|articulated|gothic architecture|cityscape|city|fortress|architecture|multi[- ]object|structural assembly)\b/;
const shader=/\b(?:shader|glsl|render(?:ing)? pass|effect|volume|shafts?)\b/;
const advanced=/\b(?:procedural|multi[- ]?pass|raymarch\w*|ray[- ]?march\w*|volumetric|custom|complex)\b/;
const stopAtReference=/\b(?:around|near|on|over|above|beside|behind|under|in front of|in|for|to)\b/;

function authorsHeavyAsset(clause:string) {
  const verb=author.exec(clause);
  if(!verb) return false;
  const target=clause.slice(verb.index+verb[0].length).trim();
  // “Make this mech warmer” names the recipient of a material edit. “Make
  // a new mech” names the result of an authoring request.
  if(verb[0]==='make' && (!/^(?:(?:me|us)\s+)?(?:a|an|new)\s/.test(target) || /\b(?:warmer|cooler|wetter|brighter|darker|rougher|smoother)\b/.test(target))) return false;
  const object=target.split(stopAtReference,1)[0];
  if(heavyStructure.test(object)) return true;
  if(wantsStructure(clause) && (verb[0]==='rebuild' || advanced.test(object))) return true;
  return shader.test(object) && advanced.test(object);
}

// Length is a fallback for unrecognized instructions. Recognized parameter
// edits, asset references, preservation clauses and pasted source do not
// independently justify promoting a request from prefer-device to cloud-only.
export function needsRefinement(prompt:string,threshold:number) {
  const instructions=prompt.replace(/\x60\x60\x60[\s\S]*?(?:\x60\x60\x60|$)/g,' submitted source ');
  let unresolved=0;
  for(const raw of directionClauses(instructions)) {
    const clause=raw.toLowerCase();
    if(heldDirection(clause)) continue;
    if(authorsHeavyAsset(clause)) return true;
    if(/\b(?:transform|convert|turn)\b.+?\binto\b/.test(clause) && heavyStructure.test(clause.split(/\binto\b/).at(-1)??'')) return true;
    if(namesMaterialControl(clause) || wantsStructure(clause) || /\b(?:fix|repair)\b.*\b(?:typo|glsl|shader)\b/.test(clause)) continue;
    unresolved+=clause.length;
  }
  return unresolved>=threshold;
}
