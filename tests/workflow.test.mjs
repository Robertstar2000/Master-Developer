import assert from 'node:assert/strict';
import test from 'node:test';
import * as E from '../dist/engine.mjs';
import * as U from '../dist/upstreams.mjs';
const build=()=>E.empty();
function handoff(x,s){E.save(x,s,'documented deliverable','author');E.approve(x,s,'reviewer','source + verification');}
test('upstream datasets are used without provider dependencies',()=>{
 assert.equal(U.hypatiaSteps.length,10);
 assert.equal(U.deliveryPhases.length,9);
 assert(U.engineeringDisciplines.includes('Mechanical Engineering'));
 assert.equal(U.engineeringMath.calculatePressure(20,2),10);
});
test('requires sequential approvals and different reviewer',()=>{
 const x=build();assert.throws(()=>E.save(x,'engineer','draft'));
 const a=E.save(x,'brief','draft','author');
 assert.throws(()=>E.approve(x,'brief','author','test'));
 E.approve(x,'brief','reviewer','source');
 assert.equal(E.save(x,'research','draft','author').from,a.id);
});
test('failed science trial retains baseline; passing one invalidates dependent revisions after review',()=>{
 const x=build();for(const s of E.STAGES.slice(0,4))handoff(x,s.id);
 const b=E.registerBlocker(x,{title:'Runtime risk',evidence:'Bench observation',stage:'engineer'});
 const p={blocker:b.id,hypothesis:'improvement',method:'same test',source:'bench log',author:'author',units:'hours',baseline:'20',candidate:'23',threshold:'2',noise:'1',direction:'higher',sameMethod:true,scopeOK:true,holdoutOK:false,regressionsOK:true};
 let t=E.recordTrial(x,p);assert.equal(t.pass,false);
 assert.throws(()=>E.acceptTrial(x,t.id,'reviewer','develop'));
 t=E.recordTrial(x,{...p,holdoutOK:true});assert.equal(t.gain,3);
 assert.throws(()=>E.acceptTrial(x,t.id,'author','develop'));
 E.acceptTrial(x,t.id,'reviewer','develop');
 assert.equal(E.current(x,'research').status,'approved');
 assert.equal(E.current(x,'develop').status,'stale');
 assert.equal(E.current(x,'engineer').status,'stale');
 assert.equal(b.status,'closed');assert(!E.canStart(x,'engineer'));
 const old=E.current(x,'develop');
 E.save(x,'develop','updated concept','author');
 assert.equal(old.status,'stale');
});
test('noise tie fails and release cannot ignore an open blocker',()=>{
 assert.equal(E.grade({baseline:3,candidate:4,threshold:1,noise:1,direction:'higher',sameMethod:true,scopeOK:true,holdoutOK:true,regressionsOK:true}).pass,false);
 const x=build();for(const s of E.STAGES.slice(0,4))handoff(x,s.id);
 E.registerBlocker(x,{title:'open issue',evidence:'test',stage:'engineer'});
 E.save(x,'review','review','author');
 assert.throws(()=>E.approve(x,'review','reviewer','real evidence'));
});
test('source-backed schedule, risks and draft-only reports',()=>{
 const x=build();const t=E.addTask(x,{title:'Prototype',source:'notes',due:'2026-12-01',last:'2026-11-22',owner:'Kim',status:'blocked',duration:'3'});
 E.addTask(x,{title:'Test',source:'design review',status:'planned',duration:'2',depends:t.id});
 assert.equal(E.scoreRisk(t,x.tasks,'2026-12-07').score,80);
 assert.equal(E.criticalPath(x.tasks).days,5);
 assert.match(E.draftReport(x,'Morning','2026-12-07'),/source: notes/);
 assert.match(E.draftReport(x,'Friday','2026-12-07'),/Nothing sent/);
 assert.equal(E.goodUrl('javascript:alert(1)'),'');
});
