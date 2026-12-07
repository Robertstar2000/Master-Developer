const modes={
 format:{tier:'none',ceiling:0,label:'Formatting, CAD geometry and calculations: local deterministic code'},
 extract:{tier:'small',ceiling:700,label:'Extract or summarize evidence from the supplied context'},
 compare:{tier:'small',ceiling:1000,label:'Compare alternatives, escalate only if validation fails'},
 critique:{tier:'review',ceiling:1300,label:'Independent critique of a draft; returns observations, not approval'}
};
export function route(kind,opts={}){
 const p=modes[kind];if(!p)throw Error('Unknown model task.');
 const configured=Math.max(0,Math.min(1500,Math.floor(Number(opts.output)||p.ceiling)));
 return {...p,output:Math.min(p.ceiling,configured),fallback:p.tier==='small'&&opts.allowFallback===true?'review':null};
}
export function validateDraft(s,allowed=[]){
 let v;try{v=JSON.parse(s);}catch{return null;}
 if(!v||typeof v.summary!=='string'||!v.summary.trim()||!Array.isArray(v.citations)||!Array.isArray(v.unknowns)||v.unknowns.some(x=>typeof x!=='string')||v.citations.some(x=>typeof x!=='string'||!allowed.includes(x)))return null;
 if(allowed.length&&!v.citations.length)return null;
 return {summary:v.summary,citations:[...new Set(v.citations)],unknowns:v.unknowns};
}
export async function routedDraft(kind,{prompt,ids=[],small,review,allowFallback=false,maxInputBytes=12000,maxOutputTokens=1400,call}={}){
 const plan=route(kind,{allowFallback,output:maxOutputTokens});
 if(plan.tier==='none')return {status:'deterministic',attempts:[]};
 if(typeof prompt!=='string'||new TextEncoder().encode(prompt).byteLength>Math.min(65000,maxInputBytes))throw Error('Prompt exceeds the configured byte budget.');
 if(typeof call!=='function')throw Error('No model adapter configured.');
 const attempts=[];
 for(const tier of [plan.tier,plan.fallback].filter(Boolean)){
  const model=tier==='small'?small:review;
  if(!model||attempts.some(x=>x.model===model))continue;
  const reply=await call({model,prompt,maxOutputTokens:plan.output});
  const result=validateDraft(reply?.content,ids);
  attempts.push({tier,model,usage:reply?.usage??null,valid:Boolean(result)});
  if(result)return {status:'draft',result,attempts};
 }
 return {status:'needs human review',attempts};
}
