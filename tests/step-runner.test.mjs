import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import * as A from '../dist/autoloop.mjs';
import {syncHandoffs} from '../dist/auto-handoff.mjs';
import {runStep,MODEL_BUDGET,reserveModelCall} from '../dist/step-runner.mjs';
function setup(scope=''){
 const s=E.empty();s.brief={title:'Desk clip',goal:'Draft a benign desktop accessory.',constraints:'Use a removable mounting interface.',acceptance:'Inspect the sample for interference.',loopType:scope};
 const b=E.save(s,'brief',s.brief.goal,'QA author');b.briefSnapshot=s.brief;return s;
}
test('saving a brief can start the whole draft workflow, including planning with real blockers',async()=>{
 const s=setup(),r=A.begin(s,{allowDraft:true});
 for(let i=0;r.status==='running'&&i<40;i++){await runStep(s,r);syncHandoffs(s);}
 assert.equal(r.status,'human');assert.equal(r.pre,4);assert.equal(r.post,4);
 assert.equal(r.steps.assess.state,'blocker remains');
 assert.equal(r.steps.planning.state,'done');
 assert.equal(E.current(s,'brief').status,'draft');
 assert.equal(E.current(s,'develop').status,'draft');
 assert.equal(E.current(s,'review').status,'draft');
 assert.ok(r.pipeline.planning.issues.length);
});
test('a repeatable error queues an open subtask and lets independent planning finish',async()=>{
 const s=setup(),r=A.begin(s,{allowDraft:true});let model=0,fail=0;
 for(let i=0;r.status==='running'&&i<40;i++){
  await runStep(s,r,{execute:p=>{if(r.phase==='concept'){fail++;r.candidate={untrusted:true};throw Error('simulated failure');}return A.advance(p);},recover:async phase=>{assert.equal(phase,'concept');model++;throw Error('provider unavailable');}});
 }
 assert.equal(fail,2);assert.equal(model,1);assert.equal(r.steps.concept.state,'open');
 assert.notDeepEqual(r.candidate,{untrusted:true});assert.equal(r.status,'human');assert.ok(r.pipeline.planning.issues.some(x=>x.id==='step-concept'));
});
test('model call budget survives checkpoint reload and no more requests are authorized',()=>{
 let r={};for(let i=0;i<MODEL_BUDGET;i++)assert.equal(reserveModelCall(r),true);
 r=JSON.parse(JSON.stringify(r));assert.equal(reserveModelCall(r),false);
 assert.equal(reserveModelCall({modelUnavailable:'disabled'}),false);
});
