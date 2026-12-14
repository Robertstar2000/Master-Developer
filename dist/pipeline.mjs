import {compareClaims} from './evidence-claims.mjs';
import {MODEL_TASKS,stageDraftMarkdown} from './stage-model.mjs';
import {goodUrl} from './engine.mjs';
const cut=(v,n=2400)=>typeof v==='string'?v.trim().slice(0,n):'';
const clip=(x,n)=>cut(x,n);
const entries=(s)=>cut(s,12000).split(/(?:\r?\n|;\s+|[.!?]\s+(?=[A-Z]))/).map(x=>x.replace(/^\s*(?:[•*-]\s+|\d+[.)]\s+)/,'').trim()).filter(Boolean);
const norm=s=>cut(s).toLowerCase().replace(/[^a-z0-9.]+/g,' ').trim();
const explicit=s=>/(?:(?:\d+(?:\.\d+)?)\s*(?:mm|cm|m|kg|g|n|pa|w|v|°c|h|%)\b|\bm[234568]\b)/i.test(s);
const pictures=s=>/visual|image|photo|drawing reference/i.test(s||'');
const method={title:'NASA Systems Engineering Handbook: requirements and verification practice',url:'https://www.nasa.gov/reference/systems-engineering-handbook/'};
const thought={title:'Yao et al., Tree of Thoughts (2023)',url:'https://arxiv.org/abs/2305.10601'};
const fields=[['loopW','Width','mm'],['loopH','Depth','mm'],['loopT','Thickness','mm'],['loopTol','General linear tolerance, ±','mm'],['loopWeb','Minimum material web','mm']];
function reqKey(title){
 const t=norm(title);
 const found=[...new Set(t.match(/\b(?:width|depth|height|thickness|material|tolerance)\b/g)||[])];
 return found.length===1?found[0]:'';
}
export function collectRequirements(s,r,c){
 const t=r.target??{id:r.brief,revision:r.briefRev,title:c.title,goal:c.goal,constraints:c.constraints,acceptance:c.acceptance};
 const baseline=s.records.find(x=>x.id===r.brief)?.status==='approved'?'Approved brief':'Saved draft brief';
 const sources=[{id:'BRIEF',title:baseline+' r'+r.briefRev,url:null,note:t.title||'Design brief'},{id:'METHOD',...method,note:'Method only; not a source of geometry.'}];
 const addSource=x=>{const id='S'+String(sources.length-1).padStart(2,'0');sources.push({id,title:clip(x.title,220),url:goodUrl(x.url)||null,note:clip(x.use,450),sourceId:x.id||null,provider:x.provider??null});return id;};
 const linkByRecord=new Map(),images=[],requirements=[],seen=new Set(),briefKeys=new Map();
 const push=(text,{authority,source,check,label,priority='candidate',status,sourceRecordId=null})=>{
  if(!cut(text)||requirements.length>=64)return;
  const fingerprint=authority+'|'+norm(text);if(seen.has(fingerprint))return;seen.add(fingerprint);
  requirements.push({id:(authority==='brief'?'BR-':'RS-')+String(requirements.length+1).padStart(2,'0'),text:clip(text,900),label,authority,priority,status,check,source,sourceRecordId});
 };
 const addBrief=(text,label,check,k)=>{push(text,{authority:'brief',source:'BRIEF',priority:'controlling',status:'controlling',check,label});if(k)briefKeys.set(k,requirements.at(-1)?.id);};
 if(cut(t.goal))addBrief(t.goal,'Design objective','Review design against the stated use and scope.');
 for(const x of entries(t.constraints).slice(0,10))addBrief(x,'Design constraint','Review against the original constraint; record supporting evidence.',reqKey(x));
 for(const x of entries(t.acceptance).slice(0,10))addBrief(x,'Acceptance criterion',explicit(x)?'Plan an inspection, test, or analysis with the stated value.':'Define a measurable verification method; do not invent a threshold.',reqKey(x));
 if(c.loopType==='plate'){
  for(const [k,name,unit] of fields)if(cut(String(c[k]??''))){
   const key=k==='loopTol'?'tolerance':reqKey(name);
   addBrief(name+' '+c[k]+' '+unit+'.',name,'Inspection, with a calibrated instrument.',key);
  }
  if(cut(c.loopMaterial))addBrief('Use '+c.loopMaterial+' stock.','Stock material','Verify stock and material condition with supplier record.','material');
  if(cut(c.loopHoles))addBrief(c.loopHoles.replace(/\s*\n\s*/g,'; '),'Nominal through-hole X, Y and diameter in mm','Inspect holes against datum and the allowed movement in this brief.');
  if(cut(String(c.loopShift??'')))addBrief('Maximum authorized hole center movement '+c.loopShift+' mm.','Hole-center movement limit','Compare with the original pattern.');
  if(c.loopSeed==='on'&&cut(c.loopAnalog))addBrief('Use approved reference '+c.loopAnalog+' mm only for blanks in the candidate geometry.','Reference seeding','Recheck the reference before manufacture.');
 }
 for(const rec of (r.records??[]).slice(0,70)){
  if(!rec?.title)continue;
  const ref=addSource(rec);
  linkByRecord.set(rec.id,ref);
  if(pictures(rec.status)||rec.thumb||rec.kind==='Visual reference'){
   images.push({title:clip(rec.title,220),source:ref,url:goodUrl(rec.url)||null,thumb:rec.thumb??null,sourceId:rec.id,caption:clip(rec.use,320)||'Inspect the source for context, scale and reuse terms.'});
  }
 }
 if(c.workflowAdapter&&c.workflowInputs&&typeof c.workflowInputs==='object'&&c.workflowAdapter!=='mechanical'){
  for(const [name,value] of Object.entries(c.workflowInputs).slice(0,18)){
   if(String(value).trim()==='')continue;
   const unit=/C$/.test(name)?'°C':/Mm$/.test(name)?'mm':/Ohm$/.test(name)?'Ω':/Hz$/.test(name)?'Hz':/Nf$/.test(name)?'nF':/KgH$/.test(name)?'kg/h':/m2K$/i.test(name)?'W/(m²·K)':/WmK$/.test(name)?'W/(m·K)':/M2$/.test(name)?'m²':/W$/.test(name)?'W':/Pct$/.test(name)?'%':/V$/.test(name)?'V':'';
   addBrief(name.replace(/([A-Z])/g,' $1').trim()+': '+value+(unit?' '+unit:'')+'.','Controlled profile input','Check the exact units and screen before deriving the selected discipline package.');
  }
 }
 const prior=(s.studio?.requirements??[]),superseded=new Set(prior.map(x=>x.supersedes).filter(Boolean));
 for(const p of prior.filter(x=>!superseded.has(x.id)).slice(0,16)){
  const tag=linkByRecord.get(p.id)||addSource({id:p.id,title:p.title,url:goodUrl(p.source),use:p.source});
  const key=reqKey(p.title)||reqKey(p.body),override=briefKeys.get(key);
  push(p.body,{authority:'research',source:tag,sourceRecordId:p.id,label:p.title,check:'Confirm applicability and verification with the source or its reviewer.',status:override?'brief takes priority over '+override:'candidate from the workspace register'});
 }
 const conflicts=compareClaims(s,r.brief);
 for(const rec of (r.records??[]).slice(0,60)){
  if(rec.claim){
   const cl=rec.claim, over=briefKeys.get(reqKey(cl.number?.parameter??cl.title)), contradiction=conflicts.some(x=>x.a===cl.id||x.b===cl.id);
   push(rec.use,{authority:'research',source:linkByRecord.get(rec.id)||'METHOD',sourceRecordId:rec.id,label:cl.title,check:'Verify source locator, conditions, method and applicability.',
    status:over?'brief takes priority over '+over:contradiction?'conflicting evidence; reconcile before use':'reviewable '+cl.kind+' candidate; not adopted'});
   continue;
  }
  if(Array.isArray(rec.measurements)&&rec.provider==='Crossref'){
   for(const m of rec.measurements.slice(0,3)){
    const k=reqKey(m),over=briefKeys.get(k);
    push('Reported by the source abstract: '+m+'. Check applicability before adopting a value.',{authority:'research',source:linkByRecord.get(rec.id)||'METHOD',sourceRecordId:rec.id,label:'Published measurement candidate',check:'Confirm parameter, method and units in the original publication.',status:over?'brief takes priority over '+over:'candidate; not adopted'});
   }
   continue;
  }
  if(/Unreviewed lead|Visual reference|Published method|metadata|look up|Owner-supplied geometry/i.test((rec.status||'')+' '+(rec.use||'')))continue;
  if(!/spec|evidence|approved|observed|derived|register|source record/i.test(rec.status||''))continue;
  for(const x of entries(rec.use).filter(y=>explicit(y)&&/\bshall\b|\bmust\b|maximum|minimum|nominal|tolerance|dimension/i.test(y)).slice(0,3)){
   const key=reqKey(x),over=briefKeys.get(key);
   push(x,{authority:'research',source:linkByRecord.get(rec.id)||'METHOD',sourceRecordId:rec.id,label:'Source-derived candidate',check:'Check exact units, revision, applicability and page before adoption.',status:over?'brief takes priority over '+over:'candidate; not adopted'});
  }
 }
 return {id:r.id+':research',brief:r.brief,revision:r.briefRev,target:t,requirements,sources,images,conflicts,selection:r.publicResearch??null,rule:baseline+' controls this draft run. Research candidates and conflicts never alter controlling requirements automatically.'};
}
export function pruneObjectives(h,{hasTemplate=false}={}){
 const mandatory=h.requirements.filter(x=>x.authority==='brief');
 const pending=h.requirements.filter(x=>x.authority!=='brief'&&!x.status.includes('takes priority'));
 const covered=mandatory.map(x=>x.id),visual=h.images.find(x=>x.url),hasRef=Boolean(visual);
 const target=clip(h.target?.goal,220)||clip(h.target?.title,150)||'the stated design objective';
 const criterion=clip(mandatory.find(x=>x.label==='Acceptance criterion')?.text,170)||'the stated acceptance criteria';
 const firstLimit=clip(mandatory.find(x=>x.label==='Design constraint')?.text,130);
 const evidence=hasRef?clip(visual.title,100):'a dimensioned comparable design';
 const base={id:'B',label:'Brief-first design',hypothesis:'A design can satisfy this objective without overriding the brief: '+target,retains:covered,trace:1};
 const candidates=[
  {...base,id:'B1',parent:'B',label:'Meet the brief with a verifiable design',hypothesis:'A design constrained to the approved inputs can achieve the stated purpose without relying on unconfirmed reference dimensions.',outcome:'Deliver the design for “'+target+'” and document how to verify “'+criterion+'”.',assumes:0,trace:2,fit:hasTemplate?2:1},
  {...base,id:'B2',parent:'B',label:'Use comparable designs as references',hypothesis:'A reference may reduce uncertainty about the objective without replacing approved dimensions: '+evidence+'.',outcome:'Compare candidate specifications and visual features against '+evidence+' while preserving '+(firstLimit?'“'+firstLimit+'”.':'the approved brief.'),assumes:hasRef?0:2,trace:hasRef?2:1,fit:hasTemplate?2:1},
  {...base,id:'B3',parent:'B',label:'Resolve uncertainty before committing geometry',hypothesis:'Committing geometry before defining a measurable check risks an unbuildable or unverifiable result.',outcome:'For “'+target+'”, resolve missing geometry or acceptance evidence before declaring the design ready; preserve the approved requirements.',assumes:0,trace:2,fit:hasTemplate?1:3},
  {id:'R1',parent:'R',label:'Copy a precedent instead of the brief',hypothesis:'Existing designs are faster to reproduce.',outcome:'Replace the controlling design inputs with a reference configuration.',retains:covered.slice(0,-1),assumes:3,trace:0,fit:0,hardConflict:true},
  {id:'N1',parent:'N',label:'Optimize new performance first',hypothesis:'An unconfirmed performance target might be worthwhile.',outcome:'Introduce an unspecified performance target before establishing the baseline.',retains:covered.slice(0,-1),assumes:4,trace:0,fit:0,hardConflict:true}
 ];
 const scored=candidates.map(x=>{
  const viable=!x.hardConflict&&covered.every(id=>x.retains.includes(id));
  return {...x,score:viable?x.trace*3+x.fit*4-x.assumes*3:null,reason:!viable?'Pruned: overrides or drops a controlling brief requirement.':x.assumes?'Penalized: comparable source not yet captured.':'Preserves all controlling requirements; ranked for traceability and feasibility.'};
 });
 const sorted=scored.filter(x=>x.score!==null).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
 return {id:h.id+':objectives',method:'Tree-of-Thoughts-style deterministic branch, hard-prune, score, and retain. Not an LLM or an experiment.',source:thought,
  scoring:'3 × traceability + 4 × feasibility − 3 × unconfirmed assumptions; any brief override is pruned first.',
  roots:[base,{id:'R',label:'Reference replaces the brief'},{id:'N',label:'Novel performance takes priority'}],
  candidates:scored,selected:sorted.slice(0,2).map((x,i)=>({id:x.id,label:x.label,outcome:x.outcome,rank:i+1,requirements:x.retains})),openResearch:pending.map(x=>x.id),experiment:'Not needed for objective selection'};
}
export function engineeringHandoff(h,objectives){
 return {id:h.id+':engineering',brief:h.brief,research:h.id,objectiveRecord:objectives.id,targets:objectives.selected,
  controls:h.requirements.filter(x=>x.authority==='brief'),candidates:h.requirements.filter(x=>x.authority!=='brief'),images:h.images,sources:h.sources,
  precedence:h.rule,release:'Draft working handoff. No approvals or measured test results implied.'};
}
export function planDelivery(r,c){
 const p=r.pipeline??{}, h=p.engineering, human=!r.output||Boolean(r.executionGaps?.length), owner=clip(c.owner,140)||'Unassigned';
 const issues=(r.problem||[]).map(x=>({id:x.id,summary:x.summary,decision:x.ask}));
 const reqs=(h?.controls??[]).map(x=>x.id);
 const row=(id,name,after,status,proof,requirements=[])=>({id,name,after,status,owner,proof,requirements});
 const mode=r.workflowOnly;
 const tasks=mode?[
  row('P01','Review the charter, decision owner and acceptance criteria',[],'Owner review pending',h?.id??'No handoff',reqs),
  row('P02',mode==='research'?'Verify citations and compare candidate explanations':'Confirm deliverables, dependencies and resources',['P01'],'Owner review pending',p.research?.id??'No evidence register',reqs),
  row('P03',mode==='research'?'Pin a protocol and its decision rule before collecting data':'Review schedule logic, risks and decision triggers',['P02'],'Not started',mode==='research'?'No experimental data recorded by this run':'Durations and commitments require owner inputs',reqs),
  row('P04',mode==='research'?'Collect authorized evidence and review against the protocol':'Authorize execution and compare outcomes to the plan',['P03'],'Not started','Human decision and independent review required',reqs)
 ]:[
  row('P01','Baseline the approved brief and cited requirements',[],h?'Draft generated':'Needs input',h?.id??'No engineering handoff',reqs),
  row('P02','Review objectives, reference applicability, and research conflicts',['P01'],'Owner review pending',p.objectives?.id??'No objective record',reqs),
  row('P03',human?'Close geometry and evidence blockers':'Review generated drawings, stock, and interfaces',['P02'],human?'Blocked':'Owner review pending',human?issues.map(x=>x.id).join(', '):'Draft drawing package',reqs),
  row('P04','Plan and authorize prototype build',['P03'],'Not started','No order, fabrication, or external action was performed',reqs),
  row('P05','Build prototype, inspect it, and record independent evidence',['P04'],'Not started','Test/inspection plan only; measurements not recorded'+(h?.evidenceDraft?.proposedCheck?'. Review suggested check: '+h.evidenceDraft.proposedCheck:''),reqs),
  row('P06','Review measured results and disposition the release',['P05'],'Not started','Independent acceptance required',reqs)
 ];
 return {id:r.id+':planning',basedOn:h?.id??null,stageResults:[{name:'Work breakdown and dependencies',status:'Generated',evidence:'Predecessors and requirement links assigned in P01–P06.'},{name:'Risk and decision register',status:'Generated',evidence:issues.length+' unresolved engineering blocker(s) and '+(h?.candidates??[]).length+' research candidate(s) logged.'},{name:'Execution readiness check',status:mode&&!issues.length?'Draft checked':human?'Blocked':'Draft checked',evidence:mode?'Workflow draft only; no experiment or execution authorized by the app.':human?'No approved geometry for build.':'Draft engineering package present; build and test authorization still required.'}],
  modelAdvice:Object.entries(p.modelDrafts??{}).filter(([key,v])=>Object.hasOwn(MODEL_TASKS,key)&&v?.status==='draft').map(([stage,v])=>({stage,proposedCheck:v.nextCheck,citations:v.citations})),
  tasks,issues,sequence:tasks.map(x=>x.id),schedule:'Dependencies only. Dates and durations are not assumed.',actions:'No people were assigned externally, purchases made, physical tests performed, or releases authorized.'};
}
const outList=(a)=>a.length?a.join('\n'):'None recorded.';
export function pipelineFiles(p={}){
 const h=p.research,o=p.objectives,e=p.engineering,x=p.planning;
 if(!h)return [];
 const table=h.requirements.map(r=>'- **'+r.id+' '+r.label+'** ['+r.source+'] ('+r.status+'): '+r.text+' Verification: '+r.check);
 const refs=h.sources.map(s=>'- ['+s.id+'] '+(s.url?'['+s.title+']('+s.url+')':s.title)+' — '+s.note);
 const photos=h.images.map(a=>'- '+(a.url?'['+a.title+']('+a.url+')':a.title)+' ['+a.source+'] — '+a.caption);
 return [
  ...(p.modelDrafts&&Object.keys(p.modelDrafts).length?[['05-qwen-stage-drafts.md',stageDraftMarkdown(p)]]:[]),
  ['01-research-requirements.md','# Research requirements · Brief r'+h.revision+'\n\n'+h.rule+'\n\n'+(h.selection?h.selection.status+'\n\n'+outList(h.selection.lanes.map(v=>'- '+v.name+': '+v.accepted+' selected from '+v.seen+' · '+v.status))+'\n\n':'')+outList(table)+'\n\n## Images and drawings\n\n'+outList(photos)+'\n\n## Sources\n\n'+outList(refs)],
  ...(o?[['02-objectives.md','# Prioritized objectives\n\n'+o.method+'\n\n[Method reference]('+o.source.url+')\n\n'+o.scoring+'\n\n'+outList(o.selected.map(y=>'- '+y.rank+'. '+y.label+': '+y.outcome+' ('+y.requirements.join(', ')+')'))+'\n\n## Pruning record\n\n'+outList(o.candidates.map(y=>'- '+y.label+' · '+(y.score??'pruned')+' · '+y.reason))]]:[]),
  ...(e?[['03-engineering-handoff.json',JSON.stringify(e,null,2)]]:[]),
  ...(x?[['04-delivery-plan.md','# Project planning and execution readiness\n\n'+x.schedule+' '+x.actions+'\n\n'+outList(x.stageResults.map(y=>'- '+y.name+': '+y.status+' · '+y.evidence))+'\n\n## Work breakdown\n\n'+outList(x.tasks.map(y=>'- '+y.id+' '+y.name+' ('+y.status+'). After: '+(y.after.join(', ')||'none')+'. Decision owner: '+y.owner+'. '+y.proof))+'\n\n## Open decisions\n\n'+outList(x.issues.map(y=>'- '+y.summary+' '+y.decision))],['04-delivery-plan.json',JSON.stringify(x,null,2)]]:[])
 ];
}

