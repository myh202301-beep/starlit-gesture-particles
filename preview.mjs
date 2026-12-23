// No proxy, request logging, uploads, cookies, CORS or LAN listener.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fs.realpathSync(fileURLToPath(new URL('site/',import.meta.url)));
const port=41826;
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.jpg':'image/jpeg','.woff2':'font/woff2','.task':'application/octet-stream','.wasm':'application/wasm','.txt':'text/plain; charset=utf-8'};
const server=http.createServer((req,res)=>{
 const fail=code=>{res.writeHead(code);res.end()};
 if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)||req.headers['sec-fetch-site']==='cross-site'&&req.headers['sec-fetch-mode']!=='navigate')return fail(403);
 if(!['HEAD','GET'].includes(req.method))return fail(405);
 let route=req.url.split('?')[0];
 if(route==='/')route='/index.html';
 if(!/^\/[a-z0-9_.\/-]+$/i.test(route)||route.includes('..')||!mime[path.extname(route)])return fail(404);
 try{
  const filename=fs.realpathSync(path.join(root,route));
  if(!filename.startsWith(root+path.sep))return fail(403);
  const info=fs.statSync(filename);if(!info.isFile())return fail(404);
  res.writeHead(200,{
   'Content-Type':mime[path.extname(route)],'Content-Length':info.size,'Cache-Control':'no-store',
   'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin',
   'Permissions-Policy':'camera=(self), microphone=(), geolocation=()',
   'Content-Security-Policy':"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self' blob:; media-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'"
  });
  if(req.method==='HEAD')return res.end();
  fs.createReadStream(filename).on('error',()=>res.destroy()).pipe(res);
 }catch{return fail(404)}
});
server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'Port 41826 already in use. Check existing preview.':e.code);process.exitCode=1});
server.listen(port,'127.0.0.1',()=>console.log('Local only: http://127.0.0.1:'+port+'/  (Ctrl+C to stop)'));

