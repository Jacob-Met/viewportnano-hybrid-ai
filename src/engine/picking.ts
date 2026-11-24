import {focalScale} from './camera';
import {meshes,type Part} from './geometry';

// Intersect in mesh space, retaining scaled direction so distances remain comparable.
export function pick(parts:Part[],x:number,y:number,aspect:number,az:number,el:number,dist:number,target:number[]){
 const sa=Math.sin(az),ca=Math.cos(az),se=Math.sin(el),ce=Math.cos(el);
 const ex=target[3]+sa*ce*dist,ey=target[4]+se*dist,ez=target[5]+ca*ce*dist;
 const u=(2*x-1)*aspect/focalScale,v=(1-2*y)/focalScale;
 const dx=-sa*ce+ca*u-sa*se*v,dy=-se+ce*v,dz=-ca*ce-sa*u-ca*se*v;
 let nearest=Infinity,hit:Part|null=null;
 for(const p of parts){
  const m=p.mat,qx=ex-m[12],qy=ey-m[13],qz=ez-m[14];
  const a=1/(m[0]*m[0]+m[1]*m[1]+m[2]*m[2]),b=1/(m[4]*m[4]+m[5]*m[5]+m[6]*m[6]),c=1/(m[8]*m[8]+m[9]*m[9]+m[10]*m[10]);
  const ox=(qx*m[0]+qy*m[1]+qz*m[2])*a,oy=(qx*m[4]+qy*m[5]+qz*m[6])*b,oz=(qx*m[8]+qy*m[9]+qz*m[10])*c;
  const rx=(dx*m[0]+dy*m[1]+dz*m[2])*a,ry=(dx*m[4]+dy*m[5]+dz*m[6])*b,rz=(dx*m[8]+dy*m[9]+dz*m[10])*c;
  const mesh=meshes[p.shape],rr=rx*rx+ry*ry+rz*rz,or=ox*rx+oy*ry+oz*rz;
  const det=or*or-rr*(ox*ox+oy*oy+oz*oz-mesh.radius*mesh.radius);
  if(det<0||(-or-Math.sqrt(det))/rr>nearest||(-or+Math.sqrt(det))/rr<0)continue;
  const data=mesh.data;
  for(let i=0;i<data.length;i+=18){
   const ax=data[i],ay=data[i+1],az=data[i+2],ux=data[i+6]-ax,uy=data[i+7]-ay,uz=data[i+8]-az,vx=data[i+12]-ax,vy=data[i+13]-ay,vz=data[i+14]-az;
   const hx=ry*vz-rz*vy,hy=rz*vx-rx*vz,hz=rx*vy-ry*vx,determinant=ux*hx+uy*hy+uz*hz;
   if(Math.abs(determinant)<1e-10)continue;
   const sx=ox-ax,sy=oy-ay,sz=oz-az,inv=1/determinant,weightU=(sx*hx+sy*hy+sz*hz)*inv;
   if(weightU<0||weightU>1)continue;
   const cx=sy*uz-sz*uy,cy=sz*ux-sx*uz,cz=sx*uy-sy*ux,weightV=(rx*cx+ry*cy+rz*cz)*inv;
   if(weightV<0||weightU+weightV>1)continue;
   const t=(vx*cx+vy*cy+vz*cz)*inv;
   if(t>.1&&t<nearest){nearest=t;hit=p;}
  }
 }
 return hit;
}