export function validatePipeline(p){
 if(p===undefined||p===null)return;
 if(!p||typeof p!=='object'||Array.isArray(p))throw Error('Invalid saved design pipeline.');
 const arrays=(obj,keys)=>keys.every(k=>Array.isArray(obj[k])&&obj[k].length<=100&&obj[k].every(x=>x!==null&&typeof x==='object'));
 const id=x=>x&&typeof x==='object'&&typeof x.id==='string';
 if(p.research&&(!id(p.research)||!arrays(p.research,['requirements','sources','images'])))throw Error('Invalid cited requirements in backup.');
 if(p.objectives&&(!id(p.objectives)||!arrays(p.objectives,['roots','candidates','selected'])||p.objectives.selected.some(x=>!Array.isArray(x.requirements))))throw Error('Invalid objective record in backup.');
 if(p.engineering&&(!id(p.engineering)||!arrays(p.engineering,['targets','controls','candidates','images','sources'])))throw Error('Invalid engineering handoff in backup.');
 if(p.modelDrafts&&(!p.modelDrafts||typeof p.modelDrafts!=='object'||Array.isArray(p.modelDrafts)||Object.entries(p.modelDrafts).some(([k,v])=>!Object.hasOwn(MODEL_TASKS,k)||!v||!['draft','skipped'].includes(v.status)||(v.status==='draft'?typeof v.analysis!=='string'||v.analysis.length>550||typeof v.nextCheck!=='string'||v.nextCheck.length>360||!Array.isArray(v.references)||v.references.length>5||v.references.some(x=>!x||typeof x.id!=='string'||typeof x.title!=='string')||!Array.isArray(v.citations):typeof v.reason!=='string'||v.reason.length>250))))throw Error('Invalid model stage suggestions in backup.');
 if(p.planning&&(!id(p.planning)||!arrays(p.planning,['stageResults','tasks','issues'])||p.planning.tasks.some(x=>!Array.isArray(x.after))))throw Error('Invalid planning record in backup.');
}
