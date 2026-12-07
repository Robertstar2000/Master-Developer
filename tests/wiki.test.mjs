import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import * as W from '../dist/wiki.mjs';

test('a saved design brief immediately lets Research draft and pins its revision',()=>{
 const s=W.hydrate(E.empty());
 const b=E.save(s,'brief','Build the soil sensor','Operator');s.brief={title:'Soil sensor',goal:'Measure soil moisture',acceptance:'Weekly bench trial'};
 assert.equal(E.canDraft(s,'research'),true);
 assert.equal(E.canStart(s,'research'),false);
 const r=E.save(s,'research','Source-backed measurements','Scientist');
 assert.equal(r.briefRef,b.id);assert.equal(r.from,b.id);
 assert.equal(W.stageContext(s,'engineer').brief.body,'Build the soil sensor');
 assert.throws(()=>E.approve(s,'research','Reviewer','Checked'));
 E.approve(s,'brief','Brief reviewer','Reviewed');
 assert.doesNotThrow(()=>E.approve(s,'research','Reviewer','Checked'));
});

test('graph records versions, linked pages, evidence and downstream blockers',()=>{
 const s=W.hydrate(E.empty()), b=E.save(s,'brief','First design','Operator');
 const x=W.addNote(s,{title:'Materials decision',stage:'all',body:'Use candidate A pending evidence.'});
 const y=W.addNote(s,{title:x.title,stage:'all',body:'Compare A and B.',base:x.id});
 const r=E.save(s,'research','Draft plan','Scientist');
 const bp=E.save(s,'brief','Second design','Operator');
 const q=E.registerBlocker(s,{title:'Test fixture',evidence:'Missing measurement',stage:'engineer'});
 const g=W.graph(s);
 assert(g.edges.some(e=>e.from===bp.id&&e.to===b.id&&e.rel==='supersedes'));
 assert(g.edges.some(e=>e.from===y.id&&e.to===x.id&&e.rel==='supersedes'));
 assert(g.edges.some(e=>e.from===r.id&&e.to===y.id&&e.rel==='references'));
 assert(g.edges.some(e=>e.from===q.id&&e.to==='stage:engineer'&&e.rel==='blocks'));
 assert.equal(r.status,'stale');
 assert.deepEqual(W.stageContext(s,'research').pinned.id,b.id);
});

test('an older local workspace migrates its brief and valid backup round-trips',()=>{
 const s=E.empty();s.schema=1;delete s.wiki;s.brief={title:'Saved earlier',goal:'A small design',acceptance:'Acceptance check'};
 const b=E.save(s,'brief','Preserve exact text','Author');
 delete b.briefRef;
 const recovered=W.cleanImport({format:'DesignLoopWorkspace/2',state:JSON.parse(JSON.stringify(s))});
 assert.equal(recovered.records[0].body,'Preserve exact text');assert.equal(recovered.records[0].briefRef,b.id);
 assert.equal(recovered.records[0].briefSnapshot.title,'Saved earlier');
 assert.throws(()=>W.cleanImport({schema:2,id:'bad',active:[]}));
 assert.match(W.wikiMarkdown(recovered),/Preserve exact text/);
});

test('downstream outputs and trials return to the affected upstream stage without hiding their status',()=>{
 const s=W.hydrate(E.empty());
 for(const step of E.STAGES.slice(0,4)){E.save(s,step.id,'Output '+step.name,'Author');E.approve(s,step.id,'Reviewer','Evidence');}
 const output=E.current(s,'engineer');
 const b=E.registerBlocker(s,{title:'Limit exceeded',evidence:'Recorded fixture check',stage:'engineer'});
 const t=E.recordTrial(s,{blocker:b.id,hypothesis:'Compare candidates',method:'Same bench method',source:'Log',author:'Scientist',units:'hours',baseline:10,candidate:15,threshold:2,noise:1,sameMethod:true,scopeOK:true,holdoutOK:true,regressionsOK:true});
 E.acceptTrial(s,t.id,'Reviewer','research');
 const ctx=W.stageContext(s,'research');
 assert(ctx.relevant.some(x=>x.id===output.id&&x.status==='stale'&&x.direction==='feedback from a later stage'));
 assert(ctx.relevant.some(x=>x.id===t.id));
 const change=W.addCorrection(s,{title:'New source boundary',reason:'Source document',from:'review',to:'research'});
 const fresh=E.save(s,'research','Revised research after feedback','Author');
 assert(fresh.context.refs.some(x=>x.id===output.id&&x.status==='stale'));
 assert(fresh.context.refs.some(x=>x.id===change.id));
 assert.equal(W.projectPack(s,'research').trials[0].id,t.id);
 assert(W.graph(s).edges.some(x=>x.from===change.id&&x.to===output.id&&x.rel==='stales'));
});
