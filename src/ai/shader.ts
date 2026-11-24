const signature = 'vec3 shadeMaterial(vec3 color, vec3 normal, vec3 world, float time)';
const signaturePattern = /\bvec3\s+shadeMaterial\s*\(\s*vec3\s+\w+\s*,\s*vec3\s+\w+\s*,\s*vec3\s+\w+\s*,\s*float\s+\w+\s*\)\s*\{/;
// Generated material loops must have a small, statically bounded trip count.
function boundedLoops(body: string) {
  const loops = body.match(/\bfor\b/g) ?? [];
  if (!loops.length) return true;
  const headers = [...body.matchAll(/\bfor\s*\(\s*int\s+(\w+)\s*=\s*0\s*;\s*\1\s*<\s*(\d{1,3})\s*;\s*(?:\+\+\1|\1\+\+|\1\s*\+=\s*1)\s*\)/g)];
  if (headers.length !== loops.length) return false;
  const remainder = headers.reduce((text,header)=>text.replace(header[0],''),body);
  let maxIterations = 1;
  for (const [,counter,limit] of headers) {
    maxIterations *= Number(limit);
    if (maxIterations > 256 || new RegExp('(?:\\b'+counter+'\\s*(?:[+*/%-]?=(?!=)|\\+\\+|--)|(?:\\+\\+|--)\\s*'+counter+'\\b)').test(remainder)) return false;
  }
  return true;
}
export function usableShader(source: string) {
  const body = source.replace(/\/\*[\s\S]*?\*\//g,'').replace(/\/\/[^\n]*/g,'');
  return source.length <= 8192 && !source.includes('\0') && signaturePattern.test(body) && boundedLoops(body) && !/^\s*#/m.test(body) && !/\b(?:uniform|discard|while|do|main)\b/.test(body);
}
const materials: ReadonlyArray<[RegExp,string,string]> = [
  [/lava|magma|volcan/, 'lava fissures',
    'float vein = sin(world.x * 5.0 + sin(world.z * 4.0) + time * 0.2);\n  return mix(color * 0.55, vec3(1.4, 0.22, 0.035), smoothstep(0.90, 1.0, vein));'],
  [/stripe|band|contour|strat/, 'contour bands',
    'float band = 0.5 + 0.5 * sin(world.y * 17.0 + 1.5 * sin(world.x * 2.0));\n  return color * mix(0.65, 1.25, smoothstep(0.3, 0.7, band));'],
  [/cloud|mist|marble|noise|procedural/, 'marbled surface',
    'float grain = sin(world.x * 4.0 + 1.4 * sin(world.z * 3.0) + 0.5 * sin(world.y * 8.0));\n  return mix(color * 0.65, color + vec3(0.2), smoothstep(-0.85, 0.85, grain));'],
  [/rim|fresnel|iridescen/, 'grazing-angle tint',
    'float rim = pow(1.0 - abs(normal.y), 2.5);\n  return mix(color, vec3(0.84, 0.49, 0.23), rim * 0.58);']
];
export function localShader(command: string,current: string | null) {
  if (/repair|fix|typo/i.test(command) && /shader|glsl|typo/i.test(command)) {
    const submitted = command.match(/\x60\x60\x60(?:glsl)?\s*([\s\S]*?)\x60\x60\x60/i)?.[1];
    const source = submitted ?? current;
    if (!source) return;
    const shader = source.replace(/\b(?:vce3|vec33|vet3|v3ec)\b/g,'vec3').replace(/\bflaot\b/g,'float').replace(/\bretun\b/g,'return');
    if (shader !== source && usableShader(shader)) return {shader,description:'shader typo repair'};
    return;
  }
  if (!/\b(shader|glsl)\b/i.test(command)) return;
  const author=/\b(?:create|write|generate|author|apply|build|replace|synthesize|make)\b/i.exec(command);
  const shaderNoun=/\b(?:shader|glsl)\b/i.exec(command)!;
  const bare=/^(?:(?:a|lava|magma|striped|banded|contour|marbled?|noise|procedural|rim|fresnel|cloud|mist|iridescent|glsl|shader)\s*)+$/i.test(command.trim());
  if(!bare && (!author || author.index>shaderNoun.index || /\b(?:existing|current|exposure|fog|bloom|lighting|light|roughness|wetness|warmer|cooler|brighter|darker)\b/i.test(command.slice(author.index,shaderNoun.index)))) return;
  if(/\b(?:brighter|darker|warmer|cooler|wetter|rougher|glossier)\b/i.test(command.slice(shaderNoun.index+shaderNoun[0].length))) return;
  for (const [match,description,body] of materials) {
    if (match.test(command.toLowerCase())) return {shader:signature+' {\n  '+body+'\n}',description};
  }
}
