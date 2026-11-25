import { FRAME_CONNECT, FRAME_READY, FRAME_STOP, type CloudCommand, type CloudReply } from './channel';
import { guardFrameTransport } from './transport';
import type { CloudServices } from './services';

function boot() {
  if(window.parent===window) return;
  const origin=new URL(document.baseURI).origin;
  const stopTransport=guardFrameTransport(globalThis);
  const jobs=new Map<number,AbortController>();
  const modelLifetime=new AbortController();
  let disposed=false;
  let port:MessagePort|undefined;
  let services:CloudServices|undefined;
  function stop() {
    if(disposed) return;
    disposed=true;
    modelLifetime.abort();
    stopTransport();
    for(const controller of jobs.values()) controller.abort();
    jobs.clear();
    port?.close();
    void services?.close().catch(()=>{});
    window.removeEventListener('message',connect);
  }
  const send=(reply:CloudReply)=>{if(!disposed) port?.postMessage(reply);};
  const message=(e:unknown)=>e instanceof Error ? e.message : 'Firebase request failed.';
  async function connect(event:MessageEvent) {
    if(disposed || port || event.source!==window.parent || event.origin!==origin || event.data?.type!==FRAME_CONNECT || !event.ports[0]) return;
    port=event.ports[0];
    const config:Record<string,string>=event.data.config;
    try {
      const sdk=await import('./services');
      if(disposed) return;
      services=sdk.openCloud(config,value=>send({type:'threshold',value}),()=>send({type:'auth-changed'}));
      port.onmessage=async(e:MessageEvent<CloudCommand>)=>{
        const cmd=e.data;
        if(disposed || !services || !cmd) return;
        if(cmd.type==='cancel') {jobs.get(cmd.id)?.abort();return;}
        const controller=new AbortController();
        jobs.set(cmd.id,controller);
        try {
          if(cmd.type==='identity') {
            const uid=await services.currentUid();
            send({type:'identity',id:cmd.id,uid});
          } else if(cmd.type==='sync') {
            await services.sync(cmd.entry);
            send({type:'result',id:cmd.id});
          } else if(cmd.type==='infer') {
            const ai=await import('./inference');
            controller.signal.throwIfAborted();
            const output=await ai.infer(config,services.app,cmd.mode,cmd.prompt,controller.signal,modelLifetime.signal);
            send({type:'result',id:cmd.id,output});
          }
        } catch(error) {send({type:'error',id:cmd.id,message:message(error)});}
        finally {jobs.delete(cmd.id);}
      };
      send({type:'ready'});
    } catch(error) {send({type:'startup-error',message:message(error)});}
  }
  window.addEventListener(FRAME_STOP,stop,{once:true});
  window.addEventListener('pagehide',stop,{once:true});
  window.addEventListener('message',connect);
  window.parent.postMessage(FRAME_READY,origin);
}
boot();
