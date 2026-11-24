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
export function sceneResource(gl:GL,parts:Part[]){
 const grouped=new Map<Shape,Part[]>();for(const p of parts){if(!grouped.has(p.shape))grouped.set(p.shape,[]);grouped.get(p.shape)!.push(p);}
 const groups=[];for(const [shape,items] of grouped){const vao=gl.createVertexArray()!,v=gl.createBuffer()!,attrs=gl.createBuffer()!;gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,v);
 const mesh=topology(shape);gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.STATIC_DRAW);for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);}
 const instances=new Float32Array(items.length*24);for(let i=0;i<items.length;i++){const p=items[i],off=i*24;instances.set(p.mat,off);instances.set(p.color,off+16);instances[off+19]=1;instances[off+20]=p.surface;instances[off+21]=p.emit;instances[off+22]=p.rough;instances[off+23]=p.metal;}
 gl.bindBuffer(gl.ARRAY_BUFFER,attrs);gl.bufferData(gl.ARRAY_BUFFER,instances,gl.DYNAMIC_DRAW);for(let i=0;i<6;i++){gl.enableVertexAttribArray(2+i);gl.vertexAttribPointer(2+i,4,gl.FLOAT,false,96,i*16);gl.vertexAttribDivisor(2+i,1);}
 const wire=gl.createBuffer()!,fill=gl.createBuffer()!;
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,wire);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.lines,gl.STATIC_DRAW);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,fill);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.triangles,gl.STATIC_DRAW);
 groups.push({shape,vao,v,attrs,wire,fill,wired:false,count:mesh.triangles.length,instances:items.length,total:items.length,original:instances,mask:new Uint8Array(items.length).fill(1),visible:new Float32Array(instances.length),bounds:boundsForInstances(mesh.vertices,items)});}
 gl.bindVertexArray(null);const f=gl.createFramebuffer()!,t=gl.createTexture()!;gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,1024,1024,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,t,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);gl.bindFramebuffer(gl.FRAMEBUFFER,null);return {parts,groups,f,t,dirty:true,env:target(gl,384,384,false),warmth:NaN,
 reflection:{target:null as Target|null,vp:new Float32Array(16),program:null as WebGLProgram|null,az:NaN,el:NaN,dist:NaN,wire:false,
 roughness:NaN,metalness:NaN,wetness:NaN,warmth:NaN,fog:NaN},cullVP:new Float32Array(16),planes:new Float32Array(24)};}
export type Res=ReturnType<typeof sceneResource>;
export function releaseScene(gl:GL,r:Res){for(const g of r.groups){gl.deleteVertexArray(g.vao);gl.deleteBuffer(g.v);gl.deleteBuffer(g.attrs);gl.deleteBuffer(g.wire);gl.deleteBuffer(g.fill);}release(gl,r.env);if(r.reflection.target)release(gl,r.reflection.target);gl.deleteTexture(r.t);gl.deleteFramebuffer(r.f);}
