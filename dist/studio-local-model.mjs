export const LOCAL_SOL='gpt-6.2-sol';
const localKey=()=>globalThis.location?.hostname==='127.0.0.1'?globalThis.document?.querySelector('meta[name="studio-local-oauth"]')?.content:null;
export const localStudio=()=>Boolean(localKey());
export async function localOAuth(path,{method='GET',data,signal}={}){
 if(!localStudio()||!['/api/auth/status','/api/auth/connect','/api/auth/disconnect','/api/sol'].includes(path))throw Error('The local Studio runtime is unavailable.');
 const res=await fetch(path,{method,headers:{'X-Studio-Local':localKey(),...(data?{'Content-Type':'application/json'}:{})},
  body:data?JSON.stringify(data):undefined,signal,cache:'no-store',redirect:'error'});
 const reply=await res.json();
 if(!res.ok)throw Error((reply.error??'Local ChatGPT request failed.')+' ('+res.status+')');
 return reply;
}
export function localSolDraft({prompt,schema,system,signal}){
 return localOAuth('/api/sol',{method:'POST',data:{prompt,schema,system},signal});
}
