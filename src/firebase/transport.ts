interface FrameTransport {
  fetch(input:RequestInfo|URL,init?:RequestInit):Promise<Response>;
  XMLHttpRequest:typeof XMLHttpRequest;
}
// Installed only inside the dedicated Firebase frame. Its entire network
// lifecycle is scoped to one online session, including SDK-managed retries.
export function guardFrameTransport(scope:FrameTransport) {
  const lifecycle=new AbortController();
  const originalFetch=scope.fetch.bind(scope);
  scope.fetch=(input,init)=>{
    if(lifecycle.signal.aborted) return Promise.reject(lifecycle.signal.reason);
    const upstream=init?.signal ?? (input instanceof Request?input.signal:null);
    const signal=upstream ? AbortSignal.any([lifecycle.signal,upstream]) : lifecycle.signal;
    return originalFetch(input,{...init,signal});
  };
  const active=new Set<XMLHttpRequest>();
  const originalSend=scope.XMLHttpRequest.prototype.send;
  scope.XMLHttpRequest.prototype.send=function(body) {
    lifecycle.signal.throwIfAborted();
    active.add(this);
    this.addEventListener('loadend',()=>active.delete(this),{once:true});
    try {originalSend.call(this,body);}
    catch(error) {active.delete(this);throw error;}
  };
  return ()=>{
    lifecycle.abort();
    for(const xhr of active) xhr.abort();
    active.clear();
  };
}
