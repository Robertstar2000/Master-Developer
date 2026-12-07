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
