// Acceptance regression for the user-visible Engineering workflows and draft handoffs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { zip } from '../dist/delivery-pack.mjs';
import { advance,packet } from '../dist/discipline-ui.mjs';
import { archiveManifest,briefPlate,forBrief,makeWorkflow,nextAction } from '../dist/discipline-loop.mjs';
import { inspectBinaryStl } from '../dist/cad-packet.mjs';
import { fixtureBrief } from '../dist/studio-flow.mjs';
import * as E from '../dist/engine.mjs';
import * as W from '../dist/wiki.mjs';
import * as A from '../dist/autoloop.mjs';
const dec = new TextDecoder();
function saveBrief(s,fields={}){
  const brief={...fixtureBrief(),...fields};
  const row=E.save(s,'brief',brief.goal,'Acceptance operator');
  s.brief=brief;
  row.briefSnapshot=structuredClone(brief);
  return row;
}
// Mimics the browser's sequence, without performing a live lookup or faking human release.
async function runStudio(s,r,start=0,stop=16){
  const b=E.current(s,'brief');
  for(let i=start;i<stop;i++){
    const a=await advance(r,b.briefSnapshot);
    r.log.push(a.entry);
    if(a.complete){
      const p=await packet(r);
      r.manifest=await archiveManifest(r,p.files);
      r.status='complete';
      return {p,z:zip([...p.files,['MANIFEST.json',JSON.stringify(r.manifest)]])};
    }
  }
  return null;
}
function entries(data){
  const out=new Map(),v=new DataView(data.buffer,data.byteOffset,data.byteLength);
  let i=0;
  while(v.getUint32(i,true)===0x04034b50){
    assert.equal(v.getUint16(i+8,true),0,'local ZIP is stored without compression');
    const size=v.getUint32(i+18,true),n=v.getUint16(i+26,true),e=v.getUint16(i+28,true),k=dec.decode(data.subarray(i+30,i+30+n));
    i+=30+n+e;
    assert(!out.has(k),'unique archive entry');
    assert(i+size<=data.length,'complete archive entry');
    out.set(k,data.subarray(i,i+size)); i+=size;
  }
  return out;
}
const get=(files,n)=>JSON.parse(dec.decode(files.get(n)));
function verifyPackage(z,r){
  const files=entries(z),m=get(files,'MANIFEST.json');
  assert.equal(m.brief,r.brief);
  assert.equal(m.revision,r.rev);
  assert.equal(m.run,r.id);
  assert.equal(m.state,'DRAFT_NOT_RELEASED');
  assert.match(m.physicalVerification,/not performed/i);
  assert.equal(files.size,m.files.length+1);
  for(const f of m.files){
    assert.equal(files.get(f.name).byteLength,f.bytes);
    assert.equal(createHash('sha256').update(files.get(f.name)).digest('hex'),f.sha256);
  }
  return files;
}
test('Engineering workflows resumes a stored draft and changing width regenerates all representations',async()=>{
  const s=W.hydrate(E.empty()),b=saveBrief(s);
  const first=makeWorkflow(b,'mechanical','guided',briefPlate(b.briefSnapshot));
  s.disciplineRuns=[first];
  assert.equal(await runStudio(s,first,0,2),null);
  assert.equal(nextAction(first).label,'OpenSCAD');
  const restored=W.cleanImport(JSON.parse(JSON.stringify({format:'DesignLoopWorkspace/2',state:s})));
  const resumed=forBrief(restored,b.id);
  assert.equal(resumed.id,first.id);
  assert.equal(resumed.log.length,2);
  const a=verifyPackage((await runStudio(restored,resumed,2)).z,resumed);
  assert.deepEqual(inspectBinaryStl(a.get('04-fixture.stl')).dimensions,[88,42,4]);
  assert.match(dec.decode(a.get('04-fixture.pdf')),/WIDTH 88/);
  assert.match(dec.decode(a.get('03-fixture.scad')),/stock = \[88,42,4\]/);
  const rev=saveBrief(restored,{loopW:'90'});
  assert.equal(forBrief(restored,rev.id),undefined,'prior draft cannot be used as this revision');
  const second=makeWorkflow(rev,'mechanical','yolo',briefPlate(rev.briefSnapshot));
  restored.disciplineRuns.push(second);
  const z=verifyPackage((await runStudio(restored,second)).z,second);
  assert.notEqual(second.id,resumed.id);
  assert.deepEqual(inspectBinaryStl(z.get('04-fixture.stl')).dimensions,[90,42,4]);
  assert.match(dec.decode(z.get('04-fixture.pdf')),/WIDTH 90/);
  assert.match(dec.decode(z.get('03-fixture.scad')),/stock = \[90,42,4\]/);
  assert.match(dec.decode(z.get('04-fixture.step')),/\(90\.,42\.,4\.\)/);
  const features=x=>get(x,'02-feature-map.json').features.slice(1);
  assert.deepEqual(features(a),features(z),'unaffected holes stay unchanged');
  for(const n of ['03-fixture.scad','04-fixture.pdf','04-fixture.step','04-fixture.svg','04-fixture.dxf','04-fixture.stl'])assert.notDeepEqual(a.get(n),z.get(n),n);
  const graph=W.graph(restored);
  assert.ok(graph.edges.some(x=>x.from===resumed.id&&x.to===b.id&&x.rel==='uses_brief'));
  assert.ok(graph.edges.some(x=>x.from===second.id&&x.to===rev.id&&x.rel==='uses_brief'));
});
test('geometric failure stays at the same handoff, with no fabrication archive',async()=>{
  const s=W.hydrate(E.empty()),b=saveBrief(s,{loopHoles:'1,1,4'});
  const r=makeWorkflow(b,'mechanical','yolo',briefPlate(b.briefSnapshot));
  await assert.rejects(advance(r,b.briefSnapshot),/edge material/);
  assert.equal(r.log.length,0);
  assert.equal(r.manifest,undefined);
  assert.equal(nextAction(r).done,undefined);
  await assert.rejects(packet(r),/edge material/);
});
test('source-backed research, unresolved 4+4 loop and planning are retained across backup',()=>{
  const s=W.hydrate(E.empty()),b=saveBrief(s,{loopType:'',goal:'Review a fixture plate idea requiring an unsupported assembly.'});
  s.sources.push({id:'acceptance-source-1',title:'Fixture plate owner inspection record',url:'https://example.com/reference-fixture',kind:'Observed',note:'Fictional fixture plate witness marks; no performance claim.',stage:'research',briefRef:b.id});
  E.approve(s,'brief','Acceptance reviewer','Allowed digital draft; physical release not granted.');
  const r=A.begin(s);
  let guard=40;
  while(r.status==='running'&&guard--)A.advance(s);
  assert.ok(guard>0);
  assert.equal(r.status,'human');
  assert.deepEqual([r.pre,r.post],[4,4]);
  assert.equal(r.science.status,'not run');
  assert.ok(r.pipeline.planning.tasks.length);
  assert.ok(r.records.some(x=>x.id==='acceptance-source-1'));
  assert.throws(()=>A.loopFiles(r),/not available/);
  const restored=W.cleanImport(JSON.parse(JSON.stringify({format:'DesignLoopWorkspace/2',state:s})));
  assert.equal(restored.designLoop.journal.length,r.journal.length);
  assert.ok(restored.designLoop.records.some(x=>x.id==='acceptance-source-1'));
  assert.ok(W.graph(restored).edges.some(x=>x.from===r.id&&x.to==='acceptance-source-1'&&x.rel==='references'));
});

