import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import * as W from '../dist/wiki.mjs';
import * as A from '../dist/autoloop.mjs';
const fixture={title:'Bench clamp support plate',goal:'Lay out mounting holes for a noncritical bench fixture.',acceptance:'Check geometry before fitting to the bench mockup.',constraints:'Use the specified stock.',owner:'Engineer',loopType:'plate',loopPart:'BENCH-004',loopMaterial:'Example aluminum stock',loopW:'100',loopH:'60',loopT:'6',loopTol:'.2',loopWeb:'3',loopHoles:'12,12,6\n80,45,8',loopShift:'0'};
function project(c=fixture,approved=true){
 const s=W.hydrate(E.empty());s.brief={...c};const b=E.save(s,'brief',s.brief.goal,'Author');b.briefSnapshot={...s.brief};
 if(approved)E.approve(s,'brief','Owner','Compared scope against inputs');
 return s;
}
function complete(s){
 if(!s.designLoop)A.begin(s);let i=0;
 while(s.designLoop.status==='running'&&i++<32)A.advance(s);
 assert(i<32,'terminated');
 return s.designLoop;
}
test('starts only from the approved brief and keeps manual review separate',()=>{
 const s=project(fixture,false);assert.equal(A.begin(s),null);
 const b=E.current(s,'brief');E.approve(s,'brief','Owner','Scoped fixture inputs');
 const a=A.begin(s);assert.equal(a.brief,b.id);assert.equal(a.status,'running');
 assert.equal(A.begin(s),a);
 assert.equal(complete(s).status,'ready');
 assert.equal(E.current(s,'review'),undefined);
});
test('unsupported request makes four discovery passes, one honest science pass, four more, then stops',()=>{
 const s=project({...fixture,loopType:''}),r=complete(s);
 assert.equal(r.status,'human');assert.equal(r.pre,4);assert.equal(r.post,4);
 assert.equal(r.science.status,'not run');
 assert.equal(r.journal.filter(x=>x.phase.includes('Fix and reassess')).length,8);
 const phases=r.journal.map(x=>x.phase),i=phases.indexOf('Science');assert.deepEqual(phases.slice(i-1,i+2),['Fix and reassess','Science','Fix and reassess after science']);
 assert.throws(()=>A.loopArchive(r),/not available/);
 const old=r.id;A.begin(s,{resume:true});assert.notEqual(s.designLoop.id,old);
 assert.equal(s.loopHistory[0].id,old);
});
test('a real geometric blocker is resolved in the early fix path',()=>{
 const r=complete(project({...fixture,loopHoles:'5.9,12,6\n80,45,8',loopShift:'4'}));
 assert.equal(r.status,'ready');assert.equal(r.pre,1);assert.equal(r.post,0);assert(!r.science);
 assert(r.output.part.holes[0].x>5.9);
});
test('numerical science feeds the second fix phase without moving frozen dimensions',()=>{
 const r=complete(project({...fixture,loopHoles:'3.75,20,6',loopShift:'3'}));
 assert.equal(r.pre,4);assert.equal(r.science?.status,'simulated');assert(r.science.evaluated>10);
 assert.equal(r.status,'ready');assert(r.post>=1&&r.post<=4);
 assert.deepEqual([r.output.part.w,r.output.part.h,r.output.part.t],[100,60,6]);
 assert(r.output.part.holes[0].x-3.75<=3.00001);
 assert((r.science.best??0)>r.science.baseline);
});
test('source reference is compared in millimetres and in a same-scale graphic',()=>{
 const c={...fixture,loopAnalog:'99,59,6',loopAnalogUrl:'https://example.com/reference',loopAnalogHoles:'12,12,6\n79,45,8',loopMatch:'2'};
 const s=project(c),r=complete(s);
 assert.equal(r.status,'ready');assert.deepEqual(r.analogue.delta,[1,1,0]);assert.match(A.comparisonSVG(r),/Same-scale/);
 assert.deepEqual(r.analogue.holeOffsets,[[0,0],[1,0]]);
 assert.match(A.runMarkdown(r),/not independently verified/);
 assert.equal(complete(project({...c,loopMatch:'.1'})).status,'human');
});
test('archive is build and inspect material, not fabricated tests or release',()=>{
 const s=project(),r=complete(s),z=A.loopArchive(r),body=new TextDecoder().decode(z);
 for(const file of ['design.md','design.docx','plate.svg','plate.dxf','plate.stl','run-evidence.json','inspection-log.csv'])assert(body.includes(file));
 assert.match(body,/NOT RUN/);
 const old=W.cleanImport(s);
 assert.deepEqual(old.designLoop,r);
 assert.equal(W.projectPack(s,'review').automatedDesign.artifact.partNo,'BENCH-004');
 assert(W.graph(s).edges.some(x=>x.from===r.id&&x.to===r.brief));
 E.save(s,'brief','New draft','Author');assert(!A.validRun(s,r));
});
test('public lookup sends only approved query; returned citations are unreviewed leads',async()=>{
 let calls=0;
 const request=async(url,options)=>{calls++;assert.equal(url.searchParams.get('query.bibliographic'),'fixture plate');assert.equal(options.credentials,'omit');return {ok:true,json:async()=>({message:{items:[{DOI:'10.1234/fixture',title:['Title']} ]}})};};
 const s=project(),r=A.begin(s);A.advance(s);
 await A.liveResearch(r,{loopPublicQuery:'fixture plate'}, {request});assert.equal(calls,0);
 await A.liveResearch(r,{loopShare:'on',loopPublicQuery:'fixture plate',secret:'Not sent'}, {request});
 assert.equal(calls,1);assert(r.records.some(x=>x.status==='Unreviewed lead'));
});
test('approved reference only supplies geometry that the designer left blank',()=>{
 const c={...fixture,loopW:'101',loopH:'',loopT:'',loopHoles:'',loopSeed:'on',loopAnalog:'100,60,6',loopAnalogUrl:'https://example.com/reference',loopAnalogHoles:'16,15,6',loopMatch:'2'};
 const r=complete(project(c));
 assert.equal(r.status,'ready');assert.deepEqual([r.output.part.w,r.output.part.h,r.output.part.t],[101,60,6]);
 assert.deepEqual(r.output.part.holes,[{x:16,y:15,d:6}]);assert(r.records.some(x=>x.id==='owner-analogue'));
 assert.equal(complete(project({...c,loopSeed:''})).status,'human');
});
