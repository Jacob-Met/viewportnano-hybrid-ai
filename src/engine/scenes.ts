import type {SceneState,SceneId} from '../contracts';
import {transform,type Shape,type Part} from './geometry';
type RGB=[number,number,number];
const ink:RGB=[.07,.085,.087],slate:RGB=[.24,.27,.27],red:RGB=[.78,.20,.08],darkRed:RGB=[.33,.09,.04],brass:RGB=[.59,.42,.20],paper:RGB=[.94,.84,.65],amber:RGB=[1,.57,.18],pine:RGB=[.12,.20,.17],steel:RGB=[.43,.49,.48];
export const cameras:Record<SceneId,number[]>={torii:[.29,.14,23,0,3.3,-2],reactor:[.54,.29,21,0,3.3,0],alpine:[.22,.24,25,0,2.9,-2],lab:[.5,.29,16,0,1.65,0]};
export function makeScene(state:SceneState):Part[]{
 const parts:Part[]=[];let seed=1433;const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 function add(name:string,shape:Shape,x:number,y:number,z:number,w:number,h:number,d:number,color:RGB,surface=0,emit=0,rx=0,ry=0,rz=0,rough=.56,metal=.18){parts.push({shape,name,mat:transform(x,y,z,w,h,d,rx,ry,rz),color,surface,emit,rough,metal});}
 function rod(name:string,a:RGB,b:RGB,r:number,col:RGB){
 const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],l=Math.hypot(dx,dy,dz),x=dx/l,y=dy/l,z=dz/l,k=Math.hypot(x,z);
 const m=transform((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,l,r);
 if(k>1e-6){m[0]=z/k*r;m[1]=0;m[2]=-x/k*r;m[4]=x*l;m[5]=y*l;m[6]=z*l;m[8]=x*y/k*r;m[9]=-k*r;m[10]=z*y/k*r;}
 parts.push({name,shape:'cylinder',mat:m,color:col,surface:0,emit:0,rough:.5,metal:.30});}
 function tree(x:number,z:number,h:number){add('Cedar trunk','cylinder',x,h*.38,z,h*.07,h*.76,h*.07,ink);
 for(let i=0;i<4;i++){const w=h*(.43-.074*i);add('Cedar boughs','leaf',x,h*(.39+i*.145),z,w,h*(.56-.055*i),w,pine,1,0,0,i*1.4);}}
 function mountains(){for(let i=0;i<32;i++){const x=(i%16-7.5)*7+(rnd()-.5)*5,z=-46-(i>=16?20:0)-rnd()*9,h=12+rnd()*22;
 add('Distant basalt range','ridge',x,h*.31-4,z,20+rnd()*18,h,19+rnd()*12,i>=16?[.40,.45,.43]:[.28,.35,.34],1,0,0,rnd()*6);}}
 function lantern(x:number,z:number,s:number){
 add('Cast stone lantern','box',x,.17*s,z,.88*s,.28*s,.88*s,slate,1);
 add('Lantern pedestal','cylinder',x,.69*s,z,.38*s,1.13*s,.38*s,slate,1);
 add('Lantern sill','box',x,1.24*s,z,.82*s,.2*s,.82*s,ink);
 add('Amber lantern','box',x,1.57*s,z,.56*s,.58*s,.56*s,amber,0,2.4);
 for(const t of [-1,1])for(const u of [-1,1])add('Lantern grille','box',x+.27*s*t,1.57*s,z+.27*s*u,.066*s,.70*s,.066*s,ink);
 add('Pagoda lantern cap','cone',x,2*s,z,1.04*s,.47*s,1.04*s,ink);
 add('Brass finial','sphere',x,2.24*s,z,.16*s,.23*s,.16*s,brass);}
 function gate(z:number,s:number,y:number){
 const A=(n:string,sh:Shape,x:number,yy:number,zz:number,w:number,h:number,d:number,col:RGB,mat=0,emit=0,rx=0,ry=0,rz=0)=>add(n,sh,x*s,yy*s+y,z+zz*s,w*s,h*s,d*s,col,mat,emit,rx,ry,rz);
 for(const sign of [-1,1]){const x=sign*3.45;
 A('Basalt plinth','box',x,.15,0,1.35,.34,1.35,slate,1);A('Iron pillar shoe','cylinder',x,.70,0,.99,1.07,.99,ink);
 A('Vermilion hashira','cylinder',x-sign*.12,3.58,0,.79,5.83,.79,red,0,0,0,0,sign*.042);
 for(const h of [1.19,1.27,4.90,6.24])A('Brass collar','cylinder',x-sign*(h-1)*.042,h,0,.84,.074,.84,brass);}
 A('Nuki crossbeam','box',0,4.98,0,8.78,.36,.45,red);A('Gakuzuka plaque','box',0,5.64,.08,.95,1.08,.46,darkRed);
 A('Bronze tablet','box',0,5.64,.34,.65,.93,.085,brass);A('Tablet inset','box',0,5.64,.4,.50,.78,.04,ink);
 for(let i=0;i<4;i++)A('Tablet inlay','box',0,5.38+i*.16,.43,.22-(i%2)*.06,.031,.018,paper);
 A('Vermilion shimaki','roof',0,6.38,0,9.85,.39,.86,red);A('Copper kasagi','roof',0,6.61,0,10.3,.48,1.10,ink);
 A('Patinated roof edge','roof',0,6.77,0,10.32,.22,1.16,slate);
 for(let i=0;i<16;i++){const t=i/16,v=(i+1)/16,x=(t-.5)*6.45,xx=(v-.5)*6.45,yy=4.52-.52*Math.sin(Math.PI*t),yyy=4.52-.52*Math.sin(Math.PI*v);
 rod('Braided shimenawa',[x*s,y+yy*s,z+.24*s],[xx*s,y+yyy*s,z+.24*s],.084*s,brass);
 if(i%3===2){A('Folded shide','box',x,yy-.17,.27,.13,.36,.025,paper,0,0,0,0,-.35);A('Folded shide','box',x+.08,yy-.38,.27,.12,.24,.025,paper,0,0,0,0,.30);}}}
 if(state.scene==='torii'){
 mountains();add('Rainwater basin','box',0,-.56,-8,170,.92,165,[.16,.205,.20],2);
 for(let k=0;k<4;k++)gate(-k*7.2,1-k*.075,.08+k*.13);
 for(let i=0;i<27;i++)for(let j=0;j<3;j++){const v=.19+rnd()*.09;add('Wet approach stones','box',(j-1)*1.51+(rnd()-.5)*.055,.007+Math.max(0,i-11)*.028,12-i*1.34,1.46,.23,1.29,[v,v*1.10,v*1.08],2,0,0,(rnd()-.5)*.025);}
 for(const side of [-1,1]){
 for(let j=0;j<6;j++)lantern(side*(2.85+j*.08),5.6-j*5.1,1.02-j*.033);
 for(let i=0;i<50;i++){const z=12-rnd()*50,x=(5+rnd()*25)*side,h=.45+rnd()*2.25;add('Mossy bank','rock',x,h*.14-.20,z,2+rnd()*4,h,2+rnd()*3,[.19,.235,.20],1,0,0,rnd()*6);}
 for(let i=0;i<21;i++)tree((8+rnd()*20)*side,8-rnd()*46,4+rnd()*9);
 for(let i=0;i<16;i++){const z=5-i*2.16;add('Boundary post','cylinder',side*5.25,.53,z,.19,1.05,.19,darkRed);if(i<15)rod('Boundary rail',[side*5.25,.79,z],[side*5.25,.79,z-2.16],.11,darkRed);}}
 }else if(state.scene==='reactor'){
 add('Orbital hangar deck','box',0,-.42,0,85,.8,85,ink,2);
 for(let i=0;i<3;i++)add('Machined reactor plinth','cylinder',0,.2+i*.28,0,9.2-i*.44,.32,9.2-i*.44,i%2?ink:steel);
 add('Containment vessel','sphere',0,3.6,0,4,4,4,[.78,.4,.14],3,1.3);
 for(let i=0;i<8;i++){const a=i*Math.PI/4,x=Math.cos(a),z=Math.sin(a);
 add('Actuator foot','box',x*4,.95,z*4,1.9,.65,1.59,steel,0,0,0,-a);
 rod('Hydraulic ram',[x*4.35,1.05,z*4.35],[x*3.50,3.25,z*3.50],.64,ink);rod('Hydraulic piston',[x*3.5,3.25,z*3.5],[x*2.55,5.6,z*2.55],.31,steel);
 add('Shoulder joint','sphere',x*2.55,5.60,z*2.55,.62,.62,.62,brass);add('Armor stave','box',x*2.25,3.7,z*2.25,.46,3.3,.72,steel,0,0,0,-a);
 add('Status lamp','box',x*2.53,3.64,z*2.53,.10,1.85,.22,amber,0,3,0,-a);}
 for(const y of [1.56,5.79,6.04])add('Containment ring','torus',0,y,0,6.60,.99,6.60,y===5.79?brass:ink);
 for(let i=-4;i<=4;i++){add('Bay rib','box',i*3.3,5,-13,.48,10,1.25,slate);add('Service gantry','box',i*3.3,9.7,-10,.40,.63,8,steel);add('Strip fixture','box',i*3.3,9.42,-11,.2,.06,4.5,paper,0,2);}
 add('Bulkhead','box',0,4.5,-14,80,12,1,ink,1);
 }else if(state.scene==='alpine'){
 mountains();add('Lava field','box',0,-1,-4,140,1.2,120,[.24,.23,.21],1);
 for(let i=0;i<90;i++){const x=rnd()*65-32,z=rnd()*55-32;if(Math.abs(x-3*Math.sin(z*.1))<4)continue;const h=.4+rnd()*2.25;add('Volcanic scree','rock',x,h*.13-.15,z,h*2.5,h,h*1.9,slate,1,0,0,rnd()*6);}
 for(let i=0;i<47;i++){const z=14-i*1.15,x=3*Math.sin(z*.1),r=Math.atan(.30*Math.cos(z*.1));add('Mountain pass','box',x,-.2,z,5.65,.50,1.55,ink,2,0,0,r);
 if(i%3===0)add('Road markings','box',x,.061,z,.11,.03,1.05,paper,0,0,0,r);
 if(i%2===0){add('Galvanized barrier','box',x+3.05,.62,z,.14,.22,2.55,steel,0,0,0,r);add('Barrier post','box',x+3.05,.30,z,.14,.63,.14,ink);}}
 for(const x of [-5.2,-.6]){add('Survey pylon','box',x,2.45,-3,.24,4.88,.3,darkRed);add('Beacon lamp','sphere',x,4.99,-3,.30,.30,.30,amber,0,2);}
 add('Touge gantry','box',-2.91,4.55,-3,4.89,.58,.54,red);
 for(let i=0;i<20;i++)tree(-8-rnd()*18,-rnd()*32,3+rnd()*6);
 }else{
 add('Slate cyclorama','box',0,-.67,-3,100,1.22,100,[.27,.29,.27],2);
 for(let i=0;i<5;i++){const a=(i-2)*.65,x=Math.sin(a)*5.15,z=Math.cos(a)*2.5-1,h=1.1+(2-Math.abs(i-2))*.60;
 add('Sample plinth','cylinder',x,h*.5,z,1.74,h,1.74,ink);add('Specimen collar','torus',x,h,z,1.81,.49,1.81,brass);
 const cols:RGB[]=[paper,red,steel,brass,ink];add('BRDF sample '+(i+1),'sphere',x,h+1.01,z,1.99,1.99,1.99,cols[i],i===1?3:i===4?1:0,0,0,0,0,.1+i*.15,.93-i*.18);}
 add('Calibration hoop','torus',0,3,-3.5,7.3,1.4,7.3,steel,0,0,Math.PI/2);
 for(let i=0;i<19;i++)add('Calibration ruler','box',(i-9)*.5,.02,3.02,.028,.026,i%3===0?.42:.20,paper);}
 for(const p of (state.structures||[]).slice(0,96))add('Procedural '+p.shape,p.shape,...p.position,...p.scale,p.color,0,0,...p.rotation,p.roughness,p.metalness);
 return parts;
}
