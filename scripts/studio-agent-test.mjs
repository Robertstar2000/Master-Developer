#!/usr/bin/env node
import {readFile,stat} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {agentRequest,verifyAgentText,MAX_TEST_REPLY} from '../dist/studio-agent-test.mjs';
export {agentRequest,verifyAgentReply} from '../dist/studio-agent-test.mjs';
const usage='Usage: node scripts/studio-agent-test.mjs request | verify REPLY.json';
async function main(){
 const [cmd,file,...rest]=process.argv.slice(2);
 if(cmd==='request'&&!file){const q=await agentRequest();return console.log(JSON.stringify(q,null,2));}
 if(cmd==='verify'&&file&&!rest.length){
  const info=await stat(file);if(!info.isFile()||info.size>MAX_TEST_REPLY)throw Error('Choose a reply JSON file under 24 KB.');
  const result=await verifyAgentText(await readFile(file,'utf8'));console.log(JSON.stringify(result,null,2));if(!result.accepted)process.exitCode=2;return;
 }
 throw Error(usage);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)main().catch(err=>{console.error(err.message);process.exitCode=1;});
