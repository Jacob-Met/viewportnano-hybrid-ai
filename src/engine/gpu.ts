import type {MaterialId,SceneState} from '../contracts';
import {materialValue} from '../materials';
import type {Shape,Part} from './geometry';
import {boundsForInstances} from './visibility';
import {topology} from './topology';
type GL=WebGL2RenderingContext;
export type Program={id:WebGLProgram;u:Record<string,WebGLUniformLocation|null>};
export function program(gl:GL,v:string,f:string):Program{
 const shaders:WebGLShader[]=[];const id=gl.createProgram()!;
 try{for(const [kind,src] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]] as const){const s=gl.createShader(kind)!;shaders.push(s);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s)||'Shader compile error');gl.attachShader(id,s);}
 gl.linkProgram(id);if(!gl.getProgramParameter(id,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(id)||'Shader link error');
 const u:Program['u']={};for(let i=0;i<gl.getProgramParameter(id,gl.ACTIVE_UNIFORMS);i++){const info=gl.getActiveUniform(id,i)!;u[info.name]=gl.getUniformLocation(id,info.name);}return {id,u};
 }catch(e){gl.deleteProgram(id);throw e;}finally{for(const s of shaders)gl.deleteShader(s);}}
export function target(gl:GL,w:number,h:number,depth:boolean){
 const f=gl.createFramebuffer()!,t=gl.createTexture()!;gl.bindTexture(gl.TEXTURE_2D,t);const hdr=!!gl.getExtension('EXT_color_buffer_float');gl.texImage2D(gl.TEXTURE_2D,0,hdr?gl.RGBA16F:gl.RGB10_A2,w,h,0,gl.RGBA,hdr?gl.HALF_FLOAT:gl.UNSIGNED_INT_2_10_10_10_REV,null);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
 const d=depth?gl.createRenderbuffer():null;if(d){gl.bindRenderbuffer(gl.RENDERBUFFER,d);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,d);}return {f,t,w,h,d};}
export type Target=ReturnType<typeof target>;
export function release(gl:GL,t:Target){gl.deleteFramebuffer(t.f);gl.deleteTexture(t.t);gl.deleteRenderbuffer(t.d);}
function instanceView(gl:GL,v:WebGLBuffer,fill:WebGLBuffer,original:Float32Array){
 const vao=gl.createVertexArray()!,attrs=gl.createBuffer()!,count=original.length/24;
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,v);
 for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);}
 gl.bindBuffer(gl.ARRAY_BUFFER,attrs);gl.bufferData(gl.ARRAY_BUFFER,original,gl.DYNAMIC_DRAW);
 for(let i=0;i<6;i++){gl.enableVertexAttribArray(i+2);gl.vertexAttribPointer(i+2,4,gl.FLOAT,false,96,i*16);gl.vertexAttribDivisor(i+2,1);}
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,fill);
 return {vao,attrs,mask:new Uint8Array(count).fill(1),instances:count,wired:false};
}
export function sceneResource(gl:GL,parts:Part[],reflective:boolean){
 const grouped=new Map<Shape,Part[]>();for(const p of parts){if(!grouped.has(p.shape))grouped.set(p.shape,[]);grouped.get(p.shape)!.push(p);}
 gl.bindVertexArray(null);const groups=[];
 for(const [shape,items] of grouped){
  const mesh=topology(shape),original=new Float32Array(items.length*24);
  const specimens:{id:MaterialId;part:Part;index:number}[]=[];
  for(let i=0;i<items.length;i++){const p=items[i],off=i*24;if(p.materialId)specimens.push({id:p.materialId,part:p,index:i});original.set(p.mat,off);original.set(p.color,off+16);original[off+19]=1;
   original[off+20]=p.surface;original[off+21]=p.emit;original[off+22]=p.rough;original[off+23]=p.metal;}
  const v=gl.createBuffer()!,fill=gl.createBuffer()!,wire=gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER,v);gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.STATIC_DRAW);
  gl.bindVertexArray(null);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,wire);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.lines,gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,fill);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.triangles,gl.STATIC_DRAW);
  const color=instanceView(gl,v,fill,original),mirror=reflective?instanceView(gl,v,fill,original):color;
  groups.push({specimens,shape,v,wire,fill,color,mirror,count:mesh.triangles.length,total:items.length,original,visible:new Float32Array(original.length),bounds:boundsForInstances(mesh.vertices,items)});
 }
 gl.bindVertexArray(null);const f=gl.createFramebuffer()!,t=gl.createTexture()!;gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,1024,1024,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,t,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);gl.bindFramebuffer(gl.FRAMEBUFFER,null);return {parts,groups,f,t,dirty:true,env:target(gl,384,384,false),warmth:NaN,
 reflection:{target:null as Target|null,vp:new Float32Array(16),program:null as WebGLProgram|null,materialTime:NaN,az:NaN,el:NaN,dist:NaN,wire:false,
 roughness:NaN,metalness:NaN,wetness:NaN,warmth:NaN,fog:NaN},cullVP:new Float32Array(16),mirrorCullVP:new Float32Array(16),planes:new Float32Array(24)};}
export type Res=ReturnType<typeof sceneResource>;
export function updateSpecimenMaterials(gl:GL,resource:Res,state:SceneState){
 const group=resource.groups.find(group=>group.shape==='sphere');
 if(!group)return false;
 let uploaded=false;
 // The Lab has a single color instance view; its depth pass uses the same transforms.
 const view=group.color;
 for(const specimen of group.specimens){
  const {part,id,index}=specimen,rough=materialValue(state,id,'roughness'),metal=materialValue(state,id,'metalness');
  if(part.rough===rough&&part.metal===metal)continue;
  part.rough=rough;part.metal=metal;
  const source=index*24+22;group.original[source]=rough;group.original[source+1]=metal;
  if(!view.mask[index])continue;
  let slot=0;for(let i=0;i<index;i++)slot+=view.mask[i];
  gl.bindBuffer(gl.ARRAY_BUFFER,view.attrs);
  gl.bufferSubData(gl.ARRAY_BUFFER,(slot*24+22)*4,group.original,source,2);uploaded=true;
 }
 return uploaded;
}
export function releaseScene(gl:GL,r:Res){for(const g of r.groups){gl.deleteVertexArray(g.color.vao);gl.deleteBuffer(g.color.attrs);if(g.mirror!==g.color){gl.deleteVertexArray(g.mirror.vao);gl.deleteBuffer(g.mirror.attrs);}gl.deleteBuffer(g.v);gl.deleteBuffer(g.wire);gl.deleteBuffer(g.fill);}release(gl,r.env);if(r.reflection.target)release(gl,r.reflection.target);gl.deleteTexture(r.t);gl.deleteFramebuffer(r.f);}
