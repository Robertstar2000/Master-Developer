import {current,dependencies} from './engine.mjs';
import {latest,matrix} from './studio.mjs';

const oneDay=86_400_000;
const ISO=/^\d{4}-\d{2}-\d{2}$/;
const dayStamp=x=>typeof x==='string'&&ISO.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x?Date.parse(x):null;
const dayNow=()=>new Date().toISOString().slice(0,10);
const n=(x,min=0,max=36500)=>['number','string'].includes(typeof x)&&String(x).trim()!==''&&Number.isFinite(+x)&&+x>=min&&+x<=max?+x:null;
const short=x=>typeof x==='string'?x.trim().slice(0,500):'';
const unique=a=>[...new Set(a)].sort();
const round=x=>Math.round(x*1e6)/1e6;
const diff=(a,b)=>a!==null&&b!==null?Math.round((a-b)/oneDay):null;
const priority={critical:40,high:20,normal:0,low:-20};
const completeness=(req,v)=>v?.result==='pass'&&Boolean(short(v.source)&&short(v.reviewer)&&short(v.method));
const activePlan=(s,p)=>p===undefined&&s.designLoop?.brief===current(s,'brief')?.id?s.designLoop?.pipeline?.planning?.id:p;
const selected=(s,p)=>(s.tasks??[]).filter(t=>!t.planRef||t.planRef===p);
const safeAsOf=v=>{const date=dayStamp(v);if(date===null)throw Error('Enter an as-of date as YYYY-MM-DD.');return date;};
function bounds(row){
 const a=n(row.optimisticDays), b=n(row.likelyDays), c=n(row.pessimisticDays);
 return a!==null&&b!==null&&c!==null&&a<=b&&b<=c?[a,b,c]:null;
}
function normalize(t){
 const x=t.execution??{};
 return {id:String(t.id??''),title:short(t.title)||'Untitled task',owner:short(t.owner),status:['done','blocked','doing','planned','unknown'].includes(t.status)?t.status:'unknown',due:dayStamp(t.due)!==null?t.due:null,last:dayStamp(t.last)!==null?t.last:null,source:short(t.source),predecessors:unique(dependencies(t).filter(z=>typeof z==='string'&&z)),plannedDays:n(t.duration),remainingDays:n(x.remainingDays),actualStart:dayStamp(x.actualStart)!==null?x.actualStart:null,actualFinish:dayStamp(x.actualFinish)!==null?x.actualFinish:null,actualDays:n(x.actualDays),priority:Object.hasOwn(priority,x.priority)?x.priority:'normal',risks:Array.isArray(x.riskRefs)?unique(x.riskRefs.filter(y=>typeof y==='string')):[],requirements:Array.isArray(x.requirementRefs)?unique(x.requirementRefs.filter(y=>typeof y==='string')):[],threePoint:bounds(x),threePointRecorded:[x.optimisticDays,x.likelyDays,x.pessimisticDays].some(v=>v!==null&&v!==''&&v!==undefined),planRef:t.planRef??null};
}
function model(rows){
 const by=new Map(), issues=[], child=new Map(), roots=[], ordered=[];
 for(const r of rows){
  if(!r.id||by.has(r.id)){issues.push({code:'duplicate-id',task:r.id,title:r.title});continue;}
  by.set(r.id,r);child.set(r.id,[]);
 }
 for(const r of by.values()){
  if(!r.predecessors.length)roots.push(r.id);
  for(const d of r.predecessors){
   if(!by.has(d)){issues.push({code:'missing-predecessor',task:r.id,predecessor:d,title:r.title});continue;}
   child.get(d).push(r.id);
  }
 }
 // Kahn sort excludes only invalid ancestry. Ordering is deterministic.
 const count=new Map([...by.values()].map(r=>[r.id,r.predecessors.length])), queue=[...roots];
 for(let i=0;i<queue.length;i++){
  const id=queue[i];ordered.push(id);
  for(const q of child.get(id)){count.set(q,count.get(q)-1);if(!count.get(q))queue.push(q);}
 }
 const residue=[...by.keys()].filter(k=>!ordered.includes(k));
 const missingReach=new Set(), q=issues.filter(i=>i.code==='missing-predecessor').map(i=>i.task);
 for(let i=0;i<q.length;i++){const id=q[i];if(missingReach.has(id))continue;missingReach.add(id);q.push(...child.get(id));}
 for(const task of residue.filter(id=>!missingReach.has(id)))issues.push({code:'cycle-or-downstream',task,title:by.get(task).title});
 return {by,child,ordered,issues};
}
function pathSchedule(net,duration,predecessors,include=()=>true){
 const track=new Map(), missing=[], unmanaged=[];
 for(const id of net.ordered){
  const row=net.by.get(id);if(!include(row))continue;
  const d=duration(row), ds=predecessors(row).filter(k=>include(net.by.get(k)));
  if(d===null){missing.push(id);continue;}
  if(ds.some(k=>!track.has(k))){unmanaged.push(id);continue;}
  const prior=ds.sort((a,b)=>track.get(b).finish-track.get(a).finish||a.localeCompare(b))[0]??null;
  const start=prior?track.get(prior).finish:0;
  track.set(id,{start,finish:start+d,prior,d});
 }
 for(const r of net.by.values())if(include(r)&&!net.ordered.includes(r.id))unmanaged.push(r.id);
 const all=[...net.by.values()].filter(include).length;
 const complete=all>0&&all===track.size&&!net.issues.length;
 const end=[...track.keys()].filter(id=>!net.child.get(id).some(x=>track.has(x))).sort((a,b)=>track.get(b).finish-track.get(a).finish||a.localeCompare(b))[0]??null;
 const finish=complete?track.get(end).finish:null, path=[];
 if(complete)for(let id=end;id;id=track.get(id).prior)path.unshift(id);
 const late=new Map(), tasks={};
 for(const [id,span] of [...track.entries()].reverse()){
  const next=net.child.get(id).filter(k=>track.has(k));
  const latestFinish=complete?(next.length?Math.min(...next.map(x=>late.get(x).start)):finish):null;
  const latestStart=complete?latestFinish-span.d:null;
  if(complete)late.set(id,{start:latestStart});
  tasks[id]={start:round(span.start),finish:round(span.finish),days:round(span.d),slack:complete?round(Math.max(0,latestStart-span.start)):null};
 }
 return {complete,days:finish===null?null:round(finish),path,critical:complete?Object.keys(tasks).filter(id=>tasks[id].slack===0):[],missing,unmanaged,tasks};
}
function planNetwork(rows){
 const net=model(rows);
 return {net,plan:pathSchedule(net,r=>r.plannedDays,r=>r.predecessors)};
}
function scenario(net){
 const all=[...net.by.values()];
 if(!all.length||!all.every(r=>r.threePoint)||net.issues.length)return null;
 const work=(i,override=null)=>{
  const finish=new Map();let end=0;
  for(const id of net.ordered){
   const r=net.by.get(id);
   let earliest=0;for(const k of r.predecessors)earliest=Math.max(earliest,finish.get(k));
   const value=earliest+r.threePoint[id===override?2:i];finish.set(id,value);
   end=Math.max(end,value);
  }
  return end;
 };
 const likely=work(1);
 // Isolate one pessimistic assumption at a time. Parallel paths can become
 // critical; ties and combined variation are not treated as probabilities.
 const drivers=all.flatMap(r=>{
  if(r.threePoint[2]===r.threePoint[1])return [];
  const impact=round(work(1,r.id)-likely);
  return impact>0?[{id:r.id,title:r.title,owner:r.owner,addedDays:impact}]:[];
 }).sort((a,b)=>b.addedDays-a.addedDays||a.id.localeCompare(b.id)).slice(0,12);
 return {optimisticDays:round(work(0)),mostLikelyDays:round(likely),pessimisticDays:round(work(2)),drivers,
  kind:'Deterministic scenarios, not confidence levels. No correlation or resource capacity is modeled.',
  driverMethod:'Vary one task to its pessimistic input while all other tasks stay at most likely; not additive.'};
}
export function captureExecutionBaseline(state,{currentPlanId,asOf=dayNow(),name='Execution baseline'}={}){
 safeAsOf(asOf);
 const planRef=activePlan(state,currentPlanId), rows=selected(state,planRef).map(normalize);
 const {net,plan}=planNetwork(rows);
 if(!rows.length)throw Error('Log project tasks before saving an execution baseline.');
 if(!plan.complete)throw Error('Complete the dependency network and planned durations before saving a baseline.');
 return {format:'DesignLoopExecutionBaseline/1',id:crypto.randomUUID(),workspace:state.id,brief:current(state,'brief')?.id??null,planRef:planRef??null,name:short(name)||'Execution baseline',captured:asOf,tasks:rows.map(r=>({id:r.id,title:r.title,owner:r.owner,due:r.due,predecessors:r.predecessors,plannedDays:r.plannedDays,source:r.source})),plan,scenarios:scenario(net)};
}
function scopeBaseline(b,state,planRef){
 if(!b||b.format!=='DesignLoopExecutionBaseline/1')return null;
 return b.workspace===state.id&&b.brief===(current(state,'brief')?.id??null)&&b.planRef===(planRef??null)?b:null;
}
const limits=[
 'Finish-to-start dependency model only. No business calendars, availability, purchasing or resource leveling are assumed.',
 'Offsets are relative days, not promised calendar dates. Dates and measured duration are used only when entered. Use the same basis for planned and actual duration, not person-days.',
 'An ideal remaining-duration forecast is not a commitment. A blocked task can invalidate it until its wait is estimated.',
 'A recorded verification pass is evidence in the register, not approval or independent test certification.'
];
export function executionReview(state,{currentPlanId,asOf=dayNow(),baseline=null}={}){
 const stamp=safeAsOf(asOf);
 const planRef=activePlan(state,currentPlanId), rows=selected(state,planRef).map(normalize);
 const {net,plan}=planNetwork(rows);
 const sensitivity=scenario(net);
 const baselineInScope=scopeBaseline(baseline,state,planRef);
 const compare=new Map((baselineInScope?.tasks??[]).map(x=>[x.id,x]));
 const risks=latest(state,'risks').filter(x=>x.status!=='closed').map(x=>({id:x.id,title:short(x.title),owner:short(x.owner),score:n(x.score,1,25),mitigation:short(x.body)})).sort((a,b)=>(b.score??0)-(a.score??0)||a.title.localeCompare(b.title));
 const blockers=(state.blockers??[]).filter(x=>x?.status!=='closed');
 const resolvedReq=matrix(state).map(({r,v})=>({id:r.id,title:r.title,priority:r.priority,status:v?.result==='fail'?'failed':completeness(r,v)?'recorded-pass':'open',method:v?.method??null,evidence:v?.source??null,reviewer:v?.reviewer??null}));
 const reqMap=new Map(resolvedReq.map(x=>[x.id,x])), riskMap=new Map(risks.map(x=>[x.id,x]));
 const actions=[], findings=[...net.issues];
 const action=(kind,weight,title,reason,{id=null,owner='',source=''}={})=>actions.push({kind,weight,title,reason,id,owner,source});
 const before=(a,b)=>a!==null&&b!==null&&a<b;
 const taskIssues=new Set(net.issues.map(x=>x.task));
 for(const i of net.issues)action('dependency',160,'Repair task dependencies',i.code==='missing-predecessor'?'Predecessor '+i.predecessor+' is missing from the current plan.':'Duplicate task identifier, cycle or dependency downstream of a cycle.',{id:i.task,source:i.title});
 for(const req of resolvedReq){
  if(req.status==='recorded-pass')continue;
  if(req.status==='failed'&&req.priority==='must')action('verification',180,'Resolve failed must-have verification',req.title,{id:req.id,source:req.evidence||''});
  else if(req.priority==='must')action('verification',70,'Plan the outstanding must-have check',req.title,{id:req.id});
 }
 for(const risk of risks)if((risk.score??0)>=15)action('risk',85,'Review high risk: '+risk.title,risk.mitigation||'No mitigation is recorded.',risk);
 for(const b of blockers)action('blocker',82,'Resolve project blocker: '+short(b.title),short(b.evidence)||'No evidence has been recorded.',{id:b.id});
 if(baseline&&!baselineInScope)findings.push({code:'baseline-out-of-scope'});
 const projectIds=new Set(rows.map(x=>x.id));
 const missingFromCurrent=(baselineInScope?.tasks??[]).filter(x=>!projectIds.has(x.id)).map(x=>({id:x.id,title:x.title}));
 const tasks=rows.map(x=>{
  const unfinished=x.predecessors.filter(d=>net.by.get(d)?.status!=='done'), beforeTask=compare.get(x.id);
  const actualFinish=dayStamp(x.actualFinish), actualStart=dayStamp(x.actualStart);
  const due=dayStamp(beforeTask?.due??(!beforeTask?x.due:null));
  const issueCodes=[];
  const issue=(code)=>{issueCodes.push(code);findings.push({code,task:x.id,title:x.title});};
  const conflict=before(actualFinish,actualStart)||before(stamp,actualStart)||before(stamp,actualFinish);
  if(conflict){issue('actual-dates-invalid');action('reconcile',96,'Reconcile actual dates',x.title,x);}
  if(x.status==='done'&&unfinished.length){issue('done-before-predecessors');action('reconcile',97,'Check completed task’s predecessors',x.title,x);}
  if(x.actualFinish&&x.status!=='done'){issue('finish-with-open-status');action('reconcile',90,'Reconcile finish date with task status',x.title,x);}
  if(x.threePointRecorded&&!x.threePoint)issue('invalid-three-point');
  const reqs=x.requirements.map(k=>reqMap.get(k)).filter(Boolean);
  if(x.requirements.some(k=>!reqMap.has(k)))issue('requirement-link-stale-or-missing');
  const score=Math.max(0,...x.risks.map(k=>riskMap.get(k)?.score??0));
  const timing=plan.tasks[x.id]??null;
  const critical=plan.critical.includes(x.id);
  const slip=!conflict?diff(actualFinish,due):null;
  const effortBaseline=beforeTask?.plannedDays??(!baselineInScope?x.plannedDays:null);
  const variance=x.actualDays!==null&&effortBaseline!==null?round(x.actualDays-effortBaseline):null;
  let readiness='ready',reason='Predecessors are complete.';
  if(x.status==='done'){readiness='done';reason='Marked done in the task log; any linked verification remains separate.';}
  else if(taskIssues.has(x.id)){readiness='invalid';reason='Dependency links need repair.';}
  else if(x.status==='blocked'){readiness='blocked';reason='Status is blocked. Record what must happen before work can resume.';}
  else if(unfinished.length){readiness='waiting';reason='Waiting for '+unfinished.map(id=>net.by.get(id)?.title??id).join(', ')+'.';}
  else if(x.status==='unknown'){readiness='unknown';reason='Confirm task status before starting work.';}
  else if(!x.owner){readiness='unassigned';reason='Task needs an owner before it can be assigned.';}
  else if(x.status==='doing'){readiness='doing';reason='Continue named work that is already underway.';}
  if(!['done','waiting','invalid'].includes(readiness)){
   const overdue=dayStamp(x.due)!==null&&stamp>dayStamp(x.due);
   const rank=(readiness==='blocked'?78:readiness==='unknown'?62:readiness==='unassigned'?59:52)+priority[x.priority]+(critical?12:0)+(overdue?16:0)+Math.floor(score/3);
   const prefix={ready:'Start',doing:'Continue',unassigned:'Assign',blocked:'Unblock',unknown:'Confirm status of'};
   action('task',rank,prefix[readiness]+' '+x.title,reason+(critical?' Zero float in the input schedule.':'')+(overdue?' Entered due date has passed.':'')+(score?' Linked open risk score up to '+score+'/25.':''),x);
  }
  for(const req of reqs)if(x.status==='done'&&req.status!=='recorded-pass')action('acceptance',74,'Collect linked acceptance evidence: '+req.title,'Work status is done, but '+x.title+' does not have a recorded passing check for this requirement.',{id:req.id,owner:x.owner,source:x.source});
  if(x.status!=='done'&&x.plannedDays===null)action('planning',55,'Estimate planned duration: '+x.title,'No planned duration was entered; the dependency baseline is incomplete.',x);
  if(['doing','blocked'].includes(x.status)&&x.remainingDays===null)action('planning',56,'Estimate remaining duration: '+x.title,'Do not subtract elapsed time from the estimate without a recorded remaining estimate.',x);
  return {...x,readiness,reason,timing,critical,verification:reqs,issues:issueCodes,observedElapsedCalendarDays:!conflict?diff(actualFinish,actualStart):null,baseline:beforeTask??null,actualMinusPlannedDays:variance,finishMinusDueCalendarDays:slip};
 });
 // Earliest-start overlaps disclose possible contention, never assume 100% utilization.
 const owned=new Map(), capacity=[];
 for(const t of tasks){
  if(t.status==='done'||!t.owner||!t.timing||t.timing.start>=t.timing.finish)continue;
  if(!owned.has(t.owner))owned.set(t.owner,[]);
  owned.get(t.owner).push(t);
 }
 if(plan.complete)for(const [owner,group] of owned){
  group.sort((a,b)=>a.timing.start-b.timing.start||a.id.localeCompare(b.id));
  const concurrent=group.find((t,i)=>group[i+1]?.timing.start<t.timing.finish);
  if(!concurrent)continue;
  const other=group[group.indexOf(concurrent)+1];
  capacity.push({owner,tasks:[concurrent.id,other.id],overlapFrom:other.timing.start,overlapTo:Math.min(concurrent.timing.finish,other.timing.finish)});
  action('capacity',66,'Check overlapping work for '+owner,concurrent.title+' and '+other.title+' overlap in earliest-start CPM. Confirm availability before treating it as executable.',{id:concurrent.id,owner});
 }
 const unfinished=r=>r.status!=='done';
 const remaining=r=>r.status==='blocked'||r.status==='unknown'?null:r.remainingDays??(r.status==='planned'?r.plannedDays:null);
 const remainingNetwork=pathSchedule(net,remaining,r=>r.predecessors,unfinished);
 const forecast={...remainingNetwork,done:rows.length>0&&!rows.some(unfinished)};
 if(forecast.done)forecast.days=0;
 for(const driver of sensitivity?.drivers.slice(0,3)??[])if(net.by.get(driver.id)?.status!=='done')
  action('schedule-risk',68,'Review schedule sensitivity: '+driver.title,'With the other estimates held at most likely, this task’s pessimistic estimate adds '+driver.addedDays+' days to the overall path. Not a probability or commitment.',driver);
 if(!actions.length&&rows.length&&(!forecast.done||resolvedReq.some(x=>x.status!=='recorded-pass')))action('review',50,'Review execution and acceptance','No ready task or high blocker has been entered. Check remaining dependencies, owners and acceptance evidence.');
 if(!rows.length)action('planning',50,'Add a work breakdown','Create tasks with a source, owners and finish-to-start predecessors. Add estimates only when available.');
 if(forecast.done&&resolvedReq.length&&resolvedReq.every(x=>x.status==='recorded-pass')&&!actions.length)action('review',40,'Review draft release package','Tasks are marked done and checks have recorded passes. Formal release is a separate decision.');
 actions.sort((a,b)=>b.weight-a.weight||a.kind.localeCompare(b.kind)||a.title.localeCompare(b.title)||String(a.id).localeCompare(String(b.id)));
 return {format:'DesignLoopExecutionReview/1',methodReference:'https://www.gao.gov/products/gao-16-89g',project:state.id,brief:current(state,'brief')?.id??null,asOf,planRef:planRef??null,baseline:baselineInScope,plan,forecast,scenario:sensitivity,excludedHistorical:(state.tasks??[]).length-rows.length,missingFromCurrent,tasks,actions,capacity,acceptance:{items:resolvedReq,total:resolvedReq.length,passed:resolvedReq.filter(x=>x.status==='recorded-pass').length,openMust:resolvedReq.filter(x=>x.status!=='recorded-pass'&&x.priority==='must').length,released:false},risks,findings,limits};
}

