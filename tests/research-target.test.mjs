import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import * as W from '../dist/wiki.mjs';
import * as R from '../dist/research-target.mjs';
import * as A from '../dist/autoloop.mjs';
const brief={title:'Optical bench fixture',goal:'Make a removable clamp plate for a microscope on the optical bench.',constraints:'INTERNAL CONSTRAINT: not public',acceptance:'Measure the 6 mm bore.'};
function project(){
 const s=W.hydrate(E.empty());s.brief={...brief};const r=E.save(s,'brief',brief.goal,'Operator');r.briefSnapshot={...brief};s.focus='research';return [s,r];
}
test('Research immediately loads the saved brief revision, not a manually typed prompt',()=>{
 const [s,r]=project();s.brief.title='Transient change';
 const t=R.researchTarget(s);assert.deepEqual([t.id,t.revision,t.title,t.goal,t.constraints,t.acceptance],[r.id,1,brief.title,brief.goal,brief.constraints,brief.acceptance]);assert.equal(t.status,'draft');
 assert.match(t.specQuery,/optical bench fixture/i);assert.match(t.visualQuery,/optical bench fixture/i);
 assert(!t.specQuery.includes('INTERNAL'));assert(!t.visualQuery.includes('INTERNAL'));
});
test('matching specs and images are separated and explicitly saved leads are linked to the brief',()=>{
 const [s,r]=project();s.sources.push({id:'spec',title:'Optical bench fixture dimensions',note:'Bore layout drawing metadata',kind:'Specifications lead',stage:'research',url:'https://example.org/spec',briefRef:r.id},{id:'visual',title:'Photo 48',note:'View of reference',kind:'Visual reference',stage:'research',url:'https://example.org/photo',briefRef:r.id},{id:'elsewhere',title:'Optical fixture photo',note:'Not for this brief',kind:'Visual reference',stage:'research',briefRef:'older'});
 s.wiki.files.push({id:'photo',name:'Fixture on optical bench.jpg',summary:'Image showing optical bench and clamp layout',stage:'research'});
 const {specs,visuals}=R.researchLanes(s);
 assert.deepEqual(specs.map(x=>x.id),['spec']);assert(visuals.some(x=>x.id==='visual'));assert(visuals.some(x=>x.id==='photo'));assert(!visuals.some(x=>x.id==='elsewhere'));
 assert(W.graph(s).edges.some(x=>x.from==='visual'&&x.to===r.id&&x.rel==='researched_for'));
 E.approve(s,'brief','Reviewer','Requirements checked');A.begin(s);A.advance(s);
 assert.equal(s.designLoop.target.id,r.id);assert(s.designLoop.records.some(x=>x.status==='Matching visual reference'));
 assert.equal(W.projectPack(s,'develop').automatedDesign.researchTarget.id,r.id);
});
test('spec search is bounded and labels provider results as leads',async()=>{
 const result=await R.lookupSpecs('optical clamp plate',{request:async(url,opt)=>{
  assert.equal(url.host,'api.crossref.org');assert.equal(url.searchParams.get('query.bibliographic'),'optical clamp plate');assert.equal(opt.credentials,'omit');
  return {ok:true,json:async()=>({message:{items:[{DOI:'10.1234/fixture',title:['<i>Bench data</i>']},{DOI:'javascript:bad',title:['Invalid']}]}})};
 }});
 assert.equal(result.length,1);assert.equal(result[0].title,'Bench data');assert.equal(result[0].kind,'Specifications lead');
});
test('Commons image leads link to originals and limit remote thumbnail hosts',async()=>{
 const image={pageid:45,title:'File:Fixture.svg',index:1,imageinfo:[{mime:'image/svg+xml',thumburl:'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a0/Fixture.svg/320px-Fixture.svg.png?utm_source=commons.wikimedia.org',extmetadata:{Artist:{value:'<a>Example</a>'},LicenseShortName:{value:'CC BY 4.0'}}}]};
 const request=async(url,opt)=>{
  assert.equal(url.host,'commons.wikimedia.org');assert.equal(url.searchParams.get('gsrnamespace'),'6');assert.equal(url.searchParams.get('gsrsearch'),'optical bench');assert.equal(opt.referrerPolicy,'no-referrer');
  return {ok:true,json:async()=>({query:{pages:[image,{...image,pageid:46,imageinfo:[{...image.imageinfo[0],thumburl:'https://other.example/evil.png'}]}]}})};
 };
 const res=await R.lookupVisuals('optical bench',{request});assert.equal(res.length,1);
 assert.match(res[0].description,/CC BY/);assert(!res[0].thumb.includes('?'));assert.equal(res[0].url,'https://commons.wikimedia.org/?curid=45');
 const [s]=project();E.approve(s,'brief','Reviewer','Checked');const r=A.begin(s);A.advance(s);
 await A.liveVisualResearch(r,{loopPublicVisual:'optical bench'},{request:()=>{throw Error('Consent guard failed');}});assert(!r.records.some(x=>x.status==='Visual reference lead'));
 await A.liveVisualResearch(r,{loopPublicVisual:'optical bench',loopShareVisual:'on'},{request});
 assert(r.records.some(x=>x.status==='Visual reference lead'));
});
