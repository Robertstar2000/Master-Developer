import {current} from './engine.mjs';
const E={reported:'Reported in source',observed:'User-recorded observation',derived:'Derived estimate',assumed:'Assumption',unknown:'Unknown'};
export const claimTypes=Object.entries(E);
const unt=x=>String(x??'').trim();
const schemas={
 length:{mm:[1,0],cm:[10,0],m:[1000,0],in:[25.4,0]}, mass:{g:[1,0],kg:[1000,0]}, duration:{s:[1,0],min:[60,0],h:[3600,0]}, power:{W:[1,0],mW:[.001,0]}, voltage:{V:[1,0],mV:[.001,0]}, temperature:{'°C':[1,0],K:[1,-273.15]}, pressure:{Pa:[1,0],kPa:[1000,0],bar:[100000,0]}, flow:{'kg/h':[1,0],'kg/s':[3600,0]}, fraction:{'%':[1,0]}
};
const units=Object.fromEntries(Object.entries(schemas).flatMap(([dimension,map])=>Object.entries(map).map(([k,v])=>[k,{k,dim:dimension,scale:v[0],add:v[1]}])));
export const claimUnits=Object.keys(units);
const bounded=(x,where,n,{optional=false}={})=>{const s=unt(x);if((!optional&&!s)||s.length>n||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s))throw Error('Enter '+where+' (up to '+n+' characters).');return s;};
const scalar=x=>typeof x==='number'||typeof x==='string'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(x.trim())?Number(x):NaN;
const key=x=>unt(x).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export function normalizedMeasurement(v){
 const parameter=unt(v.parameter),lo=unt(v.lower),hi=unt(v.upper),unit=unt(v.unit);
 if(!parameter&&!lo&&!hi&&!unit)return null;
 if(!parameter||!lo||!Object.hasOwn(units,unit)||parameter.length>100)throw Error('A numeric claim needs a parameter, value and supported unit.');
 const a=scalar(lo),b=hi?scalar(hi):a;
 if(!Number.isFinite(a)||!Number.isFinite(b)||a>b||Math.max(Math.abs(a),Math.abs(b))>1e12)throw Error('Enter a finite value or non-decreasing range.');
 const u=units[unit],low=a*u.scale+u.add,high=b*u.scale+u.add;
 return {parameter,key:key(parameter),low,high,dimension:u.dim,display:lo+(hi&&b!==a?'–'+hi:'')+' '+unit,unit,bounds:[a,b]};
}
export function makeClaim(s,v){
 const b=current(s,'brief'),kind=v.kind;
 if(!b||!Object.hasOwn(E,kind))throw Error('Save a brief and choose an evidence class.');
 const source=s.sources.find(x=>x.id===v.source);
 if(!source)throw Error('Choose a saved evidence source.');
 const previous=v.previous?(s.evidenceClaims??[]).find(x=>x.id===v.previous&&x.brief===b.id):null;
 if(v.previous&&(!previous||s.evidenceClaims.some(x=>x.supersedes===previous.id)))throw Error('Revise a current evidence claim.');
 const number=normalizedMeasurement(v);
 const scope=bounded(v.scope,'the conditions and applicability',240);
 return {id:crypto.randomUUID(),brief:b.id,rev:(previous?.rev??0)+1,supersedes:previous?.id??null,source:source.id,kind,
  locator:bounded(v.locator,'a page, figure, record, or calculation identifier',120),title:bounded(v.title,'a claim title',135),text:bounded(v.text,'the documented claim',600),
  scope,scopeKey:key(scope),number,at:new Date().toISOString()};
}
export function activeClaims(s,brief=current(s,'brief')?.id){
 const a=(s.evidenceClaims??[]).filter(x=>x.brief===brief);
 const old=new Set(a.map(x=>x.supersedes));
 return a.filter(x=>!old.has(x.id));
}
const overlap=(a,b)=>Math.min(a.high,b.high)>=Math.max(a.low,b.low)-1e-9*Math.max(1,Math.abs(a.high),Math.abs(b.high));
export function compareClaims(s,brief=current(s,'brief')?.id){
 const list=activeClaims(s,brief).filter(x=>x.number&&['reported','observed','derived'].includes(x.kind));
 const found=[];
 for(const [i,a] of list.entries())for(const b of list.slice(i+1)){
  if(a.number.key!==b.number.key||a.number.dimension!==b.number.dimension)continue;
  // Cross-condition comparisons are explicitly incomparable, not conflicts.
  if(a.scopeKey!==b.scopeKey)continue;
  if(!overlap(a.number,b.number))found.push({a:a.id,b:b.id,parameter:a.number.parameter,scope:a.scope,aValue:a.number.display,bValue:b.number.display});
  if(found.length>=40)return found;
 }
 return found;
}
export function evidenceSeeds(s,brief){
 const sources=new Map(s.sources.map(x=>[x.id,x]));
 return activeClaims(s,brief).slice(-12).map(c=>{
  const source=sources.get(c.source);
  return {id:c.id,title:c.title,url:source?.url||null,use:c.text+(c.number?' · Reported numeric value: '+c.number.display+'.':'')+' Conditions: '+c.scope+'. Locator: '+c.locator+'.',claim:c,status:E[c.kind]+'; not a design requirement',kind:'Traceable evidence claim'};
 });
}
export function validateClaims(s){
 if(s.evidenceClaims===undefined)return;
 if(!Array.isArray(s.evidenceClaims)||s.evidenceClaims.length>180)throw Error('Invalid evidence-claim register.');
 const ids=new Set(), sources=new Set(s.sources.map(x=>x.id)), briefs=new Set(s.records.filter(x=>x.stage==='brief').map(x=>x.id));
 for(const c of s.evidenceClaims){
  if(!c||!/^[\w:-]{1,140}$/.test(c.id||'')||ids.has(c.id)||!sources.has(c.source)||!briefs.has(c.brief)||!Object.hasOwn(E,c.kind)||!Number.isInteger(c.rev)||c.rev<1||!Number.isFinite(Date.parse(c.at))||
   c.supersedes&&!ids.has(c.supersedes)||c.scopeKey!==key(c.scope))throw Error('Evidence claims have an invalid record or source link.');
  for(const [name,n] of [['title',135],['text',600],['scope',240],['locator',120]])bounded(c[name],name,n);
  if(c.number){
   const o=c.number,u=units[o.unit];
   if(!u||o.dimension!==u.dim||o.key!==key(o.parameter)||!Array.isArray(o.bounds)||o.bounds.length!==2||!o.bounds.every(Number.isFinite)||!Number.isFinite(o.low)||!Number.isFinite(o.high)||o.low>o.high||o.low!==o.bounds[0]*u.scale+u.add||o.high!==o.bounds[1]*u.scale+u.add||String(o.display).length>100)throw Error('Invalid evidence measurement.');
  }
  ids.add(c.id);
 }
}
