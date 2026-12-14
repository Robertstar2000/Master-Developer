import {tradeFields} from './discipline-trades.mjs';
const F=x=>x===null||x===undefined?'not estimated':String(x);
export function tradePanel(workflow,studies,h){
 const {S,b,act,form,fld,card}=h,c=tradeFields(workflow?.lane);
 if(!c||workflow.status==='running'||workflow.status==='setup')return '';
 const study=studies?.findLast(x=>x.workflow===workflow.id);
 return card('Compare design alternatives','<p>Try controlled alternatives without changing this run. The table compares modeled margins; physical verification is separate.</p>'+
  form('discipline-trade','<div class="row">'+fld('target',c.label,study?.target??c.default,{type:'number',req:true})+fld('bound',c.extra,study?.bound??c.extraDefault,{type:'number',req:true})+'</div>'+b('Screen alternatives'))+
  (study?'<p><strong>'+S(study.metric)+'</strong> · '+S(study.screened)+' eligible cases. '+S(study.conclusion)+'</p>'+
   '<div class="execution-rows">'+study.candidates.map(x=>'<section class="item"><strong>'+S(x.label)+'</strong><p>Nominal '+S(F(x.value))+' · bounds '+S(F(x.lo))+' to '+S(F(x.hi))+' · modeled margin '+S(F(x.margin))+'</p><p class="tiny">'+S(x.notes)+'</p>'+
    act('Review proposed inputs in a new brief','discipline-trade-propose',x.id)+'</section>').join('')+'</div>'+
   '<p class="tiny">'+S(study.limitations)+'</p>'+b('Download this trade study','discipline-trade-download','outline'):''));
}
