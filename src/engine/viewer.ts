import {createEngine} from './index';
import type {OrbitSnapshot} from './camera';
import type {SceneState} from '../contracts';
import {attachViewportInput} from '../ui/navigation';
declare global { interface Window { __VIEWPORTNANO_SCENE__:SceneState; __VIEWPORTNANO_CAMERA__?:OrbitSnapshot|null } }
const canvas=document.querySelector('canvas')!;
const engine=createEngine(canvas,window.__VIEWPORTNANO_SCENE__,window.__VIEWPORTNANO_CAMERA__??undefined);
attachViewportInput(canvas,{orbit:engine.orbit,zoom:engine.zoom});
