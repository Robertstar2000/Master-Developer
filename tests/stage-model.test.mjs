import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MODEL_TASKS,stageModelContext,draftStage,acceptStageModel,stageDraftMarkdown} from '../dist/stage-model.mjs';
import {planDelivery,pipelineFiles,validatePipeline} from '../dist/pipeline.mjs';
const fixture=()=>({id:'run',briefRev:2,problem:[{id:'geometry',summary:'Check mating clearance',ask:'Provide a mating profile'}],evidenceBrief:{proposal:'Compare the approved interface to supplier documentation'},pipeline:{research:{id:'research',target:{goal:'Support a desktop fixture'},requirements:[{id:'BR-01',label:'Use existing datum',text:'Match the approved mating face.'}],sources:[{id:'S01',title:'Drawing catalogue',note:'Reported interface, applicability not established.'}],images:[]},objectives:{selected:[{id:'B1',label:'Maintain interface',outcome:'Preserve the approved datum.'}]}}});
const wiki={records:[{id:'W01',title:'Prior interface decision',finding:'Preserve access for inspection'}],links:[['W01','linked','stage:engineer']]};
test('each judgment stage receives citations and carries prior drafts forward, without changing inputs',async()=>{
 const r=fixture(),basis=structuredClone(r.pipeline.research);
 r.pipeline.modelDrafts={};
 for(const key of Object.keys(MODEL_TASKS)){
  r.pipeline.modelDrafts[key]=await draftStage(r,key,wiki,async req=>{
   assert.match(req.prompt,/Prior interface decision/);
   assert.match(req.prompt,/approved datum/);
   if(key!=='objectives')assert.match(req.prompt,/compare the mating profile/i);
   assert.ok(JSON.stringify(req).length<14000);
   return {content:JSON.stringify({analysis:'Compare the mating profile to the existing drawing.',next_check:'Review the datum callout with the fixture designer.',citations:['BR-01','W01']})};
  });
  assert.equal(r.pipeline.modelDrafts[key].status,'draft');
 }
 assert.deepEqual(r.pipeline.research,basis);
 assert.match(stageDraftMarkdown(r.pipeline),/Prior interface decision/);
 r.pipeline.planning=planDelivery(r,{});
 assert.equal(r.pipeline.planning.modelAdvice.length,Object.keys(MODEL_TASKS).length);
 assert.equal(r.pipeline.planning.stageResults.at(-1).status,'Blocked');
 const publicPackage=pipelineFiles({...r.pipeline,objectives:undefined});
 assert.ok(publicPackage.some(([name])=>name==='05-qwen-stage-drafts.md'));
 validatePipeline({...r.pipeline,objectives:undefined});
});
test('unrecognized references, unverifiable claims, and made-up metrics are rejected',()=>{
 assert.equal(stageModelContext(fixture(),'unknown',wiki),null);
 const reply={analysis:'Review the datum callout.',next_check:'Record the verified interface owner.',citations:['fake']};
 assert.equal(acceptStageModel(JSON.stringify(reply),['W01']),null);
 reply.citations=['W01'];reply.analysis='The fixture is certified for the application.';
 assert.equal(acceptStageModel(JSON.stringify(reply),['W01']),null);
 reply.analysis='Propose a hole of 36 mm.';
 assert.equal(acceptStageModel(JSON.stringify(reply),['W01']),null);
});
