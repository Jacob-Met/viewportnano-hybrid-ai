import { resolve, extname, sep } from 'node:path';
const root = resolve(import.meta.dir,'../dist');
const port = Number(process.env.PORT || 4173);
const types:Record<string,string>={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const server = Bun.serve({port, hostname:'0.0.0.0',async fetch(req){
 let pathname:string;
 try{pathname=decodeURIComponent(new URL(req.url).pathname);}catch{return new Response('Bad request',{status:400});}
 if(req.method!=='GET'&&req.method!=='HEAD')return new Response('Method not allowed',{status:405});
 const filename=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(filename!==root&&!filename.startsWith(root+sep))return new Response('Not found',{status:404});
 const file=Bun.file(filename);
 if(!await file.exists())return new Response('Not found',{status:404});
 const headers={'Content-Type':types[extname(filename)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'credentialless'};
 return new Response(req.method==='HEAD'?null:file,{headers});
}});
console.log(`ViewportNano available at http://localhost:${server.port}`);
