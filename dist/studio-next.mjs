import {current} from './engine.mjs';
import {nextAction} from './discipline-loop.mjs';
import {recommendation} from './discipline-ui.mjs';
import {lanes} from './discipline-loop.mjs';
export function nextWork(state,{run=null,workflow=null,staleReasons=[],track='integrated',execution=null}={}){
 const b=current(state,'brief');
 if(!b)return {label:'Start a design brief',reason:'Set an outcome, constraints and a measurable acceptance test.',target:'stage',id:'brief',phase:'Brief'};
 if(run?.status==='running')return {label:'Follow the live run',reason:run.activeSubtask||'Working through the current handoff.',target:'loop',phase:run.activeStage||'Research and engineering'};
 if(workflow?.status==='running')return {label:'Follow the workflow',reason:nextAction(workflow).reason,target:'chain',phase:'Engineering'};
 if(staleReasons.length)return {label:'Review changed engineering inputs',reason:staleReasons[0],target:'control',phase:'Change control'};
 if(workflow?.error)return {label:'Resolve the engineering blocker',reason:workflow.error,target:'chain',phase:'Engineering'};
 if(run?.status==='human'&&!workflow)return {label:'Review the open design decision',reason:run.question||'Check the blocked input; known independent work is still saved.',target:'loop',phase:'Assessment'};
 if(run?.status==='paused')return {label:'Resume the design loop',reason:'The last checkpoint is saved.',target:'loop',phase:'Paused'};
 if(!run&&b.briefSnapshot?.workflowRun==='reviewed'&&b.status!=='approved')return {label:'Review the brief',reason:'This workspace starts its selected deliverable after approval.',target:'stage',id:'brief',phase:'Review'};
 if(workflow&&workflow.status!=='complete'){
  const n=nextAction(workflow);
  return {label:n.label,reason:n.reason,target:'chain',phase:'Engineering'};
 }
 if(workflow?.hold)return {label:'Resolve the engineering hold',reason:'Check the recorded fit and thermal margins before planning physical work.',target:'chain',phase:'Engineering hold'};
 if(workflow?.status==='complete'&&!workflow.review)return {label:'Inspect the checked draft',reason:'Download native files and record a separate draft review.',target:'chain',phase:'Engineering review'};
 if(track==='research'&&!workflow)return {label:'Review evidence and plan the next test',reason:'Create a protocol or inspect the saved research findings.',target:'science',phase:'Research'};
 if(execution?.actions?.length&&state.tasks?.length)return {label:execution.actions[0].title,reason:execution.actions[0].reason,target:'delivery',phase:'Execution'};
 if(workflow?.review)return {label:'Review build and validation readiness',reason:'Export the project case with remaining verification and delivery work.',target:'case-export',phase:'Delivery'};
 const rec=recommendation(b);
 return {label:rec?'Open '+lanes[rec].label:'Choose a discipline workflow',reason:'Select the deliverable that fits this brief. Unsupported engineering remains an open issue.',target:'chain',phase:'Engineering'};
}
