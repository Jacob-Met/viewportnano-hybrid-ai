import { createEngine } from './engine/index';
import { createAIRouter, type AIRunTrace } from './ai/index';
import { readSavedScene, SAVED_SHADER_MAX_BYTES } from './ai/patch';
import { createUI } from './ui/index';
import { DEFAULT_PARAMS, SCENES } from './contracts';
import { applyMaterialEdits, isMaterialId, materialValue } from './materials';
import type { AITelemetry, EditSelection, Engine, MaterialId, MaterialKey, ParamKey, RoutingMode, SceneId, ScenePatch, SceneState, ShaderResult, UIActions } from './contracts';

const root = document.getElementById('app')!;
const HISTORY_LIMIT = 48;
const ROUTING_STORAGE_KEY = 'viewportnano.routing.v1';
const clone = (state:SceneState):SceneState => structuredClone(state);
let state:SceneState = {scene:'torii',params:{...DEFAULT_PARAMS},shader:null};
let before:SceneState|null=null;
const undoStack:SceneState[]=[];
const redoStack:SceneState[]=[];
let revision=1, comparing=false, split=0.5, mode:RoutingMode='prefer_on_device', offline=false;
try {
 const raw=localStorage.getItem(ROUTING_STORAGE_KEY);
 if(raw&&raw.length<256){
  const saved:unknown=JSON.parse(raw);
  if(saved&&typeof saved==='object'&&!Array.isArray(saved)&&'offline' in saved&&typeof saved.offline==='boolean'&&'mode' in saved&&(saved.mode==='prefer_on_device'||saved.mode==='only_on_device'||saved.mode==='only_in_cloud')){
   offline=saved.offline;mode=offline?'only_on_device':saved.mode;
  }
 }
}catch{/* Optional preferences must never prevent a cold start. */}
let epoch=0, lastTelemetry:AITelemetry|null=null, paramKey:string|null=null, paramTime=0, paramGesture:number|undefined;
let previewActive=false, previewPreviousTelemetry:AITelemetry|null=null;
let engine:Engine|undefined;
let pageSuspended=false, disposed=false, explicitRenderPause=false;
const traceEnabled=new URLSearchParams(globalThis.location?.search).get('diagnostics')==='1';
let lastAITrace:AIRunTrace|null=null;
const router=createAIRouter(traceEnabled?{onTrace:trace=>{if(!disposed&&(!lastAITrace||trace.runId>=lastAITrace.runId))lastAITrace=trace;}}:undefined);
// Restore the transport gate before the router's queued revision sync can run.
router.setOffline(offline);router.setMode(mode);
let savedState:SceneState|null=null;
try {const raw=localStorage.getItem('viewportnano.scene.v1');if(raw)savedState=readSavedScene(JSON.parse(raw));} catch { /* Storage is optional in private browsing. */ }
if(savedState)state=clone(savedState);
let renderedState=state,renderedBefore:SceneState|null=null,selectionSide:'before'|'after'|null=null;
let selectedMaterial:MaterialId|null=null;
function persist(){try{localStorage.setItem('viewportnano.scene.v1',JSON.stringify(state));}catch{/* Optional local persistence. */}}
function persistRouting(){try{localStorage.setItem(ROUTING_STORAGE_KEY,JSON.stringify({mode,offline}));}catch{/* Optional local preferences. */}}
function clearSelection(){selectionSide=null;selectedMaterial=null;paramKey=null;paramGesture=undefined;engine?.clearSelection?.();view.setSelection(null);view.setMaterialTarget?.(null);}
function displayState(next:SceneState){if(selectionSide==='after'&&(next.scene!==renderedState.scene||JSON.stringify(next.structures)!==JSON.stringify(renderedState.structures)))clearSelection();engine?.setState(next);renderedState=next;}
function displayComparison(next:SceneState|null){if(selectionSide==='before'&&next!==renderedBefore)clearSelection();engine?.setComparison(next,split);renderedBefore=next;}
function sync(){displayState(state);displayComparison(comparing?before:null);view.updateState(state,revision);persist();}
function cancelPending(){epoch++;router.cancel();if(previewActive){previewActive=false;lastTelemetry=previewPreviousTelemetry;displayState(state);view.updateState(state,revision);}view.setStatus('');}
function checkpoint(){undoStack.push(clone(state));if(undoStack.length>HISTORY_LIMIT)undoStack.shift();redoStack.length=0;before=clone(state);revision++;}
function commit(next:SceneState){paramKey=null;paramGesture=undefined;checkpoint();state=next;sync();}
function setScene(id:SceneId){if(!SCENES.some(s=>s.id===id))return;cancelPending();paramKey=null;commit({scene:id,params:{...DEFAULT_PARAMS},shader:null});view.setShader(engine?.getShader()??'');view.setStatus(SCENES.find(s=>s.id===id)!.subtitle);}
function startEdit(key:string,gesture?:number){const now=performance.now();if(key!==paramKey||(gesture===undefined?paramGesture!==undefined||now-paramTime>450:gesture!==paramGesture)){checkpoint();paramKey=key;}paramTime=now;paramGesture=gesture;}
function setParam(key:ParamKey,value:number,gesture?:number){
 if(!(key in DEFAULT_PARAMS)||!Number.isFinite(value))return;
 cancelPending();startEdit(key,gesture);
 const max=key==='exposure'?2.5:1;state={...state,params:{...state.params,[key]:Math.min(max,Math.max(key==='exposure'?0.2:0,value))}};sync();
}
function setMaterial(id:MaterialId,key:MaterialKey,value:number,gesture?:number){
 if(state.scene!=='lab'||selectionSide!=='after'||id!==selectedMaterial||!isMaterialId(id)||(key!=='roughness'&&key!=='metalness')||!Number.isFinite(value))return;
 value=Math.max(0,Math.min(1,value));if(materialValue(state,id,key)===value)return;
 cancelPending();startEdit(`material/${id}/${key}`,gesture);
 const next={...state},overrides=applyMaterialEdits(state,[{id,[key]:value}]);
 if(overrides)next.materialOverrides=overrides;else delete next.materialOverrides;
 state=next;sync();
}
function selectAt(x:number,y:number){
 const cancelled=previewActive;if(cancelled)cancelPending();
 const name=engine?.select(x,y)??null,width=engine?.getMetrics().width??0;
 const side=name?(comparing&&before&&x*width<Math.round(width*split)?'before':'after'):null;
 const id=side==='after'?(engine?.getSelectedMaterial?.()??null):null;
 if(!cancelled&&(id!==selectedMaterial||side!==selectionSide))cancelPending();
 selectionSide=side;selectedMaterial=id;paramKey=null;paramGesture=undefined;
 view.setSelection(name);view.setMaterialTarget?.(id);
}
function undo(){cancelPending();paramKey=null;const previous=undoStack.pop();if(!previous){view.setStatus('You are at the first revision');return;}redoStack.push(clone(state));before=clone(state);state=previous;revision++;sync();view.setShader(engine?.getShader()??'');view.setStatus('Previous revision restored');}
function redo(){cancelPending();paramKey=null;const next=redoStack.pop();if(!next){view.setStatus('No newer revision');return;}undoStack.push(clone(state));before=clone(state);state=next;revision++;sync();view.setShader(engine?.getShader()??'');view.setStatus('Revision reapplied');}
function applyPatch(patch:ScenePatch,base:SceneState):SceneState{
 const next=clone(base);if(patch.scene)next.scene=patch.scene;if(patch.params)Object.assign(next.params,patch.params);if(patch.structures)next.structures=patch.structures;
 if(next.scene!==base.scene)delete next.materialOverrides;
 if(patch.materials){const overrides=applyMaterialEdits(next,patch.materials);if(overrides)next.materialOverrides=overrides;else delete next.materialOverrides;}
 if(patch.shader!==undefined){const result=engine?.compileShader(patch.shader);if(result&&!result.ok)throw new Error(`Shader retained: ${result.log}`);next.shader=patch.shader;}
 return next;
}
async function runPrompt(text:string){
 const prompt=text.trim().slice(0,4000);if(!prompt)return;
 cancelPending();const request=epoch;const base=clone(state);paramKey=null;previewPreviousTelemetry=lastTelemetry;
 const selection:EditSelection|undefined=selectionSide?{id:selectedMaterial,side:selectionSide}:undefined;
 view.setStatus('Working on your revision…',true);
 try{
  const result=await router.run(prompt,base,mode,preview=>{if(request!==epoch)return;try{const transient=applyPatch(preview.patch,base);previewActive=true;displayState(transient);view.updateState(transient,revision);lastTelemetry=preview.telemetry;view.setStatus('Local preview · refining scene',true);}catch{/* A preview cannot invalidate the working scene. */}},selection);
  if(request!==epoch)return;previewActive=false;const next=applyPatch(result.patch,base);commit(next);lastTelemetry=result.telemetry;view.setShader(engine?.getShader()??'');view.setStatus(result.patch.summary);
  void router.persistRevision(state,prompt,result.telemetry).catch(()=>{});
 }catch(error){if(request!==epoch)return;previewActive=false;lastTelemetry=previewPreviousTelemetry;state=base;displayState(state);view.updateState(state,revision);view.setStatus(error instanceof Error?error.message:'Could not apply that revision');}
}
function setOffline(value:boolean){if(value===offline){view.setRouting?.(mode,offline);return;}offline=value;cancelPending();router.setOffline(value);if(value)mode='only_on_device';else if(mode==='only_on_device')mode='prefer_on_device';router.setMode(mode);persistRouting();view.setRouting?.(mode,offline);view.setStatus(value?'Airplane Mode · all requests stay on this device':'Auto hybrid routing restored');}
function setMode(value:RoutingMode){
 if(value!=='prefer_on_device'&&value!=='only_on_device'&&value!=='only_in_cloud')return;
 if(offline&&value!=='only_on_device'){view.setRouting?.(mode,offline);view.setStatus('Leave Airplane Mode to change the inference route');return;}
 if(value===mode){view.setRouting?.(mode,offline);return;}
 cancelPending();
 mode=value;router.setMode(value);persistRouting();view.setRouting?.(mode,offline);
 view.setStatus(value==='only_in_cloud'?'Cloud Gemini selected':value==='only_on_device'?'Device-only routing selected':'Auto hybrid routing selected');
}
function compileShader(source:string):ShaderResult{if(new TextEncoder().encode(source).byteLength>SAVED_SHADER_MAX_BYTES||source.includes('\0'))return {ok:false,log:'Shader source must be valid text within 64 KiB'};const result=engine?.compileShader(source)??{ok:false,log:'Renderer is not ready'};if(result.ok){cancelPending();commit({...clone(state),shader:source});view.setShader(source);view.setStatus('Shader compiled · revision saved');}else view.setStatus('Compile error · last working shader retained');return result;}
async function exportBlob(format:'glb'|'html'|'png'){if(!engine)throw new Error('Renderer is not available');cancelPending();return format==='glb'?engine.exportGLB():format==='html'?await engine.exportHTML():await engine.exportPNG();}
async function download(format:'glb'|'html'|'png'){
 const exportScene=state.scene, exportRevision=revision;
 view.setStatus(`Preparing ${format.toUpperCase()} export…`,true);
 try{const blob=await exportBlob(format);if(disposed)return;const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=`viewportnano-${exportScene}-r${String(exportRevision).padStart(3,'0')}.${format}`;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);view.setStatus(`${format.toUpperCase()} exported · revision ${String(exportRevision).padStart(3,'0')}`);}catch(error){if(!disposed)view.setStatus(error instanceof Error?error.message:'Export unavailable');}
}
const actions:UIActions={scene:setScene,param:setParam,material:setMaterial,clearSelection:()=>{cancelPending();clearSelection();},prompt:text=>void runPrompt(text),mode:setMode,offline:setOffline,compare:enabled=>{comparing=enabled;displayComparison(enabled?before:null);if(enabled&&!before)view.setStatus('Make an edit to compare revisions');},split:value=>{split=Math.max(0.02,Math.min(0.98,value));displayComparison(comparing?before:null);},undo,redo,wireframe:value=>engine?.setWireframe(value),autoRotate:value=>engine?.setAutoRotate(value),orbit:(dx,dy)=>engine?.orbit(dx,dy),zoom:delta=>engine?.zoom(delta),select:selectAt,shader:compileShader,export:format=>void download(format)};
const view=createUI(root,actions);
view.setRouting?.(mode,offline);persistRouting();
try {const renderer=createEngine(view.canvas,state);engine=renderer;const unavailable=renderer.getMetrics().quality==='Unavailable',rolledBack=!unavailable&&!!state.shader&&renderer.getShader()!==state.shader;if(rolledBack){state={...state,shader:null};savedState=clone(state);displayState(state);persist();}view.setShader(renderer.getShader());view.updateState(state,revision);if(unavailable){const notice=document.createElement('section');notice.className='render-unavailable';notice.textContent='WebGL2 is unavailable. Enable hardware acceleration and reload to view this scene. Scene editing and model export remain available.';root.append(notice);view.setStatus('3D preview unavailable');}else view.setStatus(rolledBack?'Saved shader could not compile · scene restored with default material':'Drag to orbit · describe a change below');}
catch(error){view.setStatus(error instanceof Error?error.message:'WebGL2 is unavailable. Enable hardware acceleration and reload.');}
view.canvas.addEventListener('webglcontextlost',()=>{if(disposed)return;cancelPending();clearSelection();view.setStatus('Graphics context lost · waiting for browser recovery',true);});
view.canvas.addEventListener('webglcontextrestored',()=>{if(!disposed&&engine&&engine.getMetrics().quality!=='Unavailable'){view.setShader(engine.getShader());view.setStatus('3D preview recovered · revision preserved');}});
void router.capabilities().then(c=>{if(!disposed)view.setCapabilities(c);}).catch(()=>{if(!disposed)view.setCapabilities({browser:false,firebase:false,label:'Local Hybrid Demo',detail:'Offline scene compiler available'});});
const updateTelemetry=()=>{if(engine)view.updateTelemetry(engine.getMetrics(),lastTelemetry);};
let telemetryTimer:ReturnType<typeof setInterval>|undefined=setInterval(updateTelemetry,250);
const qa={
 get ready(){return !!engine&&engine.getMetrics().quality!=='Unavailable';},setPaused:(paused:boolean)=>{explicitRenderPause=paused;engine?.setPaused?.(pageSuspended||explicitRenderPause);},
 setContinuousRendering:(enabled:boolean)=>engine?.setContinuousRendering?.(enabled),
 getState:()=>clone(state),getMetrics:()=>engine?.getMetrics(),getSelection:()=>({id:selectedMaterial,side:selectionSide}),
 runPrompt,setScene,setOffline,compileShader,undo,redo,setComparison:(enabled:boolean,value=.5)=>{split=value;actions.compare(enabled);},
 exportBlob,getShader:()=>engine?.getShader()??'',currentRevision:()=>revision,
 restoreSaved:()=>{if(savedState){cancelPending();commit(savedState);savedState=null;}},
 getAI:()=>lastTelemetry,getAITrace:()=>lastAITrace?structuredClone(lastAITrace):null,mode:()=>mode,offline:()=>offline
};
globalThis.__VIEWPORTNANO__=qa;
window.addEventListener('pagehide',event=>{
 if(disposed)return;
 clearInterval(telemetryTimer);telemetryTimer=undefined;
 if(event.persisted){cancelPending();pageSuspended=true;router.setOffline(true);engine?.setPaused?.(true);return;}
 disposed=true;lastAITrace=null;epoch++;router.dispose();engine?.dispose();engine=undefined;view.dispose();
});
window.addEventListener('pageshow',event=>{
 if(!event.persisted||!pageSuspended||disposed)return;
 pageSuspended=false;router.setOffline(offline);router.setMode(mode);engine?.setPaused?.(explicitRenderPause);
 telemetryTimer=setInterval(updateTelemetry,250);view.setRouting?.(mode,offline);view.setStatus('Workspace restored');
});
if('serviceWorker' in navigator&&location.protocol!=='file:'){void navigator.serviceWorker.register('/sw.js').catch(()=>{});}
