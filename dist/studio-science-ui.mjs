import {benchPlanPackage} from './bench-experiment.mjs';
import {latest} from './studio.mjs';
const names={thermal:'Desktop thermal comparison','water-temperature':'Plain-water temperature comparison','desktop-fit':'Inert desktop fit comparison'};
export function benchCard(s,record,brief,h){
 const {S,choose,b,form,fld,card}=h;
 if(!brief)return card('Bench experiments','<p>Save a project brief before preregistering a bench experiment.</p>');
 const blockers=(s.blockers??[]).filter(x=>x.status!=='closed').map(x=>[x.id,x.title]), req=latest(s,'requirements').map(x=>[x.id,x.title]);
 const rows=(s.benchStudies??[]).filter(x=>x.brief===brief.id);
 let panel='';
 if(record){
  const {plan,grade}=record,out=benchPlanPackage(plan);
  panel='<div class="item"><h3>'+S(plan.spec.title)+'</h3><p>'+S(out.summary)+'</p><p class="tiny">Protocol '+S(plan.id.slice(0,16))+' · frozen. Any change requires a new protocol.</p>'+
   '<details><summary>Apparatus, controls and stop conditions</summary><p>'+S(plan.basis.apparatus)+'</p><p>'+S(plan.basis.controls)+'</p><p>'+S(plan.basis.safeStop)+'</p></details>'+
   '<div class="actions">'+b('Download protocol & run sheet','bench-protocol','outline')+b('Download blank measurements CSV','bench-template','outline')+'</div>'+
   '<p>Use the randomized run order and record an instrument or bench-log ID for every reading. The app cannot observe or validate physical execution.</p>'+
   form('bench-grade','<label>Completed measurements CSV <input type="file" name="measurements" accept=".csv,text/csv" required></label>'+b('Grade observations locally'))+
   (grade?'<section class="result '+(grade.decision==='support'?'':'fail')+'"><strong>'+S(grade.summary)+'</strong><p>'+S(grade.feedback?.disposition)+'</p><ul>'+grade.checks.slice(0,8).map(x=>'<li>'+S(x)+'</li>').join('')+'</ul>'+
    b('Download evidence packet','bench-results','outline')+
    (grade.state==='graded'?b('Link observations to the evidence ledger','bench-link','outline')+
      '<details><summary>Return a reviewed finding to an earlier stage</summary>'+form('bench-feedback',choose('to','Affected stage',[['research','Research'],['develop','Development'],['engineer','Engineering']],'engineer')+
        fld('reason','What should be reconsidered, and why?','',{req:true})+b('Record feedback and reopen'))+'<p class="tiny">No blocker will be closed automatically.</p></details>':'')+'</section>':'')+'</div>';
 }
 const builder='<details '+(!record?'open':'')+'><summary>Preregister a new comparison</summary>'+
  '<p>Choose one benign comparison and declare the smallest effect worth acting on. Runs are paired and balanced before any data is imported.</p>'+
  form('bench-plan',choose('kind','Measurement and apparatus',Object.entries(names),'thermal')+
    fld('title','Protocol title','',{placeholder:'Example: Compare the enclosure’s ventilation variants'})+
    '<div class="row">'+fld('blocks','Number of pairs (even, 4–20)',6,{type:'number',req:true})+fld('seed','Randomization seed',104729,{type:'number',req:true})+
    choose('direction','Candidate effect',[['decrease','Decrease the outcome'],['increase','Increase the outcome']],'decrease')+'</div>'+
    '<div class="row">'+fld('minimumEffect','Minimum meaningful difference (°C or mm)','',{type:'number',help:'Leave blank for the selected template’s screen.'})+
     fld('measurementBound','Maximum error per reading (same units)','',{type:'number',help:'From calibration or instrument spec; blank uses the template assumption.'})+
     fld('maxAmbientPairDeltaC','Max ambient difference per pair (°C)',.75,{type:'number',req:true})+'</div>'+
    '<div class="row">'+fld('configurationA','What is condition A?', '',{req:true,help:'Specify the fixed reference.'})+
     fld('configurationB','What changes in condition B?', '',{req:true,help:'Specify the one controlled difference.'})+'</div>'+
    fld('procedure','Measurement timing and how each paired setup is reset','',{req:true})+
    '<div class="row">'+choose('requirementId','Link a requirement (optional)',[['','No requirement'],...req])+choose('blockerId','Link an open blocker (optional)',[['','No blocker'],...blockers])+'</div>'+
    b('Freeze protocol & randomize'))+'</details>';
 return card('Bench experiments',panel+
  (rows.length>1?form('bench-select',choose('id','Other protocol in this brief',rows.map(x=>[x.uid,x.plan.spec.title]),record?.uid)+b('Open protocol','', 'outline')):'')+
  builder);
}
