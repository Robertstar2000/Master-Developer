import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {rcFilterDraft,evaluateRcFilter,RC_FILTER_FIELDS} from '../dist/discipline-rc-filter.mjs';

const alternate={inputV:3.3,resistanceOhm:22000,capacitanceNf:470,resistorTolerancePct:5,capacitorTolerancePct:20,loadOhm:56000,frequencyHz:80,stepTimeMs:30};
const near=(a,b,tol=1e-11)=>assert.ok(Math.abs(a-b)<tol,a+' != '+b);
test('open circuit has expected cutoff, phase, 63.2% and rise time',()=>{
 const a=evaluateRcFilter({frequencyHz:1000/(2*Math.PI),stepTimeMs:1});
 near(a.nominal.tauSec,.001);
 near(a.nominal.cornerHz,1000/(2*Math.PI));
 near(a.nominal.acGain,1/Math.SQRT2,1e-9);
 near(a.nominal.phaseDeg,-45,1e-8);
 near(a.nominal.stepV,5*(1-Math.exp(-1)));
 near(a.nominal.rise10to90Sec,.001*Math.log(9));
});
test('loaded nominal obeys independent complex nodal equation and numerical time stepping',()=>{
 const a=evaluateRcFilter(alternate);
 const r=alternate.resistanceOhm,l=alternate.loadOhm,c=alternate.capacitanceNf*1e-9;
 const source=alternate.inputV,duration=alternate.stepTimeMs/1000,omega=2*Math.PI*alternate.frequencyHz;
 const rhs=source/r, g=1/r+1/l, b=omega*c, den=g*g+b*b;
 const real=rhs*g/den, imag=-rhs*b/den;
 near(a.nominal.acGain,Math.hypot(real,imag)/source);
 near(a.nominal.phaseDeg,Math.atan2(imag,real)*180/Math.PI);
 const slope=x=>(rhs-g*x)/c;
 let v=0,dt=duration/1000;
 for(let i=0;i<1000;i++){
   const k1=slope(v), k2=slope(v+.5*dt*k1), k3=slope(v+.5*dt*k2), k4=slope(v+dt*k3);
   v+=dt*(k1+2*k2+2*k3+k4)/6;
 }
 near(a.nominal.stepV,v,1e-10);
 assert.ok(a.nominal.dcGain<1&&a.nominal.finalStepV<alternate.inputV);
});
test('all sampled independent R and effective C tolerance corners/interiors stay inside analytical bounds',()=>{
 const a=evaluateRcFilter(alternate), x={...alternate};
 for(let j=0;j<=8;j++)for(let k=0;k<=8;k++){
  const b=evaluateRcFilter({...x,resistanceOhm:x.resistanceOhm*(.95+.1*j/8),capacitanceNf:x.capacitanceNf*(.8+.4*k/8)});
  for(const key of ['cornerHz','tauSec','acGain','phaseDeg','stepV','finalStepV']){
    assert.ok(b.nominal[key]>=a.bounds[key][0]-1e-10,key+' below bound');
    assert.ok(b.nominal[key]<=a.bounds[key][1]+1e-10,key+' above bound');
  }
 }
 assert.ok(a.operatingDomain.maxPeakResistorW<0.1);
});
test('strict low-voltage inputs, only published fields, no deferred nominal power test',()=>{
 assert.equal(RC_FILTER_FIELDS.inputV.max,5);
 assert.equal(evaluateRcFilter({loadOhm:''}).input.loadOhm,null);
 for(const data of [{inputV:7},{resistanceOhm:0},{capacitanceNf:0},{capacitorTolerancePct:Infinity},{loadOhm:500},{stepTimeMs:-1},{executable:'something'}])assert.throws(()=>rcFilterDraft(data));
 assert.equal(evaluateRcFilter({inputV:0}).nominal.stepV,0);
});
test('block ports, BOM, symbols, footprints, analysis and interchange form one deterministic packet',()=>{
 const a=rcFilterDraft(alternate), f=Object.fromEntries(a.files);
 assert.deepEqual(a,rcFilterDraft(alternate));
 for(const name of ['schematic.svg','block-diagram.svg','frequency-response.svg','step-response.svg','frequency-response.csv','step-response.csv',
 'desk-rc-filter.kicad_sch','desk-rc-filter.kicad_pcb','desk-rc-filter.kicad_pro','rc-analysis.json','parts.csv','nominal-rc.cir','Studio.pretty/Capacitor0805.kicad_mod','commissioning-checklist.txt'])assert.ok(f[name],name);
 for(const name of ['schematic.svg','desk-rc-filter.kicad_sch','desk-rc-filter.kicad_pcb','parts.csv'])assert.match(f[name],/470 nF/,name);
 assert.match(f['nominal-rc.cir'],/C1 VOUT 0 470n\nRLOAD VOUT 0 56000/);
 assert.match(f['commissioning-checklist.txt'],/NOT RUN/);
 const design=JSON.parse(f['design-source.json']), nets=JSON.parse(f['netlist.json']);
 assert.deepEqual(nets.VOUT.map(x=>x.ref+':'+x.pin),['R1:2','TP2:1','C1:1']);
 assert.ok(design.blocks.every(b=>Object.values(b.ports).every(n=>Object.hasOwn(nets,n))));
 assert.ok(!a.files.some(([name])=>/\.(gbr|drl)$/.test(name)));
});
test('KiCad independently validates default and loaded variants; parsed native capacitor nets match the JSON',t=>{
 const base=mkdtempSync(join(tmpdir(),'studio-rc-filter-'));
 const env={...process.env,XDG_CONFIG_HOME:join(base,'config'),XDG_CACHE_HOME:join(base,'cache'),XDG_DATA_HOME:join(base,'share')};
 const run=(cwd,...args)=>spawnSync('kicad-cli',args,{cwd,env,encoding:'utf8',timeout:20000});
 try{
  for(const d of ['config','cache','share'])mkdirSync(join(base,d));
  const v=run(base,'version');
  if(v.error?.code==='ENOENT'||!/^1[0-9]\./.test(v.stdout?.trim()))return t.skip('KiCad 10+ CLI not installed');
  for(const [j,input] of [{},alternate].entries()){
   const root=join(base,String(j));
   for(const [name,bytes] of rcFilterDraft(input).files){
    const file=join(root,name);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,bytes);
   }
   const erc=run(root,'sch','erc','--severity-all','--exit-code-violations','desk-rc-filter.kicad_sch');
   const drc=run(root,'pcb','drc','--schematic-parity','--severity-all','--exit-code-violations','desk-rc-filter.kicad_pcb');
   const net=run(root,'sch','export','netlist','--format','kicadxml','-o','native.xml','desk-rc-filter.kicad_sch');
   for(const a of [erc,drc,net])assert.equal(a.status,0,a.stdout+a.stderr);
   assert.match(drc.stdout,/Found 0 unconnected items/);
   assert.match(drc.stdout,/Found 0 schematic parity issues/);
   const xml=readFileSync(join(root,'native.xml'),'utf8');
   const expected=Object.fromEntries(Object.entries(JSON.parse(readFileSync(join(root,'netlist.json'),'utf8'))).map(([name,pins])=>[name,pins.map(p=>p.ref+':'+p.pin).sort()]));
   for(const [,name,nodes] of xml.matchAll(/<net code="[^"]+" name="\/([^"]+)"[^>]*>([\s\S]*?)<\/net>/g)){
    assert.deepEqual([...nodes.matchAll(/<node ref="([^"]+)" pin="([^"]+)"/g)].map(([,r,p])=>r+':'+p).sort(),expected[name]);
    delete expected[name];
   }
   assert.deepEqual(expected,{});
  }
 }finally{rmSync(base,{recursive:true,force:true});}
});
