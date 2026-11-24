import type {SceneState} from '../contracts';
import {cameraNodeMatrix,focalScale,nearPlane,farPlane,type OrbitSnapshot} from './camera';
import {cameras} from './scenes';
import {meshes,type Part,type Shape} from './geometry';
declare const __VIEWER_SOURCE__:string;
export function exportHTML(state:SceneState,orbit?:OrbitSnapshot){
 const json=JSON.stringify(state).replaceAll('<','\\u003c');
 const cameraJSON=JSON.stringify(orbit??null).replaceAll('<','\\u003c');
 const script=typeof __VIEWER_SOURCE__==='string'?__VIEWER_SOURCE__.replace(/<\/script/gi,'<\\/script'):'';
 return new Blob(['<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ViewportNano · Scene study</title><style>*{box-sizing:border-box}body{margin:0;background:#151817;color:#eee;font:12px monospace}canvas{display:block;width:100vw;height:100dvh;touch-action:none}header{position:fixed;top:20px;left:20px;background:#141617dd;padding:9px 13px;color:#edeae4}</style><canvas aria-label="Orbitable 3D scene"></canvas><header>ViewportNano / '+state.scene+'</header><script>window.__VIEWPORTNANO_SCENE__='+json+';window.__VIEWPORTNANO_CAMERA__='+cameraJSON+';</script><script type="module">'+script+'</script></html>'],{type:'text/html'});
}
export function exportGLB(state:SceneState,parts:Part[],orbit?:OrbitSnapshot):Blob{
 const encoder=new TextEncoder(),binary:Float32Array[]=[];
 const views:{buffer:number;byteOffset:number;byteLength:number;byteStride:number;target:number}[]=[];
 const accessors:{bufferView:number;byteOffset:number;componentType:number;count:number;type:string;min?:number[];max?:number[]}[]=[];
 const materials:{pbrMetallicRoughness:object;emissiveFactor:number[];doubleSided:boolean}[]=[];
 const outMeshes:{name:string;primitives:{attributes:{POSITION:number;NORMAL:number};material:number}[]}[]=[];
 const geom=new Map<Shape,number>(),mats=new Map<string,number>(),variants=new Map<string,number>();
 let offset=0;
 const nodes:Array<{name:string;matrix:number[];mesh?:number;camera?:number}>=parts.map(p=>{
  let pos=geom.get(p.shape);if(pos===undefined){const data=meshes[p.shape].data,v=views.length;views.push({buffer:0,byteOffset:offset,byteLength:data.byteLength,byteStride:24,target:34962});const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
   for(let i=0;i<data.length;i+=6)for(let k=0;k<3;k++){min[k]=Math.min(min[k],data[i+k]);max[k]=Math.max(max[k],data[i+k]);}
   pos=accessors.length;accessors.push({bufferView:v,byteOffset:0,componentType:5126,count:data.length/6,type:'VEC3',min,max},{bufferView:v,byteOffset:12,componentType:5126,count:data.length/6,type:'VEC3'});geom.set(p.shape,pos);binary.push(data);offset+=data.byteLength;}
  const metal=p.materialId?p.metal+(state.params.metalness-.32):p.metal+state.params.metalness-.32;
  const rough=p.materialId?p.rough+(state.params.roughness-.48):p.rough+state.params.roughness-.48;
  const base=p.color.map(v=>Math.pow(v,1.75)),m={pbrMetallicRoughness:{baseColorFactor:[...base,1],metallicFactor:Math.max(0,Math.min(1,metal)),roughnessFactor:Math.max(p.materialId?0:.04,Math.min(1,rough-(p.surface===2?state.params.wetness*.35:0)))},emissiveFactor:base.map(c=>Math.min(1,c*p.emit)),doubleSided:true};
  const key=JSON.stringify(m);let mat=mats.get(key);if(mat===undefined){mat=materials.length;materials.push(m);mats.set(key,mat);}
  const variant=p.shape+'/'+mat;let mId=variants.get(variant);if(mId===undefined){mId=outMeshes.length;outMeshes.push({name:p.name,primitives:[{attributes:{POSITION:pos,NORMAL:pos+1},material:mat}]});variants.set(variant,mId);}
  return {name:p.name,mesh:mId,matrix:Array.from(p.mat),extras:p.materialId?{viewportnanoMaterialId:p.materialId}:undefined};
 });
 const exportedCameras=orbit?[{name:'Viewport camera',type:'perspective',perspective:{aspectRatio:orbit.aspect,yfov:2*Math.atan(1/focalScale),znear:nearPlane,zfar:farPlane}}]:undefined;
 if(orbit)nodes.push({name:'Viewport camera',camera:0,matrix:cameraNodeMatrix(orbit,cameras[state.scene])});
 const json=encoder.encode(JSON.stringify({cameras:exportedCameras,asset:{version:'2.0',generator:'ViewportNano'},scene:0,scenes:[{name:state.scene,nodes:nodes.map((_,i)=>i)}],nodes,meshes:outMeshes,materials,accessors,bufferViews:views,buffers:[{byteLength:offset}],extras:{viewportNano:state}}));
 const j=(json.length+3)&~3,binStart=20+j+8,bytes=new Uint8Array(binStart+offset),dv=new DataView(bytes.buffer);
 dv.setUint32(0,0x46546c67,true);dv.setUint32(4,2,true);dv.setUint32(8,bytes.length,true);dv.setUint32(12,j,true);dv.setUint32(16,0x4e4f534a,true);bytes.fill(32,20,20+j);bytes.set(json,20);
 dv.setUint32(20+j,offset,true);dv.setUint32(24+j,0x004e4942,true);let b=binStart;for(const a of binary){bytes.set(new Uint8Array(a.buffer,a.byteOffset,a.byteLength),b);b+=a.byteLength;}
 return new Blob([bytes],{type:'model/gltf-binary'});
}
