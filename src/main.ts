import { createEngine } from './engine/index';
import { createAIRouter, validatePatch } from './ai/index';
import { createUI } from './ui/index';
import { DEFAULT_PARAMS, SCENES } from './contracts';
import type { AITelemetry, Engine, ParamKey, RoutingMode, SceneId, ScenePatch, SceneState, ShaderResult, UIActions } from './contracts';

const root = document.getElementById('app')!;
const HISTORY_LIMIT = 48;
const clone = (state:SceneState):SceneState => structuredClone(state);
let state:SceneState = {scene:'torii',params:{...DEFAULT_PARAMS},shader:null};
let before:SceneState|null=null;
const undoStack:SceneState[]=[];
const redoStack:SceneState[]=[];
let revision=1, comparing=false, split=0.5, mode:RoutingMode='prefer_on_device', offline=false;
let epoch=0, lastTelemetry:AITelemetry|null=null, paramKey:ParamKey|null=null, paramTime=0;
let previewActive=false, previewPreviousTelemetry:AITelemetry|null=null;
let engine:Engine|undefined;
const router=createAIRouter();
let savedState:SceneState|null=null;
try {const raw=localStorage.getItem('viewportnano.scene.v1');if(raw)savedState=readScene(JSON.parse(raw));} catch { /* Storage is optional in private browsing. */ }
function readScene(value:unknown):SceneState|null {
 if(!value||typeof value!=='object')return null;
 const v=value as Partial<SceneState>;
 try {
  if(v.shader!==null&&typeof v.shader!=='string')return null;
  const patch=validatePatch({summary:'Restore saved scene',scene:v.scene,params:v.params,...(v.shader===null?{}:{shader:v.shader}),...('structures' in v?{structures:v.structures}:{})});
  if(!patch.scene||!patch.params||!Object.keys(DEFAULT_PARAMS).every(k=>typeof patch.params?.[k as ParamKey]==='number'))return null;
  return {scene:patch.scene,params:{...DEFAULT_PARAMS,...patch.params},shader:patch.shader??null,...(patch.structures?{structures:patch.structures}:{})};
 }catch{return null;}
}
if(savedState)state=clone(savedState);
function persist(){try{localStorage.setItem('viewportnano.scene.v1',JSON.stringify(state));}catch{/* Optional local persistence. */}}
function sync(){engine?.setState(state);engine?.setComparison(comparing?before:null,split);view.updateState(state,revision);persist();}
function cancelPending(){epoch++;router.cancel();if(previewActive){previewActive=false;lastTelemetry=previewPreviousTelemetry;engine?.setState(state);view.updateState(state,revision);}view.setStatus('');}
function checkpoint(){undoStack.push(clone(state));if(undoStack.length>HISTORY_LIMIT)undoStack.shift();redoStack.length=0;before=clone(state);revision++;}
function commit(next:SceneState){paramKey=null;checkpoint();state=next;sync();}
function setScene(id:SceneId){if(!SCENES.some(s=>s.id===id))return;cancelPending();paramKey=null;commit({scene:id,params:{...DEFAULT_PARAMS},shader:null});view.setShader(engine?.getShader()??'');view.setStatus(SCENES.find(s=>s.id===id)!.subtitle);}
function setParam(key:ParamKey,value:number){
 if(!(key in DEFAULT_PARAMS)||!Number.isFinite(value))return;
 cancelPending();const now=performance.now();if(key!==paramKey||now-paramTime>450){checkpoint();paramKey=key;}paramTime=now;
 const max=key==='exposure'?2.5:1;state={...state,params:{...state.params,[key]:Math.min(max,Math.max(key==='exposure'?0.2:0,value))}};sync();
}
function undo(){cancelPending();paramKey=null;const previous=undoStack.pop();if(!previous){view.setStatus('You are at the first revision');return;}redoStack.push(clone(state));before=clone(state);state=previous;revision++;sync();view.setShader(engine?.getShader()??'');view.setStatus('Previous revision restored');}
function redo(){cancelPending();paramKey=null;const next=redoStack.pop();if(!next){view.setStatus('No newer revision');return;}undoStack.push(clone(state));before=clone(state);state=next;revision++;sync();view.setShader(engine?.getShader()??'');view.setStatus('Revision reapplied');}
function applyPatch(patch:ScenePatch,base:SceneState):SceneState{
 const next=clone(base);if(patch.scene)next.scene=patch.scene;if(patch.params)Object.assign(next.params,patch.params);if(patch.structures)next.structures=patch.structures;
 if(patch.shader!==undefined){const result=engine?.compileShader(patch.shader);if(result&&!result.ok)throw new Error(`Shader retained: ${result.log}`);next.shader=patch.shader;}
 return next;
}
async function runPrompt(text:string){
 const prompt=text.trim().slice(0,4000);if(!prompt)return;
 cancelPending();const request=epoch;const base=clone(state);paramKey=null;previewPreviousTelemetry=lastTelemetry;
 view.setStatus('Working on your revision…',true);
 try{
  const result=await router.run(prompt,base,mode,preview=>{if(request!==epoch)return;try{const transient=applyPatch(preview.patch,base);previewActive=true;engine?.setState(transient);view.updateState(transient,revision);lastTelemetry=preview.telemetry;view.setStatus('Local preview · refining scene',true);}catch{/* A preview cannot invalidate the working scene. */}});
  if(request!==epoch)return;previewActive=false;const next=applyPatch(result.patch,base);commit(next);lastTelemetry=result.telemetry;view.setShader(engine?.getShader()??'');view.setStatus(result.patch.summary);
  void router.persistRevision(state,prompt,result.telemetry).catch(()=>{});
 }catch(error){if(request!==epoch)return;previewActive=false;lastTelemetry=previewPreviousTelemetry;state=base;engine?.setState(state);view.updateState(state,revision);view.setStatus(error instanceof Error?error.message:'Could not apply that revision');}
}
function setOffline(value:boolean){offline=value;cancelPending();router.setOffline(value);if(value)mode='only_on_device';else if(mode==='only_on_device')mode='prefer_on_device';router.setMode?.(mode);view.setStatus(value?'Airplane Mode · all requests stay on this device':'Auto hybrid routing restored');}
function compileShader(source:string):ShaderResult{const result=engine?.compileShader(source)??{ok:false,log:'Renderer is not ready'};if(result.ok){cancelPending();commit({...clone(state),shader:source});view.setStatus('Shader compiled · revision saved');}else view.setStatus('Compile error · last working shader retained');return result;}
async function exportBlob(format:'glb'|'html'|'png'){if(!engine)throw new Error('Renderer is not available');return format==='glb'?engine.exportGLB():format==='html'?await engine.exportHTML():await engine.exportPNG();}
async function download(format:'glb'|'html'|'png'){
 const exportScene=state.scene, exportRevision=revision;
 view.setStatus(`Preparing ${format.toUpperCase()} export…`,true);
 try{const blob=await exportBlob(format);const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=`viewportnano-${exportScene}-r${String(exportRevision).padStart(3,'0')}.${format}`;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);view.setStatus(`${format.toUpperCase()} exported · revision ${String(revision).padStart(3,'0')}`);}catch(error){view.setStatus(error instanceof Error?error.message:'Export unavailable');}
}
const actions:UIActions={scene:setScene,param:setParam,prompt:text=>void runPrompt(text),mode:value=>{cancelPending();if(offline&&value==='only_in_cloud'){view.setStatus('Leave Airplane Mode to use Cloud Gemini');return;}mode=value;router.setMode?.(value);view.setStatus(value==='only_in_cloud'?'Cloud Gemini selected':value==='only_on_device'?'Device-only routing selected':'Auto hybrid routing selected');},offline:setOffline,compare:enabled=>{comparing=enabled;engine?.setComparison(enabled?before:null,split);if(enabled&&!before)view.setStatus('Make an edit to compare revisions');},split:value=>{split=Math.max(0.03,Math.min(0.97,value));engine?.setComparison(comparing?before:null,split);},undo,redo,wireframe:value=>engine?.setWireframe(value),autoRotate:value=>engine?.setAutoRotate(value),orbit:(dx,dy)=>engine?.orbit(dx,dy),zoom:delta=>engine?.zoom(delta),select:(x,y)=>view.setSelection(engine?.select(x,y)??null),shader:compileShader,export:format=>void download(format)};
const view=createUI(root,actions);
try {const renderer=createEngine(view.canvas,state);engine=renderer;view.setShader(renderer.getShader());view.updateState(state,revision);if(renderer.getMetrics().quality==='Unavailable'){const notice=document.createElement('section');notice.className='render-unavailable';notice.textContent='WebGL2 is unavailable. Enable hardware acceleration and reload to view this scene. Scene editing and model export remain available.';root.append(notice);view.setStatus('3D preview unavailable');}else view.setStatus('Drag to orbit · describe a change below');}
catch(error){view.setStatus(error instanceof Error?error.message:'WebGL2 is unavailable. Enable hardware acceleration and reload.');}
void router.capabilities().then(c=>view.setCapabilities(c)).catch(()=>view.setCapabilities({browser:false,firebase:false,label:'Local Hybrid Demo',detail:'Offline scene compiler available'}));
const telemetryTimer=setInterval(()=>{if(engine)view.updateTelemetry(engine.getMetrics(),lastTelemetry);},250);
const qa={get ready(){return !!engine&&engine.getMetrics().quality!=='Unavailable';},setPaused:(paused:boolean)=>engine?.setPaused?.(paused),getState:()=>clone(state),getMetrics:()=>engine?.getMetrics(),runPrompt,setScene,setOffline,compileShader,undo,redo,setComparison:(enabled:boolean,value=.5)=>{split=value;actions.compare(enabled);},exportBlob,getShader:()=>engine?.getShader()??'',currentRevision:()=>revision,restoreSaved:()=>{if(savedState){commit(savedState);savedState=null;}},getAI:()=>lastTelemetry,mode:()=>mode,offline:()=>offline};
globalThis.__VIEWPORTNANO__=qa;
window.addEventListener('pagehide',()=>{clearInterval(telemetryTimer);router.dispose();engine?.dispose();view.dispose();},{once:true});
if('serviceWorker' in navigator&&location.protocol!=='file:'){void navigator.serviceWorker.register('/sw.js').catch(()=>{});}
