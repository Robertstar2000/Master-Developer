// Local analysis only. Preregister before measuring. No physical approval or automatic issue closure.
const TYPES={
 thermal:{label:'Passive desktop thermal comparison',unit:'°C',outcome:'bulk-air temperature at the same elapsed time',range:[0,45],expected:'decrease',effect:2,bound:0.25,apparatus:'Two inert desktop enclosures, one unmodified low-power 5 V source (at most 2 W), separate calibrated ambient and air thermometers, a timer, and a nonconductive bench.',control:'Keep heat source, orientation, probe position, elapsed time and starting temperature fixed. Let the setup return to the same measured start temperature before every trial.',stop:'Disconnect the low-power source if a measured point reaches 45 °C, safe touch is uncertain, or an instrument faults. Record the interruption; do not substitute a result.'},
 'water-temperature':{label:'Low-temperature water blending comparison',unit:'°C',outcome:'mixed water temperature at a fixed elapsed time',range:[5,45],expected:'increase',effect:2,bound:0.25,apparatus:'Plain water only, two open containers, a scale, calibrated thermometers, a stirrer, and a timer. Keep both feeds between 5 °C and 45 °C. No pressure or chemical additives.',control:'Hold vessel, total mass, starting feed temperatures, stirring method and sample time fixed. Change only the blending condition. Use fresh water and reset the vessel for each trial.',stop:'Abort if water or apparatus leaves the defined temperature range, instrumentation faults, or a spill compromises the measurements. Do not substitute a result.'},
 'desktop-fit':{label:'Inert desktop fit comparison',unit:'mm',outcome:'settled fit gap measured without applied load',range:[0,25],expected:'decrease',effect:0.25,bound:0.02,apparatus:'Two inert desktop specimens (e.g., plastic sample tabs), a calibrated caliper or feeler gauge, and a flat clean surface. No load-bearing claim or energized mechanism.',control:'Use paired specimens from the same material batch or setup block, reset seating between runs, and use the same zeroing, orientation and contact method. Do not force parts into engagement.',stop:'Stop if parts bind, fracture, or require force. Record the interruption; do not substitute a result.'}
};
const HEAD=['plan_id','run_id','executed_order','measured_value','ambient_c','observation_id','notes'];
const HEX=/^[0-9a-f]{64}$/;
const NUM=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const AMBIENT=[10,35];
const t95={3:3.182446305,5:2.570581836,7:2.364624252,9:2.262157163,11:2.20098516,13:2.160368656,15:2.131449546,17:2.109815578,19:2.093024054};
const rounded=(n)=>Number(n.toFixed(4)).toString();
const fmt=(n)=>Number(n.toFixed(6));
const dump=x=>JSON.stringify(x,null,2)+'\n';
const csv=(header,rows)=>[header,...rows].map(row=>row.map(v=>{const s=String(v??'');return /[",\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;}).join(',')).join('\n')+'\n';
const safeMd=s=>String(s).replace(/[\\`*_[\]{}<>#!]/g,'\\$&');
const avg=xs=>xs.reduce((s,v)=>s+v,0)/xs.length;
const numeric=(r,k,min,max)=>{const raw=r[k],v=typeof raw==='number'||(typeof raw==='string'&&NUM.test(raw.trim()))?Number(raw):NaN;if(!Number.isFinite(v)||v<min||v>max)throw RangeError(k+' must be '+min+' to '+max+'.');return v;};
const fail=(message)=>{throw new RangeError(message);};
function clean(s,max,key){
 if(typeof s!=='string'||!s.trim()||s.trim().length>max||/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(s))fail('Invalid '+key+'.');
 return s.trim();
}
const ref=(s,key)=>s===''?'':typeof s==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,59}$/.test(s)?s:fail('Invalid '+key+'.');
function validate(options){
 if(options===null||typeof options!=='object'||Array.isArray(options))fail('Expected a protocol options record.');
 const kind=Object.hasOwn(options,'kind')?options.kind:'thermal';
 if(typeof kind!=='string'||!Object.hasOwn(TYPES,kind))fail('Choose one of the supported benign bench comparisons.');
 const template=TYPES[kind];
 const defaults={kind,title:template.label,baselineLabel:'Baseline',comparisonLabel:'Candidate',blocks:6,seed:104729,direction:template.expected,minimumEffect:template.effect,measurementBound:template.bound,maxAmbientPairDeltaC:0.75,requirementId:'',blockerId:'',configurationA:'Reference configuration',configurationB:'Single deliberate change from reference',procedure:'Reset the setup, allow it to settle, and take the recorded outcome at the same point in each trial.'};
 for(const k of Object.keys(options))if(!Object.hasOwn(defaults,k))fail('Unknown protocol field: '+k+'.');
 const o={...defaults,...options};
 const blocks=numeric(o,'blocks',4,20),seed=numeric(o,'seed',1,0xffffffff);
 if(!Number.isInteger(blocks)||blocks%2)fail('Use an even number of paired blocks from 4 to 20 for balanced order.');
 if(!Number.isInteger(seed))fail('Seed must be a positive integer.');
 const baselineLabel=clean(o.baselineLabel,45,'baseline label'),comparisonLabel=clean(o.comparisonLabel,45,'candidate label');
 if(baselineLabel.toLowerCase()===comparisonLabel.toLowerCase())fail('Conditions must have different labels.');
 if(!['increase','decrease'].includes(o.direction))fail('Direction must be increase or decrease.');
 const effectRange=template.range[1]-template.range[0];
 return {kind,title:clean(o.title,115,'title'),baselineLabel,comparisonLabel,blocks,seed,direction:o.direction,minimumEffect:numeric(o,'minimumEffect',0,effectRange),measurementBound:numeric(o,'measurementBound',0.000001,effectRange/2),maxAmbientPairDeltaC:numeric(o,'maxAmbientPairDeltaC',0,5),requirementId:ref(o.requirementId,'requirement ID'),blockerId:ref(o.blockerId,'blocker ID'),configurationA:clean(o.configurationA,240,'condition A specification'),configurationB:clean(o.configurationB,240,'condition B specification'),procedure:clean(o.procedure,360,'measurement procedure')};
}
function random(seed){let a=seed;return ()=>{a=(a+0x6D2B79F5)|0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};}
function schedule({blocks,seed}){
 const randomNext=random(seed);
 // Exactly half AB and half BA, randomized across paired blocks.
 const first=Array.from({length:blocks},(_,i)=>i<blocks/2?'A':'B');
 for(let i=first.length-1;i>0;i--){const j=Math.floor(randomNext()*(i+1));[first[i],first[j]]=[first[j],first[i]];}
 return first.flatMap((c,i)=>[c,c==='A'?'B':'A'].map((condition,j)=>({
  block:i+1, order:2*i+j+1, condition, runId:'B'+String(i+1).padStart(2,'0')+'-'+condition
 })));
}
async function digest(s){
 const b=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
 return Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
}
const freezeDeep=(x)=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){Object.values(x).forEach(freezeDeep);Object.freeze(x);}
 return x;
};
export async function createBenchPlan(options={}){
 const spec=validate(options), runSheet=schedule(spec), format='StudioBenchProtocol/1';
 const template=TYPES[spec.kind],basis={
  outcome:template.outcome,unit:template.unit,apparatus:template.apparatus,controls:template.control,safeStop:template.stop,
  measurementRange:[...template.range],ambientRangeC:[...AMBIENT],analysisMethod:'paired-student-95-hard-reading-bound/v1'
 };
 const protocol={format,spec,basis,runSheet};
 const id=await digest(JSON.stringify(protocol));
 return freezeDeep({...protocol,id});
}
async function authentic(plan){
 if(!plan||typeof plan!=='object'||!HEX.test(plan.id??''))throw Error('Protocol is missing or invalid.');
 const expected=await createBenchPlan(plan.spec);
 if(expected.id!==plan.id||plan.format!==expected.format||JSON.stringify(plan.basis)!==JSON.stringify(expected.basis)||JSON.stringify(plan.runSheet)!==JSON.stringify(expected.runSheet))throw Error('Protocol content or run schedule changed. Create a fresh preregistration.');
 return expected;
}
export function benchPlanPackage(plan){
 if(!plan||plan.format!=='StudioBenchProtocol/1'||!HEX.test(plan.id??'')||!plan.basis||!Array.isArray(plan.runSheet))throw Error('Create a bench protocol first.');
 const {spec:s,id,runSheet}=plan,t=TYPES[s.kind], unit=t.unit, effect=s.direction==='increase'?'B − A':'A − B';
 const summary=t.label+': '+s.blocks+' paired blocks, '+runSheet.length+' runs; minimum improvement '+rounded(s.minimumEffect)+' '+unit+'.';
 const sheet=csv(['plan_id','planned_order','paired_block','condition_code','run_id'],runSheet.map(r=>[id,r.order,r.block,r.condition,r.runId]));
 const catalog={
  endpoint:t.outcome, units:unit, apparatus:t.apparatus, controls:t.control, safeStop:t.stop,
  measurementRange:t.range, ambientRangeC:AMBIENT, analysisRule:'Paired two-sided Student t 95% interval plus worst-case ±2× per-reading measurement bound.',
  designState:'planned-only'
 };
 const document=`# ${safeMd(s.title)}

**Preregister before measuring.** Protocol ID: \`${id}\`

## Apparatus, scope and controls

- ${t.apparatus}
- Outcome: ${t.outcome}, in ${unit}; measurement range ${t.range.join('–')} ${unit}.
- A: ${safeMd(s.baselineLabel)} — ${safeMd(s.configurationA)}. B: ${safeMd(s.comparisonLabel)} — ${safeMd(s.configurationB)}. Use block pairs to control session or specimen-batch variation; use genuinely separate repeated trials, not multiple readings from one run.
- ${t.control}
- Measurement procedure: ${safeMd(s.procedure)}
- Stop conditions: ${t.stop}
- Bench ambient range ${AMBIENT.join('–')} °C; maximum difference within each pair ${s.maxAmbientPairDeltaC} °C. Measure ambient for each run.
- Before starting: document both physical configurations, calibrations, time points, paired setup and what equals a new trial. This generic apparatus sketch is not a hardware or test-safety release.

## Run sheet

The randomized block order uses seed ${s.seed}; exactly half A→B and half B→A. Follow bench-run-sheet.csv. Record actual execution order and raw observations in bench-measurements-template.csv. Each run needs a distinct observation ID from the instrument or bench log; never fill missing values from a model or reorder observations to hide a departure. If an instrument faults or a run is interrupted, leave its value blank and note it; this preserves the protocol without converting the gap into data.

## Fixed decision

Paired improvement is ${effect}. The minimum meaningful improvement is ${s.minimumEffect} ${unit}. Estimate a two-sided 95% paired Student t interval, then expand each end by twice the user-declared per-reading hard measurement bound (${s.measurementBound} ${unit}). The adjusted interval is not an independently verified confidence or calibration statement. Support if its lower end reaches the target. Fail the target if its upper end is below the target. Otherwise, or if any required run is invalid, return no decision. Independence across blocks and approximately normal paired differences are assumptions that small datasets cannot establish.

## Feedback links

- Requirement: ${s.requirementId||'not linked'}
- Blocker: ${s.blockerId||'not linked'}

A grade is scoped evidence for review. It never proves readiness, automatically changes a requirement, or closes a blocker.
`;
 const checks=['The protocol has '+s.blocks/2+' AB and '+s.blocks/2+' BA blocks.','Independent observations and physical setup have not been verified.'];
 return {summary,checks,files:[
  ['bench-protocol.json',dump({...plan,catalog})],['bench-run-sheet.csv',sheet],
  ['bench-measurements-template.csv',csv(HEAD,runSheet.map(r=>[id,r.runId,'','','','','']))],
  ['bench-apparatus-and-protocol.md',document]
 ]};
}
// Strict CSV: supports quoted notes with commas, escaped quotes and line breaks;
// rejects trailing material and incomplete quoting, preserves empty cells.
function parseTable(source){
 if(typeof source!=='string'||source.length>64000||source.includes('\0'))throw Error('Measure CSV must be plain text, at most 64,000 characters.');
 if(source.charCodeAt(0)===0xfeff)source=source.slice(1);
 const rows=[];let row=[],field='',quoted=false,closed=false;
 const flush=()=>{row.push(field);field='';closed=false;};
 const next=()=>{flush();if(row.length!==1||row[0]!=='')rows.push(row);row=[];};
 for(let i=0;i<source.length;i++){
  const ch=source[i];
  if(quoted){
   if(ch==='"'&&source[i+1]==='"'){field+='"';i++;}
   else if(ch==='"'){quoted=false;closed=true;}
   else field+=ch;
  }else if(ch===',')flush();
  else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&source[i+1]==='\n')i++;next();}
  else if(closed)throw Error('Unexpected text after a closing quote.');
  else if(ch==='"'){
   if(field!=='')throw Error('Unexpected quote in an unquoted cell.');
   quoted=true;
  }else field+=ch;
  if(rows.length>60||row.length>9||field.length>2048)throw Error('CSV shape exceeds a bench experiment sheet.');
 }
 if(quoted)throw Error('An opening CSV quote was not closed.');
 next();return rows;
}
function parseMeasurements(plan,source){
 const issues=[],records=new Map(),orders=new Set(),observations=new Set(),{runSheet,spec,id}=plan;
 let table;
 try{table=parseTable(source);}catch(e){return {issues:[e.message],records};}
 const head=table.shift();
 if(!head||((head.length!==HEAD.length&&head.length!==HEAD.length-1)||!head.every((h,i)=>h.trim()===HEAD[i])))return {issues:['Use the measurement CSV header provided by the bench protocol.'],records};
 const expected=new Map(runSheet.map(r=>[r.runId,r]));
 const used=new Set(), t=TYPES[spec.kind];
 for(const [i,row] of table.entries()){
  const label='CSV data row '+(i+1);
  if(row.length!==head.length){issues.push(label+': wrong number of columns.');continue;}
  const [pid,rid,orderStr,valueStr,ambientStr,observationIdRaw,note='']=row;
  if(pid.trim()!==id){issues.push(label+': different or missing protocol ID.');continue;}
  const run=expected.get(rid.trim());
  if(!run){issues.push(label+': unexpected run ID.');continue;}
  if(used.has(run.runId)){issues.push(label+': duplicate result for '+run.runId+'.');continue;}
  used.add(run.runId);
  const order=/^\d+$/.test(orderStr.trim())?Number(orderStr):0;
  if(order!==run.order||orders.has(order)){issues.push(label+': actual order differs from preregistration or is duplicated.');continue;}
  orders.add(order);
  const observationId=observationIdRaw.trim();
  if(!/^[A-Za-z0-9][A-Za-z0-9._:@+\/-]{0,95}$/.test(observationId)){issues.push(label+': a unique observation ID is required.');continue;}
  const observationKey=observationId.toLowerCase();
  if(observations.has(observationKey)){issues.push(label+': observation ID was reused across trials.');continue;}
  observations.add(observationKey);
  try{
   const value=numeric({value:valueStr},'value',...t.range),ambientC=numeric({ambientC:ambientStr},'ambientC',...AMBIENT);
   records.set(run.runId,{...run,value,ambientC,observationId,notes:note.trim().slice(0,500)});
  }catch(e){issues.push(label+': '+e.message+' No replacement inferred.');}
 }
 const missing=runSheet.filter(r=>!records.has(r.runId)).map(r=>r.runId);
 if(missing.length)issues.push('Required usable results missing: '+missing.join(', ')+'.');
 for(let block=1;block<=spec.blocks;block++){
  const tag='B'+String(block).padStart(2,'0'),a=records.get(tag+'-A'),b=records.get(tag+'-B');
  if(a&&b&&Math.abs(a.ambientC-b.ambientC)>spec.maxAmbientPairDeltaC+1e-10)issues.push('Pair '+tag+' exceeds the preregistered ambient difference.');
 }
 return {issues,records};
}
function contrast(plan,records){
 const {spec}=plan,sign=spec.direction==='increase'?1:-1;
 const pairs=Array.from({length:spec.blocks},(_,i)=>{
  const tag='B'+String(i+1).padStart(2,'0'),a=records.get(tag+'-A'),b=records.get(tag+'-B');
  return {block:i+1,order:a.order<b.order?'AB':'BA',baseline:a.value,comparison:b.value,improvement:sign*(b.value-a.value),ambientDifferenceC:Math.abs(a.ambientC-b.ambientC)};
 });
 const improvements=pairs.map(p=>p.improvement), n=improvements.length, mean=avg(improvements);
 const sd=Math.sqrt(improvements.reduce((sum,v)=>sum+(v-mean)**2,0)/(n-1)), tCritical=t95[n-1];
 const samplingHalfwidth=tCritical*sd/Math.sqrt(n), measurementHalfwidth=2*spec.measurementBound;
 const interval={low:mean-samplingHalfwidth,high:mean+samplingHalfwidth}, bounded={low:interval.low-measurementHalfwidth,high:interval.high+measurementHalfwidth};
 const ab=avg(pairs.filter(v=>v.order==='AB').map(v=>v.improvement));
 const ba=avg(pairs.filter(v=>v.order==='BA').map(v=>v.improvement));
 const orderDiagnostic={meanAB:ab,meanBA:ba,differenceABMinusBA:ab-ba,role:'exploratory only; not used in decision'};
 const decision=bounded.low>=spec.minimumEffect?'support':bounded.high<spec.minimumEffect?'fail':'no-decision';
 return {pairs,n,degreesOfFreedom:n-1,tCritical,mean,sd,samplingHalfwidth,measurementHalfwidth,interval,bounded,decision,orderDiagnostic};
}
export async function gradeBenchMeasurements(originalPlan,source){
 const plan=await authentic(originalPlan),{spec}=plan,t=TYPES[spec.kind];
 const {issues,records}=parseMeasurements(plan,source);
 const analysis=issues.length?null:contrast(plan,records);
 const decision=analysis?.decision??'no-decision', state=issues.length?'invalid':'graded';
 const uploaded=typeof source==='string'&&source.length<=64000?await digest(source):null;
 const result={format:'StudioBenchGrade/1',planId:plan.id,observationFileSha256:uploaded,state,decision,minimumEffect:spec.minimumEffect,measurementBound:spec.measurementBound,units:t.unit,
  observedRecords:[...records.values()].sort((a,b)=>a.order-b.order),issues,analysis,
  evidenceStatus:'user-supplied observations, not independently verified',
  feedback:{requirementId:spec.requirementId,blockerId:spec.blockerId,disposition:decision==='support'?'review evidence for the candidate':decision==='fail'?'review the design or reevaluate the target in a new protocol':'retain the open question and correct or repeat the experiment',automaticClosure:false}
 };
 const summary=state==='invalid'?'No decision: measurement sheet did not satisfy the protocol.':
  (decision==='support'?'Supports the declared effect in this bench setup.':decision==='fail'?'Does not meet the declared effect in this bench setup.':'No decision: uncertainty spans the declared effect.')+' Mean '+rounded(analysis.mean)+' '+t.unit+'; adjusted interval '+rounded(analysis.bounded.low)+' to '+rounded(analysis.bounded.high)+' '+t.unit+'.';
 const checks=issues.length?[...issues,'No partial contrast calculated.']:['All '+spec.blocks+' preregistered pairs were eligible.','Numeric grading only: measurements, execution, independence and calibration were not verified.','Mean paired improvement by order: AB '+rounded(analysis.orderDiagnostic.meanAB)+'; BA '+rounded(analysis.orderDiagnostic.meanBA)+' '+t.unit+' (exploratory only).'];
 const report=`# Bench evidence report

Protocol: \`${plan.id}\`

Decision: ${decision}. Format status: ${state}.

${summary}

## Checks

${checks.map(x=>'- '+x).join('\n')}

${analysis?'- Sampling interval: '+rounded(analysis.interval.low)+' to '+rounded(analysis.interval.high)+' '+t.unit+'.\n- Added hard reading allowance on each side: '+rounded(analysis.measurementHalfwidth)+' '+t.unit+'.\n- Target: '+rounded(spec.minimumEffect)+' '+t.unit+' improvement. A grade is conditional on the recorded experimental setup.':''}

## Next action

${result.feedback.disposition}. This report does not close a blocker, change a requirement or certify physical performance.
`;
 const files=[['bench-grade.json',dump(result)],['bench-grade.md',report]];
 if(analysis)files.push(['bench-paired-contrast.csv',csv(['block','order','baseline','candidate','signed_improvement','ambient_difference_C'],analysis.pairs.map(p=>[p.block,p.order,fmt(p.baseline),fmt(p.comparison),fmt(p.improvement),fmt(p.ambientDifferenceC)]))]);
 return {summary,checks,files,result};
}
