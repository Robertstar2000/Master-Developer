import {claimTypes,claimUnits,activeClaims,compareClaims} from './evidence-claims.mjs';
export function claimPanel(s,brief,h,editingId=null){
 const {S,choose,b,act,form,fld,card}=h,source=s.sources.map(x=>[x.id,x.title]);
 if(!brief||!source.length)return card('Traceable evidence claims','<p>Save a brief and one or more sources first. Then record exact findings, locators and conditions before using them in engineering.</p>');
 const a=activeClaims(s,brief.id), conflicts=compareClaims(s,brief.id),edit=a.find(x=>x.id===editingId);
 const items=a.slice(-18).reverse().map(x=>'<details><summary>'+S(x.title)+' · '+S(claimTypes.find(([k])=>k===x.kind)?.[1]??x.kind)+'</summary><p>'+S(x.text)+'</p><p class="tiny">'+S(x.scope)+' · '+S(x.locator)+(x.number?' · '+S(x.number.display):'')+'</p>'+
     act('Revise claim','claim-select',x.id)+'</details>').join('');
 const conflictsHtml=conflicts.length?'<div class="result fail"><strong>Conflicting evidence in the same recorded conditions</strong><ul>'+
  conflicts.slice(0,10).map(x=>'<li>'+S(x.parameter+': '+x.aValue+' versus '+x.bValue+' · '+x.scope)+'</li>').join('')+'</ul><p>Compare the original methods. Neither source overrides the saved brief.</p></div>':'';
 const contents=form('claim-save',(edit?'<input name="previous" type="hidden" value="'+S(edit.id)+'">':'')+
  '<div class="row">'+fld('title','Claim title',edit?.title,{req:true})+choose('source','Saved source',source,edit?.source,true)+choose('kind','Evidence class',claimTypes,edit?.kind??'reported')+'</div>'+
  fld('text','Exact observed, derived or reported finding',edit?.text,{area:true,req:true})+
  '<div class="row">'+fld('locator','Page, figure, instrument record or calculation ID',edit?.locator,{req:true})+fld('scope','Conditions and applicability',edit?.scope,{req:true})+'</div>'+
  '<details'+(edit?.number?' open':'')+'><summary>Optional numeric value or interval</summary><p>Use the same parameter and scope wording to compare compatible units. Leave all fields blank for qualitative evidence.</p><div class="row">'+
  fld('parameter','Parameter name',edit?.number?.parameter)+fld('lower','Measured value or low bound',edit?.number?.bounds?.[0],{type:'number'})+fld('upper','Optional high bound',edit?.number?.bounds?.[1],{type:'number'})+choose('unit','Unit',[['','None'],...claimUnits.map(x=>[x,x])],edit?.number?.unit??'')+
  '</div></details><div class="actions">'+b(edit?'Save a new claim revision':'Save evidence claim')+(edit?b('Cancel revision','claim-cancel','outline'):'')+'</div>');
 return card('Traceable evidence claims','<p>Link the finding to a source and exact location. Research will carry these claims as candidates, not as adopted requirements.</p>'+conflictsHtml+items+'<details '+(edit||!a.length?'open':'')+'><summary>'+(edit?'Revise a claim':'Record a claim')+'</summary>'+contents+'</details>');
}
