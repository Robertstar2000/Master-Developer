import test from 'node:test';
import assert from 'node:assert/strict';
import {handbook,guidanceText,stageGuidance} from '../dist/guidance.mjs';
import {empty,STAGES} from '../dist/engine.mjs';
import {projectPack} from '../dist/wiki.mjs';
import {boundedHandoff} from '../dist/context.mjs';
test('each stage and both handoff formats carry the correct versioned guidance',()=>{
 for(const {id} of STAGES){
  const s=empty(),g=stageGuidance(id);
  assert.equal(g.stage,id);
  assert.deepEqual(projectPack(s,id).processGuidance,g);
  const compact=boundedHandoff(s,id,'fixture',3000);
  assert.deepEqual(compact.data.processGuidance,g);
  assert(compact.size<=3000);
 }
 assert.match(guidanceText('engineer'),/Red or unrun tests mean no PR-ready label/);
 assert.match(guidanceText('review'),/silence is not progress/);
});
test('playbooks require proof and separate consent for scheduling and writes',()=>{
 const doc=handbook.flatMap(x=>x.steps).join('\n');
 assert.match(doc,/Only the owner sets or changes/);
 assert.match(doc,/merge, main-branch push, deployment or production change is never authorized/);
 assert.match(doc,/Scheduling and integrations require separate approval/);
 assert.match(doc,/five highest risks/);
 const modules=new Set(STAGES.map(x=>stageGuidance(x.id).principles[1]));
 assert.equal(modules.size,STAGES.length);
});
