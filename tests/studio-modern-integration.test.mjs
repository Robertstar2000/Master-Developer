import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import * as E from '../dist/engine.mjs';
import {hydrate,cleanImport,graph} from '../dist/wiki.mjs';
import {begin} from '../dist/autoloop.mjs';
import {syncHandoffs} from '../dist/auto-handoff.mjs';
import {runStep} from '../dist/step-runner.mjs';
import {fixtureBrief,copyPlanToTasks} from '../dist/studio-flow.mjs';
import {lanes,briefPlate,makeWorkflow} from '../dist/discipline-loop.mjs';
import {attachContext,impactReasons,controlledProfile} from '../dist/workflow-profile.mjs';
import {advance,packet} from '../dist/discipline-ui.mjs';
import {freezeWorkflow,exactWorkflowFiles} from '../dist/studio-vault.mjs';
import {caseFiles} from '../dist/studio-case-package.mjs';
import {createBenchPlan,gradeBenchMeasurements} from '../dist/bench-experiment.mjs';
import {makeClaim,compareClaims,normalizedMeasurement} from '../dist/evidence-claims.mjs';
import {mapPlateImage,planarTransform} from '../dist/plate-calibration.mjs';
import {inspectConcept,compareVisual,acceptVisual} from '../dist/concept-inspection.mjs';
import {sessionModelProfile,modelFor,privacyRoute,openRouterDraft,OPENROUTER_MODEL} from '../dist/openrouter.mjs';
import {nextWork} from '../dist/studio-next.mjs';
import {updateTaskBaseline} from '../dist/task-baseline-control.mjs';

