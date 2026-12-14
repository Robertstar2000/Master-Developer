import {current} from './engine.mjs';
import {lanes,briefPlate} from './discipline-loop.mjs';
import {configs} from './discipline-ui.mjs';

export function savedProfile(brief){
 const p=brief?.workflowAdapter;
 return Object.hasOwn(lanes,p??'')?p:null;
}
const k0='workflow_';
export function controlledProfile(v){
 const lane=savedProfile(v);
 if(!lane)return null;
 const opts=configs[lane]??[];
 const raw=Object.fromEntries(opts.flatMap(([key,_name,initial])=>{
  const value=v[k0+key];
  if(value===undefined)return [];
  if(value===''&&initial!=='')throw Error('Fill in each required numeric fixture input before saving the brief.');
  if(value!==''&&!Number.isFinite(Number(value)))throw Error('Enter finite numbers with the displayed units.');
  return [[key,String(value)]];
 }));
 return {lane,mode:v.workflowMode==='yolo'?'yolo':'guided',runPolicy:v.workflowRun==='inline'?'inline':v.workflowRun==='reviewed'?'reviewed':'manual',inputs:lane==='mechanical'?briefPlate({...v,loopType:'plate'}):raw};
}
export function profileFields(lane,d,{S,fld}){
 if(!Object.hasOwn(lanes,lane??''))return '<p class="tiny">Choose a supported workflow to set engineering inputs.</p>';
 if(lane==='mechanical')return '<p class="tiny">This profile uses the fixture plate dimensions under Automated research and plate inputs below. An image does not supply dimensions.</p>';
 return '<div class="row">'+(configs[lane]??[]).map(([key,name,value])=>fld(k0+key,name,d?.[key]??value,{type:'number',req:false})).join('')+'</div>';
}
export function profileForm(v,h){
 const {S,choose}=h;
 return '<details'+(savedProfile(v)?' open':'')+'><summary>Engineering workflow and automation</summary>'+
  '<p>Choose a supported output. The workflow carries the saved brief and research forward. You can inspect every handoff before approving any physical work.</p>'+
  choose('workflowAdapter','Engineering deliverable',[['','Recommend only; no automatic adapter'],...Object.entries(lanes).map(([k,x])=>[k,x.label])],v.workflowAdapter||'')+
  '<div class="row">'+choose('workflowMode','Review style',[['guided','Guided · inspect each discipline handoff'],['yolo','YOLO · run the available draft steps']],'yolo'===v.workflowMode?'yolo':'guided')+
   choose('workflowRun','When to start this deliverable',[['manual','Open manually from Engineering workflows'],['inline','Start after research and objectives'],['reviewed','Start only after the brief is approved'] ],v.workflowRun||'manual')+'</div>'+
  '<div id="profile-fields">'+profileFields(v.workflowAdapter,v.workflowInputs,h)+'</div></details>';
}
const evidenceRow=(s,id)=>(s.evidenceClaims??[]).find(x=>x.id===id)??(s.sources??[]).find(x=>x.id===id)??s.records.find(x=>x.id===id)??s.wiki?.notes?.find(x=>x.id===id)??null;
const pinText=x=>x?JSON.stringify([x.rev??null,x.title??null,x.url??null,x.kind??null,x.note??x.text??x.body??null,x.scope??null,x.locator??null,x.number??null]).slice(0,2800):null;
export function attachContext(state,run){
 const d=state.designLoop?.brief===run.brief?state.designLoop:null;
 const pinned={};
 for(const k of ['research','develop','engineer']){
  const stage=current(state,k);
  if(stage?.briefRef===run.brief&&stage.status!=='stale')pinned[k]=stage.id;
 }
 const ids=[...new Set((d?.pipeline?.research?.sources??[]).map(x=>x.sourceId).filter(x=>evidenceRow(state,x)))].slice(0,9);
 run.anchor={main:d?.id??null,stages:pinned,evidence:ids.map(id=>({id,version:pinText(evidenceRow(state,id))}))};
 run.parents=[...new Set([d?.id,d?.pipeline?.research?.id,d?.pipeline?.objectives?.id,d?.pipeline?.engineering?.id,...Object.values(pinned),...ids].filter(Boolean))];
 return run;
}
export function impactReasons(state,run){
 const b=current(state,'brief');
 if(!b||b.id!==run?.brief||b.rev!==run.rev)return ['The governing brief was superseded.'];
 const rs=[];
 if(run.anchor?.main&&(state.designLoop?.id!==run.anchor.main||state.designLoop.brief!==run.brief))
  rs.push('The research/engineering pipeline was rerun.');
 for(const [stage,id] of Object.entries(run.anchor?.stages??{})){
  const r=current(state,stage);
  if(r?.id!==id||r.status==='stale')rs.push('The pinned '+stage+' handoff changed.');
 }
 for(const x of (run.anchor?.evidence??[])){
  const row=evidenceRow(state,x.id);
  if(pinText(row)!==x.version||(state.evidenceClaims??[]).some(c=>c.supersedes===x.id)||state.wiki?.notes?.some(n=>n.supersedes===x.id)){
   rs.push('A cited evidence record changed: '+String(row?.title??x.id).slice(0,110)+'.');
  }
 }
 if((state.wiki?.corrections??[]).some(c=>['brief','research','develop','engineer'].includes(c.to)&&Date.parse(c.at)>Date.parse(run.at)))
  rs.push('A change request has been returned to an upstream stage.');
 return [...new Set(rs)];
}
