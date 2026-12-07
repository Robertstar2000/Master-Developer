import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import * as S from '../dist/automatic-evidence.mjs';
import * as A from '../dist/autoloop.mjs';
const good={DOI:'10.1234/good',title:['Optical microscope fixture notes'],type:'journal-article',abstract:'<jats:p>A plate width of 115 mm was used. The diameter was 6 mm.</jats:p>'};
const unrelated={...good,DOI:'10.1234/unrelated',title:['Microphone noise in recording studios'],abstract:'The width was 23 mm.'};
const image={pageid:9,title:'File:Compound Optical Microscope.jpg',imageinfo:[{mime:'image/jpeg',thumburl:'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/00/Test.jpg/320px-Test.jpg',extmetadata:{LicenseShortName:{value:'CC BY 4.0'}}}]};
function fixture(){
 const s=E.empty();s.brief={title:'Optical microscope fixture',goal:'A removable optical microscope fixture',constraints:'Width shall be 100 mm. TOP SECRET constraint.',acceptance:'Verify fit. TOP SECRET acceptance.',owner:'Reviewer'};
 const b=E.save(s,'brief',s.brief.goal,'Operator');b.briefSnapshot={...s.brief};E.approve(s,'brief','Reviewer','Scope approved');return s;
}
function response(message){return {ok:true,json:async()=>message};}
test('approval supplies exact public queries without transmitting private input fields',async()=>{
 const s=fixture();const pol=S.automaticPolicy(s,s.brief,{publicOK:true});assert.equal(pol.mode,'public');assert.match(pol.spec,/Optical microscope fixture/i);assert(!JSON.stringify(pol).includes('SECRET'));
 const seen=[];const result=await S.automaticResearch(pol,{request:async(u,o)=>{
  seen.push(u.host);assert.equal(o.credentials,'omit');assert(!u.href.includes('SECRET'));
  return u.host==='api.crossref.org'?response({message:{items:[good,unrelated]}}):response({query:{pages:[image]}});
 }});
 assert.deepEqual(seen.sort(),['api.crossref.org','commons.wikimedia.org']);assert.equal(result.sources.length,2);
 assert.deepEqual(result.sources[0].measurements,['width 115 mm','diameter 6 mm']);assert.equal(result.sources[1].kind,'Visual reference');
 await S.automaticResearch(S.automaticPolicy(s,{...s.brief,loopLocalOnly:'on'},{publicOK:true}),{request:()=>{throw Error('local mode made a request')}});
});
test('ranking removes off-topic, duplicate, and retracted papers; no values are invented',()=>{
 const retracted={...good,DOI:'10.1234/withdrawn',title:['Retracted: Optical microscope fixture']};
 const metadata={...good,DOI:'10.1234/metadata',abstract:undefined};
 const rows=S.selectPublicSpecifications([unrelated,retracted,metadata,good,good],'optical microscope fixture');
 assert.deepEqual(rows.map(x=>x.id),['doi:10.1234/good','doi:10.1234/metadata']);
 assert.match(rows[1].use,/No supported design measurement extracted/);
 assert(!JSON.stringify(rows).includes('jats'));
});
test('selected evidence feeds the research and engineering packages without overriding the brief',async()=>{
 const s=fixture(),r=A.begin(s);A.advance(s);
 const p=S.automaticPolicy(s,s.brief,{publicOK:true});
 const {sources,...stats}=await S.automaticResearch(p,{request:async u=>u.host==='api.crossref.org'?response({message:{items:[good]}}):response({query:{pages:[image]}})});
 r.records.push(...sources);r.publicResearch=stats;
 for(let i=0;i<26&&r.status==='running';i++)A.advance(s);
 assert.equal(r.status,'human');assert(r.pipeline.planning);const h=r.pipeline.research;
 const reported=h.requirements.find(x=>x.text.includes('115 mm'));assert.match(reported.status,/brief takes priority/);assert(h.images.some(x=>x.title.includes('Microscope')));
 assert.equal(r.pipeline.engineering.candidates.find(x=>x.id===reported.id).source,reported.source);
});
test('a provider outage is recorded and never presented as selected evidence',async()=>{
 const s=fixture(), pol=S.automaticPolicy(s,s.brief,{publicOK:true});
 const r=await S.automaticResearch(pol,{request:async(url)=>url.host==='api.crossref.org'?{ok:false,status:503}:response({query:{pages:[image]}})});
 assert.equal(r.sources.length,1);assert.match(r.lanes[0].status,/unavailable/);assert.equal(r.lanes[0].accepted,0);
});