test('vault pins original export bytes to the completed run and validates backup identity',async()=>{
  const {freezeWorkflow,exactWorkflowFiles,manifestMatches,markDraftReview}=await import('../dist/studio-vault.mjs');
  const s=W.hydrate(E.empty()),b=saveBrief(s);
  const r=makeWorkflow(b,'mechanical','yolo',briefPlate(b.briefSnapshot));
  s.disciplineRuns=[r];
  const {p}=await runStudio(s,r);
  Object.assign(r,await freezeWorkflow(s,r,p.files));
  assert.ok(manifestMatches(r,r.manifest));
  const saved=JSON.parse(JSON.stringify({format:'DesignLoopWorkspace/2',state:s}));
  const restored=W.cleanImport(saved).disciplineRuns[0];
  assert.deepEqual((await exactWorkflowFiles(restored)).map(([n,x])=>[n,x.byteLength]),r.manifest.files.map(x=>[x.name,x.bytes]));
  assert.deepEqual(await exactWorkflowFiles(restored),await exactWorkflowFiles(r),'reopen downloads the exact frozen originals');
  assert.throws(()=>markDraftReview(restored,{reviewer:'R',evidence:'Too short',disposition:'approved'}),/meaningful evidence/);
  assert.equal(markDraftReview(restored,{reviewer:'Independent reviewer',evidence:'Checked the digital drawing and its dimensions.',disposition:'checked draft only'}).disposition,'checked draft only');
  assert.equal(restored.manifest.state,'DRAFT_NOT_RELEASED');
  const wrong=structuredClone(saved);
  wrong.state.disciplineRuns[0].manifest.revision++;
  assert.throws(()=>W.cleanImport(wrong),/manifest/);
  const copied=structuredClone(restored);
  const artifact=copied.vault.find(x=>x.name.endsWith('.scad'));
  artifact.data=(artifact.data[0]==='A'?'B':'A')+artifact.data.slice(1);
  await assert.rejects(exactWorkflowFiles(copied),/SHA-256/);
});

