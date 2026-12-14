import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {empty,save,registerBlocker} from '../dist/engine.mjs';
import {hydrate,graph,cleanImport} from '../dist/wiki.mjs';
import {advance,begin,validRun,loopFiles,tracedArchive} from '../dist/autoloop.mjs';
import {fixtureBrief,studioStatus,bundleManifest} from '../dist/studio-flow.mjs';
import {recordVerification,protocol,saveRequirement} from '../dist/studio.mjs';
const seed=(s,b)=>{
 const rev=save(s,'brief',b.goal,'Author');
 s.brief=b;rev.briefSnapshot=structuredClone(b);return rev;
};
const run=s=>{const r=begin(s,{allowDraft:true});for(let i=0;i<35&&r.status==='running';i++)advance(s);return r;};
const unzip=b=>{
 const out={},v=new DataView(b.buffer,b.byteOffset,b.byteLength);
 for(let i=0;v.getUint32(i,true)===0x04034b50;){
  const size=v.getUint32(i+18,true),n=v.getUint16(i+26,true),e=v.getUint16(i+28,true);
  const key=new TextDecoder().decode(b.slice(i+30,i+30+n));i+=30+n+e;out[key]=b.slice(i,i+size);i+=size;
 }
 return out;
};
test('fictional sample is isolated; a change pins a new geometry and integrity manifest',async()=>{
 const s=hydrate(empty());assert.equal(studioStatus(s,false).next[0],'Start with a brief');
 seed(s,fixtureBrief());const a=run(s);assert.equal(a.status,'ready');
 assert.equal(a.output.part.w,88);assert.equal(a.pre,0);assert.equal(a.allowDraft,true);
 assert.equal(studioStatus(s,validRun(s)).hasGeometry,true);
 seed(s,{...fixtureBrief(),loopW:'90'});assert.equal(validRun(s,a),false);
 const b=run(s);assert.equal(b.output.part.w,90);assert.deepEqual(b.output.part.holes,a.output.part.holes);
 assert.notEqual(a.brief,b.brief);assert.equal(s.loopHistory.at(-1).id,a.id);
 const files=unzip(await tracedArchive(b)), j=JSON.parse(new TextDecoder().decode(files['manifest.json']));
 assert.equal(j.state,'DRAFT_NOT_RELEASED');assert.equal(j.revision,2);assert.equal(j.brief,b.brief);
 for(const x of j.files)assert.equal(createHash('sha256').update(files[x.name]).digest('hex'),x.sha256);
 for(const k of ['plate.pdf','plate.svg','plate.dxf','plate.step','plate.stl'])assert.ok(files[k]?.length,k);
 assert.match(new TextDecoder().decode(files['plate.pdf']),/WIDTH 90/);
 assert.match(new TextDecoder().decode(files['plate.pdf']),/DRAFT - NOT RELEASED/);
 const aa=loopFiles(a);assert.equal((await bundleManifest(a,aa)).revision,1);
});
test('research and execution reach deliverable drafts without inventing a missing geometry blocker',()=>{
 for(const workType of ['research','execution']){
  const s=hydrate(empty());seed(s,{...fixtureBrief(),workType,loopType:''});
  const r=run(s);assert.equal(r.status,'ready');assert.equal(r.workflowOnly,workType);
  assert.equal(r.output,undefined);assert.equal(r.problem.length,0);assert.equal(r.pre,0);
  assert.ok(r.pipeline.planning.tasks.some(x=>x.name.includes(workType==='research'?'protocol':'dependencies')));
  assert.throws(()=>loopFiles(r),/draft is not available/);
  assert.equal(cleanImport({format:'DesignLoopWorkspace/2',state:s}).designLoop.workflowOnly,workType);
 }
});
test('a protocol links to the actual blocker and brief; no physical validation is inferred',()=>{
 const s=hydrate(empty());const b=seed(s,fixtureBrief());
 const k=registerBlocker(s,{title:'Check the fixture fit',evidence:'Unmeasured',stage:'engineer'});
 const p=protocol(s,{title:'Fit check',body:'Method, control, repeats and stopping below damage.',hypothesis:'Mating part fits.',metric:'Clearance in mm',criterion:'No interference',mode:'bench',blocker:k.id});
 const g=graph(s);assert.equal(p.baseline,b.id);assert.equal(p.mode,'bench');
 assert.ok(g.edges.some(x=>x.from===p.id&&x.rel==='tests'&&x.to===k.id));
 assert.equal(s.blockers[0].status,'open');
 const q=saveRequirement(s,{title:'Thickness verification',body:'4 mm',source:'Drawing',priority:'must'});
 recordVerification(s,{requirement:q.id,method:'analysis',result:'pass',source:'Digital analysis',reviewer:'Reviewer',body:'Nominal geometry'});
 assert.equal(studioStatus(s,false).checks,1);
 saveRequirement(s,{previous:q.id,title:'Thickness verification',body:'4.5 mm',source:'Revised drawing',priority:'must'});
 assert.equal(studioStatus(s,false).checks,0);
});

