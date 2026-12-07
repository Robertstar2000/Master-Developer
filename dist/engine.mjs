export const STAGES=[
{id:'brief',name:'Design brief',team:'Operator',out:'Approved brief',prompt:'Define the design outcome, constraints, decision owner, and measurable acceptance criteria.'},
{id:'research',name:'Research',team:'Hypatia Pro',out:'Evidence brief',prompt:'Find directly relevant evidence and compare at least two plausible approaches. Classify observations, assumptions and unknowns.'},
{id:'develop',name:'Development',team:'Intelligent Engineer Pro',out:'Concept and trade',prompt:'Turn the research into alternatives, requirements, decisions and a prototype plan.'},
{id:'engineer',name:'Engineering',team:'Intelligent Engineer Pro',out:'Engineering package',prompt:'Describe interfaces, dimensions or metrics with units, risks, and verification methods. Mark physical work still needed.'},
{id:'review',name:'Review & delivery',team:'PM Accelerator',out:'Release decision',prompt:'Check acceptance criteria, blockers and source links. Draft the timeline and handoff. The operator decides what is approved.'}
];
export const KEY='design-loop-workbench-v1';
export const empty=()=>({schema:2,wiki:{notes:[],files:[],corrections:[]},id:crypto.randomUUID(),brief:null,records:[],active:{},sources:[],blockers:[],trials:[],checks:[],tasks:[],events:[],focus:'brief'});
const stageIndex=s=>STAGES.findIndex(x=>x.id===s);
const stamp=()=>new Date().toISOString();
const uid=()=>crypto.randomUUID();
export function note(state,message){state.events.unshift({at:stamp(),message});}
export function current(state,s){return state.records.find(x=>x.id===state.active[s]);}
export function stateOf(state,s){
 const r=current(state,s);
 if(r)return r.status;
 return canStart(state,s)?'ready':'locked';
}
export function canStart(state,s){
 const n=stageIndex(s);
 return n===0 || (n>0 && current(state,STAGES[n-1].id)?.status==='approved');
}
export function invalidate(state,from,reason){
 const n=stageIndex(from);
 if(n<0)throw Error('Choose a valid stage to reopen.');
 for(const s of STAGES.slice(n)){
  const r=current(state,s.id);
  if(r && r.status!=='stale'){r.status='stale';r.staleReason=reason;}
 }
 state.focus=from;note(state,`Backtrack to ${STAGES[n].name}: ${reason}`);
}
export function canDraft(state,s){
 const n=stageIndex(s);if(n===0)return true;if(n<1)return false;
 const previous=current(state,STAGES[n-1].id), brief=current(state,'brief');
 return Boolean(brief && ['draft','approved'].includes(brief.status) && previous && ['draft','approved'].includes(previous.status));
}
export function pinnedContext(state){
 const headSet=new Set(Object.values(state.active));
 const refs=[
  ...Object.entries(state.studio||{}).flatMap(([kind,items])=>items.map(x=>({id:x.id,kind,stage:x.stage,status:x.status||x.result||'recorded',version:x.rev}))),
  ...state.records.map(x=>({id:x.id,kind:'handoff',version:x.rev,stage:x.stage,status:x.status,current:headSet.has(x.id)})),
  ...state.sources.map(x=>({id:x.id,kind:'evidence',status:x.kind,stage:x.stage})),
  ...(state.wiki?.notes||[]).map(x=>({id:x.id,kind:'note',version:x.rev,stage:x.stage})),
  ...(state.wiki?.files||[]).map(x=>({id:x.id,kind:'file',stage:x.stage})),
  ...(state.wiki?.corrections||[]).map(x=>({id:x.id,kind:'correction',stage:x.to,status:'recorded'})),
  ...state.trials.map(x=>({id:x.id,kind:'trial',status:x.pass?'recorded pass':'retained baseline',stage:'science'})),
  ...state.blockers.map(x=>({id:x.id,kind:'blocker',stage:x.stage,status:x.status,title:x.title,evidence:x.evidence,resolution:x.resolution??null})),
  ...state.tasks.map(x=>({id:x.id,kind:'task',stage:'review',status:x.status,title:x.title,owner:x.owner??'',due:x.due??'',last:x.last??'',source:x.source,depends:x.depends??''}))
 ].filter(x=>x.id);
 return {schema:'DesignLoopContext/1',at:stamp(),refs,events:state.events.map(x=>({at:x.at,message:x.message}))};
}
export function save(state,s,body,author='Operator'){
 if(!canDraft(state,s))throw Error('Save a usable preceding handoff first.');
 if(!body.trim())throw Error('Write the deliverable before saving.');
 const old=current(state,s);
 if(old)invalidate(state,s,'A handoff revision was saved; revisit its downstream outputs.');
 const n=stageIndex(s);
 const p=n>0 ? current(state,STAGES[n-1].id) : null;
 const id=uid(), b=current(state,'brief');
 const context=pinnedContext(state);
 const rec={id,stage:s,rev:state.records.filter(r=>r.stage===s).length+1,body:body.trim(),author:author.trim()||'Operator',from:p?.id??null,briefRef:s==='brief'?id:b?.id??null,supersedes:old?.id??null,wikiRefs:context.refs.map(x=>x.id),context,status:'draft',at:stamp()};
 state.records.push(rec);state.active[s]=rec.id;note(state,`${s} draft r${rec.rev} saved`);return rec;
}
export function approve(state,s,reviewer,evidence){
 const r=current(state,s);
 if(!r || r.status!=='draft' || !canStart(state,s))throw Error('Save a current draft before approving.');
 if(!reviewer.trim()||!evidence.trim())throw Error('Enter the reviewer and the evidence used to make the decision.');
 if(reviewer.trim().toLowerCase()===r.author.trim().toLowerCase())throw Error('Use a different reviewer from the draft author.');
 if(s==='review'){const rs=state.studio?.requirements||[],old=new Set(rs.map(x=>x.supersedes));if(rs.some(x=>x.priority==='must'&&!old.has(x.id)&&(state.studio?.verification||[]).filter(v=>v.requirement===x.id).at(-1)?.result!=='pass'))throw Error('Record a passing verification for every current must requirement before approval.');}
 if(s==='review' && state.blockers.some(b=>b.status!=='closed'))throw Error('Resolve all blockers before approving release.');
 const i=stageIndex(s);
 if(i>0 && (current(state,STAGES[i-1].id).id!==r.from||current(state,'brief')?.id!==r.briefRef))throw Error('This draft used an older brief or upstream revision; regenerate it.');
 r.review={reviewer:reviewer.trim(),evidence:evidence.trim(),at:stamp()};r.status='approved';
 note(state,`${s} r${r.rev} approved by ${reviewer.trim()}`);return STAGES[i+1]?.id??s;
}
export function registerBlocker(state,p){
 if(!p.title.trim()||!p.evidence.trim()||stageIndex(p.stage)<0)throw Error('Name the blocker, its stage, and its evidence.');
 const b={...p,id:uid(),status:'open',at:stamp()};state.blockers.unshift(b);
 const r=current(state,'review');if(r?.status==='approved')invalidate(state,'review','A new blocker was opened.');
 note(state,`Science blocker opened: ${b.title}`);return b;
}
export function grade(x){
 const nums=['baseline','candidate','threshold','noise'].map(k=>x[k]===''?NaN:Number(x[k]));
 if(nums.some(n=>!Number.isFinite(n)) || nums[2]<0 || nums[3]<0)throw Error('Enter valid baseline, candidate, threshold and noise values.');
 const [b,c,t,n]=nums;
 const gain=(x.direction==='lower'?b-c:c-b);
 const gate=Boolean(x.sameMethod && x.scopeOK && x.regressionsOK && x.holdoutOK);
 return {pass:gate && gain>=t && gain>n,gain,gate,baseline:b,candidate:c,threshold:t,noise:n};
}
export function recordTrial(state,x){
 const blocker=state.blockers.find(b=>b.id===x.blocker);
 if(!blocker||blocker.status==='closed')throw Error('Choose an open science blocker.');
 const g=grade(x);
 if(!x.hypothesis.trim()||!x.method.trim()||!x.source.trim()||!x.units.trim())throw Error('Enter hypothesis, method, evidence source, and units.');
 const item={...x,id:uid(),at:stamp(),...g};
 state.trials.unshift(item);blocker.status=g.pass?'candidate':'open';
 note(state,`Science trial for ${blocker.title}: ${g.pass?'candidate passed recorded gates':'baseline retained'}`);
 return item;
}
export function acceptTrial(state,trialId,reviewer,from){
 const t=state.trials.find(x=>x.id===trialId), b=t&&state.blockers.find(x=>x.id===t.blocker);
 if(!t?.pass||!b||b.status!=='candidate'||state.trials.find(x=>x.blocker===b.id)?.id!==t.id||!reviewer.trim())throw Error('A current passing trial and a reviewer are required.');
 if(t.author?.trim().toLowerCase()===reviewer.trim().toLowerCase())throw Error('A different person must review the candidate.');
 if(stageIndex(from)<0||stageIndex(from)>stageIndex(b.stage))throw Error('Return to the affected stage or an earlier one.');
 b.status='closed';b.resolution={trialId,reviewer:reviewer.trim(),from,at:stamp()};invalidate(state,from,`Reviewed trial for ${b.title}; regenerate dependent handoffs.`);
}
export const dependencies=t=>Array.isArray(t.dependsOn)?t.dependsOn:(t.depends?[t.depends]:[]);
export function scoreRisk(t,all,day=new Date().toISOString().slice(0,10)){
 const d=s=>Date.parse(s+'T00:00:00Z');
 if(t.status==='done')return {score:0,reasons:[]};
 const late=t.due && d(day)-d(t.due)>=86400000*2;
 const silent=t.last && d(day)-d(t.last)>=86400000*5;
 const waiting=t.status==='blocked'||all.some(o=>dependencies(t).includes(o.id) && o.status!=='done');
 const overload=t.owner && all.filter(o=>o.owner===t.owner&&o.status!=='done').length>=4;
 const reasons=[];let score=0;
 for(const [b,n,s] of [[late,40,'late ≥2 days'],[silent,20,'silent ≥5 days'],[waiting,20,'blocked'],[overload,20,'owner has ≥4 open tasks']])if(b){score+=n;reasons.push(s);}
 return {score,reasons};
}
export function criticalPath(tasks){
 const by=new Map(tasks.map(t=>[t.id,t])), memo=new Map(), visiting=new Set();
 if(tasks.some(t=>t.duration===''||t.duration==null||!Number.isFinite(Number(t.duration))||Number(t.duration)<1))return null;
 function f(id){
  if(memo.has(id))return memo.get(id);
  if(visiting.has(id)||!by.has(id))throw Error('Invalid dependency chain.');
  visiting.add(id);const t=by.get(id);
  const prior=dependencies(t).map(f).sort((a,b)=>b.days-a.days)[0]??{days:0,ids:[]};
  const r={days:prior.days+Number(t.duration),ids:[...prior.ids,id]};memo.set(id,r);visiting.delete(id);return r;
 }
 return tasks.map(t=>f(t.id)).sort((a,b)=>b.days-a.days)[0]??null;
}
export function addTask(state,p){
 if(!p.title.trim()||!p.source.trim())throw Error('Task title and the source of the task are required.');
 if(p.depends&&!state.tasks.some(t=>t.id===p.depends))throw Error('Unknown predecessor.');
 const item={...p,id:uid()};state.tasks.push(item);note(state,`Task logged: ${p.title}`);return item;
}
export function draftReport(state,kind,day=new Date().toISOString().slice(0,10)){
 const t=state.tasks, risk=t.map(x=>({...x,...scoreRisk(x,t,day)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,5);
 const fmt=x=>`${x.title}${x.owner?` (${x.owner})`:''} [source: ${x.source}]`;
 const today=t.filter(x=>x.last===day&&x.status!=='blocked');
 const done=t.filter(x=>x.status==='done');
 if(kind==='Friday')return [`FRIDAY DRAFT · ${state.brief?.title||'Untitled'} · ${day}`,`DONE: ${done.length?done.slice(0,3).map(fmt).join('; '):'No completions logged'}`,`NEXT: ${t.filter(x=>x.status!=='done').slice(0,3).map(fmt).join('; ')||'No next tasks logged'}`,`RISKS: ${risk.map(x=>fmt(x)+': '+x.reasons.join(', ')).join('; ')||'No scored risks'}`,`DECISION NEEDED: ${state.blockers.find(x=>x.status!=='closed')?.title||'None recorded'}`, 'Draft only. Nothing sent.'].join('\n');
 const top=risk[0];
 return [`MORNING DRAFT · ${state.brief?.title||'Untitled'} · ${day}`,`MOVED: ${today.slice(0,3).map(fmt).join('; ')||'No update recorded today'}`,`STUCK: ${t.filter(x=>x.status==='blocked').slice(0,3).map(fmt).join('; ')||'No blocked task recorded'}`,`TALK TO: ${top?.owner||'No named owner to contact'}`,`RISK: ${top?fmt(top)+' · '+top.reasons.join(', '):'No scored risks'}`, 'Draft only. Nothing sent.'].join('\n');
}
export const goodUrl=s=>{try{const u=new URL(s);return ['https:','http:'].includes(u.protocol)?u.href:'';}catch{return '';}};
