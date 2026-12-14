import test from 'node:test';
import assert from 'node:assert/strict';
import {empty,save} from '../dist/engine.mjs';
import {executionReview,captureExecutionBaseline,editExecutionTask,executionFiles} from '../dist/execution-review.mjs';

const asOf='2026-12-14';
const task=(id,duration,dependsOn=[],extra={})=>({id,title:'Task '+id,owner:'Example operator',status:'planned',duration,dependsOn,source:'Declared estimates in test fixture',...extra});
const graph=()=>{
 const s=empty();save(s,'brief','Synthetic benign bracket scheduling exercise','Reviewer');
 s.tasks=[task('A',3),task('B',5,['A']),task('C',2,['A']),task('D',1,['B','C']),task('E',2)];
 return s;
};

test('CPM computes merges and true total float; no calendar dates invented',()=>{
 const s=graph();s.tasks.forEach((t,i)=>{t.owner='Example operator '+i;});const r=executionReview(s,{asOf});
 assert.equal(r.plan.days,9);
 assert.deepEqual(r.plan.path,['A','B','D']);
 assert.equal(r.plan.tasks.C.slack,3);
 assert.equal(r.plan.tasks.E.slack,7);
 assert.equal(r.plan.tasks.D.start,8);
 assert.deepEqual(r.plan.critical.sort(),['A','B','D']);
 assert.equal(r.tasks.find(x=>x.id==='D').readiness,'waiting');
 assert.equal(r.actions[0].title,'Start Task A');
 assert.ok(r.tasks.every(x=>x.due===null));
});
test('zero-duration milestones remain at the correct terminal',()=>{
 const s=graph();s.tasks=[task('A',1),task('B',0,['A'])];
 const r=executionReview(s,{asOf});
 assert.deepEqual(r.plan.path,['A','B']);
 assert.equal(r.plan.days,1);
});
test('no partial plan is promoted to a valid project duration',()=>{
 const s=graph();s.tasks[1].duration='';
 const r=executionReview(s,{asOf});
 assert.equal(r.plan.complete,false);
 assert.equal(r.plan.days,null);
 assert.deepEqual(r.plan.missing,['B']);
 assert.deepEqual(r.plan.unmanaged,['D']);
 assert.throws(()=>captureExecutionBaseline(s,{asOf}),/duration/i);
});
test('cycle, dangling and historical links are explicit',()=>{
 const s=graph();s.tasks=[
  task('A',2,['Z']),task('B',1,['C']),task('C',1,['B']),task('D',5,[],{planRef:'old'}),task('X',1)
 ];
 const r=executionReview(s,{asOf,currentPlanId:'new'});
 assert.equal(r.excludedHistorical,1);
 assert.equal(r.plan.days,null);
 assert.ok(r.findings.some(x=>x.code==='missing-predecessor'&&x.task==='A'));
 assert.ok(r.findings.some(x=>x.code==='cycle-or-downstream'&&x.task==='B'));
 assert.equal(r.actions[0].kind,'dependency');
});
test('baseline remains stable and actual dates and planning-basis duration are separate',()=>{
 const s=graph();s.tasks[0].due='2026-12-12';
 const snapshot=captureExecutionBaseline(s,{asOf:'2026-12-08'});
 const update=editExecutionTask(s,'A',{actualDays:'4.5',actualStart:'2026-12-09',actualFinish:'2026-12-14',remainingDays:'0'},{asOf});
 assert.equal(s.tasks[0].execution,undefined);
 s.tasks[0]={...update,status:'done',duration:2,due:'2026-12-14'};
 const r=executionReview(s,{asOf,baseline:snapshot}),a=r.tasks.find(t=>t.id==='A');
 assert.equal(snapshot.tasks[0].plannedDays,3);
 assert.equal(a.actualMinusPlannedDays,1.5);
 assert.equal(a.finishMinusDueCalendarDays,2);
 assert.equal(a.observedElapsedCalendarDays,5);
 assert.equal(r.forecast.days,6);
 const newRev=save(s,'brief','Revised exercise scope','Reviewer');
 assert.ok(newRev.id);
 const revised=executionReview(s,{asOf,baseline:snapshot});
 assert.equal(revised.baseline,null);
 assert.ok(revised.findings.some(x=>x.code==='baseline-out-of-scope'));
});
test('forecast requires recorded remaining estimate for in-progress work and will not guess a blocker wait',()=>{
 const s=graph();s.tasks[0].status='doing';
 assert.equal(executionReview(s,{asOf}).forecast.days,null);
 s.tasks[0]=editExecutionTask(s,'A',{remainingDays:'1'},{asOf});
 assert.equal(executionReview(s,{asOf}).forecast.days,7);
 s.tasks[0].status='blocked';
 assert.equal(executionReview(s,{asOf}).forecast.days,null);
});
test('deterministic scenarios are not confidence intervals; reject partial or inverted inputs',()=>{
 const s=graph();
 for(const t of s.tasks)t.execution={optimisticDays:t.duration-1,likelyDays:t.duration,pessimisticDays:t.duration+1};
 const r=executionReview(s,{asOf});
 assert.deepEqual([r.scenario.optimisticDays,r.scenario.mostLikelyDays,r.scenario.pessimisticDays],[6,9,12]);
 assert.match(r.scenario.kind,/not confidence levels/);
 assert.throws(()=>editExecutionTask(s,'A',{likelyDays:'12'},{asOf}),/all three/i);
 assert.throws(()=>editExecutionTask(s,'A',{actualStart:'2026-12-15'},{asOf}),/later/i);
 assert.throws(()=>editExecutionTask(s,'A',{actualStart:'2026-02-31'},{asOf}),/valid dates/i);
});
test('must-have failure outranks work priority, and recorded passes do not release',()=>{
 const s=graph();s.tasks[0].execution={priority:'critical'};
 s.studio={requirements:[{id:'REQ-PASS',title:'Inspect critical fit',priority:'must'},{id:'REQ-FAIL',title:'Verify critical clearance',priority:'must'}],verification:[{requirement:'REQ-PASS',method:'inspection',source:'Inspection sheet',reviewer:'Independent reviewer',result:'pass'},{requirement:'REQ-FAIL',method:'test',source:'Fixture clearance test',result:'fail',reviewer:'Reviewer'}],risks:[{id:'R1',title:'An experimental delay',score:20,owner:'Owner',body:'Run a fit check',status:'open'}]};
 s.tasks[0]=editExecutionTask(s,'A',{requirementRefs:['REQ-FAIL'],riskRefs:['R1']},{asOf});
 const r=executionReview(s,{asOf});
 assert.equal(r.actions[0].id,'REQ-FAIL');
 assert.equal(r.acceptance.openMust,1);
 assert.equal(r.acceptance.passed,1);
 assert.equal(r.acceptance.released,false);
 assert.equal(r.tasks[0].verification[0].status,'failed');
 assert.ok(r.risks.some(x=>x.id==='R1'));
});
test('draft exports include assumptions and do not put untrusted text into active spreadsheet formula cells',()=>{
 const s=graph();s.tasks[0].title=' =2+2';
 const [json,csv,md]=executionFiles(executionReview(s,{asOf}));
 assert.match(json[1],/DesignLoopExecutionReview/);
 assert.match(csv[1],/"'=2\+2"/);
 assert.match(md[1],/nothing sent or released/);
});

test('earliest-start owner conflicts are flagged without resource-leveling the estimate',()=>{
 const s=graph(),r=executionReview(s,{asOf});
 assert.equal(r.capacity.length,1);
 assert.equal(r.plan.days,9);
 assert.ok(r.capacity[0].overlapTo>r.capacity[0].overlapFrom);
 assert.match(r.actions.find(x=>x.kind==='capacity').reason,/Confirm availability/);
});

test('pessimistic one-task sensitivity can move the controlling path without interpreting probabilities',()=>{
 const s=graph();
 for(const t of s.tasks)t.execution={optimisticDays:t.duration,likelyDays:t.duration,pessimisticDays:t.duration};
 s.tasks.find(t=>t.id==='C').execution.pessimisticDays=9;
 const r=executionReview(s,{asOf});
 assert.equal(r.plan.tasks.C.slack,3);
 assert.deepEqual(r.scenario.drivers,[{id:'C',title:'Task C',owner:'Example operator',addedDays:4}]);
 assert.equal(r.scenario.pessimisticDays,13);
 assert.match(r.actions.find(x=>x.kind==='schedule-risk').reason,/not a probability/i);
 assert.match(executionFiles(r)[2][1],/Task C \+4 d/);
});
