import {test} from 'node:test';
import assert from 'node:assert/strict';
import {OPENROUTER_MODEL,OPENROUTER_ENDPOINT,openRouterDraft} from '../dist/openrouter.mjs';
const dummy='sk-or-v1-'+'0'.repeat(64);
test('fixed model, fixed endpoint, bounded JSON request; key only in Authorization',async()=>{
 const schema={type:'object'};
 const result=await openRouterDraft({key:dummy,prompt:'sample evidence',schema,maxOutputTokens:9000,fetcher:async(url,init)=>{
  const b=JSON.parse(init.body);
  assert.equal(url,OPENROUTER_ENDPOINT);
  assert.equal(b.model,OPENROUTER_MODEL);
  assert.equal(b.provider.allow_fallbacks,false);
  assert.equal(b.max_tokens,1300);
  assert.deepEqual(b.response_format.json_schema.schema,schema);
  assert.equal(init.redirect,'error');
  assert.equal(init.headers.Authorization,'Bearer '+dummy);
  assert.ok(!init.body.includes(dummy));
  return {ok:true,json:async()=>({model:OPENROUTER_MODEL,choices:[{message:{content:'{}'}}]})};
 }});
 assert.equal(result.content,'{}');
});
test('no outgoing calls without a credential and no alternate model accepted',async()=>{
 const noCall=async()=>assert.fail('unexpected external request');
 await assert.rejects(openRouterDraft({prompt:'text',fetcher:noCall}),/Connect/);
 await assert.rejects(openRouterDraft({key:dummy,prompt:'x'.repeat(14001),fetcher:noCall}),/input limit/);
 await assert.rejects(openRouterDraft({key:dummy,prompt:'text',fetcher:async()=>({ok:true,json:async()=>({model:'other/model'})})}),/different model/);
});
test('provider errors cannot echo a supplied key or other response text',async()=>{
 await assert.rejects(openRouterDraft({key:dummy,prompt:'text',fetcher:async()=>({ok:false,status:401,text:async()=>dummy})}),{message:'OpenRouter rejected the key (401).'});
});
test('credential-shaped strings embedded in selected context are redacted',async()=>{
 await openRouterDraft({key:dummy,prompt:'Recorded email included '+dummy,fetcher:async(_url,req)=>{
  assert.match(req.body,/redacted credential/);
  assert.ok(!req.body.includes(dummy));
  return {ok:true,json:async()=>({choices:[{message:{content:'{}'}}]})};
 }});
});
