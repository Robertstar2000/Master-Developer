import {advance,retainStepGap,validRun} from './autoloop.mjs';
export const MODEL_BUDGET=18;
export const stepKey=r=>r.phase==='pre'?'pre-'+(r.pre+1):r.phase==='post'?'post-'+(r.post+1):r.phase;
export function recordStep(r,key,state,detail=''){
 const row=(r.steps??={})[key]??={key,attempts:0};
 if(state==='running')row.attempts++;
 row.state=state;row.detail=String(detail).slice(0,220);
 return row;
}
export function reserveModelCall(r){
 if(!Number.isSafeInteger(r.modelCalls)||r.modelCalls<0)r.modelCalls=0;
 if(r.modelCalls>=MODEL_BUDGET||r.modelUnavailable)return false;
 r.modelCalls++;return true;
}
export async function runStep(project,run,{execute=advance,recover=async()=>{},isCurrent=()=>true}={}){
 const phase=run.phase,key=stepKey(run),eligible=()=>isCurrent()&&project.designLoop===run&&run.status==='running'&&validRun(project,run);
 if(!eligible())return false;
 recordStep(run,key,'running');
 let prior;
 for(let i=0;i<2;i++){
  if(!eligible())return false;
  prior=structuredClone(run);
  try{execute(project);const pending=['assess','pre','post','package'].includes(phase)&&run.problem?.length;recordStep(run,key,pending?'blocker remains':'done');return true;}
  catch{
   for(const k of Object.keys(run))if(!Object.hasOwn(prior,k))delete run[k];
   Object.assign(run,prior);
   recordStep(run,key,'recovering','Deterministic execution could not complete. Checking stored evidence before retrying.');
   if(i===0){try{await recover(phase,key);}catch{/* an unavailable provider cannot halt the queue */}}
  }
 }
 if(!eligible())return false;
 recordStep(run,key,'open','No validated completion. Dependents remain provisional; independent work continues.');
 return retainStepGap(project,phase);
}