export function editExecutionTask(state,id,values,{asOf=dayNow()}={}){
 const task=(state.tasks??[]).find(t=>t.id===id);if(!task)throw Error('Choose a task in this workspace.');
 const as=safeAsOf(asOf), prior=task.execution??{};
 const fields=['actualStart','actualFinish','actualDays','remainingDays','optimisticDays','likelyDays','pessimisticDays','priority','riskRefs','requirementRefs'];
 const x=Object.fromEntries(fields.filter(k=>Object.hasOwn(prior,k)).map(k=>[k,prior[k]]));
 for(const k of fields.filter(k=>Object.hasOwn(values,k))){
  const v=values[k];
  if(['actualStart','actualFinish'].includes(k)){
   if(v&&dayStamp(v)===null)throw Error('Use valid dates for actual start and finish.');
   if(v&&dayStamp(v)>as)throw Error('Actual dates cannot be later than the status date.');
   x[k]=v||null;
  }else if(k==='priority'){
   if(!Object.hasOwn(priority,v))throw Error('Select a supported task priority.');
   x[k]=v;
  }else if(k.endsWith('Refs')){
   const items=Array.isArray(v)?v:String(v||'').split(/[\s,;]+/).filter(Boolean);
   const collection=k==='riskRefs'?'risks':'requirements', valid=new Set(latest(state,collection).map(z=>z.id));
   if(items.length>50||items.some(i=>!valid.has(i)))throw Error('Choose only current '+collection+' for the task.');
   x[k]=unique(items);
  }else{
   if(v!==''&&v!==null&&n(v)===null)throw Error('Enter numeric days from 0 through 36,500.');
   x[k]=n(v);
  }
 }
 if(x.actualStart&&x.actualFinish&&dayStamp(x.actualFinish)<dayStamp(x.actualStart))throw Error('Actual finish cannot precede start.');
 if([x.optimisticDays,x.likelyDays,x.pessimisticDays].some(v=>v!==null&&v!==''&&v!==undefined)&&!bounds(x))throw Error('Supply all three estimates in optimistic ≤ likely ≤ pessimistic order.');
 return {...task,execution:x};
}
const csv=value=>{
 // Preserve trusted numbers; avoid spreadsheet evaluating untrusted text as a formula.
 const text=value===null||value===undefined?'':String(value);
 return '"'+(typeof value==='string'&&/^\s*[+=@-]/.test(text)?"'"+text:text).replaceAll('"','""')+'"';
};
export function executionFiles(review){
 const head=['Task ID','Title','Owner','Status','Readiness','Predecessors','Planned days','Baseline days','Remaining days','Actual duration days (same basis as plan)','Actual start','Actual finish','Observed elapsed calendar days','Duration variance days','Finish vs due calendar days','CPM start day','CPM finish day','Total float days','Input source'];
 const all=review.tasks.map(t=>[t.id,t.title,t.owner,t.status,t.readiness,t.predecessors.join(';'),t.plannedDays,t.baseline?.plannedDays,t.remainingDays,t.actualDays,t.actualStart,t.actualFinish,t.observedElapsedCalendarDays,t.actualMinusPlannedDays,t.finishMinusDueCalendarDays,t.timing?.start,t.timing?.finish,t.timing?.slack,t.source]);
 const text=[head,...all].map(row=>row.map(csv).join(',')).join('\r\n')+'\r\n';
 const next=review.actions.map(x=>'- '+x.title+': '+x.reason).join('\n')||'- No action identified.';
 return [['execution-review.json',JSON.stringify(review,null,2)],['execution-task-register.csv',text],['execution-review.md','# Execution review · '+review.asOf+'\n\nDraft decision aid; nothing sent or released.\n\n## Schedule\n\n- Baseline: '+(review.baseline?.name||'Not captured')+'\n- Input critical path: '+(review.plan.days??'unavailable')+' relative days\n- Remaining ideal estimate: '+(review.forecast.days??'unavailable')+' days\n- Open must-have checks: '+review.acceptance.openMust+(review.scenario?'\n- Deterministic scenarios (optimistic / likely / pessimistic): '+[review.scenario.optimisticDays,review.scenario.mostLikelyDays,review.scenario.pessimisticDays].join(' / ')+' days. '+review.scenario.kind+(review.scenario.drivers.length?'\n- One-task sensitivities: '+review.scenario.drivers.map(d=>d.title+' +'+d.addedDays+' d').join('; '):''):'')+'\n\n## Suggested actions\n\n'+next+'\n\n## Boundaries\n\n'+review.limits.map(x=>'- '+x).join('\n')+'\n\nMethod reference: [GAO Schedule Assessment Guide]('+review.methodReference+'). This tool implements a bounded subset, not a GAO conformance audit.\n']];
}
