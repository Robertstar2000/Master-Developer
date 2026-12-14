// Bounded, first-principles examples. Both outputs are calculations, not design releases.
const n=(x,d=4)=>Number(x.toFixed(d)).toString();
const json=(x)=>JSON.stringify(x,null,2)+'\n';
const processBase={feedAKgH:[6,0.1,50],feedBKgH:[4,0.1,50],tempAC:[20,5,60],tempBC:[36,5,60]};
const processSpec={...processBase,feedAUncertaintyPct:[2,0,30],feedBUncertaintyPct:[2,0,30],tempAUncertaintyC:[0.5,0,3],tempBUncertaintyC:[0.5,0,3],targetMinC:[24,2,63],targetMaxC:[30,2,63]};
function corners(ranges){
 return ranges.reduce((rows,[lo,hi])=>rows.flatMap(xs=>lo===hi?[[...xs,lo]]:[[...xs,lo],[...xs,hi]]),[[]]);
}
const bounds=(xs)=>({min:Math.min(...xs),max:Math.max(...xs)});
const absolute=(v,u)=>[v-u,v+u],relative=(v,p)=>absolute(v,Math.abs(v)*p/100);
const csv=(header,rows)=>header.join(',')+'\n'+rows.map(row=>row.join(',')).join('\n')+'\n';
function options(values,spec){
 if(values===undefined)values={};
 if(!values||typeof values!=='object'||Array.isArray(values))throw TypeError('Pass options as a record.');
 for(const key of Object.keys(values))if(!Object.hasOwn(spec,key))throw RangeError('Unknown input: '+key);
 return Object.fromEntries(Object.entries(spec).map(([k,[d,min,max]])=>{
  const raw=Object.hasOwn(values,k)?values[k]:d;
  const valid=typeof raw==='number'||(typeof raw==='string'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw.trim()));
  const v=valid?Number(raw):NaN;
  if(!Number.isFinite(v)||v<min||v>max)throw RangeError(k+' must be between '+min+' and '+max+'.');
  return [k,v];
 }));
}
function esc(s){return String(s).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[k]));}
function diagram(title,subtitle,body){
return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 290" role="img" aria-labelledby="title desc">
<title id="title">${esc(title)}</title><desc id="desc">${esc(subtitle)}</desc>
<defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0 0L8 3L0 6Z" fill="#15506a"/></marker></defs>
<rect width="760" height="290" rx="12" fill="#f4f8fb"/>
<text x="27" y="39" font-size="23" font-weight="700">${esc(title)}</text>
<text x="27" y="64" font-size="14">${esc(subtitle)}</text>
<style>text{font-family:system-ui,sans-serif;fill:#13283a}.small{font-size:13px}.box{fill:#fff;stroke:#6694aa;stroke-width:2}.line{stroke:#15506a;stroke-width:2;fill:none;marker-end:url(#arrow)}</style>
${body}
<text x="27" y="266" class="small">SCREENING ONLY • Not a fabrication, operation, or release drawing</text>
</svg>\n`;
}
const mark='SCREENING ONLY: analytical model; no physical test, detailed design, or release.';
const asLine=(id,src,dst,m,t,h)=>[id,src,dst,m,t,h].join(',');
function blend(a,b,ta,tb){
 const massKgH=a+b;
 return {massKgH,tempC:(a*ta+b*tb)/massKgH};
}
function processScreen(x){
 const {feedAKgH:a,feedBKgH:b,tempAC:ta,tempBC:tb,targetMinC:lo,targetMaxC:hi}=x;
 const nominal=blend(a,b,ta,tb), m=nominal.massKgH, t=nominal.tempC;
 const scenarioInputs=corners([
  relative(a,x.feedAUncertaintyPct),relative(b,x.feedBUncertaintyPct),
  absolute(ta,x.tempAUncertaintyC),absolute(tb,x.tempBUncertaintyC)
 ]);
 const scenarios=scenarioInputs.map(args=>blend(...args));
 const outletMassKgH=bounds(scenarios.map(v=>v.massKgH));
 const outletTempC=bounds(scenarios.map(v=>v.tempC));
 const nominalMarginC=Math.min(t-lo,hi-t);
 const boundedMarginC=Math.min(outletTempC.min-lo,hi-outletTempC.max);
 const disposition=nominalMarginC<0?'nominal out of target':boundedMarginC<0?'some input bounds out of target':'within target across input bounds';
 const sensitivity=[
  {input:'feedAKgH',units:'K per kg/h',dOutletTemp:(ta-t)/m,dOutletMass:1},
  {input:'feedBKgH',units:'K per kg/h',dOutletTemp:(tb-t)/m,dOutletMass:1},
  {input:'tempAC',units:'K per K',dOutletTemp:a/m,dOutletMass:0},
  {input:'tempBC',units:'K per K',dOutletTemp:b/m,dOutletMass:0}
 ];
 return {nominal,outletMassKgH,outletTempC,nominalMarginC,boundedMarginC,disposition,sensitivity,cornerCount:scenarios.length};
}
export function processDemo(values){
 // Only the four named operating inputs may be overridden in a comparison.
 let comparisonInputs;
 if(values&&typeof values==='object'&&!Array.isArray(values)&&Object.hasOwn(values,'comparison')){
  ({comparison:comparisonInputs,...values}=values);
  if(!comparisonInputs||typeof comparisonInputs!=='object'||Array.isArray(comparisonInputs))throw TypeError('comparison must be a record of feed overrides.');
  for(const k of Object.keys(comparisonInputs))if(!Object.hasOwn(processBase,k))throw RangeError('Unknown comparison input: '+k);
  if(Object.keys(comparisonInputs).length===0)throw RangeError('Provide at least one comparison feed override.');
 }
 const x=options(values,processSpec);
 if(x.targetMinC>=x.targetMaxC)throw RangeError('targetMinC must be less than targetMaxC.');
 const {feedAKgH:a,feedBKgH:b,tempAC:ta,tempBC:tb}=x;
 const cp=4.18, screening=processScreen(x), {massKgH:m,tempC:t}=screening.nominal;
 const compare= comparisonInputs?(()=>{const inputs=options({...x,...comparisonInputs},processSpec), result=processScreen(inputs);
  return {inputs,...result,deltaOutletTempC:result.nominal.tempC-t,deltaOutletMassKgH:result.nominal.massKgH-m};
 })():null;
 const hA=a*cp*ta,hB=b*cp*tb,hO=m*cp*t, massResidual=a+b-m, energyResidual=hA+hB-hO;
 const massTolerance=1e-9*Math.max(1,m),energyTolerance=1e-9*Math.max(1,Math.abs(hO));
 const passMass=Math.abs(massResidual)<=massTolerance,passEnergy=Math.abs(energyResidual)<=energyTolerance;
 const tWithin=t>=Math.min(ta,tb)-1e-9&&t<=Math.max(ta,tb)+1e-9;
 if(!(passMass&&passEnergy&&tWithin))throw Error('Mass or energy balance failed its numerical closure checks.');
 const summary='Water blend: '+n(m)+' kg/h at '+n(t,2)+' °C nominal. Temperature bounds '+n(screening.outletTempC.min,2)+'–'+n(screening.outletTempC.max,2)+' °C ('+screening.disposition+').';
 const assumptions=['Water only; single liquid phase, constant heat capacity, no reaction or solids.','Perfect mixing at steady state; negligible heat exchange and mechanical work.','Enthalpy flow relative to 0 °C; no hydraulics, equipment sizing or procurement.','Input bounds may vary independently and simultaneously. No probability, instrument specification, or model-form error is implied.'];
 const checks=['Mass balance closes (numerical residual '+n(massResidual,10)+' kg/h).','Energy balance closes (numerical residual '+n(energyResidual,10)+' kJ/h).','Outlet temperature lies within the inlet range.','Planning target '+n(x.targetMinC)+'–'+n(x.targetMaxC)+' °C: '+screening.disposition+'.'];
 const equipment=[{tag:'MX-01',description:'Ideal water mixing junction',state:'concept only'}];
 const streams=[
  {tag:'S-01',from:'Feed A',to:'MX-01',massKgH:a,tempC:ta,enthalpyKJH:hA},
  {tag:'S-02',from:'Feed B',to:'MX-01',massKgH:b,tempC:tb,enthalpyKJH:hB},
  {tag:'S-03',from:'MX-01',to:'Outlet',massKgH:m,tempC:t,enthalpyKJH:hO}
 ];
 const caseRow=(id,v)=>[id,v.nominal.massKgH,v.nominal.tempC,v.outletMassKgH.min,v.outletMassKgH.max,v.outletTempC.min,v.outletTempC.max,v.nominalMarginC,v.boundedMarginC,v.disposition];
 return {summary,checks,files:[
  ['process-flow.svg',diagram('Nonreactive water blending','Two feeds → mixing junction → balanced outlet (nominal)',`
<rect class="box" x="310" y="122" width="140" height="88" rx="8"/>
<text x="380" y="158" text-anchor="middle">MX-01</text><text class="small" x="380" y="181" text-anchor="middle">Ideal mixer</text>
<path class="line" d="M30 136H302"/><path class="line" d="M30 198H302"/><path class="line" d="M450 167H714"/>
<text class="small" x="32" y="122">S-01 • ${n(a)} kg/h • ${n(ta)} °C</text>
<text class="small" x="32" y="184">S-02 • ${n(b)} kg/h • ${n(tb)} °C</text>
<text class="small" x="482" y="151">S-03 • ${n(m)} kg/h • ${n(t,2)} °C</text>`)],
  ['process-streams.csv','tag,from,to,mass_kg_h,temperature_C,enthalpy_kJ_h\n'+streams.map(s=>asLine(s.tag,s.from,s.to,s.massKgH,s.tempC,s.enthalpyKJH)).join('\n')+'\n'],
  ['process-equipment.csv','tag,description,state\n'+equipment.map(e=>[e.tag,e.description,e.state].join(',')).join('\n')+'\n'],
  ['process-cases.csv',csv(['case','nom_mass_kg_h','nom_temperature_C','min_mass_kg_h','max_mass_kg_h','min_temperature_C','max_temperature_C','nominal_target_margin_C','bounded_target_margin_C','disposition'],[caseRow('base',screening),...(compare?[caseRow('comparison',compare)]:[])])],
  ['process-sensitivity.csv',csv(['input','temperature_derivative_units','d_out_temperature_d_input','d_out_mass_d_input'],screening.sensitivity.map(v=>[v.input,v.units,v.dOutletTemp,v.dOutletMass]))],
  ['process-balance.json',json({format:'StudioWaterBalance/2',state:'screening-only',inputs:x,cpKJkgK:cp,streams,equipment,massResidualKgH:massResidual,energyResidualKJH:energyResidual,massToleranceKgH:massTolerance,energyToleranceKJH:energyTolerance,screening,comparison:compare,checks,assumptions})],
  ['process-review.md',`# Water blending: process screening

${mark}

${summary}

## Targets and sensitivity

- Entered target: ${n(x.targetMinC)}–${n(x.targetMaxC)} °C. Nominal margin: ${n(screening.nominalMarginC,2)} K. Worst input-bound margin: ${n(screening.boundedMarginC,2)} K. Negative means out of target.
- Evaluated ${screening.cornerCount} distinct endpoint combinations. Positivity of both flows and monotonicity in each input separately make the temperature extrema occur at corners for this ideal mixture. This is a bound, not a confidence interval.
- Local derivatives show the temperature changes per unit input near the nominal case. Do not extrapolate derivatives over large changes.${compare?'\n- Comparison changes predicted outlet by '+n(compare.deltaOutletTempC,2)+' K and '+n(compare.deltaOutletMassKgH,2)+' kg/h; see process-cases.csv.':''}

## Equations

- m_out = m_A + m_B
- T_out = (m_A × T_A + m_B × T_B) / m_out (same constant liquid-water heat capacity)
- H_i = m_i × c_p × (T_i − 0 °C), with c_p = 4.18 kJ/(kg·K).

## Assumptions

${assumptions.map(s=>'- '+s).join('\n')}

## Benchtop acceptance plan (not run)

1. Verify instrument uncertainty before testing; collect synchronized inlet/outlet measurements at nominal and distinct near-corner conditions.
2. For each state wait for steady measurements, take three repeat runs and record averaged and individual flow and temperature readings. Compare measured balances with propagated uncertainty and process targets separately.
3. Investigate systematic temperature bias as possible heat loss or poor mixing; do not treat arithmetic closure or passing bounds as experimental evidence.
`]
 ]};
}

const thermalSpec={ambientC:[23,10,40],powerW:[4,0,30],areaM2:[0.08,0.01,1],wallMm:[2,0.5,12],wallWmK:[0.2,0.05,250],insideHWm2K:[8,2,35],outsideHWm2K:[10,2,35],limitC:[55,20,90],thermalMassKg:[0.25,0.01,30],thermalCpJkgK:[750,100,4500],durationMin:[60,0,1440],initialC:[23,0,85],powerUncertaintyPct:[10,0,50],filmUncertaintyPct:[20,0,50],ambientUncertaintyC:[1,0,10]};
const steadyR=(x,hi=x.insideHWm2K,ho=x.outsideHWm2K)=>(1/hi+(x.wallMm/1000)/x.wallWmK+1/ho)/x.areaM2;
const response=(time,r,capacity)=>-Math.expm1(-time/(r*capacity));
function thermalTransient(x,total,tracksAmbient){
 const {ambientC:ta,powerW:q,initialC:ti,limitC:lim}=x;
 const [taLo,taHi]=absolute(ta,x.ambientUncertaintyC);
 const [qLo,qHi]=relative(q,x.powerUncertaintyPct);
 const [hiLo,hiHi]=relative(x.insideHWm2K,x.filmUncertaintyPct);
 const [hoLo,hoHi]=relative(x.outsideHWm2K,x.filmUncertaintyPct);
 const rLo=steadyR(x,hiHi,hoHi),rHi=steadyR(x,hiLo,hoLo);
 const capacity=x.thermalMassKg*x.thermalCpJkgK, tau=capacity*total, seconds=x.durationMin*60;
 const predict=(t)=>ti+(ta+q*total-ti)*response(t,total,capacity);
 const temperatureBounds=(t)=>{
  const riseLo=qLo*rLo*response(t,rLo,capacity);
  const riseHi=qHi*rHi*response(t,rHi,capacity);
  // The initial-to-ambient blend and the positive heat rise share R. Bounding
  // them independently is conservative for a fixed initial temperature.
  const mix=tracksAmbient?{min:taLo,max:taHi}:bounds(corners([
   [taLo,taHi],[response(t,rHi,capacity),response(t,rLo,capacity)]
  ]).map(([amb,k])=>ti+(amb-ti)*k));
  return {min:mix.min+riseLo,max:mix.max+riseHi};
 };
 const steady=ta+q*total;
 const steadyBoundsC={min:taLo+qLo*rLo,max:taHi+qHi*rHi};
 const endC=predict(seconds), endBoundsC=temperatureBounds(seconds), startBoundsC=temperatureBounds(0);
 const peakC=Math.max(ti,endC);
 const peakBoundsC={min:Math.max(startBoundsC.min,endBoundsC.min),max:Math.max(startBoundsC.max,endBoundsC.max)};
 const limitTimeS=ti>=lim?0:steady>lim? -tau*Math.log1p(-(lim-ti)/(steady-ti)):null;
 const limitOutcome=ti>=lim?'at or above limit initially':limitTimeS===null?(steady===lim?'approaches limit asymptotically':'no upward crossing predicted'):limitTimeS<=seconds?'reaches limit within run':'reaches limit after run';
 const trace=Array.from({length:seconds===0?1:61},(_,i)=>{
  const timeS=seconds*i/60, b=temperatureBounds(timeS);
  return {timeS,nominalC:predict(timeS),lowC:b.min,highC:b.max};
 });
 if(!trace.every(t=>Number.isFinite(t.nominalC)&&t.lowC<=t.nominalC+1e-9&&t.highC>=t.nominalC-1e-9))throw Error('Thermal transient bounds do not contain the nominal result.');
 return {capacityJK:capacity,tauSeconds:tau,endC,endBoundsC,peakC,peakBoundsC,nominalMarginC:lim-peakC,boundedMarginC:lim-peakBoundsC.max,steadyBoundsC,steadyBoundedMarginC:lim-steadyBoundsC.max,limitTimeS,limitOutcome,initialTracksAmbient:tracksAmbient,trace};
}
function thermalCurve(trace,limit){
 const yLo=Math.min(limit,...trace.map(t=>t.lowC)), yHi=Math.max(limit,...trace.map(t=>t.highC));
 const pad=Math.max(0.5,(yHi-yLo)*0.08);
 const lo=yLo-pad,hi=yHi+pad, end=trace.at(-1).timeS;
 const x=t=>90+614*t/(end||1),y=v=>220-135*(v-lo)/(hi-lo);
 const points=(rows,key)=>rows.map(t=>n(x(t.timeS),2)+','+n(y(t[key]),2)).join(' ');
 const upper=points(trace,'highC'),lower=points([...trace].reverse(),'lowC');
 return diagram('Enclosure warm-up or cool-down','Lumped air-node estimate and input-bounds envelope • Not component temperature',`
<path d="M90 84V220H704" fill="none" stroke="#597588"/>
<polygon points="${upper} ${lower}" fill="#b9dded"/>
<path d="M90 ${n(y(limit),2)}H704" fill="none" stroke="#a14a1b" stroke-width="1.5" stroke-dasharray="5 4"/>
<polyline points="${points(trace,'nominalC')}" fill="none" stroke="#15506a" stroke-width="2"/>
<circle cx="${n(x(end),2)}" cy="${n(y(trace.at(-1).nominalC),2)}" r="3" fill="#15506a"/>
<text x="82" y="89" text-anchor="end" class="small">${n(hi,1)} °C</text>
<text x="82" y="222" text-anchor="end" class="small">${n(lo,1)} °C</text>
<text x="90" y="241" class="small">0 min</text><text x="704" y="241" text-anchor="end" class="small">${n(end/60,2)} min</text>
<text x="704" y="${n(y(limit)-5,2)}" text-anchor="end" class="small">Planning limit ${n(limit)} °C</text>`);
}
export function thermalDemo(values){
 const tracksAmbient=!(values&&typeof values==='object'&&Object.hasOwn(values,'initialC'));
 const x=options(values,thermalSpec);
 if(tracksAmbient)x.initialC=x.ambientC;
 const {ambientC:ta,powerW:q,areaM2:a,wallMm:t,wallWmK:k,insideHWm2K:hi,outsideHWm2K:ho,limitC:lim}=x;
 const resistance=[{id:'R-01',label:'Inside film',kPerW:1/(hi*a)},{id:'R-02',label:'Wall conduction',kPerW:(t/1000)/(k*a)},{id:'R-03',label:'Outside film',kPerW:1/(ho*a)}];
 const total=resistance.reduce((s,r)=>s+r.kPerW,0),inside=ta+q*total;
 const outer=ta+q*resistance[2].kPerW,inner=outer+q*resistance[1].kPerW;
 const temperatures=[inside,inner,outer,ta];
 const segments=resistance.map((r,i)=>({...r,dropK:temperatures[i]-temperatures[i+1],heatW:(temperatures[i]-temperatures[i+1])/r.kPerW}));
 const residual=Math.max(...segments.map(s=>Math.abs(s.heatW-q)));
 const tolerance=1e-8*Math.max(1,q);
 if(residual>tolerance||!temperatures.every((v,i,a)=>!i||v<=a[i-1]+1e-9))throw Error('Thermal resistance calculation failed its numerical checks.');
 const transient=thermalTransient(x,total,tracksAmbient);
 const sensitivity=[
  ['ambientC','K per K',1],['powerW','K per W',total],['areaM2','K per m²',-q*total/a],
  ['wallMm','K per mm',q/(1000*k*a)],['wallWmK','K per W/(m·K)',-q*(t/1000)/(k*k*a)],
  ['insideHWm2K','K per W/(m²·K)',-q/(hi*hi*a)],['outsideHWm2K','K per W/(m²·K)',-q/(ho*ho*a)]
 ].map(([input,units,dSteadyTemp])=>({input,units,dSteadyTemp}));
 const exceeds=inside>lim;
 const rangeWarning=inside-ta>40||inside>85;
 const boundsRangeWarning=transient.steadyBoundsC.max-(ta+x.ambientUncertaintyC)>40||transient.steadyBoundsC.max>85;
 const disposition=rangeWarning?'outside screening range':exceeds?'above assumed limit':'within assumed limit';
 const summary='Steady bulk air '+n(inside,2)+' °C nominal ('+disposition+'); '+n(transient.endC,2)+' °C at '+n(x.durationMin,2)+' min. Not a component temperature.';
 const assumptions=['One-dimensional heat flow through one effective wall area.','Inside and outside film coefficients are user assumptions, not measured values.','Uniform air nodes; ignores radiation, leakage, parallel paths and localized hotspots.','Transient uses one effective, user-estimated thermal mass and one fixed ambient/heat load. Body heat capacity is not necessarily all thermally coupled to the air.','Bounds vary ambient, power and film coefficients only. Geometry, heat capacity, initial temperature (when specified) and wall conductivity are held fixed.'];
 const checks=['Series heat flow closes (numerical residual '+n(residual,10)+' W).','Temperature is non-increasing along the passive heat path.','Nominal transient: '+transient.limitOutcome+'.',...(exceeds?['SCREEN FAIL: steady nominal bulk air exceeds the entered limit.']:['Steady nominal bulk air is within the entered limit in this model.']),...(transient.boundedMarginC<0?['SCREEN WARN: transient input bounds exceed the limit within the entered duration.']:[]),...(transient.steadyBoundedMarginC<0?['SCREEN WARN: steady-state input bounds exceed the limit.']:[]),...(rangeWarning||boundsRangeWarning?['OUT OF RANGE: a modeled rise >40 K or bulk air >85 °C; do not rely on the fixed-film estimate.']:[])];
 return {summary,checks,files:[
  ['thermal-network.svg',diagram('Passive desktop enclosure','Bulk air → inside film → wall → outside film → ambient',`
<path class="line" d="M46 154H713"/>
<text class="small" x="49" y="116">Bulk air ${n(inside,2)} °C</text><text class="small" x="572" y="116">Ambient ${n(ta)} °C</text>
${segments.map((s,i)=>`<rect class="box" x="${120+179*i}" y="134" width="148" height="42" rx="7"/><text class="small" x="${194+179*i}" y="160" text-anchor="middle">${s.id} • ${n(s.kPerW,3)} K/W</text>`).join('')}
<text class="small" x="49" y="209">Heat flow ${n(q)} W • Effective area ${n(a)} m² • ${esc(disposition)}</text>`)],
  ['thermal-transient.svg',thermalCurve(transient.trace,lim)],
  ['thermal-nodes.csv',csv(['node','temperature_C'],['bulk_air','inner_wall','outer_wall','ambient'].map((id,i)=>[id,temperatures[i]]))],
  ['thermal-resistance.csv',csv(['tag','label','resistance_K_W','temperature_drop_K','heat_flow_W'],segments.map(s=>[s.id,s.label,s.kPerW,s.dropK,s.heatW]))],
  ['thermal-transient.csv',csv(['time_s','temperature_nominal_C','temperature_low_C','temperature_high_C','planning_limit_C'],transient.trace.map(v=>[v.timeS,v.nominalC,v.lowC,v.highC,lim]))],
  ['thermal-sensitivity.csv',csv(['input','steady_derivative_units','d_steady_temperature_d_input'],sensitivity.map(v=>[v.input,v.units,v.dSteadyTemp]))],
  ['thermal-screen.json',json({format:'StudioPassiveEnclosure/2',state:'screening-only',inputs:x,segments,totalKPerW:total,bulkAirC:inside,innerWallC:inner,outerWallC:outer,marginC:lim-inside,disposition,exceedsLimit:exceeds,rangeWarning,boundsRangeWarning,heatResidualW:residual,transient,sensitivity,checks,assumptions})],
  ['thermal-review.md',`# Passive desktop enclosure thermal screening

${mark}

${summary}

## Transient and margin

- Effective heat capacity ${n(transient.capacityJK,2)} J/K; time constant ${n(transient.tauSeconds/60,2)} min.
- At ${n(x.durationMin)} min input-bound air estimate: ${n(transient.endBoundsC.min,2)}–${n(transient.endBoundsC.max,2)} °C. Peak margin to the entered limit: ${n(transient.nominalMarginC,2)} K nominal; ${n(transient.boundedMarginC,2)} K worst-bound. A negative margin exceeds the limit.
- Steady state is separate: ${n(transient.steadyBoundsC.min,2)}–${n(transient.steadyBoundsC.max,2)} °C input bounds, with worst-bound margin ${n(transient.steadyBoundedMarginC,2)} K.
- Nominal threshold: ${transient.limitOutcome}${transient.limitTimeS!==null?' ('+n(transient.limitTimeS/60,2)+' min)':''}. A finite-duration screen cannot establish long-run acceptability.
- Bounds for a specified initial temperature are conservative; uncertainty in the shared resistance is bounded separately for ambient relaxation and heating. Do not treat the envelope as a confidence interval or extend the steady-state sensitivities over large changes.

## Equations

- Inside and outside convection: R = 1/(hA).
- Wall conduction: R = L/(kA), with L in meters.
- Steady bulk air: T_steady = T_ambient + Q × ΣR.
- Effective thermal capacity C = m × c_p; τ = C × ΣR.
- Constant-input transient T(t) = T_steady + (T_initial − T_steady) × exp(−t/τ).

## Assumptions

${assumptions.map(s=>'- '+s).join('\n')}

## Benchtop acceptance plan (not run)

1. Use a benign low-power representative load. Specify ambient, orientation, ventilation, supplied electrical power, and measured start temperature.
2. Log calibrated ambient, bulk-air and hotspot sensors before stepping the load and during approach to steady state. Repeat with a distinct load or orientation; use that independent run to check the fitted effective time constant and steady-state rise.
3. Compare observations and uncertainty with predictions and separately compare real component temperatures against verified part data. No thermal safety or reliability claim.
`]
 ]};
}
