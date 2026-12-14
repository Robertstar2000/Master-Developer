import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeWorkflow,briefPlate,nextAction,forBrief,archiveManifest,imageData,createConceptImage} from '../dist/discipline-loop.mjs';
import {fixtureBrief} from '../dist/studio-flow.mjs';
import {advance,packet} from '../dist/discipline-ui.mjs';
import {inspectBinaryStl} from '../dist/cad-packet.mjs';

const brief={id:'brief-1',rev:1,briefSnapshot:fixtureBrief()};
const sample=()=>makeWorkflow(brief,'mechanical','yolo',briefPlate(brief.briefSnapshot));
async function runThrough(run,b=brief){
 for(let cap=8;cap--;){
  const a=await advance(run,b.briefSnapshot);
  run.log.push(a.entry);
  if(a.complete)return packet(run);
 }
 throw Error('Did not terminate');
}
test('image to OpenSCAD, drawings, exact STEP and a dimensionally checked STL',async ()=>{
 const r=sample();
 r.image='data:image/jpeg;base64,'+readFileSync(new URL('../dist/fixture-concept.jpg',import.meta.url)).toString('base64');r.referenceReviewed=true;r.imageSource='Bundled AI concept';
 const {files}=await runThrough(r),f=Object.fromEntries(files),map=JSON.parse(f['02-feature-map.json']);
 assert.equal(map.features.length,3);
 assert.equal(map.imageReview.features[1],'2 through hole(s)');
 assert.match(f['03-fixture.scad'],/stock = \[88,42,4\]/);
 assert.match(f['04-fixture.step'],/\(88\.,42\.,4\.\)/);
 assert.equal(Buffer.from(f['04-fixture.pdf']).subarray(0,4).toString(),'%PDF');
 const stl=inspectBinaryStl(new Uint8Array(f['04-fixture.stl']));
 assert.deepEqual(stl.dimensions,[88,42,4]);assert.ok(stl.closedEdges);
 const m=await archiveManifest(r,files);assert.equal(m.files.length,files.length);assert.ok(m.files.every(f=>f.sha256.length===64));
 assert.equal(nextAction(r).done,true);
 r.scad=r.scad.replace('[88,42,4]','[89,42,4]');
 await assert.rejects(packet(r),/out of sync/);
});
test('new brief cannot silently reuse an old workflow; conflicting text blocks geometry',async()=>{
 const r=sample();
 assert.equal(forBrief({disciplineRuns:[r]},'brief-2'),undefined);
 assert.equal(forBrief({disciplineRuns:[r]},'brief-1'),r);
 await assert.rejects(advance(r,{constraints:'Width must be 90 mm'}),/conflicts/);
});
test('non-mechanical paths end with domain drafts, not fabricated generic CAD',async ()=>{
 for(const lane of ['electrical','process','thermal']){
  const r=makeWorkflow(brief,lane,'guided',{});
  const out=await runThrough(r);
  assert.ok(out.files.length>4);assert.ok(out.checks.length>1);
  assert.ok(!out.files.some(([n])=>n.endsWith('.stl')));
 }
});
test('image generation makes only a specific authorized-shape request and rejects unsupported output',async()=>{
 let req;
 const image='data:image/jpeg;base64,'+readFileSync(new URL('../dist/fixture-concept.jpg',import.meta.url)).toString('base64');
 const got=await createConceptImage('sk-or-v1-'+'a'.repeat(64),2,async(u,o)=>{req=JSON.parse(o.body);return {ok:true,json:async()=>({choices:[{message:{images:[{image_url:{url:image}}]}}]})};});
 assert.equal(got,image);assert.equal(imageData(got).ext,'jpg');
 assert.deepEqual(req.provider,{allow_fallbacks:false,data_collection:'deny',zdr:true});
 assert.match(req.messages[0].content,/exactly 2/);
 assert.doesNotMatch(req.messages[0].content,/88|42|brief/);
 assert.throws(()=>imageData('data:image/png;base64,AAAA'),/match/);
});
