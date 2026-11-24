import {createEngine} from './index';
import type {SceneState} from '../contracts';
declare global { interface Window { __VIEWPORTNANO_SCENE__:SceneState } }
const scene=window.__VIEWPORTNANO_SCENE__;
const canvas=document.querySelector('canvas')!;
const engine=createEngine(canvas,scene);
let x=0,y=0;
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);x=e.clientX;y=e.clientY;};
canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId)){engine.orbit(e.clientX-x,e.clientY-y);x=e.clientX;y=e.clientY;}};
canvas.onwheel=e=>{e.preventDefault();engine.zoom(e.deltaY);};
