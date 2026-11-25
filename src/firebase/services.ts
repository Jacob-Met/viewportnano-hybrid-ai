import { isOwnerUid } from '../ai/owner';
import { initializeApp, deleteApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import type { FirebaseApp } from 'firebase/app';
import type { Firestore } from 'firebase/firestore';
import type { RevisionEntry } from '../ai/ledger';

export function openCloud(config: Record<string,string>, threshold: (n: number) => void,authChanged:()=>void=()=>{}) {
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
  let stopAuth:(()=>void)|undefined;
  let signIn:Promise<unknown>|undefined;
  async function currentUid():Promise<string> {
    const sdk=await import('firebase/auth');
    active();
    const auth=sdk.getAuth(app);
    if(!stopAuth) {
      let seen=auth.currentUser?.uid??null;
      stopAuth=sdk.onAuthStateChanged(auth,user=>{
        const uid=user?.uid??null;
        if(!closed && uid!==seen) {seen=uid;authChanged();}
      });
    }
    await auth.authStateReady();
    active();
    if(!auth.currentUser) {
      signIn??=sdk.signInAnonymously(auth).finally(()=>{signIn=undefined;});
      await signIn;
      active();
    }
    const uid=auth.currentUser?.uid;
    if(!isOwnerUid(uid)) throw new Error('No authenticated revision owner.');
    return uid;
  }
  async function sync(entry: RevisionEntry) {
    if(!isOwnerUid(entry.ownerUid)) throw new Error('Missing revision owner.');
    const [sdk,authSdk]=await Promise.all([import('firebase/firestore'),import('firebase/auth')]);
    active();
    // Ownership is already durable. Never redirect a retry to a new identity.
    if(authSdk.getAuth(app).currentUser?.uid!==entry.ownerUid) throw new Error('Revision owner changed.');
    if (!db) {
      db = sdk.initializeFirestore(app,{localCache:sdk.memoryLocalCache()});
      const store = db;
      stopNetwork = () => sdk.disableNetwork(store);
    }
    // Stable document IDs make retries safe after a lost acknowledgement.
    await sdk.setDoc(sdk.doc(db,'users',entry.ownerUid,'revisions',entry.id),{version:1,createdAt:entry.time,prompt:entry.prompt,state:entry.state,telemetry:entry.telemetry});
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
  return {app,currentUid,sync,async close(){
    closed = true;
    stopAuth?.();
    try { await stopNetwork?.(); } finally { await deleteApp(app); }
  }};
}
export type CloudServices = {app:FirebaseApp; currentUid():Promise<string>; sync(entry:RevisionEntry):Promise<void>; close():Promise<void>};
