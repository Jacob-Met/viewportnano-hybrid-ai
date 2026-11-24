import { DEFAULT_PARAMS, type ParamKey, type SceneParams } from '../contracts';

export const LIMITS = {exposure:[0.2,2.5],roughness:[0,1],metalness:[0,1],wetness:[0,1],lightWarmth:[0,1],fog:[0,1],bloom:[0,1]} as const;
interface Control {key:ParamKey; words:RegExp; reverse?:RegExp; step:number}
const controls:Control[] = [
  {key:'exposure',words:/\b(exposure|brightness|brighter|brighten|sunny|darker|darken|dark|dim|dimmer|night)\b/,reverse:/\b(darker|darken|dark|dim|dimmer|night)\b/,step:0.2},
  {key:'lightWarmth',words:/\b(lightwarmth|warmth|warm|warmer|sunset|amber|gold|fire|volcanic|cool|cooler|blue|moon|icy)\b/,reverse:/\b(cool|cooler|blue|moon|icy)\b/,step:0.2},
  {key:'wetness',words:/\b(wetness|wet|wetter|rain|rainy|puddles?|slick|dry|dryer|drier|dusty|dust)\b/,reverse:/\b(dry|dryer|drier|dusty|dust)\b/,step:0.23},
  {key:'roughness',words:/\b(roughness|rough|rougher|matte|polish|polished|smoother|smooth|mirror|glossy|glossier)\b/,reverse:/\b(polish|polished|smoother|smooth|mirror|glossy|glossier)\b/,step:0.2},
  {key:'metalness',words:/\b(metalness|metallic|metallicity|metal|chrome|steel)\b/,step:0.25},
  {key:'fog',words:/\b(fog|foggy|foggier|mist|misty|haze|hazy|cloud|clouds|volumetric)\b/,step:0.2},
  {key:'bloom',words:/\b(glow|glowing|bloom|emissive|emission)\b/,step:0.2},
];
const less=/\b(less|lower|reduce|decrease|subtract|cut|weaker|down|dial back|tone down)\b/;
const change=/\b(more|less|increase|raise|lower|reduce|decrease|add|subtract|boost|cut|up|down)\b/;
const number='([+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+))';
const magnitude=number+'\\s*(percentage points?|percent(?:age)?|%)?';
const absolute=new RegExp('(?:\\b(?:to|at)\\s*|=\\s*)'+magnitude);
const relative=new RegExp('\\bby\\s*'+magnitude);
const prefixPercent=new RegExp(number+'\\s*(percent(?:age)?|%)\\s+(?:more|less|higher|lower)\\b');
const coordinatedNames='(?:exposure|brightness|warmth|lightwarmth|wetness|roughness|metalness|fog|bloom)';
const coordinated=new RegExp('\\b(raise|lower|increase|reduce|decrease|set|keep|reset|halve|double|remove)\\s+(?:the\\s+)?('+coordinatedNames+')\\s+and\\s+(?:the\\s+)?('+coordinatedNames+')\\b(\\s+(?:by|to|at)\\s*'+number+'\\s*(?:percentage points?|percent(?:age)?|%)?)?','gi');
const held=/\b(?:keep|leave|preserve|retain|without (?:changing|touching|altering|modifying|affecting)|do not|don't|avoid|unchanged)\b/;

export function directionClauses(prompt:string) {
  // A submitted shader is one authoring command. Its source may contain GLSL
  // punctuation or words that also have meaning in an art direction.
  if(prompt.includes('\x60\x60\x60')) return [prompt];
  const expanded=prompt.replace(coordinated,(_all,verb,first,second,amount='')=>
    verb+' '+first+amount+', '+verb+' '+second+amount
  );
  return expanded.split(/\s+(?=without\s+(?:changing|altering|touching|modifying|affecting))|\s*[,;\n]\s*|\s+(?:and(?:\s+then)?|but|then|while|with)\s+/i).map(s=>s.trim()).filter(Boolean);
}
export function heldDirection(clause:string) {return held.test(clause) || /\bno (?:changes?|edits?|adjustments?) to\b|\bno (?:\w+\s+){1,3}(?:changes?|edits?)\b|\b(?:stays?|remains?) (?:the same|as is)\b/.test(clause);}
export function boundParam(key:ParamKey,value:number) {
  const [min,max]=LIMITS[key];
  return Math.round((Math.max(min,Math.min(max,value))+Number.EPSILON)*1000)/1000;
}
function nextValue(clause:string,control:Control,match:RegExpExecArray,current:number) {
  const negative=control.reverse?.test(match[0]) ? -1 : 1;
  const sign=(less.test(clause) ? -1 : 1)*negative;
  if(/\breset|\brestore.*\bdefault/.test(clause)) return DEFAULT_PARAMS[control.key];
  if(/\b(?:no|remove|disable|eliminate|turn off|clear)\b/.test(clause)) return LIMITS[control.key][0];
  const range=clause.slice((match.index??0)+match[0].length);
  const set=absolute.exec(range);
  if(set) return Number(set[1])/(set[2]?100:1);
  if(/\b(?:halve|half)\b/.test(clause)) return current/2;
  if(/\b(?:double|twice)\b/.test(clause)) return current*2;
  const by=relative.exec(clause) ?? prefixPercent.exec(clause);
  const adjacent=new RegExp('^\\s*'+magnitude).exec(range);
  const amount=by ?? adjacent;
  if(amount) {
    const n=Number(amount[1]);
    const percent=amount[2] && !amount[2].startsWith('percentage point');
    if(by || change.test(clause) || /^[+-]/.test(amount[1])) {
      const delta=percent ? current*n/100 : amount[2] ? n/100 : n;
      return current+sign*delta;
    }
    return n/(amount[2]?100:1);
  }
  const strength=/\b(slightly|gently|subtly|touch|little|bit)\b/.test(clause)?0.5:/\b(much|dramatically|strongly|lot)\b/.test(clause)?1.5:1;
  return current+sign*control.step*strength;
}
export function editMaterial(clause:string,state:SceneParams,params:Partial<SceneParams>,explicitRoughness:boolean,held:ReadonlySet<ParamKey>) {
  clause=clause.replace(/^(?:make|give)\s+(?:the|my|our|this|these)\s+.*?\b(?:rings?|orbs?|mech|arch|cathedral|shader|scene|material|surface|lighting)\b\s+/,'');
  clause=clause.replace(/\b(?:on|around|behind|above|below|beside|near)\s+(?:the|my|our|this|these|existing|current)\s+.*?(?=\s+(?:by|to|at)\s*[+-]?(?:\d|\.\d)|$)/g,' ');
  for(const control of controls) {
    const match=control.words.exec(clause);
    if(!match || held.has(control.key)) continue;
    const current=params[control.key]??state[control.key];
    const next=boundParam(control.key,nextValue(clause,control,match,current));
    params[control.key]=next;
    if(control.key==='wetness' && match[0]!=='wetness' && !explicitRoughness && !held.has('roughness')) {
      params.roughness=boundParam('roughness',(params.roughness??state.roughness)-(next-current)*0.65);
    }
  }
}
export function namesRoughness(clause:string) {return controls[3].words.test(clause);}

export function namesMaterialControl(clause:string) {return controls.some(control=>control.words.test(clause));}

export function namedControls(clause:string) {return controls.filter(control=>control.words.test(clause)).map(control=>control.key);}
