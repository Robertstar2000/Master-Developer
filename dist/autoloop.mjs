import {evidenceSeeds} from './evidence-claims.mjs';
import {fabricationPDF} from './fabrication-pdf.mjs';
import {bundleManifest} from './studio-flow.mjs';
import {step} from './step-export.mjs';
import {sourceDraft} from './evidence-brief.mjs';
import {collectRequirements,pruneObjectives,engineeringHandoff,planDelivery,pipelineFiles,validatePipeline} from './pipeline.mjs';
import {researchTarget,researchLanes,lookupVisuals} from './research-target.mjs';
import {current,note,goodUrl} from './engine.mjs';
import {plate,svg,dxf,stl} from './drawings.mjs';
import {zip,docx} from './delivery-pack.mjs';
import {searchContext} from './context.mjs';

export const MAX_FIX=4;
const NOW=()=>new Date().toISOString();
const G='Workbench design loop';
const normals=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const PUBLISHED=[
 {id:'cadquery-plate',title:'CadQuery: Plate with Hole example',url:'https://cadquery.readthedocs.io/en/latest/examples.html',use:'Rectangular stock with a circular through-feature. Geometry family only; example dimensions are not requirements.'},
 {id:'nasa-verification',title:'NASA Systems Engineering Handbook',url:'https://www.nasa.gov/reference/systems-engineering-handbook/',use:'Use traceable verification; a geometry analysis is not a physical inspection or test.'}
];
const txt=v=>typeof v==='string'?v.trim():'';
const n=v=>typeof v==='number'||txt(v)!==''?Number(v):NaN;
const r4=x=>Number(x.toFixed(4));
const parseHoles=t=>txt(t).split(/\r?\n/).filter(Boolean).map(x=>x.trim().split(/[ ,;]+/).map(Number));
const key=x=>JSON.stringify(x);
const config=s=>current(s,'brief')?.briefSnapshot??s.brief??{};
const stageLabel={research:'Research',synthesis:'Requirements synthesis',objectives:'Objective selection',handoff:'Engineering handoff',concept:'Preliminary engineering',design:'Detailed engineering',assess:'Assess',pre:'Fix and reassess',science:'Science',post:'Fix and reassess after science',package:'Build package',planning:'Project planning'};
const makeQuestion=(r)=> (r.problem?.[0]?.ask||'What verified reference or measurable inputs should this design use?');
export function begin(s,{resume=false,restart=false,allowDraft=false}={}){
 const b=current(s,'brief');if(!b||(b.status!=='approved'&&!(allowDraft&&b.status==='draft')))return null;
 const old=s.designLoop;
 if(!restart&&old?.brief===b.id&&old.recordId===s.id&&(!resume||!['human','paused','error'].includes(old.status)&&!(old.status==='ready'&&!old.pipeline?.planning)))return old;
 if(old){
  s.loopHistory=(s.loopHistory??[]).filter(x=>x.id!==old.id).slice(-7);
  s.loopHistory.push({...old,status:old.status==='running'?'superseded':old.status});
 }
 const run={id:crypto.randomUUID(),recordId:s.id,brief:b.id,briefRev:b.rev,allowDraft:b.status==='draft',status:'running',phase:'research',pre:0,post:0,journal:[],problem:[],started:NOW(),records:[],candidate:null,science:null};
 s.designLoop=run;note(s,'Automated design loop started for '+b.status+' brief r'+b.rev);return run;
}
export function validRun(s,r=s.designLoop){const b=current(s,'brief');return !!r&&r.recordId===s.id&&b?.id===r.brief&&(b.status==='approved'||(b.status==='draft'&&r.allowDraft===true));}
function log(r,phase,summary,detail='',extra={}){r.journal.push({phase:stageLabel[phase]||phase,summary,detail,at:NOW(),...extra});}
function sourceRecords(s,words){
 const hits=searchContext(s,words,12);
 const documents=new Map([...(s.studio?.drawings||[]),...(s.wiki?.notes||[]),...(s.sources||[])].map(x=>[x.id,x]));
 return hits.filter(x=>['evidence','note','file','drawings'].includes(x.kind)).slice(0,4).map(x=>{
  const d=documents.get(x.id),url=goodUrl(d?.url||'')||null;
  return {id:x.id,title:x.title,use:x.snippet.slice(0,350),url,status:x.kind==='evidence'?x.status:'Workspace record; applicability not independently verified'};
 });
}
function lookup(s,r,query){
 const found=sourceRecords(s,query);
 const before=new Set(r.records.map(x=>x.id));for(const x of found)if(!before.has(x.id))r.records.push(x);
 return found;
}
function reference(c){
 const raw=txt(c.loopAnalog),url=goodUrl(c.loopAnalogUrl||'');
 const values=raw?raw.split(/[ ,;]+/).map(Number):[];
 if(values.length!==3||values.some(x=>!Number.isFinite(x)||x<0.5||x>2000)||!url)return null;
 const rawHoles=txt(c.loopAnalogHoles),parsed=parseHoles(rawHoles);
 const holes=Boolean(rawHoles)&&parsed.length<=16&&parsed.every(x=>x.length===3&&x.every(Number.isFinite)&&x[0]>=0&&x[0]<=values[0]&&x[1]>=0&&x[1]<=values[1]&&x[2]>0&&x[2]<=Math.min(values[0],values[1]))?parsed:null;
 return {url,values,holes};
}
function shape(c){
 if(c.loopType!=='plate')return null;
 const ref=c.loopSeed==='on'?reference(c):null;
 const read=(field,i)=>txt(c[field])?n(c[field]):ref?.values[i]??NaN;
 return {title:txt(c.loopPart)||'Flat mounting plate',partNo:txt(c.loopPart)||'DL-PLATE',material:txt(c.loopMaterial),w:read('loopW',0),h:read('loopH',1),t:read('loopT',2),tol:n(c.loopTol),web:n(c.loopWeb),holes:txt(c.loopHoles)?parseHoles(c.loopHoles):ref?.holes??[]};
}
function authorizedShift(c){
 const language=[c.constraints,c.acceptance,c.goal].filter(Boolean).join(' ');
 if(/\b(?:do not|never|must not|cannot)\s+(?:move|relocate|shift|change)\s+(?:the\s+)?(?:hole|through-hole)|\b(?:fixed|frozen)\s+(?:hole|through-hole)/i.test(language))return 0;
 return n(c.loopShift);
}
function controllingConflict(c,p){
 const limits=[c.constraints,c.acceptance].filter(Boolean).join('\n');
 const mismatches=[];
 for(const m of limits.matchAll(/\b(width|depth|thickness)\s*(?:must be|must equal|shall be|shall equal|=|:)\s*(\d+(?:\.\d+)?)\s*mm\b/gi)){
  const x=({width:'w',depth:'h',thickness:'t'})[m[1].toLowerCase()];
  if(Math.abs(p[x]-Number(m[2]))>1e-8)mismatches.push(m[1]+' in the brief text is '+m[2]+' mm; the structured candidate is '+p[x]+' mm.');
 }
 return mismatches;
}
function pattern(c){
 const original=shape(c);if(!original)return {nominal:null,invalid:false};
 const nums=[original.w,original.h,original.t,original.tol,original.web];
 return {nominal:original,invalid:!nums.every(Number.isFinite)||original.holes.length>16||original.holes.some(x=>x.length!==3||!x.every(Number.isFinite))};
}
function geometry(p){return plate({...p,holes:p.holes.map(x=>x.join(',')).join('\n')});}
export function webMargin(p){
 let margin=null;
 for(const [i,[x,y,d]] of p.holes.entries()){
  const edge=Math.min(x,p.w-x,y,p.h-y)-d/2-p.web-2*p.tol;
  margin=margin===null?edge:Math.min(margin,edge);
  for(const [a,b,e] of p.holes.slice(0,i))margin=Math.min(margin,Math.hypot(x-a,y-b)-(d+e)/2-p.web-3*p.tol);
 }
 return margin===null?null:r4(margin);
}
function compare(p,c){
 const raw=txt(c.loopAnalog);if(!raw)return {status:'No dimensioned analogue supplied; no similarity claim.'};
 const a=reference(c);
 if(!a)return {status:'Analogue not usable: needs a public source URL and three positive dimensions.'};
 if(!p)return {...a,status:'Reference recorded; candidate geometry unavailable.'};
 const {values,holes}=a;
 const holeOffsets=holes&&holes.length===p.holes.length?p.holes.map((hole,i)=>[r4(Math.hypot(hole[0]-holes[i][0],hole[1]-holes[i][1])),r4(hole[2]-holes[i][2])]):null;
 return {...a,delta:[p.w,p.h,p.t].map((x,i)=>r4(x-values[i])),outlineRatioDelta:r4(p.w/p.h-values[0]/values[1]),holeOffsets,status:'Compared against owner-entered reference measurements, not independently verified.'};
}
function assessment(s,r,c){
 const {nominal,invalid}=pattern(c);
 const problem=[];
 const block=(id,summary,ask)=>problem.push({id,summary,ask});
 if(!nominal)block('scope','No supported design generator is selected. Evidence gaps can be assessed, but no part can be generated from this brief.','Choose the flat fixture template for a supported part, or use the FreeCAD drawing kit with your STEP model and attach the reviewed drawing as Engineering evidence.');
 else if(invalid||!nominal.material)block('inputs','The fixture geometry, tolerance or material is missing or malformed.','What stock material, nominal dimensions, tolerances and hole coordinates should govern the fixture?');
 else {
  const conflicts=controllingConflict(c,nominal);if(conflicts.length)block('brief-conflict',conflicts.join(' '),'Which controlling dimension should be kept? Revise and reapprove the brief before continuing.');
  try{geometry(r.candidate??nominal);}catch(e){block('geometry',e.message,'Can the hole centers move farther, or should the hole pattern or frozen dimensions change?');}
  const analog=compare(r.candidate??nominal,c);
  if((txt(c.loopAnalog)||c.loopSeed==='on')&&!analog.values)block('analogue',analog.status,'What are the source URL and verified width, depth and thickness for the claimed reference?');
  if(txt(c.loopMatch)){const lim=n(c.loopMatch);if(!Number.isFinite(lim)||lim<0||!analog.delta)block('match-input','Matching tolerance requires a valid reference and a nonnegative limit.','Which verified reference and maximum envelope difference should govern?');else if(analog.delta.some(x=>Math.abs(x)>lim))block('match','A frozen candidate dimension exceeds the approved analogue match tolerance.','Should the approved candidate envelope or the reference-match tolerance change?');}
 }
 const open=s.blockers.filter(b=>b.status!=='closed');
 if(open.length)block('owner-blocks',open.length+' existing project blocker(s) remain open: '+open.map(x=>x.title).join('; ').slice(0,450),'What new evidence can close the existing recorded blocker(s)?');
 const p=r.candidate;
 return {problem,margin:p&&(!invalid)?webMargin(p):null,analogue:compare(p,c)};
}
function variant(p,angle,fraction,maxShift){
 const unit=normals[angle%normals.length],len=Math.hypot(...unit);
 const center=[p.w/2,p.h/2];
 return {...p,holes:p.holes.map(([x,y,d],i)=>{
  const dx=angle===0?Math.sign(center[0]-x):angle===1?Math.sign(center[0]-x):unit[0]*(i%2?-1:1)/len;
  const dy=angle===0?Math.sign(center[1]-y):angle===1?0:unit[1]*(i%2?-1:1)/len;
  const l=Math.max(1,Math.hypot(dx,dy)),shift=fraction*maxShift;
  return [r4(x+dx*shift/l),r4(y+dy*shift/l),d];
 })};
}
function shiftOK(nominal,p,max){return p.holes.every((x,i)=>Math.hypot(x[0]-nominal.holes[i][0],x[1]-nominal.holes[i][1])<=max+1e-8);}
function trial(c,r){
 const {nominal,invalid}=pattern(c), shift=authorizedShift(c);
 if(!r.problem.some(x=>x.id==='geometry')||!nominal||invalid||!nominal.material||!Number.isFinite(shift)||shift<=0||shift>10||!nominal.holes.length){
  return {status:'not run',hypothesis:'Bounded changes could increase the minimum geometric clearance.',detail:'No authorized, measurable geometry change for a meaningful comparison. No experiment or passing result claimed.',candidates:[]};
 }
 const base=webMargin(r.candidate??nominal);
 const candidates=[.35,.6,.8,1].flatMap(f=>normals.map((_,i)=>variant(nominal,i,f,shift))).filter(p=>shiftOK(nominal,p,shift)).map(p=>({p,score:webMargin(p)})).sort((a,b)=>b.score-a.score);
 const distinct=candidates.filter((x,i,a)=>a.findIndex(y=>key(y.p.holes)===key(x.p.holes))===i).filter(x=>x.score>base);
 return {status:'simulated',hypothesis:'Moving hole centers within the approved budget can increase minimum material clearance.',detail:'Same metric for baseline and 32 bounded proposals. This is geometry screening only, not holdout or physical testing.',baseline:base,evaluated:candidates.length,best:distinct[0]?.score??null,candidates:distinct.slice(0,4).map(x=>x.p)};
}
const beforeQueries=['dimensional source interface','similar reference geometry','material tolerance clearance','inspection verification'];
const afterQueries=['science results','acceptance constraints','manufacturing evidence','review decision'];
const methods=['Quarter-budget centering','Half-budget horizontal centering','Balanced diagonal offsets','Three-quarter-budget diagonal offsets'];
function fix(s,r,c,isPost){
 const i=isPost?++r.post:++r.pre;const inSlot=(isPost?afterQueries:beforeQueries)[i-1];
 const modelHint=r.recoveryHints?.at(-1);
 const found=lookup(s,r,[inSlot,modelHint?.lookup].filter(Boolean).join(' ').slice(0,520));
 const {nominal,invalid}=pattern(c);const shift=authorizedShift(c);
 let attempted=null;
 if(r.problem.some(x=>x.id==='geometry')&&nominal&&!invalid&&nominal.material&&Number.isFinite(shift)&&shift>0&&shift<=10){
  if(isPost)attempted=r.science?.candidates?.[i-1]??null;
  else attempted=variant(nominal,i-1,[.25,.5,.65,.75][i-1],shift);
  if(attempted&&!shiftOK(nominal,attempted,shift))attempted=null;
 }
 if(attempted){
  const a=webMargin(attempted),b=webMargin(r.candidate??nominal);
  if(a===null||b===null||a>b)r.candidate=attempted;
 }
 const a=assessment(s,r,c);
 r.problem=[...a.problem,...(r.executionGaps??[])].slice(0,10);r.margin=a.margin;r.analogue=a.analogue;
 log(r,isPost?'post':'pre','Attempt '+i+' of '+MAX_FIX+': '+(isPost?'Apply science evidence and recheck':methods[i-1]),[found.length+' matching local record(s) for '+inSlot+'.',attempted?'Evaluated a proposed hole pattern.':'Reviewed evidence and constraints; no applicable geometry change.',a.problem.length?a.problem.map(x=>x.summary).join(' '):'No remaining automated design blocker.'].join(' '),{margin:a.margin,blockers:a.problem.map(x=>x.id),sources:found.map(x=>x.id),proposal:attempted?.holes??null});
 if(!r.problem.length)r.phase='package';
 else if(i===MAX_FIX&&isPost){r.question=makeQuestion(r);r.phase='planning';}
 else if(i===MAX_FIX)r.phase='science';
}
export function advance(s){
 const r=s.designLoop;if(r?.status!=='running')return false;
 if(!validRun(s,r)){r.status='superseded';return false;}
 const c=config(s);
 const boundProfile=['bracket','enclosure','electrical','filter','process','thermal','instrument'].includes(c.workflowAdapter);
 const planOnly=c.loopType!=='plate'&&(boundProfile||['research','execution'].includes(c.workType));
 r.pipeline??={};
 if(!r.pipeline.engineering&&['design','assess','pre','science','post','package','planning'].includes(r.phase)){
  r.pipeline.research=collectRequirements(s,r,c);
  r.pipeline.objectives=pruneObjectives(r.pipeline.research,{hasTemplate:c.loopType==='plate'});
  r.pipeline.engineering=engineeringHandoff(r.pipeline.research,r.pipeline.objectives);
 }
 switch(r.phase){
 case 'research':{
  const target=researchTarget(s);r.target=target;
  const saved=current(s,'research');
  const seeds=c.loopType==='plate'?[...PUBLISHED]:[PUBLISHED[1]];
  r.records=seeds.map(x=>({...x,status:'Published method/reference, not a geometry match'}));
  if(saved&&!saved.automation&&['draft','approved'].includes(saved.status)&&saved.briefRef===r.brief&&saved.from===r.brief){
   r.records.push({id:saved.id,title:'Saved Research · r'+saved.rev,use:saved.body.slice(0,3600),status:'Owner research evidence; verify claims against cited originals',kind:'Research handoff'});
  }
  for(const x of evidenceSeeds(s,r.brief))if(!r.records.some(y=>y.id===x.id))r.records.push(x);
  const ref=reference(c);if(ref)r.records.push({id:'owner-analogue',title:'Reference drawing supplied with the approved brief',url:ref.url,use:'Source of owner-entered envelope and hole geometry; visual comparison is based on these inputs, not automated drawing extraction.',status:'Owner-supplied geometry',kind:'Visual reference'});
  const lanes=researchLanes(s,target);
  for(const [name,items] of Object.entries(lanes))for(const x of items.slice(0,4))if(!r.records.some(y=>y.id===x.id))r.records.push({id:x.id,title:x.title,url:x.url,use:x.excerpt||'Check the original source for relevance.',status:name==='visuals'?'Matching visual reference':'Matching specification evidence',thumb:x.thumb||null,kind:x.sourceType||null});
  lookup(s,r,[c.title,c.goal,c.loopPart].filter(Boolean).join(' ').slice(0,800));
  const owner=(s.wiki?.notes||[]).filter(x=>x.title==='Owner guidance for design loop').slice(-2);for(const x of owner)if(!r.records.some(y=>y.id===x.id))r.records.push({id:x.id,title:x.title,use:x.body.slice(0,800),status:'Owner evidence; does not override the approved geometry'});
  log(r,'research','Loaded the brief as the target and looked for specs and visual references',r.records.map(x=>x.title).join('; '),{sources:r.records.map(x=>x.id)});
  r.phase='synthesis';break;
 }
 case 'synthesis':{
  const d=collectRequirements(s,r,c);r.pipeline.research=d;
  r.evidenceBrief=sourceDraft(r);
  log(r,'synthesis','Compiled cited engineering requirements and visual references',d.requirements.length+' requirements or candidates and '+d.images.length+' visual references. '+d.rule);
  r.phase='objectives';break;
 }
 case 'objectives':{
  const o=pruneObjectives(r.pipeline.research,{hasTemplate:c.loopType==='plate'});r.pipeline.objectives=o;
  log(r,'objectives','Branched, scored, and pruned objective hypotheses',o.selected.map(x=>x.label).join('; ')+'. No experiment was run or required for this stage.');
  r.phase='handoff';break;
 }
 case 'handoff':{
  const h=engineeringHandoff(r.pipeline.research,r.pipeline.objectives);
  if(r.evidenceBrief){h.evidenceDraft={status:r.evidenceBrief.status,primary:r.evidenceBrief.primary??null,contextRefs:r.evidenceBrief.contextRefs??[],proposedCheck:r.evidenceBrief.proposal??null};}
  if(r.pipeline.modelDrafts?.objectives?.status==='draft')h.objectiveAdvice=r.pipeline.modelDrafts.objectives;
  r.pipeline.engineering=h;
  log(r,'handoff','Passed objectives and requirements to Engineering',h.controls.length+' controlling brief requirements, '+h.candidates.length+' advisory research candidates, '+h.images.length+' visual references.');
  if(planOnly){r.workflowOnly=boundProfile?'discipline':c.workType;log(r,'handoff','Scoped the run to the requested outcome',boundProfile?'The selected discipline adapter handles the native deliverable; the general loop does not invent substitute geometry.':'No fabrication geometry requested. A physical test is planned and recorded separately.');r.phase='planning';}
  else r.phase='concept';
  break;
 }
 case 'concept':{
  const h=r.pipeline.engineering;
  r.pipeline.concept={id:r.id+':concept',from:h.id,objective:h.targets[0]?.id??null,designFamily:c.loopType==='plate'?'Flat non-load-critical fixture plate':'No supported geometry template',requirements:h.controls.map(x=>x.id),status:'draft'};
  log(r,'concept','Completed preliminary engineering screen',r.pipeline.concept.designFamily+'. No outside requirement overrides the brief.');
  r.phase='design';break;
 }
 case 'design':{
  const {nominal,invalid}=pattern(c);r.candidate=!invalid&&nominal?.material?nominal:null;
  log(r,'design',r.candidate?'Prepared nominal candidate from approved inputs':'No defensible geometry candidate',r.candidate?(c.loopSeed==='on'?'Used expressly approved reference values for blank geometry, preserving explicit dimensions.':'Preserved dimensions from the brief and recorded assumptions; no substitute dimensions invented.'):'A generic model is not substituted for missing geometry, material, or a supported template.');
  r.phase='assess';break;
 }
 case 'assess':{const a=assessment(s,r,c);Object.assign(r,a);log(r,'assess',a.problem.length?'Found design blockers':'Geometry passed automated screening',a.problem.map(x=>x.summary).join(' ')||'Envelope and through-hole clearance validated. Physical verification remains planned.',{margin:a.margin});r.problem=[...a.problem,...(r.executionGaps??[])].slice(0,10);r.phase=r.problem.length?'pre':'package';break;}
 case 'pre':fix(s,r,c,false);break;
 case 'science':{r.science=trial(c,r);log(r,'science','Science pass: '+r.science.status,r.science.hypothesis+' '+r.science.detail,{baseline:r.science.baseline??null,evaluated:r.science.evaluated??0,best:r.science.best??null});r.phase='post';break;}
 case 'post':fix(s,r,c,true);break;
 case 'package':{
  const a=assessment(s,r,c);r.problem=[...a.problem,...(r.executionGaps??[])].slice(0,10);if(r.problem.length){if(r.post===MAX_FIX){r.question=makeQuestion(r);r.phase='planning';break;}r.phase=r.pre===MAX_FIX?'post':'pre';break;}
  r.output={at:NOW(),part:geometry(r.candidate),title:r.candidate.title,partNo:r.candidate.partNo,material:r.candidate.material,brief:c.goal,acceptance:c.acceptance,constraints:c.constraints,analogue:a.analogue,margin:a.margin,rev:r.briefRev};
  log(r,'package','Build-and-test draft compiled','Dimensioned drawing, browser-generated STEP solid, bill of material, build sequence, inspection plan and evidence. No physical test or release approval.');
  r.phase='planning';break;
 }
 case 'planning':{
  const p=planDelivery(r,c);r.pipeline.planning=p;
  log(r,'planning','Generated delivery work breakdown and ran the readiness check',p.stageResults.map(x=>x.name+': '+x.status).join('; ')+'. '+p.actions);
  r.status=r.output||r.workflowOnly&&!r.problem.length?'ready':'human';r.finished=NOW();
  if(r.status==='human')r.question=makeQuestion(r);
  note(s,r.output?'Automated design and planning drafts ready for review.':r.workflowOnly&&r.status==='ready'?'Requested workflow and evidence drafts ready for review.':'Automated plan documents the open engineering decision.');break;
 }
 default:r.status='error';r.question='The saved run had an unknown step. Restart it after review.';
 }
 return r.status==='running';
}
export function retainStepGap(s,phase){
 const r=s.designLoop;if(!validRun(s,r)||r.status!=='running')return false;
 const name=stageLabel[phase]||'Workspace step';
 const gap={id:'step-'+phase,summary:name+' could not complete from the available data.',ask:'Supply or review the evidence needed for '+name.toLowerCase()+'.'};
 r.executionGaps??=[];
 if(!r.executionGaps.some(x=>x.id===gap.id)&&r.executionGaps.length<8)r.executionGaps.push(gap);
 r.problem=[...r.problem.filter(x=>x.id!==gap.id),gap].slice(0,10);
 log(r,phase,'Open step blocker','Continued with independent draft work. No successful result was inferred.');
 if(phase==='research'){r.target??=researchTarget(s);r.phase='synthesis';}
 else if(phase==='synthesis'){r.phase='planning';}
 else if(phase==='objectives'||phase==='handoff'||phase==='concept'||phase==='design'||phase==='assess'){r.phase='pre';}
 else if(phase==='pre'){r.pre=Math.min(MAX_FIX,r.pre+1);r.phase=r.pre===MAX_FIX?'science':'pre';}
 else if(phase==='science'){r.science={status:'not run',hypothesis:'No accepted numerical test.',detail:'The analysis could not be completed.',candidates:[]};r.phase='post';}
 else if(phase==='post'){r.post=Math.min(MAX_FIX,r.post+1);r.phase=r.post===MAX_FIX?'planning':'post';}
 else if(phase==='planning'){
  r.pipeline??={};r.pipeline.planning={id:r.id+':planning',basedOn:r.pipeline?.engineering?.id??null,stageResults:[{name:'Delivery readiness',status:'Blocked',evidence:'Automatic planning could not be verified.'}],tasks:[{id:'P01',name:'Collect the missing planning inputs',after:[],status:'Needs input',owner:'Unassigned',proof:'No plan was certified.',requirements:[]}],issues:r.problem.map(x=>({id:x.id,summary:x.summary,decision:x.ask})),schedule:'No dates inferred.',actions:'Human review pending.'};r.status='human';r.question=makeQuestion(r);r.finished=NOW();
 }
 else r.phase='planning';
 return true;
}
const escape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function runMarkdown(r){
 const o=r.output,a=r.analogue||{};
 const evidence=r.records.map(x=>'- '+x.title+(x.url?' ('+x.url+')':'')+' — '+x.use).join('\n')||'No evidence captured.';
 const base=['# '+(o?.title||'Design loop review'),'','Brief revision '+r.briefRev+' · '+r.status+' · '+(r.finished??r.started),'## Evidence',evidence,'## Design comparison',a.status||'Not assessed.',a.delta?'Candidate minus reference, mm (width / depth / thickness): '+a.delta.join(' / '):'',a.holeOffsets?'Matched hole order: center distance and diameter difference (mm) '+JSON.stringify(a.holeOffsets):'', '## Run log',...r.journal.map(x=>'- '+x.phase+': '+x.summary+'. '+x.detail)];
 if(!o)return [...base,'## Human guidance needed',r.question||'Run not completed.'].join('\n\n');
 const {w,h,t,tol,web,holes}=o.part;
 const spec=['## Design brief objective',o.brief||'Not recorded','## Requirements and limitations',o.acceptance||'No narrative acceptance recorded.',o.constraints||'No narrative constraints recorded.','Width '+w+' mm × depth '+h+' mm × thickness '+t+' mm. General linear tolerance ±'+tol+' mm. Minimum web '+web+' mm. Narrative acceptance criteria require review; only the explicit geometry was automatically checked.','Hole coordinates are from the lower-left origin of the upper view. '+(holes.map((x,i)=>'H'+(i+1)+': X '+x.x+' mm, Y '+x.y+' mm, diameter '+x.d+' mm through').join('; ')||'No holes.'),'## Bill of material','1 × '+o.material+' rectangular stock blank; obtain stock and certificate to the required material condition. No fasteners or mating parts included.','## Prototype build sequence','1. Verify stock against the material identification and drawing revision. 2. Cut or machine the blank to the released dimensions. 3. Establish the datum corner, locate and create each through-hole, deburr and clean. 4. Inspect the finished part against the drawing before use. Confirm shop-specific fixturing and process with a qualified reviewer.','## Inspection and test plan — not run','Verify caliper calibration before measuring width, depth and thickness. Check each hole diameter with suitable pin gauges and coordinate location against the datum. Verify any mating fit on a benign mock-up. Record drawing revision, instrument, measured value, date and disposition. No structural, flight or safety qualification was performed.','## Recorded analysis','Computed minimum web surplus: '+(o.margin===null?'not applicable without holes':o.margin+' mm')+'. Confirm drawings, manufacturing process and all use-specific requirements before release.'];
 return [...base,...spec].join('\n\n');
}
export function loopFiles(r){
 if(r.status!=='ready'||!r.output)throw Error('A build-and-test draft is not available yet.');
 const d={...r.output,body:'Deburr and inspect. Verify material condition against approved design inputs. Draft geometry only.'};
 const doc=runMarkdown(r);
 return [...pipelineFiles(r.pipeline),...(r.evidenceBrief?[['00-evidence-brief.md',r.evidenceBrief.body]]:[]),['design.md',doc],['design.docx',docx(doc)],['plate.pdf',fabricationPDF(d)],['plate.svg',svg(d)],['plate.dxf',dxf(d)],['plate.stl',stl(d)],['plate.step',step(d)],['plate-parameters.json',JSON.stringify({format:'DesignLoopDrawing/1',drawing:d},null,2)],['run-evidence.json',JSON.stringify(r,null,2)],['inspection-log.csv','check,nominal_or_limit,measured,units,instrument,date,disposition\nwidth,'+d.part.w+',,mm,,,NOT RUN\ndepth,'+d.part.h+',,mm,,,NOT RUN\nthickness,'+d.part.t+',,mm,,,NOT RUN\n'+d.part.holes.flatMap((h,i)=>['H'+(i+1)+' X,'+h.x,'H'+(i+1)+' Y,'+h.y,'H'+(i+1)+' diameter,'+h.d]).map(x=>x+',,mm,,,NOT RUN').join('\n')+'\n']];
}
export function loopArchive(r){return zip(loopFiles(r));}
export async function tracedArchive(r){const files=loopFiles(r);const manifest=await bundleManifest(r,files);return zip([...files,['manifest.json',JSON.stringify(manifest,null,2)]]);}
export function comparisonSVG(r){
 const p=r.candidate,a=r.analogue;if(!p||!a?.values)return '';
 const [w,h]=a.values;const sc=Math.min(100/Math.max(w,p.w),55/Math.max(h,p.h));
 if(![w,h,p.w,p.h,sc].every(Number.isFinite)||sc<=0)return '';
 const top=({w,h},ox,holes)=>'<rect x="'+ox+'" y="'+(73-h*sc)+'" width="'+w*sc+'" height="'+h*sc+'"/>'+holes.map(([x,y,d])=>'<circle cx="'+(ox+x*sc)+'" cy="'+(73-y*sc)+'" r="'+d*sc/2+'"/>').join('');
 return '<svg viewBox="0 0 245 87" role="img" aria-label="Same-scale reference and candidate top views" class="loop-comparison" xmlns="http://www.w3.org/2000/svg"><g fill="none" stroke="currentColor" stroke-width=".8">'+top({w,h},7,a.holes||[])+top(p,129,p.holes)+'</g><g font-size="6" fill="currentColor"><text x="7" y="10">'+escape(a.holes?'Reference':'Reference outline only')+'</text><text x="129" y="10">Candidate</text></g></svg>';
}
export function runSummary(r){
 return {brief:r.brief,briefRev:r.briefRev,researchTarget:r.target??null,evidenceBrief:r.evidenceBrief??null,publicResearch:r.publicResearch??null,pipeline:r.pipeline??null,status:r.status,phase:r.phase,pre:r.pre,post:r.post,problem:r.problem,science:r.science?{status:r.science.status,detail:r.science.detail}:null,records:r.records,artifact:r.output?{partNo:r.output.partNo,part:r.output.part}:null,question:r.question,journal:r.journal};
}

