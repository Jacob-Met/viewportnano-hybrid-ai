import type {Engine,EngineMetrics,SceneState,ShaderResult} from '../contracts';
import {portraitDistance,portraitYaw,validOrbit,type OrbitSnapshot} from './camera';
import {updateVisible} from './visibility';
import {pick} from './picking';
import {viewProjection,type Part} from './geometry';
import {makeScene,cameras} from './scenes';
import {defaultShader,geoVert,maskVert,maskFrag,shadowVert,shadowFrag,fullVert,atmosphereFrag,skyFrag,surfaceFrag,mayReadMaterialTime,blurFrag,toneFrag} from './shaders';
import {exportGLB,exportHTML} from './exports';
import {program,target,release,sceneResource,releaseScene,updateSpecimenMaterials,type Res,type Target,type Program} from './gpu';
type DefaultKey='generic'|'reactor'|'alpine';
type MaterialProgram=Program & {readsTime:boolean;defaultKey:DefaultKey|null};
type PausableEngine=Engine & {setPaused(value:boolean):void};
const sceneIndex={torii:0,reactor:1,alpine:2,lab:3} as const;
function defaultKey(scene:SceneState['scene']):DefaultKey{
 return scene==='reactor'||scene==='alpine'?scene:'generic';
}
function withActiveShader(state:SceneState,active:string):SceneState{
 return (state.shader??defaultShader)===active?state:{...state,shader:active===defaultShader?null:active};
}
function makeGPU(canvas:HTMLCanvasElement,gl:WebGL2RenderingContext,initial:SceneState,restored?:OrbitSnapshot):PausableEngine & {captureOrbit():OrbitSnapshot}{
 let state=initial,res=sceneResource(gl,makeScene(state),state.scene==='torii'),previous:SceneState|null=null,before:Res|null=null,beforeProgram:MaterialProgram|null=null;
 let selection:{part:Part;resource:Res;group:Res['groups'][number]}|null=null,showOutline=false;
 const mask=program(gl,maskVert,maskFrag);
 // Torii and Lab share the original generic default. Only reactor and alpine add variants.
 const defaults=new Map<DefaultKey,MaterialProgram>();
 let beforeFallback:MaterialProgram|null=null;
 function materialProgram(src:string,scene:SceneState['scene']){
  const key=src===defaultShader?defaultKey(scene):null;
  if(key!==null){const existing=defaults.get(key);if(existing)return existing;}
  // Keep private scene animation separate from the public authored clock, including legacy GLSL names.
  let clock='viewportNanoSceneTime';while(src.includes(clock))clock+='_';
  const p=program(gl,geoVert,surfaceFrag(src,clock,key!==null&&key!=='generic'?sceneIndex[key]:undefined));
  p.u.sceneClock=p.u[clock];
  const material={...p,readsTime:mayReadMaterialTime(src),defaultKey:key};
  if(key!==null)defaults.set(key,material);
  return material;
 }
 function releaseAuthored(p:MaterialProgram|null){if(p&&p.defaultKey===null)gl.deleteProgram(p.id);}
 let source=defaultShader,shader=materialProgram(source,initial.scene);
 const sun=program(gl,shadowVert,shadowFrag),sky=program(gl,fullVert,skyFrag),blur=program(gl,fullVert,blurFrag),tone=program(gl,fullVert,toneFrag);
 gl.useProgram(blur.id);gl.uniform1i(blur.u.source,0);gl.useProgram(tone.id);gl.uniform1i(tone.u.source,0);gl.uniform1i(tone.u.glow,1);
 const atmosphere=program(gl,fullVert,atmosphereFrag);gl.useProgram(sky.id);gl.uniform1i(sky.u.skyAtlas,4);
 const quad=gl.createVertexArray()!,eye=new Float32Array(3),vp=new Float32Array(16),lightVP=new Float32Array(16);
 viewProjection(lightVP,new Float32Array([-30.6,51.6,20.8]),0,0,-5,1,26);
 const freq=new Float64Array(120),sorted=new Float64Array(120);let used=0,head=0,samplesDirty=false;
 const ext=gl.getExtension('WEBGL_debug_renderer_info');const renderer=String(gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER));
 const software=/swiftshader|llvmpipe/i.test(renderer);
 const stats:EngineMetrics & {glError:number}={glError:0,fps:0,frameMs:0,p95FrameMs:0,cpuMs:0,drawCalls:0,triangles:0,renderer,width:0,height:0,quality:'Studio'};
 let cam=cameras[state.scene],az=cam[0],el=cam[1],dist=cam[2],rotate=false,wire=false,split=.5;
 let pendingOrbit=validOrbit(restored,state.scene)?restored:undefined;
 function captureOrbit():OrbitSnapshot {
  if(pendingOrbit)return {...pendingOrbit};
  const aspect=base?base.w/base.h:Math.max(1,canvas.clientWidth)/Math.max(1,canvas.clientHeight);
  return {scene:state.scene,azimuth:az+portraitYaw(state.scene,aspect),elevation:el,distance:dist*portraitDistance(aspect),aspect};
 }
 const softwareScale=Math.min(1,Math.sqrt(480000/Math.max(1,canvas.clientWidth*canvas.clientHeight)));
 let frame=0,prevTime=0,running=true,paused=false,s=0,quality=software?softwareScale:1,slow=0,fast=0;
 let base:Target|null=null,half:Target|null=null,quarter:Target|null=null,up:Target|null=null;
 function resize(w:number,h:number){w=Math.max(1,w);h=Math.max(1,h);if(base?.w===w&&base.h===h)return;
 if(base&&half&&quarter&&up){release(gl,base);release(gl,half);release(gl,quarter);release(gl,up);}
 if(pendingOrbit){
  const aspect=w/h;az=pendingOrbit.azimuth-portraitYaw(state.scene,aspect);el=pendingOrbit.elevation;dist=pendingOrbit.distance/portraitDistance(aspect);pendingOrbit=undefined;
 }
 canvas.width=w;canvas.height=h;base=target(gl,w,h,true);half=target(gl,Math.max(1,w>>1),Math.max(1,h>>1),false);quarter=target(gl,Math.max(1,w>>2),Math.max(1,h>>2),false);up=target(gl,half.w,half.h,false);stats.width=w;stats.height=h;}
 function texture(unit:number,t:WebGLTexture){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);}
 function draw(r:Res,lines:boolean,mirror=false,studio=false){for(let i=0;i<r.groups.length;i++){const g=r.groups[i],view=mirror?g.mirror:g.color;if(!view.instances)continue;gl.bindVertexArray(view.vao);
 if(view.wired!==lines){gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,lines?g.wire:g.fill);view.wired=lines;}
 const soften=studio&&!lines&&g.shape==='sphere';
 if(soften){gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);}
 gl.drawElementsInstanced(lines?gl.LINES:gl.TRIANGLES,lines?g.count*2:g.count,gl.UNSIGNED_SHORT,0,view.instances);if(soften)gl.disable(gl.BLEND);stats.drawCalls++;if(!lines)stats.triangles+=g.count/3*view.instances;}}
 function shadow(r:Res){if(!r.dirty)return;r.dirty=false;gl.disable(gl.SCISSOR_TEST);gl.bindFramebuffer(gl.FRAMEBUFFER,r.f);gl.viewport(0,0,1024,1024);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT);gl.useProgram(sun.id);gl.uniformMatrix4fv(sun.u.vp,false,lightVP);draw(r,false);}
 function markSelected(r:Res){
  if(!selection||selection.resource!==r)return;
  const group=selection.group;gl.useProgram(mask.id);gl.uniformMatrix4fv(mask.u.vp,false,vp);gl.uniformMatrix4fv(mask.u.model,false,selection.part.mat);
  gl.bindVertexArray(group.color.vao);gl.depthFunc(gl.LEQUAL);gl.depthMask(false);gl.colorMask(false,false,false,true);
  gl.drawElements(wire?gl.LINES:gl.TRIANGLES,wire?group.count*2:group.count,gl.UNSIGNED_SHORT,0);
  gl.colorMask(true,true,true,true);gl.depthMask(true);gl.depthFunc(gl.LESS);stats.drawCalls++;if(!wire)stats.triangles+=group.count/3;
 }
 function full(p:Program){gl.useProgram(p.id);gl.bindVertexArray(quad);}
 function triangle(){gl.drawArrays(gl.TRIANGLES,0,3);stats.drawCalls++;}
 let lastState:SceneState|null=null,lastProgram:Program|null=null,lastAz=NaN,lastEl=NaN,lastDist=NaN,lastAspect=NaN,lastMirror=false;
 function cameraAzimuth(st:SceneState,aspect:number){return az+portraitYaw(st.scene,aspect);}
 function paint(st:SceneState,r:Res,p:Program,left:number,right:number,mirror=false){
 const b=mirror?r.reflection.target!:base!,w=b.w,h=b.h;gl.bindFramebuffer(gl.FRAMEBUFFER,b.f);gl.viewport(0,0,w,h);if(left>0||right<w){gl.enable(gl.SCISSOR_TEST);gl.scissor(left,0,right-left,h);}else gl.disable(gl.SCISSOR_TEST);
 gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.DEPTH_TEST);full(sky);texture(4,r.env.t);
 const a=w/h,changed=st!==lastState||p!==lastProgram||az!==lastAz||el!==lastEl||dist!==lastDist||a!==lastAspect||mirror!==lastMirror;
 if(changed){const c=cameras[st.scene],heading=cameraAzimuth(st,a),distance=dist*portraitDistance(a);eye[0]=c[3]+Math.sin(heading)*Math.cos(el)*distance;eye[1]=c[4]+Math.sin(el)*distance;eye[2]=c[5]+Math.cos(heading)*Math.cos(el)*distance;
 const ty=mirror?-c[4]:c[4];if(mirror)eye[1]=-eye[1];viewProjection(vp,eye,c[3],ty,c[5],a);if(mirror)r.reflection.vp.set(vp);gl.uniform3fv(sky.u.eye,eye);gl.uniform3f(sky.u.target,c[3],ty,c[5]);gl.uniform1f(sky.u.aspect,a);}triangle();
 gl.enable(gl.DEPTH_TEST);gl.useProgram(p.id);gl.uniform1f(p.u.sceneClock,s);if(p.u.time!=null)gl.uniform1f(p.u.time,s);if(changed){gl.uniformMatrix4fv(p.u.vp,false,vp);gl.uniformMatrix4fv(p.u.lightVP,false,lightVP);gl.uniform3fv(p.u.eye,eye);
 const q=st.params;gl.uniform4f(p.u.tuning,q.roughness,q.metalness,q.wetness,0);gl.uniform3f(p.u.climate,q.lightWarmth,q.fog,0);if(p.u.scene!=null)gl.uniform1i(p.u.scene,sceneIndex[st.scene]);gl.uniform1i(p.u.depthMap,2);gl.uniform1i(p.u.skyAtlas,4);gl.uniform1i(p.u.mirrorPass,mirror?1:0);if(p.u.reflectVP!=null)gl.uniformMatrix4fv(p.u.reflectVP,false,r.reflection.vp);if(p.u.reflection!=null)gl.uniform1i(p.u.reflection,3);lastState=st;lastProgram=p;lastAz=az;lastEl=el;lastDist=dist;lastAspect=a;lastMirror=mirror;}texture(2,r.t);texture(3,mirror?quarter!.t:(r.reflection.target?.t??quarter!.t));updateVisible(gl,r,vp,mirror);draw(r,wire,mirror,st.scene==='lab');if(showOutline&&!mirror)markSelected(r);gl.disable(gl.SCISSOR_TEST);}
 function blurStep(from:Target,to:Target,first:number,radius:number){gl.bindFramebuffer(gl.FRAMEBUFFER,to.f);gl.viewport(0,0,to.w,to.h);texture(0,from.t);gl.uniform2f(blur.u.stepSize,radius/from.w,radius/from.h);gl.uniform1i(blur.u.first,first);triangle();}
 function prepareSky(st:SceneState,r:Res){if(r.warmth===st.params.lightWarmth)return;r.warmth=st.params.lightWarmth;
 gl.disable(gl.DEPTH_TEST);gl.disable(gl.SCISSOR_TEST);gl.bindFramebuffer(gl.FRAMEBUFFER,r.env.f);gl.viewport(0,0,r.env.w,r.env.h);
 full(atmosphere);gl.uniform1i(atmosphere.u.scene,sceneIndex[st.scene]);gl.uniform1f(atmosphere.u.warmth,r.warmth);triangle();
 if(st.scene==='lab'){texture(4,r.env.t);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);}}
 function prepareReflection(st:SceneState,r:Res,p:MaterialProgram){
  const q=st.params;if(st.scene!=='torii'||q.wetness<.005)return;
  const cache=r.reflection,w=Math.max(1,base!.w>>1),h=Math.max(1,base!.h>>1);
  if(cache.target?.w!==w||cache.target.h!==h){
   if(cache.target)release(gl,cache.target);cache.target=target(gl,w,h,true);cache.program=null;
  }
  if((!p.readsTime||cache.materialTime===s)&&cache.program===p.id&&cache.az===az&&cache.el===el&&cache.dist===dist&&cache.wire===wire&&
   cache.roughness===q.roughness&&cache.metalness===q.metalness&&cache.wetness===q.wetness&&cache.warmth===q.lightWarmth&&cache.fog===q.fog)return;
  paint(st,r,p,0,w,true);cache.materialTime=s;cache.program=p.id;cache.az=az;cache.el=el;cache.dist=dist;cache.wire=wire;
  cache.roughness=q.roughness;cache.metalness=q.metalness;cache.wetness=q.wetness;cache.warmth=q.lightWarmth;cache.fog=q.fog;
 }
 function render(compare=true){
  showOutline=compare&&selection!==null;stats.drawCalls=0;stats.triangles=0;
  const b=base!,w=b.w,h=b.h,cut=compare&&previous&&before?Math.round(w*split):0;
  // Warm both reflection caches at the same scene time, even for a collapsed comparison pane.
  shadow(res);prepareSky(state,res);prepareReflection(state,res,shader);
  if(cut<w)paint(state,res,shader,cut,w);
  if(compare&&previous&&before){
   const p=beforeProgram??(source===defaultShader?beforeFallback!:shader);shadow(before);prepareSky(previous,before);prepareReflection(previous,before,p);
   if(cut>0)paint(previous,before,p,0,cut);
  }
  gl.disable(gl.DEPTH_TEST);
  const down=half!,small=quarter!,glow=up!;
  // Bloom samples the combined HDR image across the divider.
  full(blur);blurStep(b,down,1,1.4);blurStep(down,small,0,2.4);blurStep(small,glow,0,1.6);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w,h);full(tone);texture(0,b.t);texture(1,glow.t);
  gl.uniform1i(tone.u.outline,showOutline?1:0);if(showOutline){
   gl.uniform2f(tone.u.edgeStep,1.05/Math.max(w,canvas.clientWidth*.75),1.05/Math.max(h,canvas.clientHeight*.75));
   const halfPixel=.5/w;gl.uniform2f(tone.u.outlineRange,previous&&selection?.resource===res?cut/w+halfPixel:0,previous&&selection?.resource===before?cut/w-halfPixel:1);
  }
  if(cut<w){
   if(cut>0){gl.enable(gl.SCISSOR_TEST);gl.scissor(cut,0,w-cut,h);}
   gl.uniform2f(tone.u.grade,state.params.exposure,state.params.bloom);triangle();
  }
  if(cut>0&&previous){
   gl.enable(gl.SCISSOR_TEST);gl.scissor(0,0,cut,h);gl.uniform2f(tone.u.grade,previous.params.exposure,previous.params.bloom);triangle();
  }
  gl.disable(gl.SCISSOR_TEST);
 }
 function schedule(){if(running&&!paused&&!document.hidden&&!gl.isContextLost()&&!frame)frame=requestAnimationFrame(tick);}
 function suspend(){if(frame)cancelAnimationFrame(frame);frame=0;prevTime=0;}
 function visibility(){if(document.hidden)suspend();else schedule();}
 function tick(now:number){frame=0;if(!running||paused||document.hidden||gl.isContextLost())return;const start=performance.now(),dt=prevTime?now-prevTime:0;prevTime=now;
 const width=canvas.clientWidth,height=canvas.clientHeight;
 const minimumScale=software?Math.min(1,Math.max(.35,224/Math.max(1,Math.min(width,height)))):.55;
 if(software&&quality<minimumScale)quality=minimumScale;
 if(dt>0){samplesDirty=true;freq[head]=dt;head=(head+1)%freq.length;used=Math.min(used+1,freq.length);stats.frameMs=stats.frameMs?stats.frameMs*.92+dt*.08:dt;stats.fps=1000/stats.frameMs;
 if(dt>24){slow++;fast=0;}else if(dt<17.5){fast++;slow=0;}if(slow>=(software?4:18)&&quality>minimumScale){quality=Math.max(minimumScale,quality-.125);slow=0;}if(fast>=240&&quality<1){quality=Math.min(1,quality+.0625);fast=0;}}
 s=now/1000;if(rotate)az+=Math.min(dt,65)*.00008;const dpr=(software?1:Math.min(2,window.devicePixelRatio||1))*quality;
 resize(Math.round(width*dpr),Math.round(height*dpr));render();stats.cpuMs=performance.now()-start;stats.quality=quality>.95?'Studio':'Adaptive';schedule();}
 function compileShader(next:string,scene=state.scene):ShaderResult{if(next===source&&(shader.defaultKey===null||shader.defaultKey===defaultKey(scene)))return {ok:true,log:''};try{const nextProgram=materialProgram(next,scene);releaseAuthored(shader);shader=nextProgram;source=next;state=withActiveShader(state,source);return {ok:true,log:''};}catch(e){const log=e instanceof Error?e.message:String(e),m=log.match(/(?:ERROR:\s*)?\d+:(\d+)/);return {ok:false,log,line:m?Number(m[1]):undefined};}}
 if(initial.shader!==null){compileShader(initial.shader);state=withActiveShader(initial,source);}document.addEventListener('visibilitychange',visibility);schedule();
 return {
 setState(next){const changed=next.scene!==state.scene;if(changed||(next.structures!==state.structures&&JSON.stringify(next.structures)!==JSON.stringify(state.structures))){const nr=sceneResource(gl,makeScene(next),next.scene==='torii');if(selection?.resource===res)selection=null;releaseScene(gl,res);res=nr;}
 else if(next.scene==='lab'&&next.materialOverrides!==state.materialOverrides)updateSpecimenMaterials(gl,res,next);
 if(changed){pendingOrbit=undefined;cam=cameras[next.scene];az=cam[0];el=cam[1];dist=cam[2];}
 const result=compileShader(next.shader??defaultShader,next.scene);
 if(!result.ok&&shader.defaultKey!==null&&shader.defaultKey!==defaultKey(next.scene))compileShader(source,next.scene);
 state=withActiveShader(next,source);},
 setComparison(prev,amount){split=Math.max(0,Math.min(1,amount));if(prev===previous)return;if(before){if(selection?.resource===before)selection=null;releaseScene(gl,before);before=null;}releaseAuthored(beforeProgram);beforeProgram=null;beforeFallback=null;previous=prev;
 if(prev){before=sceneResource(gl,makeScene(prev),prev.scene==='torii');try{beforeProgram=materialProgram(prev.shader||defaultShader,prev.scene);}catch{beforeFallback=materialProgram(defaultShader,prev.scene);}}},
 orbit(dx,dy){az-=dx*.005;el=Math.max(-.10,Math.min(1.24,el+dy*.004));},zoom(delta){dist=Math.max(5.8,Math.min(68,dist*Math.exp(Math.max(-600,Math.min(600,delta))*.001)));},
 select(x,y){
  const onPrevious=previous!==null&&before!==null&&x*canvas.width<Math.round(canvas.width*split);
  const selectedState=onPrevious?previous!:state,selectedGeometry=onPrevious?before!:res;
  const aspect=canvas.width/canvas.height,distance=dist*portraitDistance(aspect);
  const part=pick(selectedGeometry.parts,x,y,aspect,cameraAzimuth(selectedState,aspect),el,distance,cameras[selectedState.scene]);
  const group=part&&selectedGeometry.groups.find(g=>g.shape===part.shape);
  selection=part&&group?{part,group,resource:selectedGeometry}:null;
  return part?.name??null;
 },
 getSelectedMaterial:()=>selection?.resource===res?selection.part.materialId??null:null,
 clearSelection(){selection=null;},
 setPaused(value){if(paused===value)return;paused=value;if(paused){suspend();if(!gl.isContextLost())gl.flush();}else schedule();},
 setWireframe(v){wire=v;},setAutoRotate(v){rotate=v;},compileShader,getShader:()=>source,
 getMetrics(){if(!stats.glError)stats.glError=gl.getError();if(samplesDirty){sorted.set(freq);sorted.fill(Infinity,used);sorted.sort();stats.p95FrameMs=sorted[Math.ceil(used*.95)-1];samplesDirty=false;}return stats;},
 captureOrbit,exportGLB:()=>exportGLB(state,res.parts,captureOrbit()),exportHTML:()=>exportHTML({...state,shader:source},captureOrbit()),
 exportPNG(){const w=canvas.width,h=canvas.height;resize(1920,1080);render(false);const copy=document.createElement('canvas');copy.width=1920;copy.height=1080;copy.getContext('2d')!.drawImage(canvas,0,0);resize(w,h);render();return new Promise((resolve,reject)=>copy.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG encoder unavailable')),'image/png'));},
 dispose(){running=false;document.removeEventListener('visibilitychange',visibility);suspend();releaseScene(gl,res);if(before)releaseScene(gl,before);if(base&&half&&quarter&&up){release(gl,base);release(gl,half);release(gl,quarter);release(gl,up);}if(!gl.isContextLost())gl.useProgram(null);releaseAuthored(shader);releaseAuthored(beforeProgram);for(const p of defaults.values())gl.deleteProgram(p.id);defaults.clear();for(const p of [sun,sky,blur,tone,atmosphere,mask])gl.deleteProgram(p.id);gl.deleteVertexArray(quad);}
 };}
export function createEngine(canvas:HTMLCanvasElement,initial:SceneState,orbit?:OrbitSnapshot):PausableEngine{
 let state=initial,prev:SceneState|null=null,split=.5,wire=false,rotate=false,paused=false;
 const gl=canvas.getContext('webgl2',{alpha:false,depth:true,antialias:false,powerPreference:'high-performance'});
 let lastOrbit=validOrbit(orbit,initial.scene)?orbit:undefined;
 let live=gl?makeGPU(canvas,gl,initial,lastOrbit):null;
 let activeShader=live?.getShader()??defaultShader;if(live)state=withActiveShader(initial,activeShader);
 const offline:EngineMetrics={fps:0,frameMs:0,p95FrameMs:0,cpuMs:0,drawCalls:0,triangles:0,renderer:'WebGL2 unavailable',width:0,height:0,quality:'Unavailable'};
 function lost(e:Event){e.preventDefault();if(live){activeShader=live.getShader();lastOrbit=live.captureOrbit();}live?.dispose();live=null;offline.renderer='WebGL context lost';}
 function restored(){if(gl){const requested=state;live=makeGPU(canvas,gl,withActiveShader(requested,activeShader),lastOrbit);
 if((requested.shader??defaultShader)!==activeShader)live.setState(requested);
 activeShader=live.getShader();state=withActiveShader(requested,activeShader);live.setComparison(prev,split);live.setWireframe(wire);live.setAutoRotate(rotate);live.setPaused(paused);}}
 canvas.addEventListener('webglcontextlost',lost);canvas.addEventListener('webglcontextrestored',restored);
 return {setPaused(value){paused=value;live?.setPaused(value);},setState(s){if(s.scene!==state.scene)lastOrbit=undefined;state=s;if(live){live.setState(s);activeShader=live.getShader();state=withActiveShader(s,activeShader);}},setComparison(p,s){prev=p;split=s;live?.setComparison(p,s);},setWireframe(v){wire=v;live?.setWireframe(v);},setAutoRotate(v){rotate=v;live?.setAutoRotate(v);},
 orbit(x,y){live?.orbit(x,y);},zoom(d){live?.zoom(d);},select:(x,y)=>live?.select(x,y)??null,getSelectedMaterial:()=>live?.getSelectedMaterial?.()??null,clearSelection(){live?.clearSelection?.();},compileShader(src){const r=live?.compileShader(src)??{ok:false,log:'WebGL2 unavailable'};if(r.ok){activeShader=src;state=withActiveShader(state,src);}return r;},
 getShader:()=>live?.getShader()??activeShader,getMetrics:()=>live?.getMetrics()??offline,exportGLB:()=>live?.exportGLB()??exportGLB(withActiveShader(state,activeShader),makeScene(state),lastOrbit),exportHTML:()=>live?.exportHTML()??exportHTML(withActiveShader(state,activeShader),lastOrbit),
 exportPNG:()=>live?.exportPNG()??Promise.reject(new Error('WebGL2 unavailable')),dispose(){canvas.removeEventListener('webglcontextlost',lost);canvas.removeEventListener('webglcontextrestored',restored);live?.dispose();live=null;}};
}
