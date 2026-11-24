import type {Part} from './geometry';
import type {Res} from './gpu';

export function boundsForInstances(vertices:Float32Array,parts:Part[]){
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<vertices.length;i+=6)for(let axis=0;axis<3;axis++){lo[axis]=Math.min(lo[axis],vertices[i+axis]);hi[axis]=Math.max(hi[axis],vertices[i+axis]);}
 const cx=(lo[0]+hi[0])/2,cy=(lo[1]+hi[1])/2,cz=(lo[2]+hi[2])/2;
 const hx=(hi[0]-lo[0])/2,hy=(hi[1]-lo[1])/2,hz=(hi[2]-lo[2])/2;
 const bounds=new Float32Array(parts.length*6);
 for(let i=0;i<parts.length;i++){const m=parts[i].mat;for(let axis=0;axis<3;axis++){
  bounds[i*6+axis]=m[axis]*cx+m[axis+4]*cy+m[axis+8]*cz+m[axis+12];
  bounds[i*6+3+axis]=Math.abs(m[axis])*hx+Math.abs(m[axis+4])*hy+Math.abs(m[axis+8])*hz+.002;
 }}
 return bounds;
}

export function updateVisible(gl:WebGL2RenderingContext,res:Res,vp:Float32Array,reflect:boolean){
 const old=reflect?res.mirrorCullVP:res.cullVP;
 let changed=false;for(let i=0;i<16;i++)if(old[i]!==vp[i]){changed=true;break;}
 if(!changed)return;
 old.set(vp);const planes=res.planes;
 for(let axis=0;axis<3;axis++)for(let sign=0;sign<2;sign++){
  const offset=(axis*2+sign)*4,k=sign===0?1:-1;
  for(let col=0;col<4;col++)planes[offset+col]=vp[col*4+3]+k*vp[col*4+axis];
 }
 for(let g=0;g<res.groups.length;g++){
  const group=res.groups[g],view=reflect?group.mirror:group.color,bounds=group.bounds;let count=0,membershipChanged=false;
  for(let i=0;i<group.total;i++){const b=i*6;let visible=true;
   for(let p=0;p<24;p+=4){const x=planes[p],y=planes[p+1],z=planes[p+2];
    const distance=x*bounds[b]+y*bounds[b+1]+z*bounds[b+2]+planes[p+3];
    const radius=Math.abs(x)*bounds[b+3]+Math.abs(y)*bounds[b+4]+Math.abs(z)*bounds[b+5];
    if(distance < -radius){visible=false;break;}}
   const flag=visible?1:0;if(view.mask[i]!==flag){membershipChanged=true;view.mask[i]=flag;}
   count+=flag;
  }
  if(!membershipChanged)continue;
  view.instances=count;
  if(count){let dst=0;for(let i=0;i<group.total;i++){
   if(!view.mask[i])continue;for(let k=0;k<24;k++)group.visible[dst++]=group.original[i*24+k];
  }gl.bindBuffer(gl.ARRAY_BUFFER,view.attrs);gl.bufferSubData(gl.ARRAY_BUFFER,0,group.visible,0,count*24);}
 }
}
