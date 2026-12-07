import {stageGuidance} from './guidance.mjs';
import {current,STAGES} from './engine.mjs';
import {graph} from './wiki.mjs';
const clean=s=>String(s??'');
const tokens=s=>clean(s).toLowerCase().match(/[a-z0-9]{3,}/g)||[];
export const bytes=s=>new TextEncoder().encode(s).byteLength;
export const textFile=f=>{
 if(!/\.(txt|md|csv|json|tsv|log)$/i.test(f?.name||'')||typeof f.data!=='string')return '';
 try{return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(f.data),x=>x.charCodeAt(0))).replace(/\u0000/g,'');}catch{return '';}
};
export function searchContext(state,query,limit=12){
 const q=[...new Set(tokens(query))];if(!q.length)return [];
 return graph(state).nodes.map(x=>{
  const f=x.kind==='file'?state.wiki.files.find(y=>y.id===x.id):null;
  const content=f?textFile(f):'';
  const title=new Set(tokens(x.title)),words=new Set(tokens(x.body+' '+content));
  const score=q.reduce((a,t)=>a+(title.has(t)?4:0)+(words.has(t)?1:0),0);
  const hit=content.toLowerCase().search(q.filter(t=>words.has(t)).join('|')||/$^/);
  return {...x,score,snippet:content?(hit<0?content.slice(0,600):content.slice(Math.max(0,hit-120),hit+480)):clean(x.body).slice(0,600)};
 }).filter(x=>x.score).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,limit);
}
export function boundedHandoff(state,stage,query,max=12000){
 const spec=STAGES.find(x=>x.id===stage);
 if(!spec||!Number.isInteger(max)||max<3000||max>65000)throw Error('Choose a stage and context budget between 3,000 and 65,000 bytes.');
 const clip=(t,n)=>{const s=clean(t);return s.length>n?s.slice(0,n)+'…':s};
 const copy=r=>r?{id:r.id,rev:r.rev,status:r.status,stage:r.stage,body:clip(r.body,380)}:null;
 const brief=current(state,'brief'),previous=current(state,STAGES[STAGES.indexOf(spec)-1]?.id);
 const latestChanges=(state.studio?.changes||[]).slice(-2).map(x=>({id:x.id,title:clip(x.title,100),body:clip(x.body,200),stage:x.stage}));
 const seed={stage,goal:spec.prompt,processGuidance:stageGuidance(stage),brief:copy(brief),previous:copy(previous),changes:latestChanges,evidence:[],omitted:0};
 const encode=()=>JSON.stringify(seed);
 const candidates=searchContext(state,query||state.brief?.goal,Infinity).filter(x=>x.id!==brief?.id&&x.id!==previous?.id);
 for(const x of candidates){
  const y={id:x.id,kind:x.kind,title:clip(x.title,180),status:x.status,stage:x.stage,text:clip(x.snippet,600)};
  seed.evidence.push(y);
  if(bytes(encode())>max-8){seed.evidence.pop();seed.omitted++;}
 }
 if(bytes(encode())>max)throw Error('Budget too small for primary context.');
 return {data:seed,encoded:encode(),size:bytes(encode())};
}
export function stageProgress(s){
 const checks=STAGES.map(x=>({stage:x.name,id:x.id,status:current(s,x.id)?.status||'not started'}));
 const next=checks.find(x=>x.status!=='approved')||null;
 return {checks,next,open:s.blockers.filter(x=>x.status!=='closed').length};
}
