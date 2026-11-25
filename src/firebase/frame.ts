import { isOwnerUid } from '../ai/owner';
import type { ModelOutput } from '../ai/model';
import { FRAME_CONNECT, FRAME_READY, FRAME_STOP, type CloudCommand, type CloudReply, type CloudSession } from './channel';

export function createCloudFrame(config:Record<string,string>,threshold:(value:number)=>void,onClosed:()=>void,onAuthChanged?:()=>void): CloudSession {
  const frame=document.createElement('iframe');
  frame.hidden=true;
  frame.title='Firebase connection';
  frame.src='/firebase-runtime.html';
  const channel=new MessageChannel();
  let resolveReady!:()=>void;
  let rejectReady!:(error:Error)=>void;
  const ready=new Promise<void>((resolve,reject)=>{resolveReady=resolve;rejectReady=reject;});
  void ready.catch(()=>{});
  const requests=new Map<number,{resolve:(value:ModelOutput|string|undefined)=>void;reject:(error:Error)=>void}>();
  let connected=false;
  let closed=false;
  let sequence=0;
  const timer=setTimeout(()=>close(new Error('Firebase connection timed out.')),15000);

  function close(reason:Error) {
    if(closed) return;
    closed=true;
    clearTimeout(timer);
    window.removeEventListener('message',attach);
    // This same-origin event closes the frame's transport gate before yielding
    // the main thread. SDK-internal retries cannot start another fetch or XHR.
    try { frame.contentWindow?.dispatchEvent(new Event(FRAME_STOP)); }
    finally {
      frame.remove();
      channel.port1.close();
      channel.port2.close();
      rejectReady(reason);
      for(const request of requests.values()) request.reject(reason);
      requests.clear();
      onClosed();
    }
  }
  function attach(event:MessageEvent) {
    if(connected || closed || event.origin!==location.origin || event.source!==frame.contentWindow || event.data!==FRAME_READY) return;
    connected=true;
    frame.contentWindow!.postMessage({type:FRAME_CONNECT,config},location.origin,[channel.port2]);
  }
  channel.port1.onmessage=(event:MessageEvent<CloudReply>)=>{
    if(closed || !event.data) return;
    const reply=event.data;
    switch(reply.type) {
      case 'ready': clearTimeout(timer); resolveReady(); break;
      case 'startup-error': close(new Error(reply.message)); break;
      case 'auth-changed': onAuthChanged?.(); break;
      case 'identity': requests.get(reply.id)?.resolve(reply.uid); break;
      case 'threshold': threshold(reply.value); break;
      case 'result': requests.get(reply.id)?.resolve(reply.output); break;
      case 'error': requests.get(reply.id)?.reject(new Error(reply.message)); break;
    }
  };
  window.addEventListener('message',attach);
  document.body.append(frame);

  async function request(command:CloudCommand,signal?:AbortSignal) {
    signal?.throwIfAborted();
    if(closed) throw new Error('Firebase connection closed.');
    let sent=false;
    const abort=()=>{
      if(sent && !closed) channel.port1.postMessage({type:'cancel',id:command.id} satisfies CloudCommand);
      requests.get(command.id)?.reject(new DOMException('Cancelled','AbortError'));
    };
    try {
      return await new Promise<ModelOutput|string|undefined>((resolve,reject)=>{
        requests.set(command.id,{resolve,reject});
        signal?.addEventListener('abort',abort,{once:true});
        void ready.then(()=>{
          if(closed || signal?.aborted) return;
          channel.port1.postMessage(command);
          sent=true;
        }).catch(reject);
      });
    } finally {
      signal?.removeEventListener('abort',abort);
      requests.delete(command.id);
    }
  }
  return {
    async infer(mode,prompt,signal) {
      const output=await request({type:'infer',id:++sequence,mode,prompt},signal);
      if(!output || typeof output==='string') throw new Error('Firebase returned an empty response.');
      return output;
    },
    async currentUid() {
      const uid=await request({type:'identity',id:++sequence});
      if(!isOwnerUid(uid)) throw new Error('Firebase returned an invalid revision owner.');
      return uid;
    },
    async sync(entry) {await request({type:'sync',id:++sequence,entry});},
    async close() {close(new DOMException('Firebase connection suspended','AbortError'));}
  };
}
