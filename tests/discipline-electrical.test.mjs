import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, writeFileSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {electricalDemo,evaluateDivider,recommendDivider} from '../dist/discipline-electrical.mjs';

test('electrical reference example gives deterministic editable source and synchronized parts',()=>{
 const run=electricalDemo(), files=Object.fromEntries(run.files);
 assert.deepEqual(run,electricalDemo());
 for(const x of ['block-diagram.svg','schematic.svg','desk-divider.kicad_sch','desk-divider.kicad_pcb','desk-divider.kicad_pro','parts.csv','netlist.json','fp-lib-table','sym-lib-table','Studio.pretty/PlatedWirePad.kicad_mod'])assert.ok(files[x],x);
 const nets=JSON.parse(files['netlist.json']);
 assert.deepEqual(Object.keys(nets),['VIN','VOUT','GND']);
 assert.deepEqual(nets.VOUT.map(n=>[n.ref,n.pin]),[['R1',2],['TP2',1],['R2',1]]);
 assert.equal(Object.values(nets).flat().length,7);
 const refs=JSON.parse(files['design-source.json']).parts.map(p=>p.ref);
 for(const ref of refs){
  assert.ok(files['parts.csv'].includes('"'+ref+'"'));
  assert.ok(files['desk-divider.kicad_sch'].includes('(reference "'+ref+'")'));
  assert.ok(files['desk-divider.kicad_pcb'].includes('(property "Reference" "'+ref+'"'));
 }
 assert.match(files['README.txt'],/Draft not released/);
});

