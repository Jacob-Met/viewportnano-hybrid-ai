import { initializeApp, deleteApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import type { FirebaseApp } from 'firebase/app';
import type { Firestore } from 'firebase/firestore';
import type { RevisionEntry } from '../ai/ledger';

export function openCloud(config: Record<string,string>, threshold: (n: number) => void) {
  const app = initializeApp({apiKey:config.apiKey,appId:config.appId,projectId:config.projectId,authDomain:config.authDomain,messagingSenderId:config.messagingSenderId,storageBucket:config.storageBucket},'viewportnano-cloud');
  let closed = false;
  const active = () => { if (closed) throw new Error('Airplane Mode enabled.'); };
  if (config.appCheckDebugToken) {
    (globalThis as typeof globalThis & {FIREBASE_APPCHECK_DEBUG_TOKEN?: string|boolean}).FIREBASE_APPCHECK_DEBUG_TOKEN = config.appCheckDebugToken === 'true' || config.appCheckDebugToken;
  }
  try { initializeAppCheck(app,{provider:new ReCaptchaEnterpriseProvider(config.appCheckSiteKey || 'debug'),isTokenAutoRefreshEnabled:false}); }
  catch (e) { void deleteApp(app).catch(()=>{}); throw e; }

  let db: Firestore | undefined;
  let stopNetwork: (()=>Promise<void>) | undefined;
  let identity: Promise<string> | undefined;
  async function authenticate() {
    const sdk = await import('firebase/auth');
    active();
    const auth = sdk.getAuth(app);
    await auth.authStateReady();
    active();
    return auth.currentUser?.uid ?? (await sdk.signInAnonymously(auth)).user.uid;
  }
  async function sync(entry: RevisionEntry) {
    identity ??= authenticate().catch(e=>{identity=undefined;throw e;});
    const [uid,sdk] = await Promise.all([identity,import('firebase/firestore')]);
    active();
    if (!db) {
      db = sdk.initializeFirestore(app,{localCache:sdk.memoryLocalCache()});
      const store = db;
      stopNetwork = () => sdk.disableNetwork(store);
    }
    // Stable document IDs make retries safe after a lost acknowledgement.
    await sdk.setDoc(sdk.doc(db,'users',uid,'revisions',entry.id),{version:1,createdAt:entry.time,prompt:entry.prompt,state:entry.state,telemetry:entry.telemetry});
  }
  async function settings() {
    const sdk = await import('firebase/remote-config');
    if (!await sdk.isSupported()) return;
    active();
    const rc = sdk.getRemoteConfig(app);
    rc.settings.fetchTimeoutMillis = 5000;
    rc.settings.minimumFetchIntervalMillis = 3600000;
    rc.defaultConfig = {complex_prompt_chars:150};
    await sdk.ensureInitialized(rc);
    active();
    const apply = () => {
      const n = sdk.getValue(rc,'complex_prompt_chars').asNumber();
      if (!closed && Number.isInteger(n) && n>=30 && n<=2000) threshold(n);
    };
    apply();
    await sdk.fetchAndActivate(rc);
    apply();
  }
  void settings().catch(()=>{});
  return {app,sync,async close(){
    closed = true;
    try { await stopNetwork?.(); } finally { await deleteApp(app); }
  }};
}
export type CloudServices = {app:FirebaseApp; sync(entry:RevisionEntry):Promise<void>; close():Promise<void>};
