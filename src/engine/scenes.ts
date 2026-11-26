import {LAB_MATERIALS,materialValue} from '../materials';
import type {SceneState,SceneId,MaterialId} from '../contracts';
import {transform,type Shape,type Part} from './geometry';
type RGB=[number,number,number];
const ink:RGB=[.07,.085,.087],slate:RGB=[.24,.27,.27],red:RGB=[.48,.080,.025],darkRed:RGB=[.33,.09,.04],brass:RGB=[.59,.42,.20],paper:RGB=[.94,.84,.65],amber:RGB=[1,.57,.18],pine:RGB=[.062,.121,.093],steel:RGB=[.43,.49,.48];
export const cameras:Record<SceneId,number[]>={torii:[.25,-.035,16.15,0,3.30,-1.60],reactor:[.34,.22,16.0,0,3.3,0],alpine:[.17,.15,21,0,2.9,-2],lab:[.19,.23,15,0,1.65,0]};
export function makeScene(state:SceneState):Part[]{
 const parts:Part[]=[];let seed=1433;const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 function add(name:string,shape:Shape,x:number,y:number,z:number,w:number,h:number,d:number,color:RGB,surface=0,emit=0,rx=0,ry=0,rz=0,rough=.56,metal=.18,materialId?:MaterialId){if(color===brass){rough=.29;metal=.84;} else if(color===steel){rough=.37;metal=.78;} else if(color===red){rough=.32;metal=.12;}
 parts.push({materialId,shape,name,mat:transform(x,y,z,w,h,d,rx,ry,rz),color,surface,emit,rough,metal});}
 function rod(name:string,a:RGB,b:RGB,r:number,col:RGB){
 const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],l=Math.hypot(dx,dy,dz),x=dx/l,y=dy/l,z=dz/l,k=Math.hypot(x,z);
 const m=transform((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,l,r);
 if(k>1e-6){m[0]=z/k*r;m[1]=0;m[2]=-x/k*r;m[4]=x*l;m[5]=y*l;m[6]=z*l;m[8]=x*y/k*r;m[9]=-k*r;m[10]=z*y/k*r;}
 parts.push({name,shape:'cylinder',mat:m,color:col,surface:0,emit:0,rough:.5,metal:.30});}
 function tree(x:number,z:number,h:number){add('Cedar trunk','cylinder',x,h*.38,z,h*.07,h*.76,h*.07,ink);
 const w=h*(.46+rnd()*.19);add('Cedar boughs','leaf',x,h*.58,z,w,h*.90,w,pine,1,0,0,rnd()*6);}
 function mountains(){for(let i=0;i<32;i++){const x=(i%16-7.5)*7+(rnd()-.5)*5,z=-46-(i>=16?20:0)-rnd()*9,h=12+rnd()*22;
 add('Distant basalt range','ridge',x,h*.31-4,z,32+rnd()*30,h,30+rnd()*20,i>=16?[.20,.26,.29]:[.13,.18,.19],1,0,0,rnd()*6);}}
 function lantern(x:number,z:number,s:number){
 add('Cast stone lantern','box',x,.17*s,z,.88*s,.28*s,.88*s,slate,1);
 add('Lantern pedestal','cylinder',x,.69*s,z,.38*s,1.13*s,.38*s,slate,1);
 add('Lantern sill','box',x,1.24*s,z,.82*s,.2*s,.82*s,ink);
 add('Amber lantern','box',x,1.57*s,z,.56*s,.58*s,.56*s,amber,0,2.4);
 for(const t of [-1,1])for(const u of [-1,1])add('Lantern grille','box',x+.27*s*t,1.57*s,z+.27*s*u,.066*s,.70*s,.066*s,ink);
 for(const sign of [-1,1])for(const y of [1.43,1.70]){
 add('Bronze lattice','box',x,y*s,z+sign*.282*s,.56*s,.033*s,.039*s,ink);
 add('Bronze lattice','box',x+sign*.282*s,y*s,z,.039*s,.033*s,.56*s,ink);}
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
 mountains();add('Rainwater basin','box',0,-.56,-8,170,.92,165,[.048,.076,.081],2);
 for(let k=0;k<4;k++)gate(-k*7.2,1-k*.075,.08+k*.13);
 for(let i=0;i<27;i++)for(let j=0;j<3;j++){const v=.105+rnd()*.068;add('Wet approach stones','box',(j-1)*1.51+(rnd()-.5)*.055,.007+Math.max(0,i-11)*.028,12-i*1.34,1.49,.22,1.32,[v,v*1.10,v*1.08],2,0,0,(rnd()-.5)*.025);}
 for(const side of [-1,1]){
 for(let j=0;j<6;j++)lantern(side*(2.85+j*.08),5.6-j*5.1,1.02-j*.033);
 for(let i=0;i<50;i++){const z=12-rnd()*50,x=(5+rnd()*25)*side,h=.45+rnd()*2.25;add('Mossy bank','rock',x,h*.14-.20,z,2+rnd()*4,h,2+rnd()*3,[.19,.235,.20],1,0,0,rnd()*6);}
 for(let i=0;i<21;i++)tree((8+rnd()*20)*side,8-rnd()*46,4+rnd()*9);
 for(let i=0;i<16;i++){const z=5-i*2.16;add('Boundary post','cylinder',side*5.25,.53,z,.19,1.05,.19,darkRed);if(i<15)rod('Boundary rail',[side*5.25,.79,z],[side*5.25,.79,z-2.16],.11,darkRed);}}
 
 // Bronze wire stays and fabric votives give the shrine fine detail at human scale.
 for(const side of [-1,1]){
  for(let i=0;i<4;i++){const z=3.2-i*6.5,x=side*4.35;
   add('Votive mast','cylinder',x,1.56,z,.085,3.08,.085,brass);
   rod('Banner crossbar',[x-.62,3.03,z],[x+.18,3.03,z],.059,brass);
   add('Saffron votive','box',x-.32,2.23,z,.54,1.52,.026,i%2?paper:darkRed);
   for(let j=0;j<4;j++){add('Shrine seal','box',x-.32,2.68-j*.21,z+.021,.22-j%2*.06,.042,.012,i%2?darkRed:paper,0,0,0,0,j%2?.24:-.18);}
  }
 }
 for(let i=0;i<4;i++){const z=2-i*9;add('Service mast','cylinder',-5.7,3.5,z,.15,7,.15,ink);add('Insulator cross-arm','box',-5.7,6.56,z,1.01,.12,.14,ink);
  for(let w=0;w<2;w++){const x=-5.95+w*.50;add('Porcelain insulator','cylinder',x,6.76,z,.15,.26,.15,paper);
   if(i<3)for(let k=0;k<6;k++){const t=k/6,v=(k+1)/6;rod('Overhead feeder',[x,6.81-.66*Math.sin(t*Math.PI),z-t*9],[x,6.81-.66*Math.sin(v*Math.PI),z-v*9],.027,ink);}
  }
 }
 // The approach opens into a broad apron near the portrait camera.
 for(let row=1;row<=16;row++){
  const z=12+row*1.34,spread=1.51+Math.min(row,10)*.053,bend=.014*Math.min(row,11)**2;
  for(let col=-1;col<=1;col++){
   const shade=.105+rnd()*.068;
   add('Wet approach stones','box',col*spread+bend,.007,z,spread-.02,.22,1.32,[shade,shade*1.10,shade*1.08],2,0,0,(rnd()-.5)*.021);
  }
 }
 }else if(state.scene==='reactor'){
 add('Orbital hangar deck','box',0,-.42,0,85,.8,85,ink,2);
 for(let i=0;i<3;i++)add('Machined reactor plinth','cylinder',0,.2+i*.28,0,9.2-i*.44,.32,9.2-i*.44,i%2?ink:steel);
 for(let i=0;i<3;i++)add('Gyroscopic flux band','torus',0,3.62,0,4.9,.26,4.9,[.38,.85,.98],0,2.2,Math.PI*.32,i*2.095,.4);
 add('Containment vessel','sphere',0,3.6,0,4,4,4,[.78,.4,.14],3,1.3);
 for(let i=0;i<8;i++){const a=i*Math.PI/4,x=Math.cos(a),z=Math.sin(a);
 add('Actuator foot','box',x*4,.95,z*4,1.9,.65,1.59,steel,0,0,0,-a);
 rod('Hydraulic ram',[x*4.35,1.05,z*4.35],[x*3.50,3.25,z*3.50],.64,ink);rod('Hydraulic piston',[x*3.5,3.25,z*3.5],[x*2.55,5.6,z*2.55],.31,steel);
 add('Shoulder joint','sphere',x*2.55,5.60,z*2.55,.62,.62,.62,brass);add('Armor stave','box',x*2.25,3.7,z*2.25,.46,3.3,.72,steel,0,0,0,-a);
 add('Status lamp','box',x*2.53,3.64,z*2.53,.10,1.85,.22,amber,0,3,0,-a);}
 for(let j=0;j<6;j++){const a=j*Math.PI/3;
 const x=Math.sin(a),z=Math.cos(a);
 add('Ceramic isolator','cylinder',x*2.72,5.75,z*2.72,.27,.65,.27,paper);
 for(let k=0;k<4;k++)add('Cooling fin','torus',x*2.72,5.48+k*.14,z*2.72,.43,.17,.43,ink);
 }
 for(let j=0;j<5;j++)add('Plasma confinement coil','torus',0,2.26+j*.62,0,3.79,.54,3.79,j%2?brass:ink);
 for(const y of [1.56,5.79,6.04])add('Containment ring','torus',0,y,0,6.60,.99,6.60,y===5.79?brass:ink);
 for(let i=-4;i<=4;i++){add('Bay rib','box',i*3.3,5,-13,.48,10,1.25,slate);add('Service gantry','box',i*3.3,9.7,-10,.40,.63,8,steel);add('Strip fixture','box',i*3.3,9.42,-11,.2,.06,4.5,paper,0,2);}
 add('Bulkhead','box',0,4.5,-14,80,12,1,ink,1);
 for(const side of [-1,1]){for(let i=0;i<6;i++){const z=-12+i*4;
  add('Hangar buttress','box',side*9.2,4,z,1.06,8,1.01,slate,0,0,0,0,side*.12);
  rod('Overhead truss',[side*9.7,7.7,z],[side*4.8,9.3,z],.43,steel);
  add('Service strip','box',side*9.14,4.5,z+.53,.13,3.1,.055,paper,0,1.25);
  add('Hangar wall panel','box',side*10.14,4,z,.48,8.9,3.98,ink);
  add('Bollard hazard marking','box',side*5.8,.048,z,.48,.06,2.0,brass,0,0,0,side*.42);
 }}
 for(let i=0;i<30;i++){const a=i*Math.PI/15;add('Plinth index','box',Math.sin(a)*4.22,.39,Math.cos(a)*4.22,.084,.051,.31,brass,0,0,0,a);}
 add('Overhead armor','box',0,10.04,-3,23,.53,37,ink,1);
 for(let i=0;i<8;i++){const z=-15+i*4;
  add('Ceiling truss','box',0,9.58,z,17,.44,.38,slate);
  for(const side of [-1,1]){add('Inspection strip','box',side*4.85,9.30,z,.24,.08,2.05,paper,0,1.75);
   rod('Scissor brace',[side*9.3,1,z],[side*9.3,7.4,z+3.6],.24,steel);
   add('Hydraulic pipe','cylinder',side*8.04,4,z,.37,7.02,.37,brass);
   for(let j=0;j<3;j++)add('Pipe flange','cylinder',side*8.04,1.2+j*2.3,z,.52,.13,.52,ink);
  }
 }
 for(let i=0;i<10;i++){const x=-7+i*.22;add('Service conduit','cylinder',x,.19,-7.1,.11,12,.11,steel,0,0,Math.PI/2);}

 }else if(state.scene==='alpine'){
 mountains();add('Lava field','box',0,-1,-4,140,1.2,120,[.24,.23,.21],1);
 for(let i=0;i<90;i++){const x=rnd()*65-32,z=rnd()*55-32;if(Math.abs(x-3*Math.sin(z*.1))<4)continue;const h=.4+rnd()*2.25;add('Volcanic scree','rock',x,h*.13-.15,z,h*2.5,h,h*1.9,slate,1,0,0,rnd()*6);}
 for(let i=0;i<47;i++){const z=14-i*1.15,x=3*Math.sin(z*.1),r=Math.atan(.30*Math.cos(z*.1));add('Mountain pass','box',x,-.2,z,5.65,.50,1.55,ink,2,0,0,r);
 if(i%3===0)add('Road markings','box',x,.061,z,.11,.03,1.05,paper,0,0,0,r);
 if(i%2===0){add('Galvanized barrier','box',x+3.05,.62,z,.14,.22,2.55,steel,0,0,0,r);add('Barrier post','box',x+3.05,.30,z,.14,.63,.14,ink);}}
 for(const x of [-5.2,-.6]){add('Survey pylon','box',x,2.45,-3,.24,4.88,.3,darkRed);add('Beacon lamp','sphere',x,4.99,-3,.30,.30,.30,amber,0,2);}
 add('Touge gantry','box',-2.91,4.55,-3,4.89,.58,.54,red);
 
 // Parked 1980s-style hillclimb coupe, with flared fenders and articulated suspension.
 const ax=-.68,az=2.9;
 add('Touge coupe chassis','box',ax,.53,az,1.85,.52,3.9,red);
 add('Carbon sill','box',ax,.35,az,1.94,.16,3.95,ink);
 add('Coupe bonnet','box',ax,.79,az+.94,1.80,.22,1.69,red,0,0,.075);
 add('Tinted greenhouse','box',ax,1.05,az-.28,1.52,.64,1.78,[.075,.12,.13],0,0,.07);
 add('Roof panel','box',ax,1.39,az-.35,1.43,.095,1.12,red);
 add('Rear wing','box',ax,1.02,az-1.82,2.12,.085,.32,ink);
 for(const side of [-1,1]){add('Wing riser','box',ax+side*.60,.85,az-1.82,.068,.36,.13,ink);
  add('Headlamp reflector','box',ax+side*.58,.67,az+1.96,.48,.15,.07,paper,0,1.64);
  add('Bumper intake','box',ax+side*.59,.41,az+1.99,.41,.12,.054,ink);
  for(const z of [-1.18,1.17]){const x=ax+side*.92;
   add('Wheel arch','box',x,.66,az+z,.28,.37,.85,red);
   add('Performance tire','cylinder',x,.43,az+z,.68,.28,.68,ink,0,0,0,0,Math.PI/2);
   add('Forged wheel','cylinder',x+side*.15,.43,az+z,.46,.04,.46,steel,0,0,0,0,Math.PI/2);
  }
 }
 for(let i=0;i<20;i++)tree(-8-rnd()*18,-rnd()*32,3+rnd()*6);
 }else{
 add('Slate cyclorama','box',0,-.61,-3,100,1.22,100,[.074,.082,.084],2);
 add('Studio sweep','box',0,7.2,-8,65,16,.53,[.032,.036,.039],1);
 for(let i=0;i<13;i++){add('Acoustic slat','box',(i-6)*1.52,7.2,-7.68,.062,16,.085,[.050,.054,.056]);}
 for(const side of [-1,1]){
 add('Stripbox housing','box',side*6.64,2.2,-3.95,.42,4.5,.36,ink);
 add('Diffusion strip','box',side*6.64,2.2,-3.73,.19,4.13,.05,paper,0,1.43);
 }

 for(let i=0;i<5;i++){const a=(i-2)*.46,x=(i-2)*2.24,z=Math.cos(a)*1.4-1,h=1.1+(2-Math.abs(i-2))*.60;
 add('Sample plinth','cylinder',x,h*.5,z,1.74,h,1.74,ink);add('Specimen collar','torus',x,h,z,1.81,.49,1.81,brass);
 for(let j=0;j<3;j++)add('Lathed plinth band','torus',x,h*(.24+j*.19),z,1.76,.085,1.76,slate);
 add('Specimen tab','box',x,.10,z+1.03,.59,.11,.33,brass);
 for(let j=0;j<=i;j++)add('Sample index','box',x+.046*(2*j-i),.159,z+1.03,.019,.012,.15,ink);
 const cols:RGB[]=[[.86,.81,.70],[.62,.112,.055],[.53,.55,.55],[.65,.44,.21],[.099,.104,.103]];
 const specimen=LAB_MATERIALS[i];
 add(specimen.label,'sphere',x,h+1.01,z,1.99,1.99,1.99,cols[i],4,0,0,0,0,materialValue(state,specimen.id,'roughness'),materialValue(state,specimen.id,'metalness'),specimen.id);}
 add('Calibration hoop','torus',0,3,-3.5,6.65,.92,6.65,[.17,.183,.179],0,0,Math.PI/2);
 for(let i=0;i<19;i++)add('Calibration ruler','box',(i-9)*.5,.02,3.02,.028,.026,i%3===0?.42:.20,paper);}
 for(const p of (state.structures||[]).slice(0,96))add('Procedural '+p.shape,p.shape,...p.position,...p.scale,p.color,0,0,...p.rotation,p.roughness,p.metalness);
 return parts;
}
