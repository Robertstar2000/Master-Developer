import {basic} from './discipline-ui.mjs';
import {recommendDivider} from './discipline-electrical.mjs';
import {evaluateRcFilter} from './discipline-rc-filter.mjs';
import {enclosureModel} from './discipline-enclosure.mjs';
import {bracketModel} from './discipline-bracket.mjs';
const data=(o,f)=>JSON.parse(o.files.find(([k])=>k===f)[1]);
const fin=x=>Number.isFinite(x)?x:null;
const round=x=>x===null||!Number.isFinite(x)?null:Number(x.toPrecision(5));
const next=(id,inputs,label,value,lo,hi,margin,notes)=>({id,inputs,label,value:round(value),lo:round(lo),hi:round(hi),margin:round(margin),notes});
const choice=(a,b)=>Number(b.margin>=0)-Number(a.margin>=0)||(b.margin??-1e99)-(a.margin??-1e99)||a.id.localeCompare(b.id);
const number=(x,min,max,help)=>{
 if(x===''||x===null||x===undefined||!Number.isFinite(Number(x))||Number(x)<min||Number(x)>max)throw Error(help);
 return Number(x);
};
export const tradeLanes=['electrical','filter','process','thermal','enclosure','bracket'];
const catalog={
 electrical:{label:'Output target (V)',min:0,max:5,default:2.5,extra:'Allowed worst-case error (V)',extraDefault:.2},
 filter:{label:'Corner-frequency target (Hz)',min:.1,max:1000000,default:160,extra:'Allowed relative error (%)',extraDefault:15},
 process:{label:'Outlet temperature target (°C)',min:5,max:45,default:26.5,extra:'Allowed deviation (°C)',extraDefault:2},
 thermal:{label:'Maximum bulk-air temperature (°C)',min:0,max:100,default:45,extra:'Max increase in effective area (%)',extraDefault:30},
 enclosure:{label:'Minimum per-side modeled clearance (mm)',min:.01,max:1,default:.15,extra:'Maximum per-side nominal clearance (mm)',extraDefault:.9},
 bracket:{label:'Minimum bracket thickness (mm)',min:2,max:15,default:4,extra:'Maximum bracket thickness (mm)',extraDefault:6}
};
export function tradeFields(lane){return catalog[lane]??null;}
export function runTrade(run,v){
 const lane=run?.lane, config=catalog[lane];
 if(!config)throw Error('Choose a supported discipline workflow before generating a trade.');
 const target=number(v.target,config.min,config.max,'Enter a target within the supported design screen.');
 const bound=number(v.bound,.001,lane==='thermal'?200:lane==='filter'?80:lane==='bracket'?15:lane==='enclosure'?1.5:40,'Enter an allowed bound in the displayed units.');
 const original=run.inputs??{}, entries=[];let metric, conclusion, limitations;
 const stable=new Set();
 function add(x){if(!stable.has(x.id)){stable.add(x.id);entries.push(x);}}
 if(lane==='electrical'){
  const base=basic(lane,original).analysis;
  const rec=recommendDivider({inputV:base.input.inputV,targetOutV:target,maxErrorV:bound,resistorTolerancePct:base.input.resistorTolerancePct,loadOhm:base.input.loadOhm});
  metric='Loaded DC output (V)';
  for(const [i,x] of rec.candidates.entries())add(next('R'+i,{...original,r1Ohm:x.r1Ohm,r2Ohm:x.r2Ohm},'R1 '+x.r1Ohm+' Ω / R2 '+x.r2Ohm+' Ω',x.analysis.nominal.outV,x.analysis.tolerance.minOutV,x.analysis.tolerance.maxOutV,bound-x.worstErrorV,'E24 candidate; verify actual resistance, load and supply.'));
  conclusion=rec.status==='feasible'?'Catalogue candidates were checked against the requested worst-case error.':'Options were ranked, but any negative margin remains open.';
  limitations='Ideal passive model only. Resistor tolerance and stated load applied; actual sourcing, supply variation, noise and temperature are not certified.';
 }else if(lane==='filter'){
  const base=evaluateRcFilter(original),B=target*bound/100;
  metric='Relative −3 dB corner frequency (Hz)';
  const E24=[10,11,12,13,15,16,18,20,22,24,27,30,33,36,39,43,47,51,56,62,68,75,82,91];
  const Cs=[1,1.5,2.2,3.3,4.7,6.8,10,15,22,33,47,68,100,150,220,330,470,680,1000];
  const rs=[100,1000,10000].flatMap(k=>E24.map(x=>x*k)).concat([1000000]);
  for(const R of rs)for(const C of Cs){
   const i={...original,resistanceOhm:R,capacitanceNf:C},x=evaluateRcFilter(i);
   if(!fin(x.nominal.cornerHz))continue;
   const err=Math.max(Math.abs(target-x.bounds.cornerHz[0]),Math.abs(target-x.bounds.cornerHz[1]));
   add(next(R+':'+C,i,R+' Ω / '+C+' nF',x.nominal.cornerHz,x.bounds.cornerHz[0],x.bounds.cornerHz[1],B-err,'Fixed RC topology; compare effective capacitance tolerance with a measured or sourced part.'));
  }
  conclusion='Compared standard-value R/C combinations. Best margin is after component tolerance, not just nominal cutoff error.';
  limitations='The response is ideal and first order. Actual layout, source loading and capacitor behavior still need bench verification.';
 }else if(lane==='process'){
  const base=data(basic(lane,original),'process-balance.json');
  const z=base.inputs,span=z.tempBC-z.tempAC,m=z.feedAKgH+z.feedBKgH;
  if(Math.abs(span)<.1||target<=Math.min(z.tempAC,z.tempBC)||target>=Math.max(z.tempAC,z.tempBC))throw Error('Target must sit between the actual inlet temperatures with a resolvable temperature difference.');
  metric='Mixed outlet temperature (°C)';
  const nominal=(target-z.tempAC)/span;
  for(const delta of [-.12,-.06,0,.06,.12]){
   const fraction=nominal+delta;if(!(fraction>.01&&fraction<.99))continue;
   const i={...original,feedAKgH:Number((m*(1-fraction)).toPrecision(9)),feedBKgH:Number((m*fraction).toPrecision(9)),targetMinC:target-bound,targetMaxC:target+bound};
   try{const x=data(basic(lane,i),'process-balance.json').screening;
    add(next('P'+delta,i,Math.round(fraction*100)+'% feed B at '+round(m)+' kg/h',x.nominal.tempC,x.outletTempC.min,x.outletTempC.max,x.boundedMarginC,'Same nominal outlet mass flow. Bounded inlet measurements can move outlet temperature.'));
   }catch{/* Domain validity excludes infeasible alternatives. */}
  }
  conclusion='Compared only feed ratio at fixed total throughput. A failed envelope calls for better control or another measurable target.';
  limitations='Plain water, no reaction, no phase change, no pressure, perfectly mixed, ideal steady comparison.';
 }else if(lane==='thermal'){
  const x=data(basic(lane,original),'thermal-screen.json'),a=x.inputs.areaM2;
  if(target<=x.inputs.ambientC)throw Error('A passive enclosure cannot maintain steady internal air below ambient.');
  metric='Steady bulk-air temperature (°C)';
  for(const m of [0,bound/3,2*bound/3,bound]){
   const i={...original,areaM2:Number((a*(1+m/100)).toPrecision(9)),limitC:target};
   try{const o=data(basic(lane,i),'thermal-screen.json'),bounds=o.transient.uncertainty?.steadyC??o.transient.steadyBoundsC;
    const lo=bounds?.min??null, hi=bounds?.max??null;
    add(next('T'+m,i,'Effective area '+round(i.areaM2)+' m²',o.bulkAirC,lo,hi,hi===null?target-o.bulkAirC:target-hi,'Screened as a fixed convection surface, not a vent or actual hot-spot design.'));
   }catch{/* invalid extents excluded */}
  }
  conclusion='Compared effective heat-transfer areas with an unchanged power and wall model.';
  limitations='Lumped screening only. Effective area is not automatically the CAD enclosure surface area; orientation, airflow and component hot spots require separate evidence.';
 }else if(lane==='enclosure'){
  if(bound<target)throw Error('The nominal maximum must exceed the minimum modeled clearance.');
  const base=enclosureModel(original),stamp=base.parameters;
  metric='Worst-case per-side clearance (mm)';
  for(const q of [target+2*stamp.toleranceMm,stamp.clearanceMm,...[.25,.5,.75,1].map(k=>bound*k)].filter(n=>n<=bound)){
   try{const i={...original,clearanceMm:Number(q.toPrecision(7))},m=enclosureModel(i),worst=m.worstCaseClearancePerSideMm;
    add(next('E'+q,i,'Nominal per-side clearance '+round(q)+' mm',worst,null,null,worst-target,'Geometric fit only. Print an inert fit coupon; keep retention and environmental claims separate.'));
   }catch{/* unsupported fit envelopes excluded */}
  }
  conclusion='Compared locating-lip clearances while keeping the outer enclosure fixed.';
  limitations='Worst case accounts for entered profile tolerance, not material shrinkage, print anisotropy, friction or retention.';
 }else{
  if(bound<target)throw Error('Maximum thickness must be at least the minimum thickness.');
  metric='Proposed thickness (mm)';
  for(const t of [target,(target+bound)/2,bound]){
   const i={...original,thicknessMm:t};
   try{const x=bracketModel(i);
    add(next('B'+t,i,'Stock thickness '+round(t)+' mm',t,null,null,bound-t,'Geometry feasible at entered tolerance; no strength, stiffness or load rating asserted.'));
   }catch{/* infeasible web/thickness excluded */}
  }
  conclusion='Ranked thinner feasible alternatives. Choose thickness based on structural evidence outside this geometry-only screen.';
  limitations='No specified load model. None of these alternatives has proven strength or safety performance.';
 }
 entries.sort(choice);
 return {id:crypto.randomUUID(),brief:run.brief,workflow:run.id,lane,at:new Date().toISOString(),target,bound,metric,conclusion,limitations,candidates:entries.slice(0,6),screened:entries.length,
  status:'Proposed alternatives only. No brief, model, or release changed.'};
}
