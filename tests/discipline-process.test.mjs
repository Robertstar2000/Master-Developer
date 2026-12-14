import test from 'node:test';
import assert from 'node:assert/strict';
import {processDemo,thermalDemo} from '../dist/discipline-process.mjs';
const get=(r,k)=>new Map(r.files).get(k);
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,`${x} ≠ ${y}`);
test('process balance agrees across flow drawing, equipment, streams, and analysis',()=>{
 const r=processDemo(), j=JSON.parse(get(r,'process-balance.json')), csv=get(r,'process-streams.csv');
 near(j.streams[2].tempC,26.4); near(j.streams[2].massKgH,10);
 near(j.massResidualKgH,0); near(j.energyResidualKJH,0);
 for(const item of [...j.streams,...j.equipment])assert.match(get(r,'process-flow.svg'),new RegExp(item.tag));
 for(const stream of j.streams)assert.ok(csv.includes([stream.tag,stream.from,stream.to,stream.massKgH,stream.tempC,stream.enthalpyKJH].join(',')));
 assert.match(get(r,'process-equipment.csv'),/MX-01/);
 assert.match(get(r,'process-review.md'),/no physical test/i);
});
test('process changed inputs propagate deterministically and do not alter other variables',()=>{
 const r=processDemo({feedAKgH:'12'}), j=JSON.parse(get(r,'process-balance.json'));
 near(j.streams[2].massKgH,16); near(j.streams[2].tempC,24);
 assert.equal(j.inputs.feedBKgH,4);assert.match(get(r,'process-flow.svg'),/16 kg\/h/);
 assert.deepEqual(r,processDemo({feedAKgH:12}));
});
test('thermal series resistance, node ordering and export hold',()=>{
 const r=thermalDemo(), j=JSON.parse(get(r,'thermal-screen.json'));
 near(j.totalKPerW,2.9375); near(j.bulkAirC,34.75);
 assert.ok(j.inputs.ambientC===23);
 assert.ok(j.bulkAirC>j.innerWallC&&j.innerWallC>j.outerWallC&&j.outerWallC>j.inputs.ambientC);
 j.segments.forEach(s=>near(s.heatW,4));
 assert.match(get(r,'thermal-network.svg'),/34.75 °C/);
 assert.match(get(r,'thermal-nodes.csv'),/bulk_air,34.75/);
 assert.equal(j.exceedsLimit,false); assert.equal(j.rangeWarning,false);
});
test('thermal inputs support zero, failed limit, out-of-range, and exact boundary',()=>{
 const sr=(o)=>JSON.parse(get(thermalDemo(o),'thermal-screen.json'));
 near(sr({powerW:0}).bulkAirC,23);
 assert.equal(sr({limitC:30}).exceedsLimit,true);
 assert.equal(sr({limitC:34.75}).exceedsLimit,false);
 assert.equal(sr({powerW:16}).rangeWarning,true);
 assert.equal(sr({powerW:16}).disposition,'outside screening range');
});
test('both adapters reject invalid physical domains rather than coercing missing entries',()=>{
 for(const bad of [null,[],{tempAC:100},{feedAKgH:0},{tempBC:true},{mistake:4},{tempBC:''},{tempBC:'0x10'}])assert.throws(()=>processDemo(bad));
 for(const bad of [{areaM2:0},{outsideHWm2K:NaN},{wallWmK:Infinity},{ambientC:'<svg />'},{powerW:-1}])assert.throws(()=>thermalDemo(bad));
});
const pb=o=>JSON.parse(get(processDemo(o),'process-balance.json'));
const ts=o=>JSON.parse(get(thermalDemo(o),'thermal-screen.json'));
test('water-blend bounds use independent feed corners and preserve exact zero uncertainty',()=>{
 const d=pb(), b=d.screening;
 near(b.outletMassKgH.min,9.8);near(b.outletMassKgH.max,10.2);
 near(b.outletTempC.min,(6.12*19.5+3.92*35.5)/(6.12+3.92));
 near(b.outletTempC.max,(5.88*20.5+4.08*36.5)/(5.88+4.08));
 assert.equal(b.cornerCount,16);
 assert.equal(b.disposition,'within target across input bounds');
 const tight=pb({targetMinC:26,targetMaxC:27});
 assert.equal(tight.screening.disposition,'some input bounds out of target');
 assert.ok(tight.screening.boundedMarginC<0&&tight.screening.nominalMarginC>0);
 const exact=pb({feedAUncertaintyPct:0,feedBUncertaintyPct:0,tempAUncertaintyC:0,tempBUncertaintyC:0});
 assert.equal(exact.screening.cornerCount,1);
 near(exact.screening.outletTempC.min,26.4);
 near(exact.screening.outletTempC.max,26.4);
 assert.throws(()=>processDemo({targetMinC:30,targetMaxC:24}));
});
test('water-blend comparison is reproducible and temperatures and flow stay distinct',()=>{
 const r=processDemo({comparison:{feedAKgH:12,tempBC:44}}), b=JSON.parse(get(r,'process-balance.json'));
 near(b.screening.nominal.tempC,26.4);
 near(b.comparison.nominal.tempC,26);
 near(b.comparison.nominal.massKgH,16);
 near(b.comparison.deltaOutletTempC,-0.4);
 near(b.comparison.deltaOutletMassKgH,6);
 assert.match(get(r,'process-cases.csv'),/comparison,16,26,/);
 assert.throws(()=>processDemo({comparison:{targetMinC:0}}));
 assert.throws(()=>processDemo({comparison:{}}));
});
test('process and thermal local sensitivities agree with independently differenced outputs',()=>{
 const compare=(fn,sensitivity,key,gradient)=>{
  for(const s of sensitivity){
   const increment=1e-4*Math.max(0.001,Math.abs(fn().inputs[s.input]));
   const d=(key(fn({[s.input]:fn().inputs[s.input]+increment}))-key(fn({[s.input]:fn().inputs[s.input]-increment})))/(2*increment);
   assert.ok(Math.abs(d-s[gradient])<1e-6*Math.max(1,Math.abs(s[gradient])),s.input);
  }
 };
 compare(pb,pb().screening.sensitivity,v=>v.screening.nominal.tempC,'dOutletTemp');
 compare(ts,ts().sensitivity,v=>v.bulkAirC,'dSteadyTemp');
});
test('thermal RC computes the one-time-constant value and exclusive steady/finite-run margins',()=>{
 const base=ts(),tau=2.9375*0.25*750;
 near(base.transient.tauSeconds,tau);
 const one=ts({durationMin:tau/60,limitC:32});
 near(one.transient.endC,23+(34.75-23)*(1-Math.exp(-1)));
 assert.equal(one.transient.limitOutcome,'reaches limit after run');
 near(one.transient.limitTimeS,tau*Math.log((34.75-23)/(34.75-32)));
 assert.ok(one.transient.nominalMarginC>0&&one.marginC<0);
 assert.equal(ts({durationMin:60,limitC:32}).transient.limitOutcome,'reaches limit within run');
 assert.equal(ts({limitC:34.75}).transient.limitOutcome,'approaches limit asymptotically');
 assert.equal(ts({initialC:55}).transient.limitOutcome,'at or above limit initially');
});
test('thermal cool-down trace includes the peak at start and supports exact zero duration',()=>{
 const cool=ts({initialC:65,powerW:0,limitC:55});
 assert.equal(cool.transient.initialTracksAmbient,false);
 assert.equal(cool.transient.limitTimeS,0);
 assert.equal(cool.transient.peakC,65);
 assert.ok(cool.transient.endC>23&&cool.transient.endC<65);
 const trace0=ts({durationMin:0}).transient.trace;
 assert.equal(trace0.length,1);near(trace0[0].nominalC,23);
 near(trace0[0].lowC,22);near(trace0[0].highC,24);
 assert.match(get(thermalDemo({durationMin:0}),'thermal-transient.svg'),/0 min/);
});
test('thermal envelope covers arbitrary independent inputs for cold and hot starts',()=>{
 for(const initialC of [undefined,0,23,67]){
  const d=ts(initialC===undefined?{}:{initialC}), x=d.inputs, b=d.transient, timeS=x.durationMin*60;
  for(let i=1;i<=100;i++){
   const fract=(p)=>((i*p)%101)/100;
   const vary=(v,frac,p)=>v*(1+frac*(2*fract(p)-1));
   const ta=x.ambientC+(2*fract(23)-1),q=vary(x.powerW,.10,17),hi=vary(x.insideHWm2K,.20,13),ho=vary(x.outsideHWm2K,.20,19);
   const R=(1/hi+x.wallMm/1000/x.wallWmK+1/ho)/x.areaM2;
   const initial=initialC??ta, steady=ta+q*R, end=steady+(initial-steady)*Math.exp(-timeS/(R*x.thermalMassKg*x.thermalCpJkgK));
   assert.ok(b.endBoundsC.min-1e-10<=end&&end<=b.endBoundsC.max+1e-10);
  }
 }
 const end=ts({powerUncertaintyPct:0,filmUncertaintyPct:0,ambientUncertaintyC:0}).transient;
 near(end.endBoundsC.min,end.endC);near(end.endBoundsC.max,end.endC);
 assert.throws(()=>thermalDemo({thermalMassKg:0,durationMin:-2}));
});
