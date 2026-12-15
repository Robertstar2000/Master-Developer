import {agentRequest,verifyAgentText,MAX_TEST_REPLY} from './studio-agent-test.mjs';
const $=id=>document.getElementById(id);
const json=v=>JSON.stringify(v,null,2)+'\n';
let request,receipt,revision=0;
function download(name,value){
 const url=URL.createObjectURL(new Blob([json(value)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function clearResult(){
 revision++;receipt=null;$('receipt').hidden=true;$('results').replaceChildren();$('result-status').textContent='';
}
function showRow(name,accepted){
 const li=document.createElement('li');li.textContent=name+': '+(accepted?'Accepted':'Not accepted');$('results').append(li);
}
async function init(){
 try{
  request=await agentRequest();$('request').disabled=false;$('copy').disabled=!navigator.clipboard;
 }catch{$('request-status').textContent='The test request could not be prepared. Refresh the page and try again.';}
}
$('request').onclick=()=>{if(request)download('studio-model-test-request.json',request);};
$('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(json(request));$('request-status').textContent='Test request copied.';}
 catch{$('request-status').textContent='Clipboard unavailable. Use Download test request instead.';}
};
$('reply').addEventListener('input',clearResult);
$('reply-file').onchange=async()=>{
 clearResult();
 const version=revision,file=$('reply-file').files?.[0];if(!file)return;
 $('reply').value='';
 try{
  if(file.size>MAX_TEST_REPLY)throw Error('Choose a reply JSON file under 24 KB.');
  const raw=await file.text();if(version===revision)$('reply').value=raw;
 }catch(err){if(version===revision)$('result-status').textContent=err.message;}
 finally{$('reply-file').value='';}
};
$('reply-form').onsubmit=async event=>{
 event.preventDefault();clearResult();
 const version=revision;
 $('result-status').textContent='Checking the reply locally…';
 try{
  const checked=await verifyAgentText($('reply').value);
  if(version!==revision)return;
  receipt=checked;
  const evidenceAccepted=checked.evidence.status==='model'&&Boolean(checked.evidence.proposal);
  const accepted=Number(evidenceAccepted)+Object.values(checked.stages).filter(x=>x.status==='draft').length;
  $('result-status').textContent=accepted+' of 7 model outputs accepted ('+(checked.host==='dot'?'Dot':'Codex')+' reply).';
  showRow('Evidence',evidenceAccepted);
  for(const [id,stage] of Object.entries(checked.stages))showRow(id[0].toUpperCase()+id.slice(1),stage.status==='draft');
  $('receipt').hidden=false;
 }catch(err){if(version===revision)$('result-status').textContent=err.message;}
};
$('receipt').onclick=()=>{if(receipt)download('studio-model-test-receipt.json',receipt);};
void init();
