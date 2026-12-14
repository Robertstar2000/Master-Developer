import {STAGES,current,invalidate,note} from './engine.mjs';
const collections=['requirements','verification','risks','decisions','trades','protocols','datasets','drawings','packages','comments','milestones','changes','models'];
export const rows=(s,k)=>s.studio?.[k]||[];
const id=()=>crypto.randomUUID();
const time=()=>new Date().toISOString();
function staleReview(s,reason){if(current(s,'review')?.status==='approved'){const focus=s.focus;invalidate(s,'review',reason);s.focus=focus;}}
export function required(x,label,max=12000){
 if(typeof x!=='string'||!x.trim()||x.length>max)throw Error('Enter '+label+' (up to '+max+' characters).');
 return x.trim();
}
export function number(x,label,min=-Infinity,max=Infinity){
 if((typeof x!=='string'&&typeof x!=='number')||String(x).trim()===''||!Number.isFinite(+x)||+x<min||+x>max)throw Error('Enter a valid '+label+'.');
 return +x;
}
export function initStudio(s){s.studio??={};for(const k of collections)s.studio[k]??=[];return s.studio;}
export function findRow(s,k,id){const x=rows(s,k).find(r=>r.id===id);if(!x)throw Error('Select an existing '+k+' record.');return x;}
export function add(s,k,rec,revOf){
 if(!collections.includes(k))throw Error('Unknown collection.');
 const a=initStudio(s)[k];
 if(a.length>=300)throw Error('This register already has 300 entries. Archive before adding more.');
 const prev=revOf?findRow(s,k,revOf):null;
 if(prev&&a.some(x=>x.supersedes===prev.id))throw Error('Revise the current record, not a superseded revision.');
 const x={...rec,id:id(),at:time(),rev:(prev?.rev||0)+1,supersedes:prev?.id??null};
 a.push(x);note(s,'Recorded '+k+': '+String(rec.title??rec.name??'entry').slice(0,240));return x;
}
export function latest(s,k){
 const r=rows(s,k), old=new Set(r.map(x=>x.supersedes).filter(Boolean));return r.filter(x=>!old.has(x.id));
}
export function saveRequirement(s,v){
 const x=add(s,'requirements',{title:required(v.title,'requirement title',200),body:required(v.body,'measurable acceptance rule'),source:required(v.source,'source',600),stage:'engineer',priority:['must','should'].includes(v.priority)?v.priority:'should'},v.previous);
 staleReview(s,'Requirement register changed; recheck the release.');return x;
}
export function recordVerification(s,v){
 const req=findRow(s,'requirements',v.requirement);
 if(!latest(s,'requirements').includes(req))throw Error('Select the current requirement revision.');
 const result=v.result==='pass'||v.result==='fail'?v.result:'planned';
 const method=required(v.method,'verification method',100);
 if(!['test','analysis','inspection','demonstration'].includes(method))throw Error('Choose a verification method.');
 const x=add(s,'verification',{title:req.title,requirement:req.id,method,result,stage:'engineer',source:result==='planned'?String(v.source||''):required(v.source,'verification evidence',1600),reviewer:result==='planned'?String(v.reviewer||''):required(v.reviewer,'reviewer',160),body:required(v.body,'method or observed result')});
 staleReview(s,'Verification record changed; recheck the release.');return x;
}
export function matrix(s){
 return latest(s,'requirements').map(r=>{
  const v=rows(s,'verification').filter(x=>x.requirement===r.id).at(-1);
  const status=v?.result==='fail'?'Failed':v?.result==='pass'?(v.method==='test'?'Test pass recorded':v.method+' pass recorded'):'Open';
  return {r,v,status};
 });
}
export function risk(s,v){
 const p=number(v.p,'likelihood (1–5)',1,5),impact=number(v.impact,'impact (1–5)',1,5);
 if(!Number.isInteger(p)||!Number.isInteger(impact))throw Error('Use whole numbers for scores.');
 return add(s,'risks',{title:required(v.title,'risk',200),p,impact,score:p*impact,owner:required(v.owner,'owner',160),body:required(v.body,'mitigation and trigger'),status:v.status==='closed'?'closed':'open',stage:'review'},v.previous);
}
export function decision(s,v){
 return add(s,'decisions',{title:required(v.title,'decision title',200),body:required(v.body,'decision and rationale'),source:required(v.source,'source or decision maker',600),status:v.status==='decided'?'decided':'proposed',stage:'develop'},v.previous);
}
export function compare(s,v){
 const criteria=String(v.criteria||'').split(/\r?\n/).filter(x=>x.trim()).map(x=>{const p=x.split('|');if(p.length!==4)throw Error('Use criterion | weight | A score | B score.');return {name:required(p[0],'criterion',120),weight:number(p[1],'weight',0.01,1000),a:number(p[2],'score A',0,10),b:number(p[3],'score B',0,10)}});
 if(!criteria.length||criteria.length>20)throw Error('Enter 1–20 criteria.');
 const sum=criteria.reduce((a,x)=>a+x.weight,0);
 const score=k=>Math.round(criteria.reduce((a,x)=>a+x[k]*x.weight,0)/sum*100)/100;
 return add(s,'trades',{title:required(v.title,'trade title',200),a:required(v.a,'option A',200),b:required(v.b,'option B',200),criteria,aScore:score('a'),bScore:score('b'),body:required(v.body,'evidence and uncertainty'),stage:'develop'});
}
export function protocol(s,v){
 const blocker=v.blocker?(s.blockers??[]).find(b=>b.id===v.blocker):null;
 if(v.blocker&&!blocker)throw Error('Choose an existing blocker in this workspace.');
 const baseline=current(s,'brief');
 const mode=['simulation','bench','field','desk'].includes(v.mode)?v.mode:'desk';
 return add(s,'protocols',{title:required(v.title,'protocol title',200),hypothesis:required(v.hypothesis,'hypothesis'),body:required(v.body,'methods, controls and stop rule'),metric:required(v.metric,'metric and unit',200),criterion:required(v.criterion,'decision threshold',400),mode,blocker:blocker?.id??null,baseline:baseline?.id??null,stage:'research',status:'locked snapshot'},v.previous);
}
export function parseCSV(text){
 if(typeof text!=='string'||text.length>90000)throw Error('CSV must be under 90 KB.');
 let rows=[],row=[],field='',q=false,closed=false;
 const push=()=>{row.push(field);field='';closed=false;};const end=()=>{push();if(row.some(x=>x!==''))rows.push(row);row=[];};
 for(let i=0;i<text.length;i++){
  const c=text[i];if(q){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{q=false;closed=true;}}else field+=c;continue;}
  if(c==='\r'&&text[i+1]==='\n')continue;
  if(c===',')push();else if(c==='\n'||c==='\r')end();else if(c==='"'&&!field&&!closed)q=true;else if(closed||c==='"')throw Error('Invalid CSV quoting.');else field+=c;
 }
 if(q)throw Error('Unclosed quoted CSV field.');end();
 if(rows.length<2||rows.length>5001||rows[0].length>36||rows.some(x=>x.length!==rows[0].length))throw Error('CSV needs a header and 1–5,000 equally sized rows, up to 36 columns.');
 rows[0][0]=rows[0][0].replace(/^\uFEFF/,'');
 if(rows[0].some(x=>!x.trim())||new Set(rows[0]).size!==rows[0].length)throw Error('Use unique nonempty column headers.');
 return {header:rows.shift(),rows};
}
export function describe(values){
 const x=values.filter(v=>String(v).trim()!==''&&Number.isFinite(+v)).map(Number).sort((a,b)=>a-b),n=x.length;
 if(!n)return {n:0,excluded:values.length};
 const mean=x.reduce((a,b)=>a+b/n,0),m=n>>1;
 const sd=n>1?Math.sqrt(x.reduce((a,b)=>a+(b-mean)**2/(n-1),0)):null;
 if(!Number.isFinite(mean)||(sd!==null&&!Number.isFinite(sd)))throw Error('Values are too large for reliable descriptive statistics.');
 return {n,excluded:values.length-n,min:x[0],median:n%2?x[m]:x[m-1]/2+x[m]/2,max:x[n-1],mean,sd};
}
export function dataset(s,v){
 const proto=findRow(s,'protocols',v.protocol);
 const parsed=parseCSV(v.csv),i=parsed.header.indexOf(v.column);
 if(i<0)throw Error('Enter an exact CSV column header.');
 return add(s,'datasets',{title:required(v.title,'dataset title',200),body:required(v.body,'source and collection notes'),protocol:proto.id,column:v.column,statistics:describe(parsed.rows.map(r=>r[i])),csv:v.csv,stage:'research'});
}
export function milestone(s,v){
 const due=required(v.due,'target date',10);
 if(!/^\d{4}-\d\d-\d\d$/.test(due)||!Number.isFinite(Date.parse(due))||new Date(due).toISOString().slice(0,10)!==due)throw Error('Enter a real calendar date.');
 return add(s,'milestones',{title:required(v.title,'milestone',200),due,owner:required(v.owner,'owner',160),source:required(v.source,'source',600),status:v.status==='done'?'done':'open',stage:'review'},v.previous);
}
export function comment(s,v){
 const rev=s.records.find(x=>x.id===v.revision);
 if(!rev)throw Error('Choose a saved stage revision.');
 return add(s,'comments',{title:required(v.author,'name',160),body:required(v.body,'review comment'),stage:rev.stage,revision:rev.id});
}
export function change(s,v){
 const target=STAGES.find(x=>x.id===v.target);
 if(!target)throw Error('Choose a stage to reopen.');
 const graphIDs=new Set([...s.records.map(x=>x.id),...collections.flatMap(k=>rows(s,k).map(x=>x.id))]);
 if(v.link&&!graphIDs.has(v.link))throw Error('Choose a link in this workspace.');
 const x=add(s,'changes',{title:required(v.title,'change title',200),stage:target.id,body:required(v.body,'change impact and affected artifacts'),source:required(v.source,'decision source',600),link:v.link||null,affected:STAGES.slice(STAGES.indexOf(target)).map(y=>current(s,y.id)?.id).filter(Boolean)});
 invalidate(s,target.id,x.title);return x;
}
export function studioGraph(s){
 const nodes=collections.flatMap(k=>rows(s,k).map(x=>({id:x.id,kind:k,title:x.title,body:x.body||'',status:x.status||x.result||'recorded',stage:x.stage})));
 const edges=collections.flatMap(k=>rows(s,k).flatMap(x=>[['stage:'+x.stage,'records',x.id],[x.id,'supersedes',x.supersedes],[x.id,'verifies',x.requirement],[x.id,'uses_protocol',x.protocol],[x.id,'tests',x.blocker],[x.id,'uses_brief',x.baseline],[x.id,'comments_on',x.revision],[x.id,'references',x.link],...(x.affected||[]).map(y=>[x.id,'stales',y])].filter(([, ,to])=>to).map(([from,rel,to])=>({from,rel,to}))));
 return {nodes,edges};
}
export function validateStudio(s){
 if(s.studio===undefined)return;
 if(!s.studio||typeof s.studio!=='object'||Array.isArray(s.studio))throw Error('Invalid registers.');
 const known=new Set([...s.records,...s.tasks,...s.sources,...s.wiki?.notes||[],...s.wiki?.files||[]].map(x=>x.id)); const check=(v,d=0)=>{if(d>8)throw Error('Backup collection nesting is too deep.');if(v===null||typeof v==='boolean')return;if(typeof v==='string'&&v.length<=90000)return;if(typeof v==='number'&&Number.isFinite(v))return;if(v&&typeof v==='object'){if(Object.keys(v).length>350)throw Error('Backup record has too many fields.');for(const x of Object.values(v))check(x,d+1);return;}throw Error('Invalid field in register.');};
 for(const [k,a] of Object.entries(s.studio)){
  if(!collections.includes(k)||!Array.isArray(a)||a.length>300)throw Error('Invalid backup register.');
  for(const x of a){
   if(!x||typeof x.id!=='string'||!/^[\w-]{1,100}$/.test(x.id)||known.has(x.id)||(!Number.isInteger(x.rev)||x.rev<1)||typeof x.title!=='string'||!STAGES.some(y=>y.id===x.stage))throw Error('Invalid or duplicated register record.');
   known.add(x.id);check(x);
   const f=(k,n=12000)=>typeof x[k]==='string'&&x[k].length<=n;
   if(k==='drawings'&&(!f('partNo',36)||!f('material',80)||!f('body',350)||!x.part||!['w','h','t','tol','web'].every(n=>Number.isFinite(x.part[n]))||!Array.isArray(x.part.holes)||x.part.holes.length>16||x.part.holes.some(h=>!h||!['x','y','d'].every(n=>Number.isFinite(h[n])))))throw Error('Invalid drawing register record.');
   if(k==='packages'&&(!f('interfaces')||!f('limits')||!f('body')||!x.references||Array.isArray(x.references)||Object.values(x.references).some(a=>!Array.isArray(a)||a.some(x=>typeof x!=='string'))))throw Error('Invalid design document record.');
   if(k==='datasets'&&(!f('protocol',100)||!rows(s,'protocols').some(q=>q.id===x.protocol)||!f('csv',90000)||!f('column',300)||!x.statistics||typeof x.statistics!=='object'||!Number.isInteger(x.statistics.n)))throw Error('Invalid dataset record.');
   if(k==='milestones'&&!f('due',10))throw Error('Invalid milestone record.');
   if(k==='changes'&&(!Array.isArray(x.affected)||x.affected.length>5))throw Error('Invalid change record.');

  }
 }
}
