import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import * as W from '../dist/wiki.mjs';
import * as A from '../dist/autoloop.mjs';
import * as P from '../dist/pipeline.mjs';
const brief={title:'Optical bench plate',goal:'Provide a removable mounting plate for a benchtop reader.',constraints:'Width shall be 100 mm. Use available aluminum stock.',acceptance:'Inspect the 6 mm thickness and confirm the mating fixture fits.',owner:'Test owner',loopType:'plate',loopPart:'QA-P9',loopMaterial:'Aluminum stock',loopW:'100',loopH:'60',loopT:'6',loopTol:'0.2',loopWeb:'3',loopHoles:'12,12,6'};
function fixture(fields={}){
 const s=W.hydrate(E.empty());s.brief={...brief,...fields};const b=E.save(s,'brief',s.brief.goal,'Author');b.briefSnapshot={...s.brief};
 s.sources.push({id:'illustration',briefRef:b.id,stage:'research',title:'Reference drawing for comparable plate',kind:'Visual reference',note:'Example outline not governing',url:'https://example.org/ref-drawing'});
 s.sources.push({id:'datasheet',briefRef:b.id,stage:'research',title:'Nominal mounting plate tolerance data',kind:'Specifications lead',note:'Width shall be 115 mm. Minimum web must be 4 mm.',url:'https://example.org/datasheet'});
 E.approve(s,'brief','Reviewer','Review completed');A.begin(s);return s;
}
function drive(s){for(let i=0;i<28&&s.designLoop.status==='running';i++)A.advance(s);assert.notEqual(s.designLoop.status,'running');return s.designLoop;}
test('cited research packages preserve brief priority and keep images separate',()=>{
 const s=fixture(),r=drive(s),{research:h,engineering:e}=r.pipeline;
 assert.equal(h.brief,E.current(s,'brief').id);
 const a=h.requirements.find(x=>x.text.includes('115 mm'));assert(a);assert.match(a.status,/brief takes priority/);
 assert.equal(h.sources.find(x=>x.id===a.source).url,'https://example.org/datasheet');
 assert.equal(h.images[0].url,'https://example.org/ref-drawing');
 assert(e.controls.every(x=>x.authority==='brief'));assert(e.candidates.some(x=>x.id===a.id));assert.equal(r.output.part.w,100);
});
test('hypotheses are grounded in the brief, pruned before Engineering and never trigger an experiment',()=>{
 const s=fixture(),r=drive(s),steps=r.journal.map(x=>x.phase),o=r.pipeline.objectives;
 assert(steps.indexOf('Requirements synthesis')<steps.indexOf('Objective selection'));assert(steps.indexOf('Objective selection')<steps.indexOf('Engineering handoff'));
 assert(steps.indexOf('Engineering handoff')<steps.indexOf('Preliminary engineering'));assert(steps.indexOf('Preliminary engineering')<steps.indexOf('Detailed engineering'));assert(!steps.includes('Science'));
 assert.match(o.selected[0].outcome,/benchtop reader/);assert.equal(o.candidates.find(x=>x.id==='R1').score,null);
 assert.equal(r.pipeline.engineering.objectiveRecord,o.id);assert.equal(r.pipeline.planning.basedOn,r.pipeline.engineering.id);
 assert(W.graph(s).edges.some(x=>x.from===r.pipeline.planning.id&&x.to===r.pipeline.engineering.id));
});
test('automatically produces dependency-ordered planning output and the complete draft ZIP',()=>{
 const s=fixture(),r=drive(s),p=r.pipeline.planning,d=new TextDecoder().decode(A.loopArchive(r));
 assert.equal(r.status,'ready');
 assert.deepEqual(p.tasks[4].after,['P04']);
 assert.equal(p.tasks[4].status,'Not started');assert.match(p.actions,/No people were assigned externally/);
 for(const name of ['01-research-requirements.md','02-objectives.md','03-engineering-handoff.json','04-delivery-plan.md','plate.stl'])assert(d.includes(name));
 assert.match(d,/https:\/\/example.org\/ref-drawing/);
 assert.deepEqual(W.cleanImport(s).designLoop.pipeline,p===null?null:r.pipeline);
});
test('a conflicting structured dimension stops release and still generates a blocker plan',()=>{
 const r=drive(fixture({loopW:'90'}));assert.equal(r.status,'human');
 assert(r.problem.some(x=>x.id==='brief-conflict'));assert(!r.output);assert(r.pipeline.planning.issues.some(x=>x.id==='brief-conflict'));
 assert(P.pipelineFiles(r.pipeline).some(([name])=>name==='04-delivery-plan.md'));
});
test('objective phase does not consume engineering retry count, and frozen holes stay fixed',()=>{
 const r=drive(fixture({constraints:'Width shall be 100 mm. Do not move the holes.',loopShift:'4',loopHoles:'4,12,6'}));
 assert.equal(r.status,'human');assert.equal(r.pre,4);assert.equal(r.post,4);assert.equal(r.science.status,'not run');assert.equal(r.candidate.holes[0][0],4);
 assert(r.journal.find(x=>x.phase==='Objective selection').detail.includes('No experiment'));
});
