import {test} from 'node:test';
import assert from 'node:assert/strict';
import {agentRequest,verifyAgentReply} from '../scripts/studio-agent-test.mjs';
async function setup(){
 const q=await agentRequest();
 const outputs=Object.fromEntries(q.tasks.map(t=>[t.id,t.id==='evidence'?
  {source:'W01',summary:'The interface note records no physical measurement.',next_check:'Compare the openings against the mating drawing.'}:
  {analysis:'The mating interface needs an independent comparison.',next_check:'Check the drawing against the mating datum.',citations:['W01']}]));
 return {format:q.format,requestId:q.requestId,host:'codex',outputs};
}
test('test request is stable, synthetic, and covers all seven advisory model tasks',async()=>{
 const q=await agentRequest();
 assert.deepEqual(q,await agentRequest());
 assert.deepEqual(q.tasks.map(x=>x.id),['evidence','objectives','design','assess','science','repair','planning']);
 assert.ok(q.tasks.every(t=>t.schema.additionalProperties===false&&t.prompt.includes('Fictional fixture interface review')));
});
test('both named model hosts use existing evidence and stage validators without network',async()=>{
 const previous=globalThis.fetch;
 globalThis.fetch=()=>{throw Error('Test bridge attempted network access');};
 try{
  const reply=await setup();
  for(const host of ['dot','codex']){
   const result=await verifyAgentReply({...reply,host});
   assert.equal(result.accepted,true);
   assert.equal(result.evidence.status,'model');
   assert.ok(Object.values(result.stages).every(s=>s.status==='draft'&&s.model.includes(host)));
  }
 }finally{globalThis.fetch=previous;}
});
test('wrong request, unsupported host, extra fields and fabricated citations do not pass',async()=>{
 const r=await setup();
 await assert.rejects(verifyAgentReply({...r,requestId:'stale'}),/must match/);
 await assert.rejects(verifyAgentReply({...r,host:'browser'}),/must match/);
 r.outputs.design.extra='Not requested';
 await assert.rejects(verifyAgentReply(r),/Malformed output/);
 delete r.outputs.design.extra;
 r.outputs.design.citations=['MISSING'];
 assert.equal((await verifyAgentReply(r)).accepted,false);
 r.outputs.evidence.source='MADE-UP';
 assert.equal((await verifyAgentReply(r)).evidence.status,'source-only');
});
test('browser and CLI share the input boundary and validate the same reply JSON',async()=>{
 const {verifyAgentText,MAX_TEST_REPLY}=await import('../dist/studio-agent-test.mjs');
 const reply=await setup();
 assert.equal((await verifyAgentText(JSON.stringify(reply))).accepted,true);
 await assert.rejects(verifyAgentText('not JSON'),/not valid JSON/);
 await assert.rejects(verifyAgentText('x'.repeat(MAX_TEST_REPLY+1)),/24 KB/);
});
test('opening the sample keeps the OpenRouter session in its original tab',async()=>{
 const {readFile}=await import('node:fs/promises');
 const app=await readFile(new URL('../dist/app.mjs',import.meta.url),'utf8');
 assert.match(app,/<a href="\.\/agent-test\.html" target="_blank" rel="noopener">Test with Dot or Codex<\/a>/);
});
