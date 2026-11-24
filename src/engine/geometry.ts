type V = [number, number, number];
export interface Mesh { data: Float32Array; radius: number }
type Triangle = (a: V,b: V,c: V, na?: V,nb?: V,nc?: V)=>void;
function mesh(build:(tri:Triangle)=>void):Mesh {
 const values:number[]=[]; let radius=0;
 build((a,b,c,na,nb,nc)=>{
  const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
  const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx, l=Math.hypot(x,y,z);
  if(l<1e-9)return;
  const n:V=[x/l,y/l,z/l];
  for(const [p,nn] of [[a,na||n],[b,nb||n],[c,nc||n]] as [V,V][]) {values.push(...p,...nn);radius=Math.max(radius,Math.hypot(...p));}
 });
 return {data:new Float32Array(values),radius};
}
function loft(rings:V[][]):Mesh {
 return mesh(tri=>{
  for(let k=1;k<rings.length;k++){const a=rings[k-1], b=rings[k];
   for(let i=0;i<a.length;i++){const j=(i+1)%a.length;tri(a[i],b[i],b[j]);tri(a[i],b[j],a[j]);}}
  const a=rings[0],b=rings[rings.length-1];
  for(let i=1;i<a.length-1;i++){tri(a[0],a[i],a[i+1]);tri(b[0],b[i+1],b[i]);}
 });
}
function lathe(profile:number[][],segments:number,rough=false):Mesh {
 return loft(profile.map(([y,r],k)=>Array.from({length:segments},(_,i):V=>{
  const a=i*Math.PI*2/segments;const f=rough?(1+.18*Math.sin(i*4.13)+.11*Math.cos(i*2.7+k*1.7)):1;
  return [Math.cos(a)*r*f,y+((rough&&r>0.11)?.035*Math.sin(i*5+k):0),Math.sin(a)*r*f];
 })));
}
const block=loft([[-.5,.47],[-.46,.50],[.46,.50],[.5,.47]].map(([y,s])=>[[s,y,s*.9],[s*.9,y,s],[-s*.9,y,s],[-s,y,s*.9],[-s,y,-s*.9],[-s*.9,y,-s],[s*.9,y,-s],[s,y,-s*.9]] as V[]));
function canopy(){
 return mesh(tri=>{
  function slice(i:number):V[]{const x=(i/16-.5),y=.92*Math.pow(Math.abs(x)*2,3);
   return [[x,y-.25,-.32],[x,y-.25,.32],[x,y-.08,.5],[x,y+.20,.43],[x,y+.27,-.43],[x,y-.08,-.5]];
  }
  for(let i=0;i<16;i++){const l=slice(i),r=slice(i+1);for(let j=0;j<6;j++){const k=(j+1)%6;tri(l[j],r[k],r[j]);tri(l[j],l[k],r[k]);}}
  for(const i of [0,16]){const s=slice(i);for(let j=1;j<5;j++)tri(s[0],s[j],s[j+1]);}
 });
}
const sphere=mesh(tri=>{
 const p=(i:number,j:number):V=>{const u=i*Math.PI/16,v=j*Math.PI/16;return [Math.cos(u)*Math.sin(v),Math.cos(v),Math.sin(u)*Math.sin(v)];};
 for(let i=0;i<32;i++)for(let j=0;j<16;j++){const a=p(i,j),b=p(i+1,j),c=p(i+1,j+1),d=p(i,j+1);
 const scale=(v:V):V=>[v[0]/2,v[1]/2,v[2]/2];tri(scale(a),scale(b),scale(c),a,b,c);tri(scale(a),scale(c),scale(d),a,c,d);}
});
const torus=mesh(tri=>{const p=(i:number,j:number):V=>{const u=i*Math.PI/24,v=j*Math.PI/5,r=.39+.11*Math.cos(v);return [r*Math.cos(u),.11*Math.sin(v),r*Math.sin(u)];};
 for(let i=0;i<48;i++)for(let j=0;j<10;j++){const a=p(i,j),b=p(i+1,j),c=p(i+1,j+1),d=p(i,j+1);tri(a,c,b);tri(a,d,c);}
});
export const meshes = {
 box:block, cylinder:lathe([[-.5,.43],[-.47,.5],[.47,.5],[.5,.43]],24),
 cone:lathe([[-.5,.48],[-.41,.5],[.5,.011]],10),
 leaf:lathe([[-.5,.16],[-.32,.48],[-.27,.39],[-.19,.45],[.06,.27],[.03,.32],[.5,.008]],9,true),
 rock:lathe([[-.5,.24],[-.32,.47],[.07,.52],[.35,.31],[.48,.11]],9,true),
 ridge:lathe([[-.5,.54],[-.15,.39],[.05,.30],[.22,.22],[.35,.16],[.50,.025]],19,true),
 roof:canopy(), sphere, torus
};
export type Shape = keyof typeof meshes;
export interface Part {shape:Shape; name:string; mat:Float32Array; color:V; surface:number; emit:number; rough:number; metal:number}
export function transform(x:number,y:number,z:number,sx:number,sy:number,sz:number,rx=0,ry=0,rz=0):Float32Array{
 const a=Math.cos(rx),b=Math.sin(rx),c=Math.cos(ry),d=Math.sin(ry),e=Math.cos(rz),f=Math.sin(rz);
 return new Float32Array([e*c*sx,f*c*sx,-d*sx,0,(e*d*b-f*a)*sy,(f*d*b+e*a)*sy,c*b*sy,0,(e*d*a+f*b)*sz,(f*d*a-e*b)*sz,c*a*sz,0,x,y,z,1]);
}
export function viewProjection(out:Float32Array,eye:Float32Array,tx:number,ty:number,tz:number,aspect:number,ortho=0){
 let zx=eye[0]-tx,zy=eye[1]-ty,zz=eye[2]-tz;const iz=1/Math.hypot(zx,zy,zz);zx*=iz;zy*=iz;zz*=iz;
 const ix=1/Math.hypot(zz,zx),xx=zz*ix,xz=-zx*ix,yx=zy*xz,yy=zz*xx-zx*xz,yz=-zy*xx;
 const dx=-(xx*eye[0]+xz*eye[2]),dy=-(yx*eye[0]+yy*eye[1]+yz*eye[2]),dz=-(zx*eye[0]+zy*eye[1]+zz*eye[2]);
 const fx=ortho?1/ortho:2.12/aspect,fy=ortho?1/ortho:2.12;
 const zScale=ortho?-2/150:-(240+.12)/(240-.12),zOffset=ortho?-1:-2*240*.12/(240-.12);
 out[0]=xx*fx;out[4]=0;out[8]=xz*fx;out[12]=dx*fx;
 out[1]=yx*fy;out[5]=yy*fy;out[9]=yz*fy;out[13]=dy*fy;
 out[2]=zx*zScale;out[6]=zy*zScale;out[10]=zz*zScale;out[14]=dz*zScale+zOffset;
 out[3]=ortho?0:-zx;out[7]=ortho?0:-zy;out[11]=ortho?0:-zz;out[15]=ortho?1:-dz;
}
