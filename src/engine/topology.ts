import {meshes,type Shape} from './geometry';

interface Topology { vertices:Float32Array; triangles:Uint16Array; lines:Uint16Array }
const cache=new Map<Shape,Topology>();

// Reuse only identical positions AND normals, preserving every designed hard edge.
export function topology(shape:Shape):Topology {
 const cached=cache.get(shape);
 if(cached)return cached;
 const original=meshes[shape].data,vertices:number[]=[],unique=new Map<string,number>();
 const triangles=new Uint16Array(original.length/6),lines=new Uint16Array(triangles.length*2);
 for(let i=0;i<triangles.length;i++){
  const at=i*6,key=original.subarray(at,at+6).join(',');
  let index=unique.get(key);
  if(index===undefined){index=vertices.length/6;unique.set(key,index);for(let j=0;j<6;j++)vertices.push(original[at+j]);}
  triangles[i]=index;
 }
 for(let i=0;i<triangles.length;i+=3){const a=triangles[i],b=triangles[i+1],c=triangles[i+2],offset=i*2;
  lines[offset]=a;lines[offset+1]=b;lines[offset+2]=b;lines[offset+3]=c;lines[offset+4]=c;lines[offset+5]=a;
 }
 const result={vertices:new Float32Array(vertices),triangles,lines};cache.set(shape,result);return result;
}