const setup=(add={})=>{
 const s=hydrate(E.empty());
 const c={...fixtureBrief(),...add},b=E.save(s,'brief',c.goal+'\n'+c.acceptance,'Fictional operator');
 b.briefSnapshot=c;s.brief=c;return [s,b];
};
async function core(s){
 const r=begin(s,{allowDraft:true});
 for(let n=0;n<30&&r.status==='running';n++){await runStep(s,r);syncHandoffs(s,r);}
 return r;
}
async function finish(s,r){
 for(let n=0;n<8;n++){
  const o=await advance(r,E.current(s,'brief').briefSnapshot);r.log.push(o.entry);
  if(o.complete){
   const z=await packet(r);
   Object.assign(r,await freezeWorkflow(s,r,z.files),{checks:z.checks,status:'complete'});return;
  }
 }
 assert.fail('Workflow failed to terminate');
}
test('saved bounded profile goes through objectives, deliverable, and exact complete case archive',async()=>{
 const [s,b]=setup({loopType:'',workflowAdapter:'bracket',workflowMode:'yolo',workflowRun:'inline',workflowInputs:{widthMm:'42',depthMm:'53'}});
 const main=await core(s);
 assert.equal(main.status,'ready');
 assert.equal(main.workflowOnly,'discipline');
 assert.ok(main.pipeline.engineering.controls.some(x=>x.text.includes('42 mm')));
 const r=attachContext(s,makeWorkflow(b,'bracket','yolo',s.brief.workflowInputs));s.disciplineRuns=[r];
 assert.ok(r.parents.includes(main.pipeline.research.id));await finish(s,r);
 assert.ok(copyPlanToTasks(s,main).every(x=>x.briefRef===b.id&&x.duration===''));
 assert.throws(()=>copyPlanToTasks(s,main),/already/);
 const restored=cleanImport({format:'DesignLoopWorkspace/2',state:s});
 assert.equal(restored.disciplineRuns[0].status,'complete');
 assert.deepEqual(await exactWorkflowFiles(restored.disciplineRuns[0]),await exactWorkflowFiles(r));
 const f=await caseFiles(restored),m=JSON.parse(new Map(f).get('MANIFEST.json'));
 assert.equal(m.state??m.status,'DRAFT_NOT_RELEASED');
 assert.equal(m.files.length,f.length-1);
 assert.ok(m.files.some(x=>x.name.endsWith('desktop-bracket.step')));
 assert.ok(m.files.some(x=>x.name.includes('studio-project')||x.name.endsWith('project-case.docx')));
 assert.ok(graph(restored).edges.some(x=>x.from===r.id&&x.to===main.pipeline.research.id));
});
test('operator profile is explicit and unit-bearing; no arbitrary adapter is selected',()=>{
 assert.equal(controlledProfile({workflowAdapter:'unsupported'}),null);
 const p=controlledProfile({workflowAdapter:'filter',workflowRun:'reviewed',workflowMode:'guided',workflow_inputV:'3.3'});
 assert.equal(p.runPolicy,'reviewed');assert.equal(p.inputs.inputV,'3.3');
 assert.throws(()=>controlledProfile({workflowAdapter:'bracket',workflow_widthMm:'unknown'}),/finite/);
});
test('claimed quantities compare with consistent units and conditions, then enter research as candidates',async()=>{
 const [s,b]=setup();
 s.sources.push({id:'source-a',title:'Fictional source note',note:'Sample visual trace only.',kind:'Observed',stage:'research',url:'https://example.com'});
 const input={source:'source-a',kind:'observed',title:'Reported width',text:'Measured width of a benign fictional metal strip.',scope:'Nominal sample at room temperature',locator:'Sample A, log 4',parameter:'Width',lower:'8.8',unit:'cm'};
 s.evidenceClaims=[makeClaim(s,input),makeClaim(s,{...input,title:'Another reported width',lower:'100',unit:'mm'}),
  makeClaim(s,{...input,lower:'79',unit:'mm',scope:'Another condition'})];
 assert.deepEqual(compareClaims(s).map(x=>[x.aValue,x.bValue]),[['8.8 cm','100 mm']]);
 assert.equal(normalizedMeasurement({parameter:'Temperature',lower:'293.15',unit:'K'}).low,20);
 assert.equal(normalizedMeasurement({parameter:'Duration',lower:'1.5',unit:'h'}).low,5400);
 assert.throws(()=>normalizedMeasurement({parameter:'Width',lower:'9',upper:'4',unit:'mm'}),/range/);
 const r=await core(s),research=r.pipeline.research;
 assert.ok(research.conflicts.length);
 assert.ok(research.requirements.some(x=>x.authority==='research'&&x.status.includes('brief takes priority')));
 assert.ok(research.requirements.filter(x=>x.authority==='brief').some(x=>x.text.includes('88 mm')));
 const w=attachContext(s,makeWorkflow(b,'mechanical','yolo',briefPlate(b.briefSnapshot)));
 assert.deepEqual(impactReasons(s,w),[]);
 s.evidenceClaims.push(makeClaim(s,{...input,previous:s.evidenceClaims[0].id,lower:'8.9'}));
 assert.ok(impactReasons(s,w).some(x=>x.includes('cited evidence')));
});
test('local calibrated image maps planar features, not manufacturing tolerances',()=>{
 const image=[[.1,.9],[.9,.9],[.9,.1],[.1,.1]], inputs={widthMm:100,depthMm:50,imageWidth:1000,imageHeight:1000};
 const pix=(x,y)=>[.1+.008*x,.9-.016*y];
 const map=mapPlateImage({corners:image,marks:[[pix(16,10),pix(24,10),pix(20,6),pix(20,14)]],inputs,nominalHoles:[{x:20,y:10,d:8}]});
 const r=map.candidates[0];assert.equal(r.x,20);assert.equal(r.y,10);assert.equal(r.diameter,8);
 assert.equal(r.nearestNominal.centerDifferenceMm,0);assert.ok(r.disagreementMm>0);
 assert.match(map.limitation,/not a tolerance/);
 assert.throws(()=>planarTransform([image[0],image[2],image[1],image[3]],inputs),/corners|convex|plane/);
 assert.throws(()=>mapPlateImage({corners:image,marks:[[pix(16,10),pix(35,10),pix(20,6),pix(20,14)]],inputs}),/circular/);
});
test('bounded perspective transform returns known plate datum and scaled coordinates',()=>{
 function p(x,y){const z=1+.2*x+.12*y;return [(.2+.65*x+.05*y)/z,(.8+.04*x-.61*y)/z];}
 const model=planarTransform([[0,0],[1,0],[1,1],[0,1]].map(([x,y])=>p(x,y)),{widthMm:200,depthMm:60,imageWidth:780,imageHeight:740});
 const actual=model.toMm(p(.35,.8));assert.ok(Math.abs(actual[0]-70)<1e-8);assert.ok(Math.abs(actual[1]-48)<1e-8);
});
const dummy='sk-or-v1-'+'a'.repeat(64);
test('model setup has explicit routing and privacy; visual count never silently controls dimensions',async()=>{
 const p=sessionModelProfile({primary:OPENROUTER_MODEL,light:'qwen/qwen3.5-9b',providers:'example-provider'});
 assert.equal(modelFor(p,'repair'),'qwen/qwen3.5-9b');assert.equal(modelFor(p,'science'),OPENROUTER_MODEL);
 assert.throws(()=>sessionModelProfile({primary:'openrouter/auto'}),/explicit/);
 assert.deepEqual(privacyRoute(p.providers),{allow_fallbacks:false,data_collection:'deny',zdr:true,only:['example-provider']});
 let sent;
 const img='data:image/jpeg;base64,'+readFileSync(new URL('../dist/fixture-concept.jpg',import.meta.url)).toString('base64');
 const visual=await inspectConcept({key:dummy,image:img,providers:p.providers,request:async(_u,req)=>{
  sent=JSON.parse(req.body);return {ok:true,json:async()=>({choices:[{message:{content:'{"shape":"flat_plate","feature_style":"round_through","visible_count":2,"unobstructed":true}'}}]})};
 }});
 assert.ok(sent.messages[0].content[1].image_url.url===img&&!JSON.stringify(sent).includes('Fixture plate (build package sample)'));
 assert.equal(compareVisual(visual,{shape:'flat_plate',style:'round_through',count:3}),'feature-mismatch');
 assert.equal(compareVisual({...visual,unobstructed:false},{shape:'flat_plate',style:'round_through',count:2}),'needs-review');
 assert.equal(acceptVisual('{"hidden_dimensions":8.8}'),null);
 await assert.rejects(openRouterDraft({key:dummy,prompt:'Working scope',model:'qwen/qwen3.5-9b',fetcher:async()=>({ok:true,json:async()=>({model:OPENROUTER_MODEL,choices:[{message:{content:'{}'}}]})})}),/different model/);
});
test('incomplete bench data survives workspace export with no false grade, no automatic closure',async()=>{
 const [s,b]=setup();
 const blocker=E.registerBlocker(s,{stage:'engineer',title:'Desktop fit needs a bench check',evidence:'Fictional prototype measurement pending'});
 const plan=await createBenchPlan({kind:'desktop-fit',blockerId:blocker.id});
 const graded=await gradeBenchMeasurements(plan,'');
 s.benchStudies=[{uid:crypto.randomUUID(),brief:b.id,rev:b.rev,plan,at:new Date().toISOString(),grade:{...graded.result,checks:graded.checks,summary:graded.summary,raw:'',files:graded.files,at:new Date().toISOString()}}];
 const a=cleanImport(s);assert.equal(a.benchStudies[0].grade.state,'invalid');assert.equal(a.blockers[0].status,'open');
 const receipt=graph(a);assert.ok(receipt.edges.some(x=>x.from===a.benchStudies[0].uid&&x.to===blocker.id));
});
test('change to a task freezes original plan status and rejects cycles',()=>{
 const [s,b]=setup();s.tasks=[
  {id:'task-a',title:'A',source:'Start',duration:'2',status:'planned',owner:'',dependsOn:[]},
  {id:'task-b',title:'B',source:'Start',duration:'3',status:'planned',owner:'',dependsOn:['task-a']}];
 const task=updateTaskBaseline(s,'task-b',{source:'Owner reviewed schedule',owner:'Example',due:'',duration:'2.5',status:'doing',predecessors:['task-a']});
 assert.equal(task.event.brief,b.id);assert.equal(task.event.before.duration,'3');assert.equal(task.next.duration,'2.5');assert.equal(s.tasks[1].duration,'3');
 assert.throws(()=>updateTaskBaseline(s,'task-a',{source:'New schedule',owner:'',due:'',duration:'2',status:'planned',predecessors:['task-b']}),/cycle/);
});
test('automatic recommendation does not bypass a design blocker',()=>{
 const [s]=setup();
 assert.equal(nextWork(s,{run:{status:'human',question:'Need independent fit data'}}).target,'loop');
 assert.equal(nextWork(s,{staleReasons:['Evidence changed']}).target,'control');
});
test('local runner resumes in a new process and writes a new complete case',()=>{
 const root=mkdtempSync(join(tmpdir(),'studio-local-run-test-')),out=join(root,'out');
 const cmd=args=>spawnSync(process.execPath,['scripts/studio-local-run.mjs',...args],{encoding:'utf8'});
 try{
  const go=['--sample','enclosure','--out',out];
  const a=cmd([...go,'--one-step']);assert.equal(a.status,0,a.stderr);assert.match(a.stdout,/Checkpointed/);
  assert.ok(!existsSync(join(out,'studio-project-case.zip')));
  const b=cmd([...go,'--resume']);assert.equal(b.status,0,b.stderr);assert.match(b.stdout,/draft-saved/);
  const s=JSON.parse(readFileSync(join(out,'workspace-review.json'),'utf8')).state;
  assert.equal(s.disciplineRuns[0].status,'complete');assert.ok(s.disciplineRuns[0].vault.some(f=>f.name.endsWith('.step')));
 }finally{rmSync(root,{force:true,recursive:true});}
});