export async function liveResearch(r,c,{request=fetch}={}){
 const q=txt(c.loopPublicQuery).slice(0,160);
 if(c.loopShare!=='on'||!q)return;
 const u=new URL('https://api.crossref.org/works');u.search=new URLSearchParams({'query.bibliographic':q,rows:'4',select:'DOI,title'});
 try{
  const res=await request(u,{signal:AbortSignal.timeout(9000),credentials:'omit',referrerPolicy:'no-referrer'});
  if(!res.ok)throw Error('Crossref unavailable');
  const j=await res.json();const list=Array.isArray(j.message?.items)?j.message.items.slice(0,4):[];
  let count=0;
  for(const x of list){
   const doi=txt(x?.DOI),title=txt(x?.title?.[0]).slice(0,300);
   if(!title||!/^10\.[0-9]{4,9}\/[\w.\-()/:;]+$/i.test(doi))continue;
   if(r.records.some(z=>z.id==='doi:'+doi))continue;
   r.records.push({id:'doi:'+doi,title,url:'https://doi.org/'+doi,use:'Publication metadata only. Check full source and applicability before using any design values.',status:'Unreviewed lead'});count++;
  }
  log(r,'research',count+' public literature lead(s) recorded','Only the expressly approved public query was sent. No geometry or match was inferred from publication metadata.');
 }catch{
  log(r,'research','Public lookup unavailable','Continued with saved project evidence and published method references. No missing information was fabricated.');
 }
}
export function validateRun(r){
 if(!r||typeof r!=='object'||typeof r.id!=='string'||typeof r.recordId!=='string'||typeof r.brief!=='string'||!Number.isInteger(r.briefRev)||!['ready','running','paused','human','superseded','error'].includes(r.status)||!(r.phase in stageLabel)||!Array.isArray(r.journal)||!Array.isArray(r.records)||!Array.isArray(r.problem)||r.journal.length>90||r.records.length>80||r.problem.length>10||JSON.stringify(r).length>750000||![r.pre,r.post].every(x=>Number.isInteger(x)&&x>=0&&x<=MAX_FIX))throw Error('Invalid automated design run in backup.');
 if(r.journal.some(x=>!x||typeof x.summary!=='string'||typeof x.detail!=='string')||r.records.some(x=>!x||typeof x.title!=='string'||typeof x.use!=='string')||r.problem.some(x=>!x||typeof x.summary!=='string'))throw Error('Malformed automated design evidence in backup.');
 for(const p of [r.candidate,...(Array.isArray(r.science?.candidates)?r.science.candidates:[])].filter(Boolean)){
  if(!p||![p.w,p.h,p.t,p.tol,p.web].every(Number.isFinite)||!Array.isArray(p.holes)||p.holes.length>16||p.holes.some(x=>!Array.isArray(x)||x.length!==3||!x.every(Number.isFinite)))throw Error('Invalid saved loop geometry.');
 }
 validatePipeline(r.pipeline);
 if(r.evidenceBrief&&(!['model','model-selected','source-only'].includes(r.evidenceBrief.status)||r.evidenceBrief.brief!==r.brief||typeof r.evidenceBrief.body!=='string'||r.evidenceBrief.body.length>12000))throw Error('Invalid model evidence brief in backup.');
 if(r.workflowOnly!==undefined&&(!['research','execution','discipline'].includes(r.workflowOnly)||r.output||r.candidate))throw Error('Invalid scoped workflow.');
 if(r.status==='ready'&&(!r.output||!r.candidate)&&!(r.workflowOnly&&r.pipeline?.planning&&!r.problem.length))throw Error('Missing automated design output.');
}

export async function liveVisualResearch(r,c,options){
 const q=txt(c.loopPublicVisual).slice(0,160);
 if(c.loopShareVisual!=='on'||!q)return;
 try{
  const items=await lookupVisuals(q,options);
  for(const x of items)if(!r.records.some(y=>y.url===x.url))r.records.push({id:'visual:'+x.url.split('=').at(-1),title:x.title,url:x.url,use:x.description+' · Check the original file and its license. No dimensions inferred.',status:'Visual reference lead',kind:'Visual reference',thumb:x.thumb});
  log(r,'research',items.length+' public image lead(s) recorded','Only the approved public image query was sent to Wikimedia Commons.');
 }catch{log(r,'research','Public image lookup unavailable','Continued with matching saved visual references. No image match was assumed.');}
}
