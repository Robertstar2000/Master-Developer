// Project checkpoint indexes identify versions and decisions; they are not
// workspace backups, proof of file bytes, or a cross-device synchronization service.
import {STAGES,dependencies} from './engine.mjs';

const FORMAT='DesignLoopProjectCheckpoint/1', DIFF='DesignLoopSelectiveRebuild/1';
const cap=1200, edgesCap=9000, historyCap=180, maxText=2000;
const kinds=new Set(['stage','design-run','pipeline','discipline-run','artifact','source','note','record','cad-packet','task','execution-baseline','blocker','trial','correction']);
const stages=new Set([...STAGES.map(x=>x.id),'science','all']);
const stamp=()=>new Date().toISOString(), arr=x=>Array.isArray(x)?x:[];
const text=(x,len=maxText)=>typeof x==='string'?x.trim().slice(0,len):'';
const validId=x=>typeof x==='string'&&x.length<=260&&/^[\w:.-]+$/.test(x);
const id=x=>validId(x)?x:null;
const validTime=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().replace('.000Z','Z')===x.replace('.000Z','Z');
const date=x=>validTime(x)?x:null;
const str=(x,len)=>typeof x==='string'&&x.length<=len;
const hashShape=/^[a-f0-9]{64}$/;
const stage=x=>stages.has(x)?x:null;
const nrev=x=>Number.isSafeInteger(x)&&x>=0?x:null;
const safeJSON=x=>JSON.stringify(x,(_k,v)=>typeof v==='bigint'?String(v):v);
const bytes=x=>new TextEncoder().encode(x);
const stable=(x,depth=0)=>{
 if(depth>22)throw Error('Project record nesting is too deep to index safely.');
 if(x===null||['string','boolean','number'].includes(typeof x))return x;
 if(Array.isArray(x)){if(x.length>4000)throw Error('A record contains too many entries to index safely.');return x.map(v=>stable(v,depth+1));}
 if(typeof x==='object'){
  const keys=Object.keys(x).sort();if(keys.length>500)throw Error('A record contains too many fields to index safely.');
  return Object.fromEntries(keys.filter(k=>x[k]!==undefined&&!['constructor','prototype','__proto__'].includes(k)).map(k=>[k,stable(x[k],depth+1)]));
 }
 return null;
};
async function hash(x){
 const s=safeJSON(stable(x));if(s.length>2_000_000)throw Error('A project record exceeds the checkpoint indexing limit.');
 const b=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes(s)));
 return Array.from(b,q=>q.toString(16).padStart(2,'0')).join('');
}
function activeRecord(s,at){return arr(s.records).find(x=>x?.id===s.active?.[at]);}
const catalog=[
 ['research','research','Evidence and requirements'],['objectives','develop','Objective pruning'],['engineering','engineer','Engineering handoff'],['concept','engineer','Preliminary assessment'],['planning','review','Delivery plan']
];
const genericStage=x=>stage(x)||'all';
const titleOf=x=>text(x?.title||x?.name||x?.id,220);
const latestIds=xs=>{const old=new Set(xs.map(x=>x?.supersedes));return new Set(xs.filter(x=>x&&!old.has(x.id)).map(x=>x.id));};
function inputs(s){
 const nodes=new Map(), edges=[], seenEdges=new Set(), active=Object.fromEntries(STAGES.map(x=>[x.id,id(s.active?.[x.id])]));
 const brief=id(activeRecord(s,'brief')?.id), run=s.designLoop?.brief===brief&&brief?id(s.designLoop?.id):null;
 const add=(node,data)=>{
  if(!validId(node.id))throw Error('A project item has no valid identifier.');
  if(nodes.has(node.id))throw Error('Two project items have the same identifier: '+node.id);
  if(nodes.size>=cap)throw Error('This project exceeds the '+cap+' record checkpoint limit. Export a workspace archive or remove irrelevant copies first.');
  nodes.set(node.id,{row:{id:node.id,kind:node.kind,stage:genericStage(node.stage),slot:node.slot??null,title:text(node.title,220),status:text(node.status,80),current:!!node.current,revision:nrev(node.revision),supersedes:id(node.supersedes)},data});
 };
 const edge=(down,up,relation,strength='direct')=>{
  if(!validId(down)||!validId(up)||down===up)return;
  const key=JSON.stringify([down,up,relation,strength]);if(seenEdges.has(key))return;
  if(edges.length>=edgesCap)throw Error('The project dependency count exceeds the checkpoint limit.');
  seenEdges.add(key);edges.push({down,up,relation,strength});
 };
 for(const r of arr(s.records)){
  const focus=stage(r?.stage), isCurrent=active[focus]===r?.id;
  add({id:r?.id,kind:'stage',stage:focus,slot:isCurrent?'stage:'+focus:null,current:isCurrent,title:STAGES.find(x=>x.id===focus)?.name??'Handoff',status:r?.status,revision:r?.rev,supersedes:r?.supersedes},
   {body:r?.body,briefSnapshot:r?.briefSnapshot,from:r?.from,brief:r?.briefRef,automation:r?.automation?.artifact,author:r?.author});
  edge(r.id,r.from,'preceding handoff');edge(r.id,r.briefRef,'controlling brief');
  edge(r.id,r.automation?.artifact,'generated draft');
  // Context snapshots pin everything in view, not an assertion of reliance.
  for(const k of arr(r.wikiRefs).slice(0,160))if(k!==r.from&&k!==r.briefRef&&k!==r.automation?.artifact)edge(r.id,k,'context present at save','reference');
 }
 for(const x of arr(s.sources)){
  add({id:x?.id,kind:'source',stage:x?.stage,title:titleOf(x),status:x?.kind,current:true},
   {title:x?.title,url:x?.url,note:x?.note,kind:x?.kind,brief:x?.briefRef});
  if(x.briefRef)edge(x.id,x.briefRef,'research brief');
 }
 const wiki=s.wiki??{}, latestNotes=latestIds(arr(wiki.notes));
 for(const x of arr(wiki.notes))add({id:x?.id,kind:'note',stage:x?.stage,title:titleOf(x),status:'saved',current:latestNotes.has(x.id),revision:x.rev,supersedes:x.supersedes},{title:x.title,body:x.body,stage:x.stage});
 for(const x of arr(wiki.files))add({id:x?.id,kind:'artifact',stage:x?.stage,title:x?.name,status:'file',current:true},{name:x.name,summary:x.summary,type:x.type,data:x.data});
 const allRuns=[...arr(s.loopHistory).filter(x=>x?.id!==s.designLoop?.id),...(s.designLoop?[s.designLoop]:[])];
 for(const r of allRuns){
  const cur=r?.id===run;
  add({id:r?.id,kind:'design-run',stage:'develop',slot:cur?'design-run':null,title:'Design loop',status:r?.status,current:cur,revision:r?.briefRev},
   {brief:r?.brief,phase:r?.phase,policy:r?.researchPolicy});
  edge(r.id,r.brief,'controlling brief');
  const p=r.pipeline??{};
  for(const [key,place,title] of catalog)if(p[key]?.id){
   add({id:p[key].id,kind:'pipeline',stage:place,slot:cur?'pipeline:'+key:null,title,status:'draft',current:cur},p[key]);
   edge(p[key].id,r.brief,'controlling brief');
  }
  if(p.research?.id)for(const k of arr(p.research.sources))edge(p.research.id,k.id,'cited research input');
  edge(p.objectives?.id,p.objectives?.research??(p.objectives?.id?.endsWith(':objectives')?p.objectives.id.slice(0,-11):p.research?.id),'cited requirements');
  edge(p.engineering?.id,p.engineering?.research??p.research?.id,'cited requirements');
  edge(p.engineering?.id,p.engineering?.objectiveRecord??p.objectives?.id,'design objectives');
  edge(p.concept?.id,p.concept?.from??p.engineering?.id,'engineering handoff');
  edge(p.planning?.id,p.planning?.basedOn??p.engineering?.id,'engineering scope');
  if(p.concept?.id)edge(p.planning?.id,p.concept.id,'assessment may inform plan','reference');
 }
 const runs=arr(s.disciplineRuns), newer=new Set(runs.map(x=>x?.supersedes));
 for(const r of runs){
  const cur=r?.brief===brief&&!r?.archived&&!newer.has(r?.id);
  add({id:r?.id,kind:'discipline-run',stage:'engineer',title:'Engineering workflow: '+text(r?.lane,40),status:r?.status,current:cur,revision:r?.rev,supersedes:r?.supersedes},
   {lane:r?.lane,brief:r?.brief,inputs:r?.inputs,parents:r?.parents,visual:r?.visual,image:r?.image});
  edge(r.id,r.brief,'controlling brief');
  for(const k of arr(r.parents))edge(r.id,typeof k==='object'?k?.id:k,'pinned engineering input');
  for(const [i,f] of arr(r.manifest?.files).entries()){
   const aid=r.id+':file:'+i;
   add({id:aid,kind:'artifact',stage:'engineer',title:f?.name,status:r.status,current:cur,revision:r.rev},
    {name:f?.name,bytes:f?.bytes,claimedSha256:f?.sha256??null});
   edge(aid,r.id,'exported from workflow');
  }
 }
 const cad=arr(s.cadPackets), recentCAD=latestIds(cad);
 for(const x of cad){
  const cur=recentCAD.has(x.id)&&x.brief===brief;
  add({id:x?.id,kind:'cad-packet',stage:'engineer',title:titleOf(x),status:'draft',current:cur,revision:Number(x.rev),supersedes:x.supersedes},
   {title:x.title,brief:x.brief,nominal:x.nominal,units:x.units,declaredArtifacts:arr(x.artifacts).map(a=>({name:a?.name,hash:a?.hash,size:a?.size,kind:a?.kind}))});
  edge(x.id,x.brief,'controlling brief');
 }
 const planRef=s.designLoop?.pipeline?.planning?.id;
 for(const t of arr(s.tasks)){
  const cur=!t?.planRef||t.planRef===planRef&&Boolean(run);
  add({id:t?.id,kind:'task',stage:'review',title:titleOf(t),status:t?.status,current:cur},
   // Progress is versioned and reported, but only a changed task definition
   // (not the transient status or last-observed timestamp) propagates rebuild.
   {title:t?.title,owner:t?.owner,due:t?.due,duration:t?.duration,depends:dependencies(t),source:t?.source,executionPriority:t?.execution?.priority,priorityRefs:t?.execution?.riskRefs,acceptanceRefs:t?.execution?.requirementRefs});
  for(const k of dependencies(t))edge(t.id,k,'task predecessor');
  edge(t.id,t.planRef,'plan work package');
  edge(t.id,t.briefRef,'controlling brief');
  for(const k of arr(t.execution?.requirementRefs))edge(t.id,k,'acceptance requirement');
  for(const k of arr(t.execution?.riskRefs))edge(t.id,k,'linked risk');
 }
 for(const x of arr(s.executionBaselines)){
  add({id:x?.id,kind:'execution-baseline',stage:'review',title:titleOf(x),status:'snapshot',current:false},x);
  edge(x.id,x.brief,'captured brief');edge(x.id,x.planRef,'captured plan');
 }
 for(const [kind,list] of Object.entries(s.studio??{})){
  if(!Array.isArray(list))continue;
  const latest=latestIds(list);
  for(const x of list){
   add({id:x?.id,kind:'record',stage:x?.stage,title:titleOf(x),status:x?.status||x?.result||kind,current:latest.has(x?.id),revision:x?.rev,supersedes:x?.supersedes},x);
   for(const k of ['requirement','protocol','baseline','blocker','brief'])edge(x.id,x[k],k+' link');
   if(x.references&&typeof x.references==='object')for(const ref of Object.values(x.references))for(const k of arr(ref))edge(x.id,k,'named design package input');
  }
 }
 for(const b of arr(s.blockers))add({id:b?.id,kind:'blocker',stage:b?.stage,title:titleOf(b),status:b?.status,current:b?.status!=='closed'},{title:b?.title,evidence:b?.evidence,resolution:b?.resolution});
 for(const t of arr(s.trials)){
  add({id:t?.id,kind:'trial',stage:'science',title:text(t?.hypothesis,220),status:t?.pass?'recorded pass':'baseline retained',current:true},t);
  edge(t.id,t.blocker,'tested blocker');
 }
 for(const c of arr(wiki.corrections)){
  add({id:c?.id,kind:'correction',stage:c?.to,title:titleOf(c),status:'recorded',current:true},
   {id:c?.id,title:c?.title,reason:c?.reason,from:c?.from,to:c?.to,affected:c?.affected});
  for(const a of arr(c.affected))edge(a,c.id,'explicit correction input');
 }
 const filtered=edges.filter(e=>nodes.has(e.down)&&nodes.has(e.up));
 const missingInputs=edges.filter(e=>nodes.has(e.down)&&!nodes.has(e.up)&&e.strength==='direct');
 return {items:[...nodes.values()],edges:filtered,missingInputs,active, brief,run};
}
function eventRows(x){return arr(x).slice(0,historyCap).flatMap(e=>date(e?.at)&&text(e?.message)?[{at:e.at,message:text(e.message)}]:[]);}
export async function captureProjectCheckpoint(state,{label='Project checkpoint',reason='Recorded project state',at=stamp()}={}){
 if(!validId(state?.id)||!date(at)||!str(label,220)||!text(label)||!str(reason,maxText)||!text(reason))throw Error('Checkpoint needs a valid project, date, title and reason.');
 const x=inputs(state);
 const nodes=await Promise.all(x.items.map(async ({row,data})=>({...row,versionSha256:await hash(data)})));
 nodes.sort((a,b)=>a.id.localeCompare(b.id));
 return {format:FORMAT,id:crypto.randomUUID(),workspace:state.id,label:text(label,220),reason:text(reason),at,brief:x.brief,run:x.run,active:x.active,nodes,edges:x.edges,missingInputs:x.missingInputs,timeline:eventRows(state.events),limits:'Indexes local records. Does not include source files, secrets, executable instructions, physical verification or cross-device sync.'};
}
const fail=()=>{throw Error('Invalid or unsupported project checkpoint.');};
export function cleanProjectCheckpoint(raw){
 const x=raw?.format===FORMAT?raw:raw?.checkpoint;
 if(!x||x.format!==FORMAT||!validId(x.id)||!validId(x.workspace)||!date(x.at)||!str(x.label,220)||!text(x.label)||!str(x.reason,maxText)||!text(x.reason)||x.brief!==null&&!validId(x.brief)||x.run!==null&&!validId(x.run)||!Array.isArray(x.nodes)||x.nodes.length>cap||!Array.isArray(x.edges)||x.edges.length>edgesCap||!Array.isArray(x.timeline)||x.timeline.length>historyCap||!x.active||Array.isArray(x.active)||typeof x.active!=='object'||Object.keys(x.active).some(k=>!STAGES.some(s=>s.id===k)))return fail();
 const fields=Object.keys(x.active);
 if(fields.some(k=>x.active[k]!==null&&!validId(x.active[k])))return fail();
 const ids=new Set(), slots=new Set();
 const nodes=x.nodes.map(n=>{
  if(!n||!validId(n.id)||ids.has(n.id)||!kinds.has(n.kind)||!stages.has(n.stage)||!str(n.title,220)||!str(n.status,80)||typeof n.current!=='boolean'||!hashShape.test(n.versionSha256)||n.revision!==null&&nrev(n.revision)===null||n.supersedes!==null&&!validId(n.supersedes)||n.slot!==null&&(!validId(n.slot)||slots.has(n.slot)))return fail();
  ids.add(n.id);if(n.slot)slots.add(n.slot);
  return {id:n.id,kind:n.kind,stage:n.stage,slot:n.slot,title:n.title,status:n.status,current:n.current,revision:n.revision,supersedes:n.supersedes,versionSha256:n.versionSha256};
 });
 if(fields.some(k=>x.active[k]!==null&&!ids.has(x.active[k]))||x.brief&&!ids.has(x.brief)||x.run&&!ids.has(x.run))return fail();
 const cleanEdge=(e,missing=false)=>{
  if(!e||!ids.has(e.down)||!validId(e.up)||!missing&&!ids.has(e.up)||e.down===e.up||!str(e.relation,140)||!['direct','reference'].includes(e.strength))return fail();
  return {down:e.down,up:e.up,relation:e.relation,strength:e.strength};
 };
 const edges=x.edges.map(e=>cleanEdge(e));
 const missingInputs=x.missingInputs??[];
 if(!Array.isArray(missingInputs)||missingInputs.length>edgesCap)return fail();
 const timeline=eventRows(x.timeline);if(timeline.length!==x.timeline.length)return fail();
 return {format:FORMAT,id:x.id,workspace:x.workspace,label:x.label,reason:x.reason,at:x.at,brief:x.brief,run:x.run,active:Object.fromEntries(fields.map(k=>[k,x.active[k]])),nodes,edges,missingInputs:missingInputs.map(e=>cleanEdge(e,true)),timeline,limits:'Local version index; checkpoint import does not execute or replace a workspace.'};
}
const order=new Map(STAGES.map((x,i)=>[x.id,i]));
const typeLabel={stage:'Regenerate draft stage handoff',pipeline:'Recompute pipeline artifact',task:'Review task and prerequisites',artifact:'Regenerate derived export only',record:'Review linked record revision','discipline-run':'Fork the engineering workflow','design-run':'Prepare a new draft run'};
const inventoryHash=x=>hash({active:x.active,brief:x.brief,run:x.run,nodes:x.nodes.map(n=>[n.id,n.versionSha256,n.status,n.current]),edges:x.edges});
function descend(seed,links){
 const direct=new Map(), weak=new Map();
 for(const e of links){
  const target=e.strength==='direct'?direct:weak;
  if(!target.has(e.up))target.set(e.up,[]);
  target.get(e.up).push(e);
 }
 const queue=[...seed.keys()], results=new Map(), references=new Map(), visited=new Set();
 for(let i=0;i<queue.length;i++){
  const key=queue[i];if(visited.has(key))continue;visited.add(key);
  const origin=seed.get(key)??results.get(key)?.causedBy??key;
  for(const e of direct.get(key)??[]){
   if(!results.has(e.down))results.set(e.down,{causedBy:origin,via:e.up,relation:e.relation});
   if(!visited.has(e.down))queue.push(e.down);
  }
  for(const e of weak.get(key)??[])if(!references.has(e.down))references.set(e.down,{causedBy:origin,via:e.up,relation:e.relation});
 }
 return {results,references};
}
export async function previewSelectiveRebuild(state,checkpoint,{focusIds=null}={}){
 const prior=cleanProjectCheckpoint(checkpoint);
 if(prior.workspace!==state?.id)throw Error('Compare only with a checkpoint from the same project.');
 const now=await captureProjectCheckpoint(state,{label:'Current local inventory',reason:'Non-mutating change preview'});
 const prev=new Map(prior.nodes.map(n=>[n.id,n])), next=new Map(now.nodes.map(n=>[n.id,n]));
 const bySlot=new Map(now.nodes.filter(x=>x.slot&&x.current).map(x=>[x.slot,x.id]));
 const replacements=new Map(now.nodes.filter(x=>x.supersedes&&x.current).map(x=>[x.supersedes,x.id]));
 const statusChanges=[], change=[], staleRoots=new Map(), alreadyRebuilt=new Set();
 for(const [key,old] of prev){
  const cur=next.get(key), replace=replacements.get(key)??(old.slot?bySlot.get(old.slot):null);
  if(replace&&replace!==key){if(old.current)staleRoots.set(key,key);change.push({id:key,title:old.title,kind:'superseded',replacement:replace});alreadyRebuilt.add(replace);continue;}
  if(!cur){if(old.current)staleRoots.set(key,key);change.push({id:key,title:old.title,kind:'missing'});continue;}
  if(old.versionSha256!==cur.versionSha256){
   if(old.current||cur.current)staleRoots.set(key,key);
   change.push({id:key,title:cur.title,kind:'edited-in-place'});
  }
  if(old.status!==cur.status||old.current!==cur.current){statusChanges.push({id:key,title:cur.title,previous:old.status,current:cur.status});if(old.current&&cur.current&&cur.status==='stale')staleRoots.set(key,key);}
 }
 for(const [key,cur] of next)if(!prev.has(key)){
  change.push({id:key,title:cur.title,kind:'added'});
  if(cur.kind==='correction'&&cur.current)staleRoots.set(key,key);
 }
 if(focusIds!==null){
  if(!Array.isArray(focusIds)||focusIds.length>120||focusIds.some(k=>!next.has(k)&&!prev.has(k)))throw Error('Choose known project items as change roots.');
  const selected=new Set(focusIds);
  for(const k of staleRoots.keys())if(!selected.has(k))staleRoots.delete(k);
  for(const k of focusIds)if(prev.get(k)?.current||next.get(k)?.current)staleRoots.set(k,k);
 }
 // Both snapshots support causal traversal. Following verified source links
 // honors scope boundaries; prior-only links let a vanished source be found.
 const {results,references}=descend(staleRoots,[...now.edges,...prior.edges]);
 const affected=[], reviewOnly=[];
 for(const item of now.nodes){
  if(!item.current||alreadyRebuilt.has(item.id))continue;
  const effect=results.get(item.id);
  if(effect){
   // Superseded dependencies no longer directly used are not a reason to
   // regenerate a newly reviewed item built using the replacement.
   const stillUses=now.edges.some(e=>e.down===item.id&&e.up===effect.via&&e.strength==='direct');
   if(stillUses||prev.has(item.id)&&!next.has(effect.via)){
    affected.push({id:item.id,title:item.title,kind:item.kind,stage:item.stage,...effect,recommendation:typeLabel[item.kind]??'Review linked project item'});
   }
  }else if(references.has(item.id)&&prev.has(item.id)){
   reviewOnly.push({id:item.id,title:item.title,kind:item.kind,stage:item.stage,...references.get(item.id)});
  }
 }
 const affectedIds=new Set(affected.map(x=>x.id));
 const changedIds=new Set(change.map(x=>x.id));
 const retained=now.nodes.filter(i=>i.current&&prev.has(i.id)&&!affectedIds.has(i.id)&&!changedIds.has(i.id)).map(i=>({id:i.id,title:i.title,kind:i.kind}));
 affected.sort((a,b)=>(order.get(a.stage)??99)-(order.get(b.stage)??99)||a.id.localeCompare(b.id));
 const seenEvents=new Map();
 for(const e of prior.timeline){const key=safeJSON([e.at,e.message]);seenEvents.set(key,(seenEvents.get(key)??0)+1);}
 const eventsAfter=now.timeline.filter(x=>{
  if(x.at<prior.at)return false;
  const key=safeJSON([x.at,x.message]), count=seenEvents.get(key)??0;
  if(!count)return true;
  seenEvents.set(key,count-1);return false;
 });
 return {format:DIFF,workspace:state.id,checkpoint:prior.id,checkpointAt:prior.at,generatedAt:now.at,inventorySha256:await inventoryHash(now),briefBefore:prior.brief,briefNow:now.brief,runBefore:prior.run,runNow:now.run,roots:[...staleRoots.keys()],changed:change,statusChanges,affected,reviewOnly,retained,missingInputs:now.missingInputs,earliest:affected.find(x=>order.has(x.stage))?.stage??null,eventsAfter,scope:'Preview only. No artifacts or approvals are changed. Indirect context mentions are review notes, not rebuild orders.'};
}

