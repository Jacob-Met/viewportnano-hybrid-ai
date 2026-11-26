import {focalScale} from './camera';
export const defaultShader='vec3 shadeMaterial(vec3 color, vec3 normal, vec3 world, float time) {\n    return color;\n}';
export const geoVert=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos; layout(location=1) in vec3 normal;
layout(location=2) in mat4 model; layout(location=6) in vec4 tint; layout(location=7) in vec4 properties;
uniform mat4 vp, lightVP; out vec3 world,norm; out vec4 lightPos; flat out vec4 paint,matProps;
void main(){vec4 p=model*vec4(pos,1);world=p.xyz;
norm=normalize(mat3(model[0].xyz/dot(model[0].xyz,model[0].xyz),model[1].xyz/dot(model[1].xyz,model[1].xyz),model[2].xyz/dot(model[2].xyz,model[2].xyz))*normal);
lightPos=lightVP*p;paint=tint;matProps=properties;gl_Position=vp*p;}`;
export const maskVert=`#version 300 es
layout(location=0) in vec3 pos;
uniform mat4 vp,model;
void main(){vec4 world=model*vec4(pos,1);gl_Position=vp*world;}`;
export const maskFrag=`#version 300 es
precision mediump float;out vec4 fc;void main(){fc=vec4(0);}`;
export const shadowVert=`#version 300 es
layout(location=0) in vec3 pos;layout(location=2) in mat4 model;uniform mat4 vp;
void main(){gl_Position=vp*model*vec4(pos,1);}`;
export const shadowFrag=`#version 300 es
precision mediump float;void main(){}`;
const air=`
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float studioPanel(vec3 d,vec3 axis,vec2 extent){
 vec3 right=normalize(cross(vec3(0,1,0),axis)),up=cross(axis,right);float facing=dot(d,axis);
 vec2 q=abs(vec2(dot(d,right),dot(d,up))/max(facing,.015))-extent;
 return (1.-smoothstep(-.008,.012,max(q.x,q.y)))*step(.01,facing);
}
vec3 sky(vec3 d,int scene,float warmth){
 float y=clamp(d.y,0.,1.);vec3 horizon=mix(vec3(.093,.145,.18),vec3(.43,.245,.139),warmth*.65);
 vec3 upper=mix(vec3(.025,.059,.093),vec3(.067,.101,.12),warmth);
 if(scene==1)return mix(vec3(.10,.13,.14),vec3(.035,.052,.06),smoothstep(-.1,.8,d.y));
 if(scene==3){
 vec3 room=mix(vec3(.010,.012,.013),vec3(.053,.059,.062),smoothstep(-.2,1.,d.y));
 float key=studioPanel(d,normalize(vec3(-.66,.53,.53)),vec2(.43,.23));
 float fill=studioPanel(d,normalize(vec3(.80,.26,.54)),vec2(.115,.64));
 float rim=studioPanel(d,normalize(vec3(.1,.61,-.72)),vec2(.62,.063));
 return room+key*mix(vec3(2.58,2.60,2.55),vec3(3.1,2.15,1.36),warmth)+fill*vec3(.83,.94,1.02)+rim*vec3(1.35,1.30,1.21);
 }
 vec3 sun=normalize(vec3(-.53,.23,-1));float s=max(dot(d,sun),0.);
 float cloud=noise(d.xz*4.+d.xy*vec2(2.,19.))*.68+noise(d.xz*13.+d.xy*vec2(5.,43.))*.32;
 vec3 c=mix(horizon,upper,smoothstep(-.04,.49,y))*(.69+.48*cloud);
 c+=vec3(.52,.23,.083)*pow(s,32.)+vec3(2.2,.94,.31)*smoothstep(.99865,.9990,s);
 return c;}`;
export const fullVert=`#version 300 es
out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,1.,1.);}`;
const skyLookup=`
uniform sampler2D skyAtlas;
vec2 octSign(vec2 p){return vec2(p.x<0.?-1.:1.,p.y<0.?-1.:1.);}
vec2 skyUV(vec3 d){d/=dot(abs(d),vec3(1.));vec2 q=d.xz;if(d.y<0.)q=(1.-abs(q.yx))*octSign(q);return q*.5+.5;}
vec3 skySample(vec3 d){return texture(skyAtlas,skyUV(d)).rgb*4.;}`;
export const atmosphereFrag=`#version 300 es
precision highp float;in vec2 uv;out vec4 fc;uniform int scene;uniform float warmth;`+air+`
void main(){vec2 q=uv*2.-1.;vec3 d=vec3(q.x,1.-abs(q.x)-abs(q.y),q.y);
 if(d.y<0.)d.xz=(1.-abs(d.zx))*vec2(d.x<0.?-1.:1.,d.z<0.?-1.:1.);
 fc=vec4(sky(normalize(d),scene,warmth)*.25,1.);}`;
export const skyFrag=`#version 300 es
precision highp float;in vec2 uv;out vec4 fc;uniform vec3 eye,target;uniform float aspect;`+skyLookup+`
void main(){vec3 f=normalize(target-eye),r=normalize(cross(f,vec3(0,1,0))),u=cross(r,f);vec2 p=uv*2.-1.;vec3 d=normalize(f+(r*p.x*aspect+u*p.y)/${focalScale});fc=vec4(skySample(d)*.25,1);}`;
// A linked location can survive on ANGLE even when the authored function ignores its argument.
export function mayReadMaterialTime(source:string):boolean{
 const code=source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g,' ');
 // Preprocessing can assemble names or splice lines. Leave those shaders time-dependent.
 if(code.includes('#')||source.includes('\\'))return true;
 const signature=/\bvec3\s+shadeMaterial\s*\(\s*vec3\s+\w+\s*,\s*vec3\s+\w+\s*,\s*vec3\s+\w+\s*,\s*float\s+([a-zA-Z_]\w*)\s*\)\s*\{/.exec(code);
 if(!signature)return true;
 const remaining=code.slice(0,signature.index)+' '+code.slice(signature.index+signature[0].length);
 return /\btime\b/.test(remaining)||new RegExp('\\b'+signature[1]+'\\b').test(remaining);
}
export function surfaceFrag(user:string,sceneClock='viewportNanoSceneTime'){return `#version 300 es
precision highp float;precision highp sampler2DShadow;
in vec3 world,norm;in vec4 lightPos;flat in vec4 paint,matProps;
uniform vec3 eye;uniform vec4 tuning;uniform vec3 climate;uniform float time;uniform int scene;
uniform sampler2DShadow depthMap;uniform sampler2D reflection;uniform int mirrorPass;uniform mat4 reflectVP;out vec4 fc;
`+air+skyLookup+'\n#line 1\n'+user+'\n#line 1000\n'+`
uniform float ${sceneClock};
float visibility(vec3 N,vec3 L){vec3 p=lightPos.xyz/lightPos.w*.5+.5; if(any(lessThan(p,vec3(0)))||any(greaterThan(p,vec3(1))))return 1.;
 float bias=max(.00065,.0018*(1.-max(dot(N,L),0.)));vec2 px=vec2(1.55/1024.);float s=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){s+=texture(depthMap,vec3(p.xy+vec2(i,j)*px,p.z-bias));}return s/9.;}
