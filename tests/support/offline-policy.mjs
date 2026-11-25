import assert from 'node:assert/strict';
import { mock } from 'bun:test';
import { resolve } from 'node:path';

const source = file => resolve(process.cwd(), 'src', file);
const { DEFAULT_PARAMS } = await import(source('contracts.ts'));
const state = { scene: 'lab', params: { ...DEFAULT_PARAMS }, shader: null };
const command = 'make the light warmer';
const good = JSON.stringify({summary:'Native test patch',params:{lightWarmth:0.731}});
let physicallyOnline = false;
Object.defineProperty(globalThis.navigator, 'onLine', { configurable:true, get:()=>physicallyOnline });
globalThis.__FIREBASE_CONFIG__ = { projectId:'test', appId:'test', apiKey:'test', appCheckSiteKey:'test' };
let imports = 0, sdkCalls = 0, sdkFails = false;
mock.module(source('firebase/inference.ts'), () => {
  imports++;
  return { async infer(_config,_app,mode) {
    assert.equal(mode,'only_on_device');
    sdkCalls++;
    if(sdkFails) throw Error('Controlled SDK operation failure');
    return {backend:'firebase-device',text:good,inputTokens:5,outputTokens:2};
  }};
});
const { createAIRouter } = await import(source('ai/index.ts'));
const traces = [];
const router = createAIRouter({onTrace:trace=>traces.push(trace)});
const run = (mode='only_on_device') => router.run(command,state,mode);
const makeNative = ({availability='available', create, prompt=()=>good}={}) => {
  const counts={creates:0,prompts:0,destroys:0};
  globalThis.LanguageModel={
    availability:async()=>availability,
    create:async options=>{
      counts.creates++;
      if(create) await create(options);
      return {prompt:async(text,opts)=>{counts.prompts++;return prompt(text,opts)},destroy:()=>counts.destroys++};
    },
  };
  return counts;
};
try {
  const cold=makeNative();
  for(const mode of ['only_on_device','prefer_on_device']){
    const result=await run(mode);
    assert.deepEqual(result.patch.params,{lightWarmth:.731});
    assert.equal(result.telemetry.backend,'browser');
    assert.equal(result.telemetry.offline,true);
    assert.equal(result.telemetry.inputTokens,null);
    assert.equal(result.telemetry.outputTokens,null);
    assert.equal(result.telemetry.costUSD,0);
    assert.equal(result.telemetry.latencyMs,traces.at(-1).elapsedMs);
  }
  await assert.rejects(run('only_in_cloud'),/Cloud unavailable/);
  assert.deepEqual(cold,{creates:2,prompts:2,destroys:2});
  let n=0;
  const repaired=makeNative({prompt(text){if(!n++){physicallyOnline=true;return 'broken'} assert.ok(text.includes('Repair it as JSON'));return good}});
  assert.equal((await run()).telemetry.backend,'browser');
  assert.deepEqual(repaired,{creates:2,prompts:2,destroys:2});
  assert.ok(traces.at(-1).phases.some(p=>p.name==='repair-request'));
  physicallyOnline=false;
  for(const [fixture,want] of [
    [{availability:'downloadable'},{creates:0,prompts:0,destroys:0}],
    [{create:()=>{throw Error('create failed')}},{creates:1,prompts:0,destroys:0}],
    [{prompt:()=>{throw Error('prompt failed')}},{creates:1,prompts:1,destroys:1}],
  ]){
    const counts=makeNative(fixture);
    assert.equal((await run()).telemetry.backend,'local');
    assert.deepEqual(counts,want);
  }
  const started=Promise.withResolvers(),release=Promise.withResolvers();
  const cancelled=makeNative({async create(){started.resolve();await release.promise}});
  const attempt=run();await started.promise;
  router.cancel();await assert.rejects(attempt,/abort/i);
  release.resolve();await new Promise(done=>setTimeout(done,0));
  assert.deepEqual(cancelled,{creates:1,prompts:0,destroys:1});
  assert.equal(imports,0);assert.equal(sdkCalls,0);
  physicallyOnline=true;
  router.setOffline(true);
  const online=makeNative();
  assert.equal((await run()).telemetry.backend,'firebase-device');
  sdkFails=true;
  assert.equal((await run()).telemetry.backend,'local');
  assert.deepEqual(online,{creates:0,prompts:0,destroys:0});
  assert.equal(imports,1);assert.equal(sdkCalls,2);
  physicallyOnline=false;
  assert.equal((await run()).telemetry.backend,'browser');
  assert.deepEqual(online,{creates:1,prompts:1,destroys:1});
  assert.equal(sdkCalls,2);
  console.log('Physical offline: cold Auto/device native, warm native, cloud reject, resident rejection, create/prompt failure and late cancellation. Reconnect repair stayed native. Online Airplane used SDK; failed SDK never replayed natively.');
} finally {router.dispose()}
