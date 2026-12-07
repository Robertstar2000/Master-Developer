const PACKAGE='https://cdn.jsdelivr.net/npm/@wllama/wllama@4.0.0/esm/';
const WEIGHTS='https://huggingface.co/tensorblock/SmolLM2-135M-Instruct-GGUF/resolve/32db44d69cedb731dc0fc96f60e01a86c6f5919d/SmolLM2-135M-Instruct-Q3_K_M.gguf';
let engine=null, loading=null;
const bytes=93511232;
async function weights(progress){
 const asset=new Request(WEIGHTS,{credentials:'omit',referrerPolicy:'no-referrer'});
 let cache,cached;
 try{cache=await caches.open('workbench-llm-assets-v1');cached=await cache.match(asset);}catch{}
 if(cached){const b=await cached.blob();if(b.size===bytes){progress(100);return b;}}
 const r=await fetch(asset,{signal:AbortSignal.timeout(95000)});
 if(!r.ok||!r.body)throw Error('Weights download returned HTTP '+r.status);
 const reader=r.body.getReader(),parts=[];let read=0;
 try{while(true){const w=await reader.read();if(w.done)break;read+=w.value.length;if(read>bytes)throw Error('Model size exceeds pinned file.');parts.push(w.value);progress(Math.floor(read/bytes*100));}}
 finally{reader.releaseLock();}
 if(read!==bytes)throw Error('Pinned model download incomplete.');
 const blob=new Blob(parts,{type:'application/octet-stream'});
 if(cache)void cache.put(asset,new Response(blob,{headers:{'Content-Type':'application/octet-stream'}})).catch(()=>{});
 return blob;
}
export async function loadEvidenceModel(progress=()=>{}){
 if(engine)return engine;
 if(!loading)loading=(async()=>{
  let Wllama;try{({Wllama}=await import(PACKAGE+'index.min.js'));}catch(e){throw Error('Runtime import: '+e.message);}
  const llm=new Wllama({default:PACKAGE+'wasm/wllama.wasm'},{logger:{log(){},debug(){},info(){},warn(){},error(){}}});
  try{const model=await weights(progress);progress('Loading model into memory…');await llm.loadModel([model],{n_ctx:2048,n_threads:1,n_gpu_layers:0});}
  catch(err){try{await llm.exit();}catch{}throw Error('Model load: '+err.message);}
  engine=llm;return llm;
 })().finally(()=>{loading=null;});
 return loading;
}
export async function writeEvidenceWithModel(prompt,schema,progress=()=>{}){
 const llm=await loadEvidenceModel(progress);
 progress('Writing a cited synthesis from the selected sources…');
 const res=await llm.createChatCompletion({
  messages:[{role:'system',content:'You summarize supplied evidence only. Use the required JSON schema.'},{role:'user',content:prompt}],
  temperature:0.1,top_k:12,max_tokens:110,
  response_format:{type:'json_schema',json_schema:{name:'evidence_brief',schema,strict:true}}
 });
 return res.choices?.[0]?.message?.content??'';
}