float triNoise(vec3 p,vec3 n){vec3 w=pow(abs(n),vec3(4));w/=max(.001,w.x+w.y+w.z);return dot(w,vec3(noise(p.yz),noise(p.zx),noise(p.xy)));}
// Screen-space height derivatives project into the local tangent plane without UV seams.
vec3 bump(vec3 n,float h){vec3 a=dFdx(world),b=dFdy(world),r1=cross(b,n),r2=cross(n,a);float det=dot(a,r1);return normalize(max(abs(det),.000001)*n-sign(det)*(dFdx(h)*r1+dFdy(h)*r2));}
void main(){
 if(mirrorPass==1&&world.y<.26)discard;vec3 N=normalize(norm),V=normalize(eye-world);if(dot(N,V)<0.)N=-N;
 vec3 L=normalize(vec3(-.51,.86,.43)),H=normalize(L+V);
 float kind=matProps.x,wet=tuning.z,grain=noise(world.xz*2.4+world.xy*.35),fine=noise(world.xz*15.+world.xy*13.);
 vec3 base=pow(max(paint.rgb,vec3(.003)),vec3(1.75));
 base*=.92+.16*grain;
 if(scene==0 && paint.r>paint.g*2.6 && matProps.y<.1){
 float streak=noise(vec2(world.x*25.+world.z*31.,world.y*1.6));
 float worn=smoothstep(.74,.90,streak)*smoothstep(.39,.72,fine);
 base=mix(base*(.89+.21*streak),vec3(.22,.11,.041),worn*.54);
 }
 if(scene==1 && kind<.5 && matProps.y<.1){
 float brush=noise(vec2(world.y*48.,(world.x+world.z)*1.8));base*=.91+.15*brush;
 }
 if(scene==0 && kind>1.5 && kind<2.5){float ripple=sin(world.z*12.+grain*1.5+sin(world.x*6.))*.011;
 N=normalize(N+vec3((fine-.5)*.035,0.,ripple));}
 if(scene==3 && kind>1.5 && kind<2.5){vec2 line=abs(fract(world.xz*1.0+.5)-.5)/max(fwidth(world.xz),vec2(.004));base*=1.-.23*(1.-smoothstep(.45,1.1,min(line.x,line.y)));}
 
 if(kind>.5&&kind<1.5){base*=.77+.37*grain+.16*fine;N=normalize(N+vec3(fine-.5,.0,grain-.5)*.13);}
 float water=(kind>1.5&&kind<2.5)?wet*smoothstep(.13,.84,grain)*smoothstep(.6,.96,N.y):0.;
 if(scene==3)water*=.11;else if(scene==1)water*=.30;
 float r=clamp(matProps.z+tuning.x-.48-water*.46,.055,.98),metal=clamp(matProps.w+tuning.y-.32,0.,1.);
 float pore=triNoise(world*7.,N),micro=triNoise(world*29.,N),relief=.009*(pore+.30*micro),cavity=1.;
 if(scene==0){
   if(paint.r>paint.g*2.6){float fiber=sin(world.y*1.8+(world.x+world.z)*55.+grain*7.);relief=.0038*fiber;base*=.90+.12*fiber;r+=.09*grain;}
   else if(metal>.62){relief=.011*pore;r+=.14*(micro-.5);}
   else if(kind>.5){cavity=smoothstep(.10,.55,pore);base*=.71+.29*cavity;r+=.20*(pore-.48);relief=.020*(pore+.25*micro);
    if(kind>1.5){vec2 cell=world.xz*2.8;float radius=length(fract(cell)-.5);float wave=sin(51.*radius-2.8*${sceneClock}+hash(floor(cell))*6.)*(1.-smoothstep(.15,.48,radius));relief+=.007*wave*wet;water=max(water,.45*wet);}}
 }else if(scene==1){float brush=sin((world.y+.004*grain)*170.);float weave=sin(67.*(world.x+world.y))*sin(67.*(world.z-world.y));relief=.003*brush+.002*weave;r+=.12*(pore-.5);if(paint.r<.16)base*=.76+.31*weave;}
 else if(scene==2 && kind>.5){float strata=sin(world.y*3.8+grain*6.+pore);base*=.86+.21*strata;relief=.026*pore+.012*strata;r+=.12*pore;}
 else if(scene==3){relief*=kind>3.5?.14:.45;r+=.024*(micro-.5);}
 N=bump(N,relief);r=clamp(r,.045,.98);
 if(kind>2.5 && kind<3.5){float bands=.5+.5*sin(world.y*20.+sin(world.x*5.+${sceneClock})*2.);base*=.64+.7*bands;}
 base=max(vec3(0.),shadeMaterial(base,N,world,time));float nv=max(.001,dot(N,V)),nl=max(0.,dot(N,L)),nh=max(.001,dot(N,H)),vh=max(.001,dot(V,H));
 float a=r*r,a2=a*a,den=nh*nh*(a2-1.)+1.;float D=a2/(3.14159*den*den+.00002),k=(r+1.)*(r+1.)/8.;
 vec3 f0=mix(vec3(.045),base,metal),F=f0+(1.-f0)*pow(1.-vh,5.);
 float G=(nv/(nv*(1.-k)+k))*(nl/(nl*(1.-k)+k));
 vec3 sunColor=mix(vec3(.84,.93,1.),vec3(1.,.80,.56),climate.x);
 float sh=visibility(N,L);vec3 rgb=(base*(1.-metal)+min(vec3(3.2),D*F*G/(4.*nv*nl+.001)))*nl*sh*sunColor*1.9;
 rgb+=base*mix(vec3(.075,.09,.10),vec3(.30,.42,.48),N.y*.5+.5)*(.81-.19*metal);
 vec3 R=reflect(-V,N);R.xz+=(vec2(grain,fine)-.5)*.045*water;vec3 env=scene==3?textureLod(skyAtlas,skyUV(R),clamp(r*7.5-.40,0.,7.)).rgb*4.:skySample(R);
 if(scene==0 && water>.005 && mirrorPass==0){
 vec4 reflected=reflectVP*vec4(world.x,0.,world.z,1.);vec2 coord=reflected.xy/reflected.w*.5+.5;
 coord+=vec2(fine-.5,grain-.5)*vec2(.0018,.0035);vec2 edge=min(coord,1.-coord);
 vec3 mirrored=texture(reflection,clamp(coord,.002,.998)).rgb*4.;env=mix(env,mirrored,smoothstep(0.,.025,min(edge.x,edge.y)));
 }
 float fres=pow(1.-nv,3.);
 if(scene==3){
  vec3 reflectedFresnel=f0+(max(vec3(1.-r),f0)-f0)*pow(1.-nv,5.);
  rgb+=env*reflectedFresnel*(1.-.42*r);
  rgb+=base*vec3(.24,.29,.32)*max(dot(N,normalize(vec3(.83,.30,-.48))),0.)*.56;
  if(world.z< -7.4 && abs(N.z)>.7){vec2 q=vec2(world.x*.17,(world.y-3.)*.30);rgb+=vec3(.021,.023,.025)*exp(-dot(q,q));}
 }else rgb=mix(rgb,env,clamp(water*(.24+.64*fres)+metal*(.08+.4*fres),0.,.94));
 rgb+=sunColor*pow(1.-nv,4.)*.095*(.3+nl)+base*matProps.y*(scene==3?1.:1.+.022*sin(${sceneClock}*5.));
 if(scene==0||scene==1){vec3 lampPos=scene==0?vec3(2.85,1.57,5.6):vec3(0,3.6,0);vec3 to=lampPos-world;rgb+=vec3(1.,.39,.09)*base*(1.4+.07*sin(${sceneClock}*6.))*max(dot(N,normalize(to)),0.)/(.7+dot(to,to)*.22);}
 float dist=length(eye-world),fog=1.-exp(-pow(dist*(.0027+climate.y*.018),1.38));
 if(scene==0&&world.z< -12.)fog+=.13*exp(-max(0.,world.y)*.13)*smoothstep(12.,32.,-world.z);
 if(scene==3)fog*=.23;
 if(scene==2&&world.y>8.){float snow=smoothstep(10.,17.,world.y+grain*3.)*smoothstep(.22,.72,N.y);rgb=mix(rgb,vec3(.74,.81,.80)*(.62+.38*nl),snow*.85);}

 if(scene==1){vec3 rd=normalize(world-eye),oc=vec3(0,3.6,0)-eye;float t=clamp(dot(rd,oc),0.,dist);float radial=length(oc-rd*t);rgb+=vec3(.85,.29,.055)*exp(-radial*radial*.18)*smoothstep(0.,4.,t)*.65;}
 rgb=mix(rgb,skySample(normalize(world-eye)),clamp(fog,0.,.94));
 float coverage=1.;
 if(scene==3&&kind>3.5){float rimDistance=nv*nv;coverage=mix(1.,clamp(.18+rimDistance/max(fwidth(rimDistance),.00001),0.,1.),.5);}
 fc=vec4(rgb*.25,coverage);}`;}
export const blurFrag=`#version 300 es
precision highp float;in vec2 uv;out vec4 fc;uniform sampler2D source;uniform vec2 stepSize;uniform int first;
void main(){vec3 c=texture(source,uv).rgb*4.;
c+=texture(source,uv+stepSize).rgb+texture(source,uv-stepSize).rgb+texture(source,uv+vec2(stepSize.x,-stepSize.y)).rgb+texture(source,uv+vec2(-stepSize.x,stepSize.y)).rgb;c*=.125;
if(first==1)c*=smoothstep(.17,.42,max(c.r,max(c.g,c.b)));fc=vec4(c,1);}`;
export const toneFrag=`#version 300 es
precision highp float;in vec2 uv;out vec4 fc;uniform sampler2D source,glow;uniform vec2 grade,edgeStep,outlineRange;uniform bool outline;
void main(){vec4 pixel=texture(source,uv);vec3 x=(pixel.rgb+texture(glow,uv).rgb*grade.y*.68)*4.*grade.x;
x=clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);
float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
vec3 displayColor=pow(x,vec3(1./2.2))*(1.-.055*dot(uv-.5,uv-.5))+grain/255.;
if(outline&&uv.x>=outlineRange.x&&uv.x<=outlineRange.y){float left=texture(source,vec2(max(outlineRange.x,uv.x-edgeStep.x),uv.y)).a,right=texture(source,vec2(min(outlineRange.y,uv.x+edgeStep.x),uv.y)).a;
 float bottom=texture(source,uv-vec2(0,edgeStep.y)).a,top=texture(source,uv+vec2(0,edgeStep.y)).a;
 float inner=min(pixel.a,min(min(left,right),min(bottom,top)));
 float outer=max(pixel.a,max(max(left,right),max(bottom,top)));
 displayColor=mix(displayColor,vec3(.898,.302,.180),smoothstep(.14,.89,outer-inner)*.83);}
fc=vec4(displayColor,1);}`;