test('same-brief changed research previews only linked workflow rebuilds and preserves frozen output',async()=>{
  const {captureProjectCheckpoint,cleanProjectCheckpoint,previewSelectiveRebuild,recordRebuildDecision}=await import('../dist/project-checkpoints.mjs');
  const {freezeWorkflow,exactWorkflowFiles}=await import('../dist/studio-vault.mjs');
  const s=W.hydrate(E.empty()),b=saveBrief(s);
  const source={id:'owner-reference-a',title:'Fixture reference dimension',note:'Fictional caliper note: 88 mm plate width.',kind:'Observed',stage:'research',briefRef:b.id};
  s.sources.push(source);
  const r=makeWorkflow(b,'mechanical','yolo',briefPlate(b.briefSnapshot));
  const other=makeWorkflow(b,'thermal','guided',{});
  r.parents=[source.id];
  s.disciplineRuns=[r,other];
  const out=(await runStudio(s,r)).p;
  Object.assign(r,await freezeWorkflow(s,r,out.files));
  const checkpoint=cleanProjectCheckpoint(JSON.parse(JSON.stringify(await captureProjectCheckpoint(s,{label:'Nominal checkout',reason:'Acceptance test baseline'}))));
  source.note='Fictional re-measurement to review: 90 mm width.';
  const preview=await previewSelectiveRebuild(s,checkpoint);
  assert.equal(preview.briefBefore,preview.briefNow,'research change did not create a new brief');
  assert.ok(preview.changed.some(x=>x.id===source.id&&x.kind==='edited-in-place'));
  assert.ok(preview.affected.some(x=>x.id===r.id&&x.causedBy===source.id));
  assert.ok(preview.affected.some(x=>x.id.startsWith(r.id+':file:')));
  assert.ok(preview.retained.some(x=>x.id===other.id),'unrelated branch remains unchanged');
  await assert.rejects(async()=>recordRebuildDecision(s,preview,{selectedIds:[other.id],reason:'not affected'}),/Select only affected/);
  const decision=await recordRebuildDecision(s,preview,{selectedIds:[r.id],reason:'Review newer source against retained design controlling brief.'});
  assert.match(decision.status,/proposed; no artifacts changed/);
  assert.equal(r.status,'complete');
  assert.deepEqual(inspectBinaryStl(new Map(await exactWorkflowFiles(r)).get('04-fixture.stl')).dimensions,[88,42,4]);
});

test('product register and independent release evidence remain one-to-one',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {validateRegister}=await import('../dist/studio-register.mjs');
  const json=async(name)=>JSON.parse(await readFile(new URL('../dist/'+name,import.meta.url),'utf-8'));
  const reg=validateRegister(await json('studio-requirements.json'));
  const receipt=await json('studio-release-evidence.json');
  assert.equal(reg.requirements.length,40,'review a baseline count change intentionally');
  assert.equal(receipt.date,reg.date);
  assert.deepEqual(Object.keys(receipt.observations),reg.requirements.map(x=>x.id));
  assert.ok(receipt.openGaps.some(x=>/physical/i.test(x)));
  assert.ok(receipt.openGaps.some(x=>/100×/.test(x)));
  assert.ok(reg.requirements.every(x=>receipt.observations[x.id]?.length>30));
});