import {attachCadPacket,prepareCadPacket,cadPacketArchive,inspectBinaryStl} from '../dist/cad-packet.mjs';
import {copyPlanToTasks} from '../dist/studio-flow.mjs';
test('import STEP, STL and PDF without overstating comparison and preserve contents through backup',async()=>{
 const s=hydrate(empty());const brief=seed(s,fixtureBrief());const r=run(s);
 const files=Object.fromEntries(loopFiles(r));const wrap=(name,d)=>({name,bytes:d instanceof ArrayBuffer?new Uint8Array(d):new TextEncoder().encode(d)});
 const inputs={step:wrap('example.step',files['plate.step']),stl:wrap('example.stl',files['plate.stl']),drawing:wrap('example.pdf',files['plate.pdf'])};
 const request={label:'Externally supplied plate',revision:'A',units:'mm',expected:'88 x 42 x 4',files:inputs};
 const x=attachCadPacket(s,await prepareCadPacket(request));
 assert.equal(x.artifacts.find(x=>x.kind==='stl').receipt.closedEdges,true);assert.equal(x.agrees,true);
 assert.equal(x.artifacts.find(x=>x.kind==='step').receipt.geometryParsed,false);
 assert.ok(graph(s).edges.some(y=>y.from===x.id&&y.to===brief.id&&y.rel==='uses_brief'));
 const backup=cleanImport({format:'DesignLoopWorkspace/2',state:s});
 const z=unzip((await cadPacketArchive(backup.cadPackets[0])).data);
 assert.deepEqual(z['stl/example.stl'],inputs.stl.bytes);
 const mismatch=await prepareCadPacket({...request,expected:'89,42,4'});
 assert.equal(mismatch.agrees,false);
 await assert.rejects(prepareCadPacket({...request,units:'inch'}),/millimetre/);
 assert.throws(()=>inspectBinaryStl(inputs.stl.bytes.slice(0,-1)),/binary STL/);
 const temp=structuredClone(backup.cadPackets[0]);temp.artifacts[0].hash='0'.repeat(64);
 await assert.rejects(cadPacketArchive(temp),/hash/);
});
test('a plan pins predecessor records without inventing dates or overwriting older work',()=>{
 const s=hydrate(empty());seed(s,{...fixtureBrief(),workType:'execution',loopType:''});const r=run(s);
 const tasks=copyPlanToTasks(s,r);assert.equal(tasks.length,4);
 assert.deepEqual(tasks[1].dependsOn,[tasks[0].id]);assert.equal(tasks[0].duration,'');assert.equal(tasks[0].due,'');
 assert.ok(tasks.every(x=>x.planRef===r.pipeline.planning.id));
 assert.throws(()=>copyPlanToTasks(s,r),/already/);
 seed(s,{...fixtureBrief(),workType:'execution',loopType:''});
 assert.throws(()=>copyPlanToTasks(s,r),/current brief/);
 assert.equal(s.tasks.length,4);
});
