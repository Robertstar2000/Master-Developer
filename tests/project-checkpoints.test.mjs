import test from 'node:test';
import assert from 'node:assert/strict';
import {empty,save} from '../dist/engine.mjs';
import {captureProjectCheckpoint,cleanProjectCheckpoint,previewSelectiveRebuild,recordRebuildDecision,checkpointFiles} from '../dist/project-checkpoints.mjs';

const fixture=()=>{
 const s=empty(), brief=save(s,'brief','Benign fixture design brief.','Owner'), b=brief.id;
 const source={id:'paper-1',title:'Example fixture instructions',kind:'Observed',note:'First description',stage:'research'};
 s.sources.push(source);
 const research=save(s,'research','Research draft','Researcher');
 const design=save(s,'develop','Design draft','Designer');
 s.designLoop={id:'run-1',brief:b,status:'ready',phase:'complete',briefRev:1, pipeline:{
  research:{id:'run-1:research',sources:[{id:'paper-1',title:'Example fixture instructions'}]},
  objectives:{id:'run-1:research:objectives'},
  engineering:{id:'run-1:research:engineering',research:'run-1:research',objectiveRecord:'run-1:research:objectives'},
  concept:{id:'run-1:concept',from:'run-1:research:engineering'},
  planning:{id:'run-1:planning',basedOn:'run-1:research:engineering'}
 }};
 research.automation={artifact:'run-1:research'};
 const a={id:'mech-1',lane:'mechanical',brief:b,rev:1,status:'complete',parents:['run-1:research:engineering'],inputs:{width:88},manifest:{files:[{name:'plate.scad',sha256:'a'.repeat(64),bytes:25}]}};
 const unrelated={id:'thermal-1',lane:'thermal',brief:b,rev:1,status:'complete',parents:[],inputs:{power:1}};
 s.disciplineRuns=[a,unrelated];
 s.tasks.push({id:'task-1',title:'Review fixture',status:'planned',planRef:'run-1:planning',briefRef:b});
 return {s,b,research,design,source,a};
};

test('checkpoint indexes exact brief, run, stages and artifact with its own reasons',async ()=>{
 const {s,b,research}=fixture();
 const c=await captureProjectCheckpoint(s,{label:'Before source edit',reason:'Compare scope changes'});
 assert.equal(c.brief,b);assert.equal(c.active.research,research.id);assert.equal(c.run,'run-1');
 assert.ok(c.timeline.some(e=>/draft r1 saved/.test(e.message)));
 assert.ok(c.nodes.find(n=>n.id==='mech-1:file:0')?.versionSha256);
 assert.equal(cleanProjectCheckpoint(JSON.parse(JSON.stringify(c))).reason,c.reason);
});
test('changing a cited source previews transitive scope, retains an unrelated workflow, leaves inputs untouched',async ()=>{
 const {s,source}=fixture(), c=await captureProjectCheckpoint(s);
 source.note='Changed observation; revisit the tolerance assumptions.';
 const snapshot=JSON.stringify(s), p=await previewSelectiveRebuild(s,c);
 assert.equal(p.earliest,'research');
 for(const item of ['run-1:research','run-1:research:engineering','run-1:planning','mech-1','mech-1:file:0','task-1'])assert.ok(p.affected.find(x=>x.id===item),item);
 assert.ok(p.retained.find(x=>x.id==='thermal-1'));
 assert.equal(p.affected.find(x=>x.id==='task-1').causedBy,'paper-1');
 assert.equal(JSON.stringify(s),snapshot);
 const d=await recordRebuildDecision(s,p,{selectedIds:['mech-1'],reason:'Structural screen revision first',operator:'Reviewer'});
 assert.equal(d.status,'proposed; no artifacts changed');
 assert.equal(JSON.stringify(s),snapshot);
 assert.equal(checkpointFiles(c,p).length,3);
});
test('new brief revision marks existing current downstream work, while unrelated note is not a dependency',async ()=>{
 const {s,research,b}=fixture();
 s.wiki.notes.push({id:'detached',title:'My unrelated notes',body:'Draft',stage:'all'});
 const c=await captureProjectCheckpoint(s);
 s.wiki.notes[0].body='Edited notes';
 let p=await previewSelectiveRebuild(s,c);
 assert.equal(p.affected.length,0);
 save(s,'brief','New scope.','Owner');
 p=await previewSelectiveRebuild(s,c);
 assert.ok(p.changed.some(x=>x.id===b&&x.kind==='superseded'));
 assert.ok(p.affected.some(x=>x.id===research.id&&x.causedBy===b));
 assert.equal(p.runNow,null);
});
test('missing source has a causal path; no reused stale geometry is silently treated as refreshed',async ()=>{
 const {s}=fixture(),c=await captureProjectCheckpoint(s);
 s.sources=[];
 const p=await previewSelectiveRebuild(s,c);
 assert.ok(p.changed.some(x=>x.id==='paper-1'&&x.kind==='missing'));
 assert.ok(p.affected.some(x=>x.id==='mech-1'));
 assert.ok(p.missingInputs.some(x=>x.up==='paper-1'));
});
test('external data fails closed, scope and version checked before decision',async ()=>{
 const {s,source,a}=fixture(),c=await captureProjectCheckpoint(s);
 assert.throws(()=>cleanProjectCheckpoint({...c,nodes:[c.nodes[0],c.nodes[0]]}),/invalid/i);
 assert.throws(()=>cleanProjectCheckpoint({...c,nodes:[{...c.nodes[0],versionSha256:123}]}),/invalid/i);
 await assert.rejects(previewSelectiveRebuild(empty(),c),/same project/i);
 source.note='New evidence';const p=await previewSelectiveRebuild(s,c);
 await assert.rejects(recordRebuildDecision(s,p,{selectedIds:['thermal-1'],reason:'Unrelated'}),/select only/i);
 a.inputs.width=90;
 await assert.rejects(recordRebuildDecision(s,p,{selectedIds:['mech-1'],reason:'Try stale plan'}),/changed after/i);
});
test('status changes alone do not force regeneration; weak context links are suggestions',async ()=>{
 const {s,research,source}=fixture();
 research.wikiRefs.push('paper-weak');
 s.sources.push({id:'paper-weak',title:'In background context',kind:'Assumed',note:'First',stage:'research'});
 const c=await captureProjectCheckpoint(s);
 s.tasks[0].status='doing';
 s.sources[1].note='Not used by the physical draft';
 const p=await previewSelectiveRebuild(s,c,{focusIds:['paper-weak']});
 assert.equal(p.affected.length,0);
 assert.ok(p.statusChanges.some(x=>x.id==='task-1'));
 assert.ok(p.reviewOnly.some(x=>x.id===research.id));
 assert.ok(!p.roots.includes(source.id));
});

test('an explicit backward correction identifies the affected stage and successors, not unrelated artifacts',async ()=>{
 const {s,research,design}=fixture(), c=await captureProjectCheckpoint(s);
 s.wiki.corrections.push({id:'correction-1',title:'Revisit fixture interface',reason:'Measured envelope differs',from:'review',to:'research',at:new Date().toISOString(),affected:[research.id]});
 const p=await previewSelectiveRebuild(s,c);
 assert.equal(p.earliest,'research');
 assert.ok(p.affected.some(x=>x.id===research.id&&x.causedBy==='correction-1'));
 assert.ok(p.affected.some(x=>x.id===design.id&&x.causedBy==='correction-1'));
 assert.ok(!p.affected.some(x=>x.id==='thermal-1'));
});
