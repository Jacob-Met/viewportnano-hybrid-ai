import type {StructurePart} from '../contracts';
type V3 = [number,number,number];
const digits = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
function count(command: string, fallback: number) {
  const match = command.match(/\b(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/);
  return match ? Math.max(1,Math.min(24,Number(match[1]) || digits.indexOf(match[1]))) : fallback;
}
export function wantsStructure(command:string):boolean {
  const s = command.toLowerCase();
  const noun=/\b(rings?|torus|arch(?:es)?|pillars?|columns?|cathedral|mech|spheres?|orbs?|towers?|spires?)\b/.exec(s);
  if(!noun) return false;
  const prefix=s.slice(0,noun.index);
  const action=/\b(add|build|create|construct|generate|spawn|place|rebuild|replace|design)\b/.exec(prefix);
  const simple=/^(?:(?:an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+|bronze|copper|gold|brass|steel|chrome|red|scarlet|articulated|gothic|pointed)\s+)*$/;
  if(action) {
    const object=prefix.slice(action.index+action[0].length);
    if(/\b(?:to|on|behind|around|above|below|near|for|fog|bloom|lighting|light|exposure|wetness|roughness|shader)\b/.test(object)) return false;
  } else if(!simple.test(prefix) || s.slice(noun.index+noun[0].length).trim()) return false;
  return true;
}
export function localStructure(command:string,previous:StructurePart[]) {
  if(!wantsStructure(command)) return;
  const s=command.toLowerCase();
  const parts: StructurePart[] = [];
  const color: V3 = /bronze|copper/.test(s) ? [0.64,0.32,0.14] : /gold|brass/.test(s) ? [0.76,0.54,0.19] : /steel|chrome/.test(s) ? [0.54,0.59,0.65] : /red|scarlet/.test(s) ? [0.66,0.13,0.08] : [0.36,0.32,0.27];
  const bright: V3 = color.map(c=>Math.min(1,c*1.5+0.06)) as V3;
  function add(shape:StructurePart['shape'],position:V3,scale:V3,rotation:V3=[0,0,0],accent=false) {
    parts.push({shape,position,rotation,scale,color:accent?bright:color,roughness:accent?0.23:0.42,metalness:0.64});
  }
  let description: string;
  if (/mech/.test(s)) {
    for(const side of [-1,1]) {
      add('box',[side*1.15,0.24,0.2],[1.05,0.46,1.62]);
      add('cylinder',[side*1.04,1.23,0],[0.36,1.95,0.36],[0,0,side*0.14]);
      add('sphere',[side*0.91,2.08,0],[0.53,0.46,0.53],[0,0,0],true);
      add('cylinder',[side*0.75,2.65,0],[0.34,1.28,0.34],[0,0,side*0.18]);
      add('box',[side*1.72,3.63,0],[1.25,0.43,0.78],[0,0,-side*0.22]);
      add('sphere',[side*2.27,3.47,0],[0.39,0.39,0.39],[0,0,0],true);
      add('cylinder',[side*2.36,2.85,0],[0.29,1.16,0.29],[0,0,side*0.13]);
    }
    add('box',[0,3.51,0],[2.53,0.84,1.33]);
    add('torus',[0,3.64,0.72],[0.68,0.68,0.68],[Math.PI/2,0,0],true);
    add('sphere',[0,4.36,0],[0.66,0.69,0.6]);
    description='articulated mech';
  } else if (/arch|cathedral|tower|spire/.test(s)) {
    const bays=count(s,/cathedral/.test(s)?3:1);
    for(let i=0;i<Math.min(6,bays);i++) {
      const z=(i-(Math.min(6,bays)-1)/2)*2.1;
      for(const side of [-1,1]) {
        add('box',[2*side,0.24,z],[0.8,0.48,0.92]);
        add('cylinder',[2*side,1.8,z],[0.32,3.2,0.32]);
        add('box',[side*1.02,3.96,z],[2.48,0.38,0.54],[0,0,-side*0.54],true);
      }
      add('sphere',[0,4.56,z],[0.36,0.38,0.36],[0,0,0],true);
    }
    description='pointed arcade';
  } else {
    const shape:StructurePart['shape']=/ring|torus/.test(s)?'torus':/orb|sphere/.test(s)?'sphere':'cylinder';
    const n=count(s,1);
    for(let i=0;i<n;i++) {
      const columns=Math.min(n,6);
      const x=(i%columns-(columns-1)/2)*1.55;
      const z=(Math.floor(i/columns)-(Math.ceil(n/columns)-1)/2)*1.55;
      if(shape==='torus') add(shape,[x,1.55,z],[0.68,0.68,0.68],[Math.PI/2,0,0],true);
      else if(shape==='sphere') add(shape,[x,0.82,z],[0.72,0.72,0.72]);
      else add(shape,[x,1.5,z],[0.38,3,0.38]);
    }
    description=n+' '+(shape==='torus'?'ring':shape==='sphere'?'orb':'pillar')+(n===1?'':'s');
  }
  const existing=/\b(rebuild|replace)\b/.test(s)?[]:previous;
  if(existing.length+parts.length>96) throw new Error('This edit exceeds the 96-part scene limit. Rebuild the structure or request fewer parts.');
  return {structures:[...existing,...parts],description};
}
