#!/usr/bin/env node
import {createServer} from 'node:http';
import {readFile,open,unlink,mkdir,lstat} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {resolve,join,extname} from 'node:path';
import {homedir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createOAuth} from './studio-openai-oauth.mjs';
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.ico':'image/x-icon','.md':'text/plain; charset=utf-8'};
const localHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'};

export function studioServer({oauth,origin,secret=randomBytes(24).toString('base64url')}){
 const host=new URL(origin).host;
 return createServer(async(req,res)=>{
  let v;
  const headers=(code,type)=>res.writeHead(code,{...localHeaders,'Content-Type':type});
  const json=(code,data)=>{headers(code,'application/json');res.end(JSON.stringify(data));};
  try{
   if(req.headers.host!==host||!req.url?.startsWith('/')||req.url.startsWith('//'))return json(421,{error:'Use the loopback Studio URL.'});
   v=new URL(req.url,origin);
   if(v.origin!==origin)return json(421,{error:'Use the loopback Studio URL.'});
   if(v.pathname==='/auth/openai/callback'&&req.method==='GET'){
    const result=await oauth.callback(v.searchParams);
    res.writeHead(303,{...localHeaders,Location:'/?chatgpt='+encodeURIComponent(result)});return res.end();
   }
   if(v.pathname.startsWith('/api/')){
    if(req.headers['x-studio-local']!==secret||(req.headers.origin&&req.headers.origin!==origin)||
        (req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))return json(403,{error:'Only the local Studio page can use this route.'});
    if(v.pathname==='/api/auth/status'&&req.method==='GET')return json(200,oauth.status());
    if(req.method!=='POST'||req.headers.origin!==origin)return json(403,{error:'Open this action from the local Studio page.'});
    if(v.pathname==='/api/auth/connect')return json(200,{authorize:oauth.start()});
    if(v.pathname==='/api/auth/disconnect')return json(200,{revoked:await oauth.disconnect()});
    if(v.pathname==='/api/sol'){
     if(req.headers['content-type']!=='application/json')return json(415,{error:'Expected JSON.'});
     let content='',bytes=0;
     for await(const chunk of req){bytes+=chunk.length;if(bytes>26000)return json(413,{error:'Studio request is too large.'});content+=chunk.toString('utf8');}
     const controller=new AbortController();
     res.on('close',()=>{if(!res.writableFinished)controller.abort();});
     let input;try{input=JSON.parse(content);}catch{return json(400,{error:'Invalid JSON.'});}
     return json(200,await oauth.infer(input,controller.signal));
    }
    return json(404,{error:'Unknown local route.'});
   }
   if(req.method!=='GET')return json(405,{error:'Method not allowed.'});
   const pathname=v.pathname==='/'?'/index.html':v.pathname;
   if(!/^\/[a-zA-Z0-9_][\w.-]*(?:\/[a-zA-Z0-9_][\w.-]*)*$/.test(pathname))return json(404,{error:'Not found.'});
   const type=types[extname(pathname)];
   if(!type)return json(404,{error:'Not found.'});
   const file=resolve(root,'.'+pathname);
   const data=await readFile(file);
   const inject=pathname==='/index.html';
   if(inject){
    res.writeHead(200,{...localHeaders,'Content-Type':type,'Content-Security-Policy':"frame-ancestors 'none'; base-uri 'none'; object-src 'none'"});
    return res.end(data.toString('utf8').replace('</head>','<meta name="studio-local-oauth" content="'+secret+'"></head>'));
   }
   headers(200,type);res.end(data);
  }catch(err){
   if(res.destroyed||res.headersSent)return;
   if(err.code==='ENOENT')return json(404,{error:'Not found.'});
   json(err.publicStatus??503,{error:err.publicStatus?err.message:'Local Studio action did not finish. No other provider was used.'});
  }
 });
}

async function main(){
 const port=Number(process.argv[2]??'43181');
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Choose an available local port from 1024–65535.');
 const base=process.platform==='win32'?process.env.LOCALAPPDATA:join(homedir(),'.config');
 if(!base)throw Error('The local user profile directory is unavailable.');
 const dir=join(base,'design-loop-studio','chatgpt');
 await mkdir(dir,{recursive:true,mode:0o700});
 const info=await lstat(dir);if(!info.isDirectory()||(process.platform!=='win32'&&(info.mode&0o077)))throw Error('The ChatGPT profile directory must be private to this user.');
 const lockPath=join(dir,'runtime-lock');
 let lock;
 try{lock=await open(lockPath,'wx',0o600);}catch(e){if(e.code==='EEXIST')throw Error('Another local Studio may be running. Do not run two instances against the same OAuth profile.');throw e;}
 try{
  const origin='http://127.0.0.1:'+port;
  const oauth=await createOAuth({directory:dir,origin});
  const server=studioServer({oauth,origin});
  await new Promise((ok,bad)=>{server.once('error',bad);server.listen(port,'127.0.0.1',ok);});
  console.log('Design Loop Studio: '+origin);
  await new Promise(ok=>{
   for(const ev of ['SIGINT','SIGTERM'])process.once(ev,()=>{server.close(ok);server.closeAllConnections();});
  });
 }finally{await lock.close();await unlink(lockPath);}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
 main().catch(err=>{console.error(err.message);process.exitCode=1;});
