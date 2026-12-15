// Shared synthetic test protocol. No live workspace, credentials, or external calls.
import { empty,save } from './engine.mjs';
import { hydrate } from './wiki.mjs';
import { begin } from './autoloop.mjs';
import { runStep } from './step-runner.mjs';
import { syncHandoffs } from './auto-handoff.mjs';
import { fixtureBrief } from './studio-flow.mjs';
import { generateEvidenceBrief } from './evidence-brief.mjs';
import { draftStage,MODEL_TASKS } from './stage-model.mjs';

const format='StudioAgentTest/1';
const sha=async x=>Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(x)))),n=>n.toString(16).padStart(2,'0')).join('');
export const MAX_TEST_REPLY=24000;
export async function verifyAgentText(raw){
 if(typeof raw!=='string'||new TextEncoder().encode(raw).length>MAX_TEST_REPLY)throw Error('Choose a reply JSON file under 24 KB.');
 let reply;try{reply=JSON.parse(raw);}catch{throw Error('The reply is not valid JSON. Paste or open the full reply.');}
 return verifyAgentReply(reply);
}
const testContext={records:[{id:'W01',recordId:'synthetic-fixture-review',title:'Fictional fixture interface review',finding:'Opening alignment should be checked against an independent mating drawing. No physical fixture has been measured.',status:'Synthetic method note',priority:3,url:''}],links:[['W01','informs','stage:engineer']]};
async function fixture(){
 const state=hydrate(empty()), v=fixtureBrief();
 const b=save(state,'brief',v.goal+'\n'+v.constraints+'\n'+v.acceptance,'Synthetic test');
 b.briefSnapshot=v;state.brief=v;
 const r=begin(state,{allowDraft:true});r.researchPolicy={mode:'local',brief:b.id};
 for(let n=0;!r.pipeline?.research&&n<8&&r.status==='running';n++){
  await runStep(state,r);syncHandoffs(state,r);
 }
 if(!r.pipeline?.research)throw Error('Synthetic research fixture did not reach the model handoff.');
 // Random IDs are not sent to the host or used in the request digest.
 return r;
}
const phases=['evidence',...Object.keys(MODEL_TASKS)];
export async function agentRequest(){
 const r=await fixture(), tasks=[];
 await generateEvidenceBrief(r,async(prompt,schema)=>{
  tasks.push({id:'evidence',prompt,schema});
  return '';
 },testContext);
 for(const id of phases.slice(1))await draftStage(r,id,testContext,async({system,prompt,schema})=>{
  tasks.push({id,system,prompt,schema});
  return {content:''};
 });
 if(tasks.length!==phases.length)throw Error('Synthetic fixture did not reach all model handoffs.');
 return {format,requestId:await sha(tasks),tasks};
}
export async function verifyAgentReply(reply){
 const request=await agentRequest(), r=await fixture();
 if(reply?.format!==format||reply.requestId!==request.requestId||!['dot','codex'].includes(reply.host))throw Error('Reply must match the current synthetic request and name its Dot or Codex host.');
 if(!reply.outputs||Object.keys(reply.outputs).length!==phases.length||!phases.every(id=>Object.hasOwn(reply.outputs,id)))throw Error('Reply needs exactly one output per requested task.');
 for(const {id,schema} of request.tasks){
  const output=reply.outputs[id];
  if(!output||typeof output!=='object'||Array.isArray(output)||JSON.stringify(output).length>3000||Object.keys(output).length!==schema.required.length||
     !schema.required.every(key=>Object.hasOwn(output,key)&&(schema.properties[key].type==='array'?Array.isArray(output[key]):typeof output[key]==='string')))
   throw Error('Malformed output for '+id+'.');
 }
 const evidence=await generateEvidenceBrief(r,async()=>JSON.stringify(reply.outputs.evidence),testContext);
 const stages={};
 for(const id of phases.slice(1))stages[id]=await draftStage(r,id,testContext,async()=>({content:JSON.stringify(reply.outputs[id]),model:'OpenAI / '+reply.host+' (host session; model ID not asserted)'}));
 const accepted=evidence?.status==='model'&&Boolean(evidence.proposal)&&Object.values(stages).every(s=>s.status==='draft');
 return {format,requestId:request.requestId,host:reply.host,accepted,
  model:'OpenAI host session (reported by operator, not authenticated by Studio)',
  evidence:{...evidence,model:undefined},stages,
  boundary:'Synthetic advisory test only. No key, browser model setting, engineering approval, physical validation or production workflow was changed.'};
}
