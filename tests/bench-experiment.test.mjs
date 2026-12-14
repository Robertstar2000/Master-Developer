import test from 'node:test';
import assert from 'node:assert/strict';
import {createBenchPlan,benchPlanPackage,gradeBenchMeasurements} from '../dist/bench-experiment.mjs';

const file=(pack,name)=>new Map(pack.files).get(name);
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,`${x} ≠ ${y}`);
const fill=(p,diffs=Array(p.spec.blocks).fill(3),f=(row)=>row, arrange=(r)=>r)=>{
 const header=file(benchPlanPackage(p),'bench-measurements-template.csv').split('\n')[0];
 const sign=p.spec.direction==='increase'?1:-1, baseline=p.spec.kind==='desktop-fit'?5:25;
 const rows=p.runSheet.map(r=>f([p.id,r.runId,r.order,r.condition==='A'?baseline:baseline+sign*diffs[r.block-1],23,'OBS-'+r.order,''],r));
 return [header,...arrange(rows).map(row=>row.join(','))].join('\r\n')+'\r\n';
};
test('protocol identity is canonical, sensitive to changes, immutable, fully balanced and reproducible',async()=>{
 const a=await createBenchPlan({seed:4242,blocks:'8',procedure:'Read after a fixed 15 minutes.'});
 const b=await createBenchPlan({blocks:8,procedure:'Read after a fixed 15 minutes.',seed:4242});
 assert.deepEqual(a,b);
 const c=await createBenchPlan({...a.spec,procedure:'Read after a fixed 16 minutes.'});
 assert.notEqual(c.id,a.id);assert.deepEqual(a.runSheet,c.runSheet);
 assert.ok(Object.isFrozen(a.runSheet[0]));
 assert.equal(a.runSheet.filter(r=>r.order%2===1&&r.condition==='A').length,4);
 assert.equal(a.runSheet.filter(r=>r.order%2===1&&r.condition==='B').length,4);
 for(let i=0;i<a.runSheet.length;i+=2)assert.deepEqual(a.runSheet.slice(i,i+2).map(v=>v.condition).sort(),['A','B']);
 assert.match(file(benchPlanPackage(a),'bench-apparatus-and-protocol.md'),/15 minutes/);
 assert.match(file(benchPlanPackage(a),'bench-run-sheet.csv'),/planned_order,paired_block,condition_code/);
 assert.equal(JSON.parse(file(benchPlanPackage(a),'bench-protocol.json')).catalog.designState,'planned-only');
});
test('supports a fixed target with measurement bound; feedback stays review-only',async()=>{
 const p=await createBenchPlan({requirementId:'REQ-3',blockerId:'B-7'});
 const r=await gradeBenchMeasurements(p,fill(p)), a=r.result.analysis;
 assert.equal(r.result.decision,'support');
 assert.equal(r.result.state,'graded');
 assert.equal(a.n,6);close(a.mean,3);close(a.bounded.low,2.5);close(a.bounded.high,3.5);
 assert.equal(r.result.feedback.requirementId,'REQ-3');
 assert.equal(r.result.feedback.blockerId,'B-7');
 assert.equal(r.result.feedback.automaticClosure,false);
 assert.equal(a.orderDiagnostic.role,'exploratory only; not used in decision');
 assert.match(r.result.observationFileSha256,/^[0-9a-f]{64}$/);
 assert.match(file(r,'bench-paired-contrast.csv'),/AB|BA/);
 assert.match(file(r,'bench-grade.md'),/does not close a blocker/);
});
test('paired Student interval and hard measurement margin give three distinct decisions',async()=>{
 const p=await createBenchPlan({blocks:4,minimumEffect:2,measurementBound:0.25});
 const fail=await gradeBenchMeasurements(p,fill(p,[0,0,0,0]));
 assert.equal(fail.result.decision,'fail');
 const inconclusive=await gradeBenchMeasurements(p,fill(p,[1,2,3,4]));
 assert.equal(inconclusive.result.decision,'no-decision');assert.equal(inconclusive.result.state,'graded');
 const a=inconclusive.result.analysis;
 close(a.mean,2.5);close(a.sd,Math.sqrt(5/3));close(a.samplingHalfwidth,3.182446305*Math.sqrt(5/3)/2);
 close(a.bounded.low,a.interval.low-0.5);close(a.bounded.high,a.interval.high+0.5);
 const water=await createBenchPlan({kind:'water-temperature',blocks:4});
 assert.equal(water.spec.direction,'increase');
 const gr=await gradeBenchMeasurements(water,fill(water,[3,3,3,3]));
 assert.equal(gr.result.decision,'support');
 assert.equal(gr.result.analysis.pairs[0].comparison,28);
});
test('quoted notes, BOM, and row ordering work by ID and actual execution order',async()=>{
 const p=await createBenchPlan({kind:'desktop-fit'});
 const r=await gradeBenchMeasurements(p,'\uFEFF'+fill(p,Array(6).fill(.4),(row,rr)=>{
  if(rr.order===1)row[6]='"calibrated, used a ""reference""\nrepeat."';
  return row;
 },rows=>rows.reverse()));
 assert.equal(r.result.state,'graded');
 assert.equal(r.result.decision,'support');
 assert.equal(r.result.units,'mm');
 assert.equal(r.result.observedRecords[0].notes,'calibrated, used a "reference"\nrepeat.');
});
test('blank, missing, duplicate, contaminated, out of order or out of scope data cannot produce partial grade',async()=>{
 const p=await createBenchPlan();
 const bad=[
  [file(benchPlanPackage(p),'bench-measurements-template.csv'),/missing/i],
  [fill(p,undefined,row=>row,rows=>rows.slice(1)),/missing/i],
  [fill(p,undefined,row=>row,rows=>[...rows,rows[0]]),/duplicate result/i],
  [fill(p,undefined,(row,r)=>(r.order===1?row.map((c,i)=>i===5?'OBS-2':c):row)),/observation ID was reused/i],
  [fill(p,undefined,(row,r)=>(r.order===1?row.map((c,i)=>i===1?'UNKNOWN':c):row)),/unexpected run id/i],
  [fill(p,undefined,(row,r)=>(r.order===1?row.map((c,i)=>i===2?2:c):row)),/execution|actual order/i],
  [fill(p,undefined,(row,r)=>(r.order===1?row.map((c,i)=>i===4?25:c):row)),/ambient difference/i],
  [fill(p,undefined,(row,r)=>(r.order===1?row.map((c,i)=>i===3?'NaN':c):row)),/value must/i],
  [fill(p,undefined,(row,r)=>(r.order===1?row.map((c,i)=>i===3?90:c):row)),/value must/i],
  [fill(p,undefined,(row,r)=>(r.order===1?row.map((c,i)=>i===6?'"bad':c):row)),/quote/i],
  ['a'.repeat(64001),/at most/i],
  ['wrong,header',/header/i]
 ];
 for(const [source,symptom] of bad){
  const g=await gradeBenchMeasurements(p,source);
  assert.equal(g.result.state,'invalid');
  assert.equal(g.result.decision,'no-decision');
  assert.equal(g.result.analysis,null);
  assert.equal(file(g,'bench-paired-contrast.csv'),undefined);
  assert.match(g.result.issues.join('\n'),symptom);
 }
});
test('tampered plan or changed condition cannot consume prior measurements',async()=>{
 const p=await createBenchPlan(), copy=structuredClone(p);
 copy.spec.minimumEffect=0;
 await assert.rejects(gradeBenchMeasurements(copy,fill(p)),/changed/i);
 const basis=structuredClone(p);
 basis.basis.outcome='substituted endpoint';
 await assert.rejects(gradeBenchMeasurements(basis,fill(p)),/changed/i);
 const schedule=structuredClone(p);
 schedule.runSheet.reverse();
 await assert.rejects(gradeBenchMeasurements(schedule,fill(p)),/changed/i);
 const next=await createBenchPlan({...p.spec,comparisonLabel:'Another candidate'});
 const r=await gradeBenchMeasurements(next,fill(p));
 assert.equal(r.result.decision,'no-decision');
 assert.match(r.result.issues.join('\n'),/different or missing protocol id/i);
});
test('invalid protocol settings are rejected',async()=>{
 for(const opts of [
  null,[],{kind:'gas'},{blocks:5},{blocks:1000},{seed:'0xAB'},
  {baselineLabel:'Same',comparisonLabel:'same'},{measurementBound:0},{minimumEffect:NaN},
  {direction:'?'},{requirementId:'[invalid]'},{procedure:'contains\n a line'},
 ])await assert.rejects(createBenchPlan(opts));
});
