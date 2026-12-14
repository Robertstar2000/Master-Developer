export function changePanel(s,mark,preview,h){
 const {S,b,choose,fld,form,card}=h;
 const list=Array.isArray(s.projectCheckpoints)?s.projectCheckpoints:[];
 const top='<p>Freeze an inventory before changing a brief or source. Compare it later to identify exactly which linked results need rechecking; unrelated work remains usable.</p>'+
   form('checkpoint-capture','<div class="row">'+fld('label','Checkpoint name','',{req:true})+fld('reason','Why save this state?','',{req:true})+'</div>'+b('Save checkpoint'))+
   (list.length?form('checkpoint-select',choose('checkpoint','Earlier checkpoint',list.map(x=>[x.id,x.label+' · '+x.at.slice(0,10)]),mark?.id)+b('Compare to current workspace','', 'outline')):'');
 const display=preview?'<div class="result"><strong>'+S(preview.affected.length)+' affected · '+S(preview.retained.length)+' unchanged · '+S(preview.reviewOnly.length)+' context-only</strong><p>'+S(preview.scope)+'</p></div>'+
   (preview.changed.length?'<details><summary>Changed records ('+S(preview.changed.length)+')</summary><ul>'+preview.changed.slice(0,25).map(x=>'<li>'+S(x.kind)+': '+S(x.title)+'</li>').join('')+'</ul></details>':'')+
   (preview.affected.length?form('checkpoint-decision','<div class="execution-rows">'+preview.affected.slice(0,80).map(x=>'<label class="check"><input type="checkbox" name="selected" value="'+S(x.id)+'"> '+S(x.title)+' · '+S(x.recommendation)+'</label>').join('')+'</div>'+
    '<div class="row">'+fld('operator','Decision owner','',{req:true})+fld('reason','Reason for selecting these items','',{req:true})+'</div>'+b('Save proposed rebuild scope')):''):'';
 const decisions=(s.rebuildDecisions??[]).slice(-3);
 return card('Change control',top+display+
  (mark?'<div class="actions">'+b('Download checkpoint and preview','checkpoint-download','outline')+'</div>':'')+
  (decisions.length?'<details><summary>Recorded rebuild proposals</summary><ul>'+decisions.map(x=>'<li>'+S(x.operator+' · '+x.reason+' · '+x.selected.length+' items, no records overwritten')+'</li>').join('')+'</ul></details>':''));
}