const ALTERNATE={inputV:3.3,r1Ohm:22000,r2Ohm:10000,resistorTolerancePct:5,loadOhm:100000};
test('loaded alternate agrees with independent Kirchhoff solution and worst-case search',()=>{
 const a=evaluateDivider(ALTERNATE);
 const {inputV:v,r1Ohm:r1,r2Ohm:r2,loadOhm:rL}=ALTERNATE;
 const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-11,actual+' != '+expected);
 const node=(upper,lower)=>v/upper/(1/upper+1/lower+1/rL);
 close(a.nominal.outV,node(r1,r2));
 close(a.nominal.sourceA,(v-node(r1,r2))/r1);
 close(a.nominal.r2W,node(r1,r2)**2/r2);
 close(a.nominal.outputResistanceOhm,6875);
 close(a.tolerance.minOutV,node(r1*1.05,r2*.95));
 close(a.tolerance.maxOutV,node(r1*.95,r2*1.05));
 assert.ok(a.nominal.outV<a.nominal.unloadedOutV);
 for(let i=0;i<=25;i++)for(let j=0;j<=25;j++){
  const x=r1*(.95+i*.004), y=r2*(.95+j*.004), n=node(x,y);
  assert.ok(n>=a.tolerance.minOutV-1e-12&&n<=a.tolerance.maxOutV+1e-12);
  assert.ok((v-n)**2/x<=a.tolerance.maxR1W+1e-12);
  assert.ok(n**2/y<=a.tolerance.maxR2W+1e-12);
 }
});
test('interior tolerance maximizer is considered and bounded at domain limits',()=>{
 const a=evaluateDivider({inputV:5,r1Ohm:1000,r2Ohm:1000,resistorTolerancePct:5});
 const peak=25/(4*950);
 assert.ok(Math.abs(a.tolerance.maxR1W-peak)<1e-12);
 assert.ok(a.operatingDomain.worstDomainW.r1>a.tolerance.maxR1W);
 assert.ok(a.operatingDomain.powerMarginRatio>=3.8-1e-10);
});
test('recommendations distinguish feasible and infeasible output or current targets',()=>{
 const good=recommendDivider({inputV:5,targetOutV:2.5,maxErrorV:.03,maxSourceMa:.05});
 assert.equal(good.status,'within-requested-band');
 assert.ok(good.candidates[0].worstErrorV<=.03);
 assert.ok(good.candidates.every(x=>x.sourceMa<=.05&&x.r1Ohm>=1000&&x.r2Ohm>=1000));
 assert.equal(recommendDivider({inputV:5,targetOutV:2.5,maxErrorV:0}).status,'closest-outside-band');
 assert.equal(recommendDivider({inputV:5,targetOutV:2.5,maxSourceMa:.001}).status,'no-current-feasible-pair');
 assert.throws(()=>recommendDivider({inputV:3.3,targetOutV:4}),/below the input/);
});
test('inputs reject nonnumbers and unbounded domains instead of creating arbitrary KiCad',()=>{
 for(const bad of [{inputV:'5\n* Mains'},{inputV:12},{r1Ohm:0},{r2Ohm:Infinity},{r2Ohm:true},{loadOhm:10},{resistorTolerancePct:10},{extra:1}])assert.throws(()=>electricalDemo(bad));
 assert.equal(evaluateDivider({loadOhm:''}).input.loadOhm,null);
 assert.equal(evaluateDivider({inputV:'3.3'}).input.inputV,3.3);
});
test('changed component appears in every electrical artifact and unchanged routing remains continuous',()=>{
 const orig=Object.fromEntries(electricalDemo().files), alt=Object.fromEntries(electricalDemo(ALTERNATE).files);
 const a=JSON.parse(alt['design-source.json']),n=JSON.parse(alt['netlist.json']);
 assert.equal(a.parts.find(p=>p.ref==='R1').nominalOhm,22000);
 for(const f of ['parts.csv','schematic.svg','desk-divider.kicad_sch','desk-divider.kicad_pcb','block-diagram.svg','board-assembly.svg'])assert.match(alt[f],/22 kΩ/,f);
 assert.match(alt['nominal-op.cir'],/R1 VIN VOUT 22000/);
 assert.match(alt['nominal-op.cir'],/RLOAD VOUT 0 100000/);
 assert.deepEqual(n,JSON.parse(orig['netlist.json']));
 for(const block of a.blocks)for(const net of Object.values(block.ports))assert.ok(Object.hasOwn(n,net));
 assert.ok(a.interfaces.every(i=>Object.hasOwn(n,i.net)));
});
test('KiCad parses the exported projects and validates ERC, DRC and schematic parity when installed',t=>{
 const base=mkdtempSync(join(tmpdir(),'studio-divider-'));
 const env={...process.env,XDG_CONFIG_HOME:join(base,'config'),XDG_CACHE_HOME:join(base,'cache'),XDG_DATA_HOME:join(base,'share')};
 const run=(...args)=>spawnSync('kicad-cli',args,{cwd:base,env,encoding:'utf8',timeout:20000});
 try{
  for(const d of ['config','cache','share'])mkdirSync(join(base,d));
  const version=run('version');
  if(version.error?.code==='ENOENT'||!/^1[0-9]\./.test(version.stdout?.trim()))return t.skip('KiCad 10+ CLI not installed');
  for(const [i,config] of [{},ALTERNATE].entries()){
   const d=join(base,String(i));mkdirSync(d);
   const exec=(...args)=>spawnSync('kicad-cli',args,{cwd:d,env,encoding:'utf8',timeout:20000});
   for(const [name,content] of electricalDemo(config).files){
    const p=join(d,name);mkdirSync(dirname(p),{recursive:true});writeFileSync(p,content);
  }
  const erc=exec('sch','erc','--severity-all','--exit-code-violations','desk-divider.kicad_sch');
  assert.equal(erc.status,0,erc.stdout+erc.stderr);
  assert.match(erc.stdout,/Found 0 violations/);
  const drc=exec('pcb','drc','--schematic-parity','--severity-all','--exit-code-violations','desk-divider.kicad_pcb');
  assert.equal(drc.status,0,drc.stdout+drc.stderr);
  assert.match(drc.stdout,/Found 0 unconnected items/);
  assert.match(drc.stdout,/Found 0 schematic parity issues/);
  const net=exec('sch','export','netlist','--format','kicadxml','-o','native.xml','desk-divider.kicad_sch');
  assert.equal(net.status,0,net.stdout+net.stderr);
  const xml=readFileSync(join(d,'native.xml'),'utf8');
  assert.match(xml,i===0?/<value>10 kΩ<\/value>/:/<value>22 kΩ<\/value>/);
  const userNet=Object.fromEntries(Object.entries(JSON.parse(readFileSync(join(d,'netlist.json'),'utf8'))).map(([name,items])=>[name,items.map(p=>p.ref+':'+p.pin).sort()]));
  for(const [,name,nodes] of xml.matchAll(/<net code="[^"]+" name="\/([^"]+)"[^>]*>([\s\S]*?)<\/net>/g)){
   assert.deepEqual([...nodes.matchAll(/<node ref="([^"]+)" pin="([^"]+)"/g)].map(([,r,p])=>r+':'+p).sort(),userNet[name]);
   delete userNet[name];
  }
  assert.deepEqual(userNet,{});
  if(i===1){
   const plot=exec('pcb','export','gerbers','-o','plot/','--layers','F.Cu,B.Cu,F.Mask,B.Mask,F.SilkS,Edge.Cuts','desk-divider.kicad_pcb');
   const drill=exec('pcb','export','drill','-o','plot/','--format','excellon','desk-divider.kicad_pcb');
   for(const x of [plot,drill])assert.equal(x.status,0,x.stdout+x.stderr);
   const names=readdirSync(join(d,'plot'));
   assert.ok(names.some(n=>n.endsWith('.drl'))&&names.length>=7);
   const file=join(d,'desk-divider.kicad_sch');
   writeFileSync(file,readFileSync(file,'utf8').replace('(property "Value" "22 kΩ"','(property "Value" "24 kΩ"'));
   const stale=exec('pcb','drc','--schematic-parity','--severity-all','--exit-code-violations','-o','stale.rpt','desk-divider.kicad_pcb');
   assert.notEqual(stale.status,0,stale.stdout+stale.stderr);
   assert.match(readFileSync(join(d,'stale.rpt'),'utf8'),/footprint_symbol_mismatch.*doesn't match symbol value/);
  }
 }
 }finally{rmSync(base,{recursive:true,force:true});}
});
