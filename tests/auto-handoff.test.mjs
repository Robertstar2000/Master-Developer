import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import * as A from '../dist/autoloop.mjs';
import * as W from '../dist/wiki.mjs';
import {automaticStage,syncHandoffs} from '../dist/auto-handoff.mjs';
function setup(){
 const s=W.hydrate(E.empty());s.brief={title:'Desktop mount',goal:'Design a benign desk fixture',acceptance:'Check that the stock fits the work surface.',constraints:'Preserve the approved blank.',loopType:'plate',loopPart:'DESK1',loopMaterial:'Aluminum example stock',loopW:'80',loopH:'60',loopT:'6',loopTol:'.2',loopWeb:'3',loopHoles:'12,12,6',loopShift:'0'};
 const b=E.save(s,'brief',s.brief.goal,'Designer');b.briefSnapshot=s.brief;E.approve(s,'brief','Reviewer','Confirmed scope.');
 return s;
}
const advance=s=>{A.advance(s);syncHandoffs(s);};
test('development starts immediately after cited research without approving any downstream stage',()=>{
 const s=setup();const run=A.begin(s);
 advance(s);advance(s);
 const research=E.current(s,'research');
 assert.equal(research.status,'draft');assert.match(research.body,/Evidence and sources/);
 assert.equal(automaticStage(s,'develop'),'running');
 advance(s);
 assert.equal(automaticStage(s,'develop'),'generated');
 const dev=E.current(s,'develop');assert.equal(dev.from,research.id);assert.equal(dev.status,'draft');assert.match(dev.body,/Controlling requirements and source IDs/);
 for(let i=0;run.status==='running'&&i<25;i++)advance(s);
 const en=E.current(s,'engineer'), rev=E.current(s,'review');
 assert.equal(en.from,dev.id);assert.equal(rev.from,en.id);assert.equal(rev.status,'draft');
 assert.equal(E.canStart(s,'review'),false);
 assert.ok(W.graph(s).edges.some(x=>x.from===dev.id&&x.rel==='drafted_from'&&x.to===run.pipeline.objectives.id));
 assert.equal(syncHandoffs(s),false);
});
test('backfill a completed run and preserve the current manual Research and Development drafts',()=>{
 const s=setup();const existing=E.save(s,'research','Owner evidence: use a replaceable bench mount.','Owner');
 const dev=E.save(s,'develop','Owner draft; keep this work.','Owner');
 const run=A.begin(s);for(let i=0;run.status==='running'&&i<25;i++)A.advance(s);
 assert.ok(run.records.some(x=>x.id===existing.id&&x.use.includes('replaceable')));
 assert.equal(syncHandoffs(s),true);
 assert.equal(E.current(s,'research').id,existing.id);
 assert.equal(E.current(s,'develop').id,dev.id);
 assert.equal(E.current(s,'engineer').from,dev.id);
 assert.equal(E.current(s,'review').status,'draft');
 E.save(s,'brief','Revised target','Owner');assert.equal(syncHandoffs(s),false);
});
