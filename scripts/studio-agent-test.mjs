#!/usr/bin/env node
// Local-only Dot/Codex test bridge. The host agent is the model; no network or credential lookup.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { empty,save } from '../dist/engine.mjs';
import { hydrate } from '../dist/wiki.mjs';
import { begin } from '../dist/autoloop.mjs';
import { runStep } from '../dist/step-runner.mjs';
import { syncHandoffs } from '../dist/auto-handoff.mjs';
import { fixtureBrief } from '../dist/studio-flow.mjs';
import { generateEvidenceBrief } from '../dist/evidence-brief.mjs';
import { draftStage,MODEL_TASKS } from '../dist/stage-model.mjs';

const format='StudioAgentTest/1';
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const read=async file=>JSON.parse(await readFile(file,'utf8'));
const usage='Usage: node scripts/studio-agent-test.mjs request | verify REPLY.json\nTest a built-in desktop fixture using your current Dot or Codex session as the model. No credentials are read.';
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
 return {format,requestId:sha(tasks),tasks};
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
async function main(){
 const [cmd,file,...rest]=process.argv.slice(2);
 if(cmd==='request'&&!file){const q=await agentRequest();return console.log(JSON.stringify(q,null,2));}
 if(cmd==='verify'&&file&&!rest.length){
  const result=await verifyAgentReply(await read(file));console.log(JSON.stringify(result,null,2));if(!result.accepted)process.exitCode=2;return;
 }
 throw Error(usage);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)main().catch(err=>{console.error(err.message);process.exitCode=1;});
