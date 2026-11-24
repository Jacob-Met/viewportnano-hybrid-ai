import type {SceneId} from '../contracts';

export const focalScale=2.12, nearPlane=.12, farPlane=240;
export interface OrbitSnapshot {
 scene:SceneId;
 azimuth:number;
 elevation:number;
 distance:number;
 aspect:number;
}

export function portraitYaw(scene:SceneId,aspect:number){
 return scene==='torii'&&aspect<1 ? -.15*Math.min(1,(1-aspect)*2) : 0;
}
export function portraitDistance(aspect:number){
 return aspect<1 ? 1+(1/aspect-1)*.56 : 1;
}
export function validOrbit(orbit:OrbitSnapshot|undefined,scene:SceneId):orbit is OrbitSnapshot {
 return !!orbit&&orbit.scene===scene&&Number.isFinite(orbit.azimuth)&&Number.isFinite(orbit.elevation)&&
  orbit.elevation>=-.1&&orbit.elevation<=1.24&&Number.isFinite(orbit.distance)&&orbit.distance>0&&
  Number.isFinite(orbit.aspect)&&orbit.aspect>0;
}

// glTF cameras look down local -Z. The columns are the rendered right, up and backward axes.
export function cameraNodeMatrix(orbit:OrbitSnapshot,target:number[]){
 const s=Math.sin(orbit.azimuth),c=Math.cos(orbit.azimuth),h=Math.sin(orbit.elevation),v=Math.cos(orbit.elevation);
 return [
  c,0,-s,0, -s*h,v,-c*h,0, s*v,h,c*v,0,
  target[3]+s*v*orbit.distance,target[4]+h*orbit.distance,target[5]+c*v*orbit.distance,1
 ];
}
