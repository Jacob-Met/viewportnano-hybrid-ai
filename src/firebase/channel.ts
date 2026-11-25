import type { RoutingMode } from '../contracts';
import type { ModelOutput } from '../ai/model';
import type { RevisionEntry } from '../ai/ledger';

export type CloudCommand =
  | {type:'infer'; id:number; mode:RoutingMode; prompt:string}
  | {type:'identity'; id:number}
  | {type:'sync'; id:number; entry:RevisionEntry}
  | {type:'cancel'; id:number};
export type CloudReply =
  | {type:'ready'}
  | {type:'auth-changed'}
  | {type:'identity'; id:number; uid:string}
  | {type:'startup-error'; message:string}
  | {type:'threshold'; value:number}
  | {type:'result'; id:number; output?:ModelOutput}
  | {type:'error'; id:number; message:string};
export interface CloudSession {
  infer(mode:RoutingMode,prompt:string,signal:AbortSignal):Promise<ModelOutput>;
  currentUid():Promise<string>;
  sync(entry:RevisionEntry):Promise<void>;
  close():Promise<void>;
}
export const FRAME_READY = 'viewportnano.firebase.frame-ready.v2';
export const FRAME_CONNECT = 'viewportnano.firebase.connect.v2';
export const FRAME_STOP = 'viewportnano.firebase.stop.v1';
