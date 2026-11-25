// A settled viewport has no RAF polling its CSS size or monitor pixel ratio.
export function observeViewportSize(canvas:HTMLCanvasElement,changed:()=>void):()=>void{
 const observer=typeof ResizeObserver==='function'?new ResizeObserver(changed):null;
 observer?.observe(canvas);
 window.addEventListener?.('resize',changed);
 let density:MediaQueryList|null=null;
 function trackDensity(){
  density?.removeEventListener('change',densityChanged);
  density=window.matchMedia?.(`(resolution: ${window.devicePixelRatio||1}dppx)`)??null;
  density?.addEventListener('change',densityChanged);
 }
 function densityChanged(){trackDensity();changed();}
 trackDensity();
 return ()=>{
  observer?.disconnect();
  window.removeEventListener?.('resize',changed);
  density?.removeEventListener('change',densityChanged);
 };
}
