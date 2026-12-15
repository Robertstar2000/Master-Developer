import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createOAuth,ISSUER,SOL,collectResponse} from '../scripts/studio-openai-oauth.mjs';
import {studioServer} from '../scripts/studio-local-server.mjs';

const origin='http://127.0.0.1:43181', client='oaiapp_fixture';
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const key={...publicKey.export({format:'jwk'}),kid:'fixture',alg:'RS256'};
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
function idToken(nonce,now){
 const body=b64({alg:'RS256',kid:key.kid})+'.'+b64({iss:ISSUER,aud:client,iat:now/1000,exp:now/1000+3600,sub:'test-account',email:'fixture@example.invalid',nonce});
 return body+'.'+sign('RSA-SHA256',Buffer.from(body),privateKey).toString('base64url');
}
const stream=(model=SOL)=>new Response([
 {type:'response.output_text.delta',delta:'{"review":"fixture"}'},
 {type:'response.completed',response:{status:'completed',model,usage:{input_tokens:22,output_tokens:7}}}
].map(x=>'data: '+JSON.stringify(x)+'\r\n\r\n').join(''),{headers:{'Content-Type':'text/event-stream'}});
async function harness(t,{grant=true,badNonce=false}={}){
 const directory=await mkdtemp(join(tmpdir(),'studio-oa-test-'));t.after(()=>rm(directory,{recursive:true,force:true}));
 let now=1_800_000_000_000, auth;
 const calls=[];
 const fetcher=async(url,o)=>{
  calls.push({url,o});
  const path=new URL(url).pathname;
  if(path.endsWith('/token')){
   const body=Object.fromEntries(o.body);
   assert.equal(body.client_id,client);
   if(body.grant_type==='refresh_token'){
    assert.equal(body.refresh_token,'fake-refresh');
    return Response.json({access_token:'fake-renewed',refresh_token:'fake-refresh-next',expires_in:3600});
   }
   assert.equal(createHash('sha256').update(body.code_verifier).digest('base64url'),auth.searchParams.get('code_challenge'));
   assert.equal(body.redirect_uri,origin+'/auth/openai/callback');
   assert.equal(body.resource,'https://api.openai.com/v1');
   return Response.json({id_token:idToken(badNonce?'bad':auth.searchParams.get('nonce'),now),access_token:'fake-access',refresh_token:'fake-refresh',expires_in:3600,scope:grant?'openid chatgpt.tokens.use.direct':'openid'});
  }
  if(path.endsWith('/jwks.json'))return Response.json({keys:[key]});
  if(path.endsWith('/openid-configuration'))return Response.json({revocation_endpoint:ISSUER+'/revoke-test'});
  if(path.endsWith('/revoke-test'))return new Response('');
  if(path.endsWith('/responses'))return stream();
  throw Error('Unexpected handoff');
 };
 const oauth=await createOAuth({directory,origin,fetcher,clock:()=>now});
 function start(){auth=new URL(oauth.start());return auth;}
 function query(){return new URLSearchParams({state:auth.searchParams.get('state'),client_id:client,code:'fixture-only'});}
 return {oauth,start,query,calls,directory,advance:()=>{now+=3600000;},fetcher,clock:()=>now};
}
test('OAuth state, S256, validated identity, native Sol request, refresh and revocation',async t=>{
 const h=await harness(t);
 assert.equal(h.oauth.status().connected,false);
 const url=h.start();
 assert.equal(url.origin,ISSUER);
 assert.equal(url.searchParams.get('client_id'),'dynamic_agent_client');
 assert.match(url.searchParams.get('scope'),/chatgpt.tokens.use.direct/);
 assert.throws(()=>h.start(),/already open/);
 const invalid=h.query();invalid.set('state','wrong');
 assert.equal(await h.oauth.callback(invalid),'expired');assert.equal(h.calls.length,0);
 assert.equal(await h.oauth.callback(h.query()),'connected');
 assert.equal(await h.oauth.callback(h.query()),'expired');
 assert.deepEqual(h.oauth.status(),{available:true,connected:true,account:'fixture@example.invalid',model:SOL});
 const fresh=await createOAuth({directory:h.directory,origin,fetcher:h.fetcher,clock:h.clock});
 assert.equal(fresh.status().connected,true);
 h.advance();
 const reply=await fresh.infer({prompt:'Review this synthetic fixture only.',schema:{type:'object',properties:{review:{type:'string'}},required:['review'],additionalProperties:false}});
 assert.equal(reply.model,SOL);assert.equal(reply.content,'{"review":"fixture"}');
 const req=h.calls.at(-1);assert.equal(req.url,'https://api.openai.com/v1/responses');
 assert.equal(req.o.headers.Authorization,'Bearer fake-renewed');
 const sent=JSON.parse(req.o.body);assert.equal(sent.store,false);assert.equal(sent.stream,true);assert.equal(sent.model,SOL);
 assert.equal(sent.text.format.strict,true);assert.equal(sent.max_output_tokens,undefined);
 assert.equal(await fresh.disconnect(),true);
 const record=await readFile(join(h.directory,'session.json'),'utf8');
 assert.doesNotMatch(record,/fake-refresh|fake-access|fake-renewed/);
 assert.equal(fresh.status().connected,false);
});
test('identity-only consent, invalid nonce and model substitution do not pass',async t=>{
 const a=await harness(t,{grant:false});a.start();assert.equal(await a.oauth.callback(a.query()),'no-plan');
 await assert.rejects(a.oauth.infer({prompt:'synthetic fixture'}),/eligible ChatGPT account/);
 const b=await harness(t,{badNonce:true});b.start();assert.equal(await b.oauth.callback(b.query()),'denied');
 await assert.rejects(collectResponse(stream('unrequested-model')),/requested Sol/);
});
test('loopback session never exposes the inference route to an untrusted browser origin',async t=>{
 const f={status:()=>({connected:false}),start:()=>ISSUER+'/api/accounts/authorize',infer:()=>{throw Error('not authorized');}};
 const portFinder=await import('node:net');
 const probe=portFinder.createServer();await new Promise(ok=>probe.listen(0,'127.0.0.1',ok));
 const port=probe.address().port;await new Promise(ok=>probe.close(ok));
 const url='http://127.0.0.1:'+port,s=studioServer({oauth:f,origin:url,secret:'test-only'});
 await new Promise((ok,bad)=>{s.once('error',bad);s.listen(port,'127.0.0.1',ok);});t.after(()=>{s.close();s.closeAllConnections();});
 const html=await (await fetch(url)).text();assert.match(html,/name="studio-local-oauth" content="test-only"/);
 const bad=await fetch(url+'/api/sol',{method:'POST',headers:{Origin:'https://external.invalid','X-Studio-Local':'test-only','Content-Type':'application/json'},body:'{}'});
 assert.equal(bad.status,403);
 const none=await fetch(url+'/api/auth/status');assert.equal(none.status,403);
 const ok=await fetch(url+'/api/auth/status',{headers:{'X-Studio-Local':'test-only'}});assert.equal(ok.status,200);
});
