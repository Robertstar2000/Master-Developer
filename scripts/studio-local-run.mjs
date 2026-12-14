#!/usr/bin/env node
// Offline bounded Studio adapter runner; no network, credentials or external side effects.
import {open,writeFile,readFile,mkdir,lstat,rename,unlink} from 'node:fs/promises';
import {dirname,resolve,join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {current,empty,save} from '../dist/engine.mjs';
import {hydrate,cleanImport} from '../dist/wiki.mjs';
import {begin,validRun} from '../dist/autoloop.mjs';
import {runStep} from '../dist/step-runner.mjs';
import {syncHandoffs} from '../dist/auto-handoff.mjs';
import {fixtureBrief,copyPlanToTasks} from '../dist/studio-flow.mjs';
import {lanes,briefPlate,makeWorkflow,forBrief} from '../dist/discipline-loop.mjs';
import {advance,packet} from '../dist/discipline-ui.mjs';
import {attachContext,impactReasons} from '../dist/workflow-profile.mjs';
import {freezeWorkflow} from '../dist/studio-vault.mjs';
import {caseFiles} from '../dist/studio-case-package.mjs';
import {zip} from '../dist/delivery-pack.mjs';

const help='Usage: node scripts/studio-local-run.mjs (--input WORKSPACE.json | --sample PROFILE) --out NEW-DIR [--one-step] [--resume]\n'+
 'Profiles: '+Object.keys(lanes).join(', ')+'\n'+
 'A deterministic, local draft only. No external sources, model calls, purchases, physical tests or fabrication approvals.';
const digest=x=>createHash('sha256').update(x).digest('hex');
function args(a){
 const r={};
 for(let i=0;i<a.length;i++){
  const k=a[i];
  if(!['--input','--out','--sample','--resume','--one-step','--help'].includes(k)||Object.hasOwn(r,k))throw Error('Unknown or repeated option: '+k);
  if(['--input','--out','--sample'].includes(k)){if(!a[i+1]||a[i+1].startsWith('--'))throw Error('Missing value for '+k);r[k]=a[++i];}
  else r[k]=true;
 }
 if(!r['--help']&&(!r['--out']||Boolean(r['--sample'])===Boolean(r['--input'])))throw Error(help);
 return r;
}
const content=x=>JSON.stringify(x,null,2)+'\n';
async function copyAtomic(path,body){
 const tmp=join(dirname(path),'.'+randomUUID()+'.tmp');
 try{await writeFile(tmp,body,{flag:'wx',mode:0o600});await rename(tmp,path);}finally{await unlink(tmp).catch(()=>{});}
}
function demonstration(lane){
 if(!Object.hasOwn(lanes,lane))throw Error('Choose a supported sample profile.');
 const v=lane==='mechanical'?fixtureBrief():{
  title:'Fictional offline Studio '+lanes[lane].label,
  goal:'Run the built-in bounded '+lanes[lane].label+' draft as a digital demonstration.',
  owner:'Example operator',discipline:lanes[lane].label,workType:'design',
  constraints:'Fictional demonstration: no fabrication or physical use.',acceptance:'Inspect the explicit digital checks and generated draft artifacts.'
 };
 Object.assign(v,{workflowAdapter:lane,workflowMode:'yolo',workflowRun:'inline',workflowInputs:lane==='mechanical'?briefPlate(v):{}});
 const s=hydrate(empty()),b=save(s,'brief',v.goal+'\n'+v.constraints+'\n'+v.acceptance,'Sample operator');b.briefSnapshot=v;s.brief=v;return s;
}
async function main(){
 const o=args(process.argv.slice(2));if(o['--help'])return console.log(help);
 const out=resolve(o['--out']), checkpoint=join(out,'runner-checkpoint.json'),lock=join(out,'runner-lock');
 let start,inputHash;
 if(o['--input']){
  const f=resolve(o['--input']), meta=await lstat(f);if(!meta.isFile()||meta.size>32_000_000)throw Error('Choose a regular Studio workspace JSON file under 32 MB.');
  const text=await readFile(f,'utf8');inputHash=digest(text);start=cleanImport(JSON.parse(text));
 }else{inputHash=digest('sample/1/'+o['--sample']);start=demonstration(o['--sample']);}
 if(o['--resume']){const x=await lstat(out);if(!x.isDirectory()||x.isSymbolicLink())throw Error('Choose the original real output directory.');}
 else await mkdir(out,{mode:0o700});
 const fh=await open(lock,'wx',0o600).catch(()=>{throw Error('This output directory already has a running job or a leftover lock. Confirm the prior job is stopped before clearing only its runner-lock file.');});
 let stopping=false, status='working';
 const pause=()=>{stopping=true;};
 process.on('SIGINT',pause);process.on('SIGTERM',pause);
 try{
  let s=start;
  if(o['--resume']){
   const info=await lstat(checkpoint);if(!info.isFile()||info.size>34_000_000)throw Error('Invalid runner checkpoint.');
   const cp=JSON.parse(await readFile(checkpoint,'utf8'));
   if(cp?.format!=='StudioLocalRunner/1'||cp.inputSha256!==inputHash)throw Error('Checkpoint changed or belongs to a different input. Start a new output directory.');
   s=cleanImport(cp.state);
  }
  const b=current(s,'brief');if(!b)throw Error('Save a design brief before starting a local run.');
  const v=b.briefSnapshot??s.brief??{};
  if(v.workflowRun==='reviewed'&&b.status!=='approved')throw Error('This project requires brief approval. Record it in Studio, export again and use a new output directory.');
  const savepoint=()=>copyAtomic(checkpoint,content({format:'StudioLocalRunner/1',inputSha256:inputHash,status,state:s}));
  let count=0;
  const stopped=()=>stopping||(o['--one-step']&&count>0);
  const r=validRun(s)?s.designLoop:begin(s,{allowDraft:true});
  if(r.status==='paused')r.status='running';
  await savepoint();
  while(r.status==='running'&&!stopped()&&count<28){
   const phase=r.phase;r.researchPolicy={mode:'local',brief:b.id};
   await runStep(s,r);syncHandoffs(s,r);count++;
   console.log('General:',phase,'→',r.phase,'('+r.status+')');
   await savepoint();
  }
  if(r.status==='running'&&!stopped())throw Error('General workflow exceeded the bounded step budget.');
  let w=forBrief(s,b);
  if(w&&impactReasons(s,w).length)w=null;
  if(!stopped()&&r.status==='ready'&&Object.hasOwn(lanes,v.workflowAdapter??'')&&!w){
   w=attachContext(s,makeWorkflow(b,v.workflowAdapter,'yolo',v.workflowAdapter==='mechanical'?briefPlate(v):v.workflowInputs??{}));
   s.disciplineRuns??=[];s.disciplineRuns.push(w);await savepoint();
  }
  if(w&&!stopped()&&w.status!=='complete'){
   if(w.image&&!w.referenceReviewed)throw Error('Review the external concept image in Studio before running this adapter locally.');
   w.status='running';
   while(!stopped()&&w.status==='running'){
    const {entry,complete}=await advance(w,v);w.log.push(entry);count++;
    if(complete){
     try{const out=await packet(w);Object.assign(w,await freezeWorkflow(s,w,out.files));w.checks=out.checks;w.hold=Boolean(out.hold);w.status='complete';}
     catch(err){w.log.pop();throw err;}
    }
    console.log('Engineering:',entry.label);await savepoint();
   }
  }
  if(r.status==='running'||w?.status==='running'||stopping||(stopped()&&!w&&r.status==='ready'&&Object.hasOwn(lanes,v.workflowAdapter??''))){
   status='paused';if(w?.status==='running')w.status='paused';await savepoint();console.log('Checkpointed. Repeat with --resume.');return;
  }
  if(r.pipeline?.planning&&['ready','human'].includes(r.status)&&!s.tasks.some(t=>t.planRef===r.pipeline.planning.id))copyPlanToTasks(s,r);
  status=r.status==='human'?'open-blockers':'draft-saved';await savepoint();
  await copyAtomic(join(out,'workspace-review.json'),content({format:'DesignLoopWorkspace/2',state:s}));
  await copyAtomic(join(out,'studio-project-case.zip'),zip(await caseFiles(s)));
  console.log(status+': studio-project-case.zip');
 }finally{
  process.removeListener('SIGINT',pause);process.removeListener('SIGTERM',pause);
  await fh.close();await unlink(lock).catch(()=>{});
 }
}
main().catch(err=>{console.error(err.message);process.exitCode=1;});
