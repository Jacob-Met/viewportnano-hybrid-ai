import { mkdir, rm, readdir, stat } from 'node:fs/promises';
import { join, relative, posix } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { serviceWorkerTemplate, workerBuildToken } from './service-worker';

const root = new URL('..', import.meta.url).pathname;
const outdir = join(root, 'dist');
await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });
// Firebase web identifiers and the Enterprise site key are public client configuration.
const config: Record<string, string> = process.env.VIEWPORTNANO_PRODUCTION === '1' ? {
 projectId:'hamon-hybridai-2026',appId:'1:148207558008:web:b53c69e3bc9c496becfc8d',apiKey:'AIzaSyD2-nwarXTSwh2GrvZ9t9B535pAOQhfbrI',
 authDomain:'hamon-hybridai-2026.firebaseapp.com',storageBucket:'hamon-hybridai-2026.firebasestorage.app',messagingSenderId:'148207558008',
 appCheckSiteKey:'6LdMmDIuAAAAAKHD7Rqw7HlzeAEKngAp32PGljbx',aiModel:'gemini-3.5-flash-lite',
} : {};
const fields: Record<string, string> = {
 apiKey:'FIREBASE_API_KEY', authDomain:'FIREBASE_AUTH_DOMAIN', projectId:'FIREBASE_PROJECT_ID',
 storageBucket:'FIREBASE_STORAGE_BUCKET', messagingSenderId:'FIREBASE_MESSAGING_SENDER_ID',
 appId:'FIREBASE_APP_ID', appCheckSiteKey:'FIREBASE_APPCHECK_SITE_KEY', aiModel:'FIREBASE_AI_MODEL',
};
for (const [key, env] of Object.entries(fields)) if (process.env[env]) config[key] = process.env[env]!;
if (process.env.VIEWPORTNANO_PRODUCTION !== '1' && process.env.FIREBASE_ALLOW_DEBUG_TOKEN === 'true' && process.env.FIREBASE_APPCHECK_DEBUG_TOKEN) {
 config.appCheckDebugToken = process.env.FIREBASE_APPCHECK_DEBUG_TOKEN;
}
let viewerSource = '';
if (await Bun.file(join(root, 'src/engine/viewer.ts')).exists()) {
 const viewer = await Bun.build({ entrypoints: [join(root, 'src/engine/viewer.ts')], target:'browser', minify:true,
  define: { __VIEWER_SOURCE__: JSON.stringify('') }, format:'iife' });
 if (!viewer.success) throw new AggregateError(viewer.logs, 'Standalone viewer compilation failed');
 viewerSource = await viewer.outputs[0]!.text();
}
const entrypoints = [join(root,'src/main.ts')];
if(await Bun.file(join(root,'src/firebase/runtime.ts')).exists())entrypoints.push(join(root,'src/firebase/runtime.ts'));
const result = await Bun.build({entrypoints, outdir, target:'browser', format:'esm',
 minify:true, splitting:true, sourcemap:'none', naming:{entry:'[name].[ext]',chunk:'chunks/[name]-[hash].[ext]',asset:'assets/[name]-[hash].[ext]'},
 define: {__VIEWER_SOURCE__:JSON.stringify(viewerSource)},
});
if (!result.success) throw new AggregateError(result.logs,'Application compilation failed');
const cssFiles = result.outputs.filter(o=>o.path.endsWith('.css')).map(o=>'/'+relative(outdir,o.path));
const configText = JSON.stringify(config).replace(/</g,'\\u003c');
const html = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0A0B0D"><meta name="description" content="A precise, offline-ready 3D look development instrument. Shape light and materials, compare revisions, and export your scene."><title>ViewportNano — Light. Material. Instinct.</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="manifest" href="/manifest.webmanifest">${cssFiles.map(h=>`<link rel="stylesheet" href="${h}">`).join('')}<style>html,body{margin:0;height:100%;background:#0a0b0d;color:#edeae4;font-family:Arial,sans-serif}#app{height:100%;overflow:hidden}</style></head><body><main id="app"></main><noscript>ViewportNano requires JavaScript and WebGL2 to display its interactive 3D viewport.</noscript><script>globalThis.__FIREBASE_CONFIG__=${configText};</script><script type="module" src="/main.js"></script></body></html>`;
await Bun.write(join(outdir,'index.html'),html);
if(entrypoints.length>1)await Bun.write(join(outdir,'firebase-runtime.html'),'<!doctype html><html><head><meta charset="utf-8"><title>ViewportNano cloud runtime</title></head><body><script type="module" src="/runtime.js"></script></body></html>');
await Bun.write(join(outdir,'favicon.svg'),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="4" fill="#111317"/><path d="m6 9 10 15L26 9h-5l-5 8-5-8z" fill="#E54D2E"/></svg>');
await Bun.write(join(outdir,'manifest.webmanifest'),JSON.stringify({name:'ViewportNano',short_name:'ViewportNano',start_url:'/',display:'standalone',background_color:'#0A0B0D',theme_color:'#0A0B0D',icons:[{src:'/favicon.svg',sizes:'any',type:'image/svg+xml'}]}));
const files: string[] = [];
async function walk(dir:string): Promise<void> {for (const entry of await readdir(dir,{withFileTypes:true})) {const p=join(dir,entry.name); if(entry.isDirectory()) await walk(p); else files.push(relative(outdir,p));}}
await walk(outdir);
files.sort();
// Shared chunks can be part of the initial application even when Firebase is lazy.
// Parse emitted static imports instead of treating every chunk as deferred code.
const corePaths=new Set<string>(cssFiles.map(file=>file.slice(1)));
const scanner=new Bun.Transpiler({loader:'js'});
async function includeStatic(file:string):Promise<void>{
 if(corePaths.has(file))return;
 if(!files.includes(file))throw new Error('Missing initial asset: '+file);
 corePaths.add(file);
 for(const dependency of scanner.scanImports(await Bun.file(join(outdir,file)).text())){
  if(dependency.kind!=='import-statement')continue;
  if(!dependency.path.startsWith('.'))throw new Error('External initial import: '+dependency.path);
  const path=posix.normalize(posix.join(posix.dirname(file),dependency.path));
  if(path.startsWith('../'))throw new Error('Initial import leaves distribution: '+path);
  await includeStatic(path);
 }
}
await includeStatic('main.js');
const core=[...corePaths].sort();
let coreGzip=0, coreBytes=0, totalBytes=0;
const assets: {file:string;bytes:number;gzipBytes:number}[]=[];
const fingerprint=createHash('sha256');
for(const file of files){const bytes=new Uint8Array(await Bun.file(join(outdir,file)).arrayBuffer());fingerprint.update(file).update('\0').update(bytes);const gz=gzipSync(bytes).byteLength;assets.push({file,bytes:bytes.byteLength,gzipBytes:gz});totalBytes+=bytes.byteLength;if(core.includes(file)){coreBytes+=bytes.byteLength;coreGzip+=gz;}}
const precache=[...new Set(['/', '/index.html', '/favicon.svg', '/manifest.webmanifest', ...core.map(file=>'/'+file)])].sort();
const workerTemplate=serviceWorkerTemplate(precache,files.map(file=>'/'+file).concat('/'));
// Include worker behavior without a circular reference to its own cache version.
fingerprint.update('sw.js').update('\0').update(workerTemplate);
const version=fingerprint.digest('hex').slice(0,12);
await Bun.write(join(outdir,'sw.js'),workerTemplate.replace(workerBuildToken,version));
const workerBytes=new Uint8Array(await Bun.file(join(outdir,'sw.js')).arrayBuffer()),workerGzip=gzipSync(workerBytes).byteLength;
assets.push({file:'sw.js',bytes:workerBytes.byteLength,gzipBytes:workerGzip});
totalBytes+=workerBytes.byteLength;coreBytes+=workerBytes.byteLength;coreGzip+=workerGzip;core.push('sw.js');core.sort();
assets.sort((a,b)=>a.file<b.file?-1:a.file>b.file?1:0);
// Include the generated worker and the metadata file itself in complete dist size.
// Metadata is excluded from its own asset list; only its integer byte count recurs.
const metadata={version,coreAssets:core,coreBytes,coreGzipBytes:coreGzip,assetBytes:totalBytes,metadataBytes:0,totalBytes,assets};
let metadataText='';
for(let pass=0;pass<8;pass++){
 const text=JSON.stringify(metadata,null,2)+'\n',bytes=Buffer.byteLength(text);
 if(bytes===metadata.metadataBytes){metadataText=text;break;}
 metadata.metadataBytes=bytes;metadata.totalBytes=metadata.assetBytes+bytes;
}
if(!metadataText)throw new Error('Build metadata byte count did not settle');
await Bun.write(join(outdir,'build-meta.json'),metadataText);
if(coreGzip>180*1024) throw new Error(`Core JS/CSS exceeds 180 KiB gzip: ${coreGzip}`);
console.log(`Built ViewportNano ${version}: core ${(coreGzip/1024).toFixed(1)} KiB gzip; complete dist ${(metadata.totalBytes/1024).toFixed(1)} KiB. Firebase chunks are lazy.`);
