import {current,STAGES} from './engine.mjs';
import {latest,matrix,rows} from './studio.mjs';

export const TRACKS=[['integrated','Design and research together'],['design','Engineering design and prototype'],['research','Scientific research and experiments'],['execution','Project execution and delivery']];
export const GUIDES=[
 ['Engineering verification and validation','https://www.nasa.gov/reference/system-engineering-handbook-appendix/','Trace each requirement to an inspection, analysis, demonstration or test. A checked design is not a validated use case.'],
 ['Design of experiments','https://www.itl.nist.gov/div898/handbook/pri/section3/pri3.htm','Record the outcome, control conditions, confounders, decision rule and run order before collecting data.'],
 ['Schedule logic','https://www.gao.gov/products/gao-16-89g','Link deliverables to predecessors, owners and evidence of completion. Do not infer dates without duration and dependency data.']
];
export function studioStatus(s,valid){
 const brief=current(s,'brief'), r=valid?s.designLoop:null;
 const b=brief?.briefSnapshot??s.brief??{}, track=TRACKS.some(([id])=>id===b.workType)?b.workType:'integrated';
 const blockers=(s.blockers??[]).filter(x=>x.status!=='closed'), risks=latest(s,'risks').filter(x=>x.status!=='closed');
 const req=matrix(s), checks=req.filter(x=>x.v?.result==='pass').length;
 const handoffs=STAGES.map(x=>({id:x.id,name:x.name,status:current(s,x.id)?.status??'not started'}));
 const approved=handoffs.filter(x=>x.status==='approved').length;
 const supported=b.loopType==='plate', hasGeometry=!!r?.output&&r.status==='ready';
 const packageReady=hasGeometry?'Geometry screened. Draft files available.':r?.pipeline?.planning?'Workflow draft available. No geometry generated.':'No current package.';
 let next;
 if(!brief)next=['Start with a brief','stage','brief'];
 else if(r?.status==='running')next=['See live progress','loop'];
 else if(r?.status==='paused')next=['Resume the loop','loop-continue'];
 else if(r?.status==='error')next=['See what stopped the run','loop'];
 else if(r?.status==='human')next=['Review blockers and guide the loop','loop'];
 else if(!r)next=['Run this brief','loop-start'];
 else if(track==='research')next=['Open scientific notebook','studio-direct','science'];
 else if(track==='execution')next=['Open delivery plan','delivery'];
 else if(hasGeometry)next=['Inspect the engineering package','loop'];
 else next=['Review the draft workflow','loop'];
 return {brief,r,track,blockers,risks,req,checks,handoffs,approved,supported,hasGeometry,packageReady,next,protocols:latest(s,'protocols'),datasets:rows(s,'datasets'),tasks:s.tasks||[],sourceCount:r?.pipeline?.research?.sources?.length??0,requirements:r?.pipeline?.research?.requirements?.filter(x=>x.authority==='brief')??[]};
}
const bytes=x=>x instanceof Uint8Array?x:x instanceof ArrayBuffer?new Uint8Array(x):new TextEncoder().encode(x);
export async function bundleManifest(r,files){
 const hashes=await Promise.all(files.map(async ([name,content])=>{
  const b=bytes(content), hash=new Uint8Array(await crypto.subtle.digest('SHA-256',b));
  return {name,bytes:b.byteLength,sha256:Array.from(hash,v=>v.toString(16).padStart(2,'0')).join('')};
 }));
 return {format:'DesignLoopFabricationManifest/1',run:r.id,brief:r.brief,revision:r.briefRev,part:r.output.partNo,stlCoordinateUnits:'mm (STL is unitless; set import to mm)',state:'DRAFT_NOT_RELEASED',physicalVerification:'not performed by this run',files:hashes};
}
export function fixtureBrief(){
 return {title:'Fixture plate (build package sample)',goal:'Design a non-load-bearing desktop fixture plate with two through holes.',owner:'Sample operator',discipline:'Mechanical Engineering',constraints:'Fictional example, for digital verification only. No external lookups or physical release.',acceptance:'Verify drawing, CAD and mesh dimensions and compare both hole centers and diameters.',workType:'design',loopType:'plate',loopPart:'DEMO-FIXTURE-01',loopMaterial:'6061-T6 aluminum',loopW:'88',loopH:'42',loopT:'4',loopTol:'0.2',loopWeb:'2',loopShift:'0',loopHoles:'13,12,4.5\n68,28,7',loopLocalOnly:'on'};
}

// Materialize a reviewed local task draft, never scheduling or assigning it externally.
export function copyPlanToTasks(s,r){
 const plan=r?.pipeline?.planning, brief=current(s,'brief');
 if(!plan?.id||r.recordId!==s.id||r.brief!==brief?.id||!['ready','human'].includes(r.status))throw Error('There is no completed plan for the current brief.');
 if(s.tasks.some(x=>x.planRef===plan.id))throw Error('This plan is already on the task board.');
 if(!plan.tasks.length||plan.tasks.length>60||s.tasks.length+plan.tasks.length>600)throw Error('Task board capacity or plan size exceeded.');
 const ids=new Map(),seen=new Set();
 for(const t of plan.tasks){
  if(!t?.id||ids.has(t.id)||!Array.isArray(t.after)||!t.after.every(k=>seen.has(k)))throw Error('Task dependencies must refer to earlier tasks in the plan.');
  ids.set(t.id,crypto.randomUUID());seen.add(t.id);
 }
 const local=plan.tasks.map(t=>({id:ids.get(t.id),title:t.name,owner:t.owner==='Unassigned'?'':t.owner||'',duration:'',due:'',last:'',status:t.status==='Blocked'?'blocked':'planned',source:'Draft plan for brief r'+r.briefRev+' · '+t.id,planRef:plan.id,briefRef:r.brief,sourceTask:t.id,dependsOn:t.after.map(k=>ids.get(k))}));
 s.tasks.push(...local);return local;
}