export async function recordRebuildDecision(state,preview,{selectedIds,reason,operator='Operator',at=stamp()}={}){
 if(preview?.format!==DIFF||preview.workspace!==state?.id||preview.briefNow!==(state.active?.brief??null)||preview.runNow!==(state.designLoop?.brief===state.active?.brief?state.designLoop?.id??null:null)||!date(at)||!str(reason,maxText)||!text(reason)||!str(operator,170)||!text(operator)||!Array.isArray(selectedIds)||!selectedIds.length||selectedIds.length>120)throw Error('Choose affected artifacts with a reason in a current project preview.');
 const now=await captureProjectCheckpoint(state,{label:'Current project inventory',reason:'Validate rebuild decision'});
 if(await inventoryHash(now)!==preview.inventorySha256)throw Error('The project changed after the preview; compare again before recording a decision.');
 const choices=new Map(arr(preview.affected).map(x=>[x.id,x]));
 if(selectedIds.some(x=>!validId(x)||!choices.has(x)))throw Error('Select only affected artifacts explicitly listed in the preview.');
 const selection=[...new Set(selectedIds)].map(x=>choices.get(x));
 return {id:crypto.randomUUID(),format:'DesignLoopRebuildDecision/1',workspace:state.id,checkpoint:preview.checkpoint,brief:preview.briefNow,run:preview.runNow,at,operator:text(operator,170),reason:text(reason),selected:selection.map(x=>({id:x.id,stage:x.stage,causedBy:x.causedBy,action:x.recommendation})),status:'proposed; no artifacts changed'};
}
const line=x=>String(x??'').replace(/[\r\n]+/g,' ');
export function checkpointFiles(checkpoint,preview=null){
 const c=cleanProjectCheckpoint(checkpoint);
 const p=preview?.format===DIFF&&preview.workspace===c.workspace&&preview.checkpoint===c.id?preview:null;
 if(preview&&!p)throw Error('The rebuild preview does not match this checkpoint.');
 const m=['# '+line(c.label),'','Captured: '+c.at,'','Reason: '+line(c.reason),'','Brief: '+(c.brief??'none'),'Run: '+(c.run??'none'),'','## Stage references',...Object.entries(c.active).map(([k,v])=>'- '+k+': '+(v??'not recorded')),'','## Event timeline',...c.timeline.map(x=>'- '+x.at+' · '+line(x.message))];
 if(p)m.push('','## Candidate changes requiring review',...(p.affected.length?p.affected.map(a=>'- '+line(a.title)+' ['+a.id+']: '+line(a.recommendation)+'; source '+a.causedBy+'.'):['- No dependent artifact was identified.']), '',p.scope);
 return [['project-checkpoint.json',JSON.stringify(c,null,2)],['checkpoint-summary.md',m.join('\n')+'\n'],...(p?[['selective-rebuild-preview.json',JSON.stringify(p,null,2)]]:[])];
}
