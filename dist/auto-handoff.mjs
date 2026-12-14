import * as E from './engine.mjs';
import {validRun} from './autoloop.mjs';
const clip=(x,n=600)=>typeof x==='string'?x.slice(0,n):'';
const list=(rows,fmt)=>(rows??[]).slice(0,18).map(x=>'- '+fmt(x)).join('\n');
const ahead={research:'research',synthesis:'research',objectives:'develop',handoff:'engineer',concept:'engineer',design:'engineer',assess:'engineer',pre:'engineer',science:'engineer',post:'engineer',package:'engineer',planning:'review'};
export function automaticStage(s,stage,r=s.designLoop){
 if(!validRun(s,r))return '';
 if(ahead[r.phase]===stage&&r.status==='running')return 'running';
 if(ahead[r.phase]===stage&&r.status==='paused')return 'paused';
 const done={research:r.pipeline?.research,develop:r.pipeline?.objectives,engineer:r.output||(r.workflowOnly&&r.pipeline?.engineering),review:r.pipeline?.planning};
 if(stage==='engineer'&&r.status==='human'&&r.pipeline?.planning)return 'blocked';
 return done[stage]?'generated':'';
}
const suggestion=x=>x?.status==='draft'?'\n\nQwen suggestion (not validated): '+clip(x.analysis)+'\nSuggested check: '+clip(x.nextCheck)+' ['+(x.citations??[]).join(', ')+']':'';
export function syncHandoffs(s,r=s.designLoop){
 if(!validRun(s,r))return false;
 const p=r.pipeline??{},h=p.research,o=p.objectives,e=p.engineering,plan=p.planning;
 if(!h||!r.evidenceBrief?.body)return false;
 const rows=[
  ['research',h.id,r.evidenceBrief.body],
  ['develop',o?.id,o&&['Concept and trade · draft','Requirements and evidence: '+h.id,'Objectives from the approved brief and cited evidence:',list(o.selected,x=>x.label+': '+x.outcome+' ['+x.requirements.join(', ')+']'),'Controlling requirements and source IDs:',list(h.requirements,x=>x.id+' '+clip(x.text,270)+' ['+x.source+']'),'Source index:',list(h.sources,x=>x.id+' '+clip(x.title,140)+(x.url?' · '+x.url:''))].join('\n\n')+suggestion(p.modelDrafts?.objectives)],
  ['engineer',r.output||plan?e?.id:null,e&&['Engineering package · draft',r.output?'Automated geometry screening completed; independent review and physical verification are pending.':r.workflowOnly?'Engineering support is optional for this scoped workflow. No geometry or physical result was generated.':'Engineering remains blocked. No build approval or physical result was recorded.','Trace: '+e.research+' → '+e.objectiveRecord,list(e.controls,x=>x.id+' '+clip(x.text,270)+'; verify: '+clip(x.check,160)),list(r.problem,x=>clip(x.summary)+' '+clip(x.ask))].join('\n\n')+suggestion(p.modelDrafts?.design)],
  ['review',plan?.id,plan&&['Delivery plan · draft, not release','From engineering: '+(plan.basedOn??'unavailable'),list(plan.tasks,x=>x.id+' '+x.name+'; '+x.status+'; '+x.proof),plan.actions].join('\n\n')+suggestion(p.modelDrafts?.planning)]
 ];
 let changed=false;
 for(const [stage,artifact,body] of rows){
  if(!artifact||!body||!E.canDraft(s,stage))continue;
  const head=E.current(s,stage), n=E.STAGES.findIndex(x=>x.id===stage);
  const upstream=E.current(s,E.STAGES[n-1].id);
  if(!upstream||upstream.briefRef!==r.brief||!['draft','approved'].includes(upstream.status))continue;
  // Auto drafts are snapshots; never replace a human draft or approval, or invalidate a downstream human decision.
  if(head&&(!head.automation||head.status==='approved'||head.automation.run===r.id))continue;
  if(head&&E.STAGES.slice(n+1).some(x=>{const old=E.current(s,x.id);return old&&(!old.automation||old.status==='approved');}))continue;
  const prevFocus=s.focus;
  const rec=E.save(s,stage,body,'Workbench automation');
  rec.automation={run:r.id,artifact};s.focus=prevFocus;changed=true;
 }
 return changed;
}
