import {researchTarget,lookupVisuals,commonsThumb} from './research-target.mjs';
import {goodUrl} from './engine.mjs';
const clean=(x,n=600)=>typeof x==='string'?x.replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160|amp);/gi,' ').replace(/\s+/g,' ').trim().slice(0,n):'';
const tokens=x=>[...new Set((clean(x,15000).toLowerCase().match(/[a-z0-9]{3,}/g)||[]))];
const generic=new Set('qa design build research data test evidence example dimensions specifications study system device project novel prototype concept analysis article systems modeling development using experimental engineering and for the with from'.split(' '));
const noise=new Set('editorial correction retraction retracted erratum withdrawn frontmatter'.split(' '));
const doi=/^10\.\d{4,9}\/[-_./:;()\w]+$/i;
const supported=['journal-article','proceedings-article','posted-content','report','standard','report-series','dissertation','book-chapter'];
export function automaticPolicy(s,c,{publicOK=false}={}){
 const t=researchTarget(s),kw=(t?.keywords??[]).filter(x=>!generic.has(x.toLowerCase()));
 const short=kw.slice(0,3).join(' ');
 const spec=c?.loopShare==='on'&&clean(c.loopPublicQuery,150)?clean(c.loopPublicQuery,150):short;
 const visual=c?.loopShareVisual==='on'&&clean(c.loopPublicVisual,150)?clean(c.loopPublicVisual,150):short;
 return {version:1,mode:publicOK&&c?.loopLocalOnly!=='on'?'public':'local',spec,visual,keywords:kw,brief:t?.id??null};
}
function ranking(title,abstract,key){
 const ks=tokens(key.join(' ')).filter(x=>!generic.has(x)),words=new Set(tokens(title)),fromAbstract=new Set(tokens(abstract));
 const same=ks.filter(x=>words.has(x)),extra=ks.filter(x=>fromAbstract.has(x)&&!words.has(x));
 return {same,extra,score:same.length*5+extra.length*2};
}
function mention(abstract){
 const names={diameter:'diameter',width:'width',thickness:'thickness',length:'length',depth:'depth',height:'height',clearance:'clearance',tolerance:'tolerance',mass:'mass',temperature:'temperature',resolution:'resolution',wavelength:'wavelength'};
 const arr=[];
 // Facts only; no pasted sentences, no values from abstracts without a named parameter.
 for(const m of abstract.matchAll(/\b(diameter|width|thickness|length|depth|height|clearance|tolerance|mass|temperature|resolution|wavelength)\s*(?:of\s+|is\s+|was\s+|=\s*|:\s*|at\s+|\(\s*)?(\d+(?:\.\d+)?)(?:\s*[–-]\s*(\d+(?:\.\d+)?))?\s*(mm|cm|µm|μm|nm|kg|mg|g|°C)\b/gi)){
  const value=Number(m[2]),end=m[3]?Number(m[3]):null;const unit=m[4].replace('μ','µ');
  if(!Number.isFinite(value)||value<=0||end!==null&&(!Number.isFinite(end)||end<value))continue;
  const key=names[m[1].toLowerCase()]+' '+value+(end===null?'':'–'+end)+' '+unit;
  if(!arr.includes(key))arr.push(key);
 }
 return arr.slice(0,3);
}
export function selectPublicSpecifications(rows,query,{limit=4}={}){
 const keys=tokens(query).filter(x=>!generic.has(x)),used=new Set();
 return rows.flatMap(x=>{
  const d=clean(x?.DOI,240),t=clean(x?.title?.[0],250),a=clean(x?.abstract,14000);
  const type=x?.type;
  if(!doi.test(d)||!t||used.has(d.toLowerCase())||!supported.includes(type)||tokens(t).slice(0,3).some(x=>noise.has(x)))return [];
  const hit=ranking(t,a,keys);
  if(hit.same.length<Math.min(2,keys.length)&&!(hit.same.length>=1&&hit.same.length+hit.extra.length>=Math.min(2,keys.length)))return [];
  if(!keys.length)return [];
  used.add(d.toLowerCase());
  const values=hit.same.length>=2?mention(a):[];
  const venue=clean(x?.['container-title']?.[0],150);
  const year=x?.issued?.['date-parts']?.[0]?.[0];
  const context=[venue,Number.isInteger(year)?year:null].filter(Boolean).join(' · ');
  return [{id:'doi:'+d,title:t,url:'https://doi.org/'+d,status:values.length?'Reported measurements in a source abstract':'Selected publication lead, no quantitative evidence extracted',
   use:values.length?'Abstract metadata reports: '+values.join('; ')+'. These are source values, not adopted requirements. '+context:
    'Related by '+hit.same.join(', ')+(context?'. '+context:'')+'. No supported design measurement extracted; inspect the source before relying on it.',
   measurements:values,score:hit.score+(values.length?2:0),matches:hit.same,provider:'Crossref'}];
 }).sort((a,b)=>b.score-a.score||a.title.localeCompare(b.title)).slice(0,limit);
}
export function selectPublicVisuals(rows,query){
 const keys=tokens(query).filter(x=>!generic.has(x)),ids=new Set();
 return rows.flatMap(x=>{
  const url=goodUrl(x.url),thumb=commonsThumb(x.thumb),label=clean(x.title,200);
  let match;try{const u=new URL(url);match=u.host==='commons.wikimedia.org'&&/^\d+$/.test(u.searchParams.get('curid')||'')?u.searchParams.get('curid'):null;}catch{}
  if(!match||!thumb||!label||ids.has(match))return [];
  const rel=ranking(label,'',keys);
  if(!rel.same.length)return [];
  ids.add(match);
  return [{id:'visual:'+match,title:label,url,thumb,status:'Selected visual reference',kind:'Visual reference',use:clean(x.description,250)+'. Related by '+rel.same.join(', ')+'. Not a source of dimensions without a scale.',score:rel.score,matches:rel.same,provider:'Wikimedia Commons'}];
 }).sort((a,b)=>b.score-a.score||a.title.localeCompare(b.title)).slice(0,4);
}
export async function lookupPublicSpecifications(q,{request=fetch}={}){
 const u=new URL('https://api.crossref.org/works');
 u.search=new URLSearchParams({'query.bibliographic':q,rows:'14',select:'DOI,title,type,abstract,issued,container-title'});
 const res=await request(u,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
 if(!res.ok)throw Error('Crossref returned '+res.status);
 const body=(await res.json()).message?.items;
 const rows=Array.isArray(body)?body.slice(0,14):[];
 return {seen:rows.length,selected:selectPublicSpecifications(rows,q)};
}
export async function automaticResearch(policy,{request=fetch}={}){
 if(policy?.mode!=='public')return {status:'Workspace evidence only',sources:[],lanes:[]};
 async function run(name,query,fn){
  if(!query)return {name,status:'No public query',seen:0,selected:[]};
  try{return {name,status:'Completed',...await fn(query)};}
  catch{return {name,status:'Provider unavailable; continued with other evidence',seen:0,selected:[]};}
 }
 const [spec,visual]=await Promise.all([
  run('Crossref',policy.spec,q=>lookupPublicSpecifications(q,{request})),
  run('Wikimedia Commons',policy.visual,async q=>{let rows=await lookupVisuals(q,{request});
   let selected=selectPublicVisuals(rows,q);
   if(!selected.length&&q.split(/\s+/).length>2){const broad=q.split(/\s+/).slice(0,2).join(' '),more=await lookupVisuals(broad,{request});rows=rows.concat(more);selected=selectPublicVisuals(more,broad);}
   return {seen:rows.length,selected};
  })
 ]);
 return {status:'Automatic source selection complete',sources:[...spec.selected,...visual.selected],
  lanes:[spec,visual].map(x=>({name:x.name,status:x.status,seen:x.seen,accepted:x.selected.length}))};
}
