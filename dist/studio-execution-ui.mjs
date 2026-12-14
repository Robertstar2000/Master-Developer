import {executionReview} from './execution-review.mjs';
import {current} from './engine.mjs';
export function reviewExecution(s){
 const p=s.designLoop, currentPlanId=p?.brief===current(s,'brief')?.id?p?.pipeline?.planning?.id:null;
 const history=Array.isArray(s.executionBaselines)?s.executionBaselines:[];
 const baseline=history.findLast(x=>x.planRef===(currentPlanId??null)&&x.brief===(current(s,'brief')?.id??null)&&x.workspace===s.id);
 return executionReview(s,{baseline,currentPlanId});
}
const d=x=>x===null||x===undefined?'Not established':String(x)+' d';
export function executionPanel(review, selected,h,state){
 const {S,card,b,act,form,fld,choose}=h;
 const pl=review.plan, fore=review.forecast, a=review.acceptance;
 const row=review.tasks.find(x=>x.id===selected);
 const local=state?.tasks?.find(x=>x.id===row?.id);
 const options=(items,selected)=>items.map(([id,title])=>'<option value="'+S(id)+'" '+(selected?.includes(id)?'selected':'')+'>'+S(title)+'</option>').join('');
 const deps=row?review.tasks.filter(t=>t.id!==row.id).map(t=>[t.id,t.title]):[];
 const baseEdit=row&&local?'<details><summary>Plan inputs, ownership and predecessors</summary>'+
   form('execution-plan-edit','<input type="hidden" name="id" value="'+S(row.id)+'"><div class="row">'+fld('owner','Local owner',row.owner)+
    fld('duration','Planned duration (days)',row.plannedDays??'',{type:'number'})+fld('due','Entered due date',row.due??'',{type:'date'})+
    choose('status','Task status',['unknown','planned','doing','blocked','done'].map(x=>[x,x]),row.status)+'</div>'+
    '<label>Predecessors (select all that apply)<select name="predecessors" multiple size="4">'+options(deps,row.predecessors)+'</select></label>'+
    fld('source','Source of the plan update','',{req:true})+b('Save plan changes','', 'outline'))+'</details>':'';

 const top='<div class="studio-gates"><section><h3>Planned dependency path</h3><p>'+S(d(pl.days))+'</p></section><section><h3>Remaining forecast</h3><p>'+S(d(fore.days))+'</p></section><section><h3>Acceptance</h3><p>'+S(a.passed+' of '+a.total+' recorded passes · '+a.openMust+' open must-have checks')+'</p></section></div>';
 const edit=row?'<section class="result"><h3>Edit timing evidence: '+S(row.title)+'</h3>'+
   form('execution-edit','<input type="hidden" name="id" value="'+S(row.id)+'">'+
    '<div class="row">'+fld('actualStart','Actual start',row.actualStart,{type:'date'})+fld('actualFinish','Actual finish',row.actualFinish,{type:'date'})+
    fld('actualDays','Actual duration (days, same basis as plan)',row.actualDays??'',{type:'number'})+fld('remainingDays','Estimated remaining (days)',row.remainingDays??'',{type:'number'})+'</div>'+
    '<div class="row">'+fld('optimisticDays','Optimistic duration (days)',row.threePoint?.[0]??'',{type:'number'})+
    fld('likelyDays','Most-likely duration (days)',row.threePoint?.[1]??'',{type:'number'})+
    fld('pessimisticDays','Pessimistic duration (days)',row.threePoint?.[2]??'',{type:'number'})+'</div>'+
    choose('priority','Task priority',['low','normal','high','critical'].map(x=>[x,x]),row.priority)+
    '<details><summary>Link current risks and requirements</summary><div class="row"><label>Risks <select name="riskRefs" multiple size="4">'+options(review.risks.map(x=>[x.id,x.title]),row.risks)+'</select></label><label>Requirements <select name="requirementRefs" multiple size="4">'+options(review.acceptance.items.map(x=>[x.id,x.title]),row.requirements)+'</select></label></div></details>'+
    '<div class="actions">'+b('Save timing evidence')+b('Close editor','execution-close','outline')+'</div>')+baseEdit+'</section>':'';
 return card('Execution cockpit',top+
  '<p class="tiny">Dependency durations are relative days, not promises. Actuals and remaining duration are entered separately. Historical plan tasks stay in the workspace but are excluded from the current forecast.</p>'+
  (review.actions[0]?'<p class="result"><strong>'+S(review.actions[0].title)+'</strong><br>'+S(review.actions[0].reason)+'</p>':'')+
  (review.baseline?'<p class="tiny">Frozen baseline: '+S(review.baseline.name+' · '+review.baseline.captured)+'</p>':'')+
  '<div class="actions">'+(pl.complete&&review.tasks.length?b('Freeze current baseline','execution-baseline','outline'):'')+b('Export execution review','execution-export','outline')+'</div>'+
  (review.scenario?'<p>Three-point path lengths: '+S([review.scenario.optimisticDays,review.scenario.mostLikelyDays,review.scenario.pessimisticDays].map(d).join(' / '))+'. These are scenarios, not confidence intervals.</p>':'')+
  (review.actions.length>1?'<details><summary>See other recommended actions ('+S(review.actions.length-1)+')</summary><ul>'+review.actions.slice(1,13).map(x=>'<li>'+S(x.title)+' · '+S(x.reason)+'</li>').join('')+'</ul></details>':'')+
  edit+
  (review.tasks.length?'<details '+(edit?'open':'')+'><summary>Current work breakdown ('+S(review.tasks.length)+')</summary><div class="execution-rows">'+review.tasks.map(x=>'<section class="item"><strong>'+S(x.title)+'</strong> <span class="badge">'+S(x.readiness+(x.critical?' · zero float':''))+'</span><p>'+S(x.reason)+'</p><p class="tiny">Plan '+S(d(x.plannedDays))+' · actual '+S(d(x.actualDays))+' · remaining '+S(d(x.remainingDays))+(x.actualMinusPlannedDays!==null?' · variance '+S(d(x.actualMinusPlannedDays)):'')+'</p>'+act('Edit timing evidence','execution-select',x.id)+'</section>').join('')+'</div></details>':'')+
  '<details><summary>Forecast limits</summary><ul>'+review.limits.map(x=>'<li>'+S(x)+'</li>').join('')+'</ul></details>');
}
