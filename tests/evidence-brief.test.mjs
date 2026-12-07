import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import * as W from '../dist/wiki.mjs';
import * as A from '../dist/autoloop.mjs';
import {briefContext,generateEvidenceBrief,sourceDraft,acceptModel} from '../dist/evidence-brief.mjs';
function fixture(){
 const s=W.hydrate(E.empty());s.brief={title:'Fixture',goal:'Design a fixture plate',constraints:'Keep the same mounting pattern.',acceptance:'Verify geometry.',owner:'Example'};
 const b=E.save(s,'brief',s.brief.goal);b.briefSnapshot=s.brief;E.approve(s,'brief','Reviewer','Approved for design study');
 const run=A.begin(s);A.advance(s);run.records.push({id:'doc',title:'Published fixture example',url:'https://example.org/fixture',status:'Reported measurements in a source abstract',use:'Width 115 mm was reported. Check applicability.'});A.advance(s);return [s,run];
}
test('synthesis fills a persisted Evidence brief before Engineering without overwriting manual drafts',()=>{
 const [s,r]=fixture();assert.equal(r.evidenceBrief.status,'source-only');assert.match(r.evidenceBrief.body,/https:\/\/example.org\/fixture/);
 assert.equal(E.current(s,'research'),undefined);assert.equal(W.projectPack(s,'research').automatedDesign.evidenceBrief.body,r.evidenceBrief.body);
 assert.equal(W.cleanImport(s).designLoop.evidenceBrief.body,r.evidenceBrief.body);
});
test('LLM draft uses actual cited source IDs and preserves evidence and attribution',async()=>{
 const [,r]=fixture(),c=briefContext(r),id=c.records.find(x=>x.url==='https://example.org/fixture').id;
 const out=await generateEvidenceBrief(r,async(prompt,schema)=>{
  assert.match(prompt,/Published fixture example/);assert(schema.properties.source.enum.includes(id));
  return JSON.stringify({source:id,summary:'The fixture reference reports a comparison width but leaves applicability open.'});
 });
 assert.equal(out.status,'model');assert.equal(out.brief,r.brief);assert.match(out.body,/Model synthesis/);assert.match(out.body,/https:\/\/example.org\/fixture/);
});
test('unknown citation or unavailable model produces an honestly labeled source-only draft',async()=>{
 const [,r]=fixture();const fake=await generateEvidenceBrief(r,async()=>JSON.stringify({source:'invented',summary:'Not allowed.'}));
 const down=await generateEvidenceBrief(r,async()=>{throw Error('unavailable');});
 for(const out of [fake,down]){assert.equal(out.status,'source-only');assert.match(out.body,/Published fixture example/);assert.doesNotMatch(out.body,/Model synthesis/);}
});
test('fabricated metrics and claims of passing tests are excluded from the source-backed brief',()=>{
 const [,r]=fixture(),c=briefContext(r),id=c.records[0].id;
 assert.deepEqual(acceptModel(c,JSON.stringify({source:id,summary:'The design passed all tests at 9000 mm.'})),{source:id,summary:'',proposal:''});
 assert.equal(sourceDraft(r).brief,r.brief);
});

test('model reads linked wiki records and passes a proposed check to Engineering without approving it',async()=>{
 const [,r]=fixture();
 const context={records:[{id:'W01',recordId:'wiki-1',title:'Assembly review note',finding:'Confirm datum agreement before inspecting holes.',status:'Engineering wiki',priority:4,url:''}],links:[['W01','documents','stage:engineer']]};
 const out=await generateEvidenceBrief(r,async(prompt,schema)=>{
  assert.match(prompt,/Confirm datum agreement/);assert.match(prompt,/stage:engineer/);assert(schema.properties.source.enum.includes('W01'));
  return JSON.stringify({source:'W01',summary:'The review note identifies datum agreement as a prerequisite for inspection.',next_check:'Confirm the inspection datum with the fixture owner.'});
 },context);
 assert.equal(out.primary,'W01');assert.equal(out.contextRefs[0].recordId,'wiki-1');
 assert.match(out.body,/Proposed next check/);assert.equal(out.proposal,'Confirm the inspection datum with the fixture owner.');
});
test('echoing the objective is not accepted as evidence synthesis',()=>{
 const [,r]=fixture(),c=briefContext(r);
 assert.equal(acceptModel(c,JSON.stringify({source:c.records[0].id,summary:'Design a fixture plate.'})).summary,'');
});
