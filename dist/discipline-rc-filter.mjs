// Bounded reference workflow for a passive first-order RC low-pass teaching board.
import {passiveKiCadBundle} from './discipline-electrical.mjs';

const specs={
 inputV:{min:0,max:5,default:5,unit:'V'},
 resistanceOhm:{min:1000,max:1000000,default:10000,unit:'Ω'},
 capacitanceNf:{min:1,max:1000,default:100,unit:'nF'},
 resistorTolerancePct:{min:0.1,max:5,default:1,unit:'%'},
 capacitorTolerancePct:{min:1,max:50,default:10,unit:'% effective'},
 loadOhm:{min:1000,max:100000000,default:null,unit:'Ω (blank = unloaded)'},
 frequencyHz:{min:0.1,max:10000000,default:1000,unit:'Hz'},
 stepTimeMs:{min:0,max:100000,default:1,unit:'ms'}
};
export const RC_FILTER_FIELDS=Object.freeze(Object.fromEntries(Object.entries(specs).map(([k,v])=>[k,Object.freeze(v)])));
const q=JSON.stringify, fmt=(x,n=5)=>Number(x.toPrecision(n)).toString();
const rohms=x=>x>=1e6?fmt(x/1e6,10)+' MΩ':fmt(x/1000,10)+' kΩ';
const cfarads=x=>x>=1000?fmt(x/1000,10)+' µF':fmt(x,10)+' nF';
const json=x=>q(x,null,2);
function rcInput(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Provide numeric RC inputs as a record.');
 if(Object.keys(raw).some(k=>!Object.hasOwn(specs,k)))throw Error('Unexpected RC input field.');
 return Object.fromEntries(Object.entries(specs).map(([k,s])=>{
  const value=raw[k];
  if(value===undefined||value===null||(typeof value==='string'&&!value.trim()))return [k,s.default];
  if(typeof value!=='number'&&(typeof value!=='string'||!/^[-+]?\d+(?:\.\d+)?(?:e[-+]?\d+)?$/i.test(value.trim())))throw Error(k+' must be numeric.');
  const v=Number(value);
  if(!Number.isFinite(v)||v<s.min||v>s.max)throw Error(k+' must be between '+s.min+' and '+s.max+' '+s.unit+'.');
  return [k,Number(v.toPrecision(10))];
 }));
}
function model(v,r,c,load,f,timeSec){
 const g=load===null?1:load/(r+load);
 const tau=(r*g)*c, f3db=1/(2*Math.PI*tau), ratio=f/f3db;
 const gain=g/Math.hypot(1,ratio);
 return {dcGain:g,tauSec:tau,cornerHz:f3db,acGain:gain,acGainDb:20*Math.log10(gain),
  phaseDeg:-Math.atan(ratio)*180/Math.PI,finalStepV:v*g,stepV:v*g*(-Math.expm1(-timeSec/tau)),
  rise10to90Sec:Math.log(9)*tau,settle1PctSec:Math.log(100)*tau,
  initialSourceA:v/r,steadySourceA:load===null?0:v/(r+load)};
}
function cases(a,f=a.frequencyHz,timeSec=a.stepTimeMs/1000){
 const r=a.resistanceOhm,c=a.capacitanceNf*1e-9,rf=a.resistorTolerancePct/100,cf=a.capacitorTolerancePct/100;
 const calc=(x,y)=>model(a.inputV,x,y,a.loadOhm,f,timeSec);
 return {nominal:calc(r,c),fast:calc(r*(1-rf),c*(1-cf)),slow:calc(r*(1+rf),c*(1+cf))};
}
export function evaluateRcFilter(raw={}){
 const input=rcInput(raw),{nominal,fast,slow}=cases(input);
 const bounds={cornerHz:[slow.cornerHz,fast.cornerHz],tauSec:[fast.tauSec,slow.tauSec],
  acGain:[slow.acGain,fast.acGain],acGainDb:[slow.acGainDb,fast.acGainDb],phaseDeg:[slow.phaseDeg,fast.phaseDeg],
  stepV:[slow.stepV,fast.stepV],finalStepV:[slow.finalStepV,fast.finalStepV],
  initialSourceA:[slow.initialSourceA,fast.initialSourceA]};
 const maxPeakW=25/(input.resistanceOhm*(1-input.resistorTolerancePct/100));
 return {input,nominal,bounds,operatingDomain:{maxInputV:5,minResistorRatedW:0.1,minCapacitorRatedV:16,maxPeakResistorW:maxPeakW},
 assumptions:['Ideal source and single, initially discharged capacitor; no line parasitics, source resistance, previous charged state, dielectric voltage coefficient or temperature drift.',
  'External load is a fixed resistance to ground or open circuit. Reported corner is −3 dB relative to the DC gain, not relative to unity when loaded.',
  'Effective capacitance tolerance must include the actual capacitor’s voltage, temperature and aging effects or be measured; catalogue tolerance alone is insufficient.',
  'Input amplitude is a nominal DC step; small-signal frequency response is a ratio, not a permission to use an AC source beyond the 0–5 V board range.'],
 evidenceClass:'Derived ideal first-order model; no simulated or measured response claimed'};
}
const COLORS={nominal:'#1558a7',edge:'#906329',grid:'#b4c5d5',ink:'#142338'};
function plot(datasets,xlabel,ylabel,title,log=false){
 const xMap=x=>log?Math.log10(x):x, series=datasets[0].points;
 const l=48,r=550,t=33,b=205,xmin=xMap(series[0].x),xmax=xMap(series.at(-1).x);
 const ys=datasets.flatMap(s=>s.points.map(p=>p.y));
 const ymin=Math.min(...ys), ymax=Math.max(...ys)===ymin?ymin+1:Math.max(...ys);
 const sy=y=>ymax===ymin?(t+b)/2:b-(y-ymin)*(b-t)/(ymax-ymin);
 const sx=x=>l+(xMap(x)-xmin)*(r-l)/(xmax-xmin);
 const ticks=Array.from({length:5},(_,i)=>i/4);
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 574 257" role="img"><title>${title}</title><rect width="574" height="257" fill="#fff"/>
 <g font-family="sans-serif" fill="${COLORS.ink}"><text x="13" y="20" font-size="16">${title}</text>
 <text x="299" y="243" text-anchor="middle" font-size="11">${xlabel}</text>
 <text transform="translate(12 120) rotate(-90)" text-anchor="middle" font-size="11">${ylabel}</text>
 ${ticks.map(u=>{
  const xx=l+u*(r-l), y=b-u*(b-t), xvalue=xmin+u*(xmax-xmin), yvalue=ymin+u*(ymax-ymin);
  return `<path d="M${xx} ${t}V${b}M${l} ${y}H${r}" stroke="${COLORS.grid}" stroke-width=".65"/><text x="${xx}" y="222" text-anchor="middle" font-size="10">${fmt(log?10**xvalue:xvalue,3)}</text><text x="43" y="${y+3}" text-anchor="end" font-size="10">${fmt(yvalue,3)}</text>`;
 }).join('')}
 ${datasets.map((s,i)=>`<polyline fill="none" stroke="${i?COLORS.edge:COLORS.nominal}" stroke-width="${i?1.4:2.5}" ${i?'stroke-dasharray="4 3"':''} points="${s.points.map(p=>fmt(sx(p.x))+','+fmt(sy(p.y))).join(' ')}"/>`).join('')}</g></svg>`;
}
function labelBoard(d,a){
 const volts=fmt(a.input.inputV), load=a.input.loadOhm===null?'Unloaded model':rohms(a.input.loadOhm)+' load';
 const labels=[d.parts[1].value,d.parts[3].value];
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 690 218" role="img"><title>Passive RC filter engineering schematic</title><rect width="690" height="218" fill="#fff"/>
 <g font-family="sans-serif" fill="#142338"><text x="22" y="29" font-size="19">${d.id} · First-order RC low-pass</text>
 <text x="53" y="72" font-size="15">TP1 · VIN (${volts} V)</text><text x="217" y="72" font-size="15">R1 · ${labels[0]}</text>
 <text x="500" y="72" font-size="15">TP2 · VOUT</text><text x="359" y="132" font-size="15">C1 · ${labels[1]}</text>
 <text x="344" y="169" font-size="15">TP3 · GND</text><text x="24" y="199" font-size="14">${load} · Dashed graph traces in the packet show effective component tolerance bounds.</text></g>
 <g stroke="#174366" fill="none" stroke-width="2"><path d="M85 93H215l7 -10 9 20 9 -20 9 20 9 -20 9 20 7 -10H530M324 93V118m-12 0h24m-24 7h24m-12 0v29m-12 0h24m-20 5h16m-12 5h8"/><circle cx="324" cy="93" r="3" fill="#174366"/><circle cx="85" cy="93" r="3"/><circle cx="530" cy="93" r="3"/></g></svg>`;
}
function blockView(d){
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 690 112" role="img"><title>Functional block handoff</title><rect width="690" height="112" fill="#fff"/>
 <g font-family="sans-serif" text-anchor="middle" font-size="14">${d.blocks.map((b,i)=>`<g id="${b.id}"><rect x="${20+225*i}" y="21" width="200" height="60" rx="7" fill="#e0edf8" stroke="#174366"/>
 <text x="${120+225*i}" y="48">${b.title}</text><text x="${120+225*i}" y="66">${b.parts.join(' / ')}</text></g>`).join('')}</g>
 <path d="M220 52h25l-6-4m6 4-6 4m206-4h25l-6-4m6 4-6 4" fill="none" stroke="#174366" stroke-width="2"/>
 <text x="20" y="103" font-family="sans-serif" font-size="12" fill="#142338">Signal path: VIN → VOUT · All stages share the GND return (TP3).</text></svg>`;
}
const pad=(ref,label,x,net)=>({ref,value:label,footprint:'Embedded plated wire pad',x,y:56,pads:[{no:1,dx:0,net}],buy:false});
function makeDesign(a){
 const {input:i}=a;
 return {format:'PassiveRcFilterDesign/1',id:'DESK-RC-01',project:'desk-rc-filter',title:'Passive RC low-pass · DESK-RC-01',
  purpose:'Low-voltage RC filter teaching fixture; one resistor and one capacitor.',
  pcb:{left:50,top:50,width:38,height:12,traceMm:0.4},input:i,
  blocks:[
   {id:'source',title:'DC / small-signal source',parts:['TP1','TP3'],ports:{signal:'VIN',return:'GND'}},
   {id:'filter',title:'First-order low-pass',parts:['R1','C1'],ports:{input:'VIN',output:'VOUT',return:'GND'}},
   {id:'measurement',title:'External measurement',parts:['TP2','TP3'],ports:{signal:'VOUT',return:'GND'}}
  ],
  connections:[
   {net:'VIN',from:'source.signal',to:'filter.input'},{net:'VOUT',from:'filter.output',to:'measurement.signal'},
   {net:'GND',common:['source.return','filter.return','measurement.return']}
  ],
  parts:[
   pad('TP1','VIN',53,'VIN'),
   {ref:'R1',kind:'resistor',value:rohms(i.resistanceOhm),ohm:i.resistanceOhm,tolerancePct:i.resistorTolerancePct,minimumRatedW:0.1,footprint:'Studio:Resistor0805',x:61,y:56,pads:[{no:1,dx:-.95,net:'VIN'},{no:2,dx:.95,net:'VOUT'}],buy:true},
   pad('TP2','VOUT',69,'VOUT'),
   {ref:'C1',kind:'capacitor',value:cfarads(i.capacitanceNf),capacitanceNf:i.capacitanceNf,effectiveTolerancePct:i.capacitorTolerancePct,minimumRatedV:16,footprint:'Studio:Capacitor0805',x:77,y:56,pads:[{no:1,dx:-.95,net:'VOUT'},{no:2,dx:.95,net:'GND'}],buy:true},
   pad('TP3','GND',85,'GND')
  ]
 };
}
function terminal(nets,ref,pin){
 return Object.keys(nets).find(n=>nets[n].some(p=>p.ref===ref&&p.pin===pin)).replace(/^GND$/,'0');
}
function spice(d,nets,i){
 const t=(ref,pin)=>terminal(nets,ref,pin), nF=d.parts[3].capacitanceNf;
 const tau=cases(i).slow.tauSec, duration=8*tau;
 const firstFrequency=Math.max(0.0001,Math.min(i.frequencyHz,cases(i).slow.cornerHz)/100), lastFrequency=Math.max(i.frequencyHz,cases(i).fast.cornerHz)*100;
 return ['* DESK-RC-01 · Nominal ideal SPICE deck; not executed by Studio','* The transient view covers eight slow-tolerance time constants, not an arbitrarily long requested observation.',
  'VINPUT VIN 0 DC 0 AC 1 PULSE(0 '+i.inputV+' 0 1n 1n '+fmt(duration*2,10)+' '+fmt(duration*4,10)+')',
  'R1 '+t('R1',1)+' '+t('R1',2)+' '+d.parts[1].ohm,
  'C1 '+t('C1',1)+' '+t('C1',2)+' '+nF+'n',
  ...(i.loadOhm===null?[]:['RLOAD VOUT 0 '+i.loadOhm]),
  '.ac dec 24 '+fmt(firstFrequency,10)+' '+fmt(lastFrequency,10),
  '.tran '+fmt(duration/1200,10)+' '+fmt(duration,10),'.end',''].join('\n');
}
function sweep(a){
 const i=a.input, low=Math.min(i.frequencyHz,a.bounds.cornerHz[0])/100, high=Math.max(i.frequencyHz,a.bounds.cornerHz[1])*100;
 const freq=Array.from({length:81},(_,s)=>low*(high/low)**(s/80));
 const horizon=Math.max(i.stepTimeMs/1000,8*a.bounds.tauSec[1]);
 // Place early samples around both the RC response and an optionally much longer user time.
 const tau=a.bounds.tauSec[1], edgeTime=Math.min(8*tau,horizon);
 const times=Array.from({length:81},(_,s)=>s<=60?edgeTime*s/60:edgeTime+(horizon-edgeTime)*(s-60)/20);
 const ff=freq.map(x=>({x,...cases(i,x)}));
 const tt=[...new Set(times)].map(x=>({x,...cases(i,i.frequencyHz,x)}));
 const make=(rows,key,m=1)=>['nominal','fast','slow'].map(k=>({key:k,points:rows.map(p=>({x:p.x*m,y:p[k][key]}))}));
 const asCsv=(rows,head,cols)=>head+'\n'+rows.map(x=>[x.x,...cols.map(([key,name])=>x[key][name])].map(v=>fmt(v,10)).join(',')).join('\n')+'\n';
 return [
  ['frequency-response.svg',plot(make(ff,'acGainDb'),'Frequency (Hz, logarithmic)','Gain (dB)','RC magnitude · nominal and tolerance limits',true)],
  ['step-response.svg',plot(make(tt,'stepV',1000),'Time (ms)','Output (V)','RC step · nominal and tolerance limits')],
  ['frequency-response.csv',asCsv(ff,'frequency_hz,nominal_db,upper_db,lower_db,nominal_phase_deg,upper_phase_deg,lower_phase_deg',
   [['nominal','acGainDb'],['fast','acGainDb'],['slow','acGainDb'],['nominal','phaseDeg'],['fast','phaseDeg'],['slow','phaseDeg']])],
  ['step-response.csv',asCsv(tt,'time_seconds,nominal_vout_v,upper_vout_v,lower_vout_v',[['nominal','stepV'],['fast','stepV'],['slow','stepV']])]
 ];
}
function textChecks(a){
 const {input:i,nominal:n,bounds:b}=a;
 return ['7 used pads match 3 canonical nets and 5 reference designators.',
 'Four tracks checked against the controlled template topology and pad placement.',
 'Corner frequency (relative to DC gain): '+fmt(n.cornerHz)+' Hz nominal, '+fmt(b.cornerHz[0])+'–'+fmt(b.cornerHz[1])+' Hz for independent effective R/C tolerances.',
 'At '+fmt(i.frequencyHz)+' Hz: '+fmt(n.acGainDb)+' dB nominal, phase '+fmt(n.phaseDeg)+'°. Modeled DC gain '+fmt(n.dcGain)+'.',
 'At '+fmt(i.stepTimeMs)+' ms: '+fmt(n.stepV)+' V for the '+fmt(i.inputV)+' V nominal input step. 10–90% rise time '+fmt(n.rise10to90Sec*1000)+' ms.'];
}
function commissioning(a){
 const {input:i,nominal:n,bounds:b}=a;
 return [
  'DESK-RC-01 · Draft commissioning checklist · NOT RUN',
  'Use only an isolated current-limited low-voltage bench source (0–5 V). This board is a measurement filter, not a load supply, protection element or a safety function.',
  '1. Power off. Check actual R1 value, actual C1 specification and effective bias/temperature capacitance, pad continuity, wire labels, and unintended shorts. Record the BOM and instrument IDs.',
  '2. Connect a high-impedance probe from VOUT to GND; its actual input resistance/capacitance belongs in the measurement review. Use the specified external load if applicable. Verify actual input at the board, not only on the source display.',
  '3. Record the DC output at '+fmt(i.inputV)+' V input. Ideal final interval for component tolerance alone: '+fmt(b.finalStepV[0])+'–'+fmt(b.finalStepV[1])+' V. Include source and meter uncertainty when choosing an acceptance window.',
  '4. Observe a bounded positive step at the board; compare its 10–90% rise to the ideal nominal '+fmt(n.rise10to90Sec*1000)+' ms. Ensure probes and scope bandwidth/record length resolve the step. If the source enters current limit or shows unsafe excursions, power off and reassess setup.',
  '5. For low-amplitude positive-biased sweeps, compare actual VIN and VOUT and verify the corner is relative to the DC passband. Predicted corner interval: '+fmt(b.cornerHz[0])+'–'+fmt(b.cornerHz[1])+' Hz. Check instrument loading, temperature and capacitor effective tolerance before judging discrepancies.',
  '6. Save observations, the setup, measurement uncertainty, a clear pass/fail disposition, or a blocker before approving the first article. No measurement or approval is supplied.'
 ].join('\n');
}
export function rcFilterDraft(options={}){
 const analysis=evaluateRcFilter(options), d=makeDesign(analysis),{nets,files:native}=passiveKiCadBundle(d);
 const i=analysis.input, checks=textChecks(analysis);
 const bom='Reference,Quantity,Nominal,Requirements,Footprint,Sourcing\n'+d.parts.map(p=>[p.ref,1,p.value,
  p.ref==='R1'?'Resistor ±'+fmt(i.resistorTolerancePct)+'%, ≥0.1 W':p.ref==='C1'?'Non-polar capacitor ≥16 V. Effective nominal and ±'+fmt(i.capacitorTolerancePct)+'% at bias and temperature must be verified.':'Plated hole; not purchased separately',
  p.footprint,p.buy?'Generic specification; exact manufacturer part and land pattern not selected':'Fabricated board feature'].map(q).join(',')).join('\n')+'\n';
 return {summary:'Configurable RC low-pass: editable KiCad schematic and PCB, synchronized parts, and analytical frequency and step response. Low-voltage teaching draft only.',
  analysis,checks,files:[
   ['block-diagram.svg',blockView(d)],['schematic.svg',labelBoard(d,analysis)],['design-source.json',json(d)],['netlist.json',json(nets)],['rc-analysis.json',json(analysis)],
   ['parts.csv',bom],['nominal-rc.cir',spice(d,nets,i)],...sweep(analysis),...native,
   ['commissioning-checklist.txt',commissioning(analysis)],
   ['sources.txt',[
    'Analog Devices, Activity: Low Pass and High Pass Filters, For ADALM2000. https://wiki.analog.com/university/courses/electronics/lp_hp_filters (first-order passive reference case).',
    'Murata Manufacturing, Ceramic Capacitors FAQ: effective capacitance under DC bias. https://www.murata.com/support/faqs/capacitor/ceramiccapacitor/char/0005 (why a part-specific bias check is needed).',
    'Loaded equations follow directly from the one-node current balance with the declared load in parallel with the capacitor. Source and temperature variations are not included in the bound.'
   ].join('\n')],
   ['fabrication-export-guide.txt',[
    'Draft output: fabricated part and board house not selected. This packet does not authorize fabrication.',
    'Unzip the project with its local libraries. Open desk-rc-filter.kicad_pro in KiCad 10+; verify exact resistor and MLCC footprints, substrate, actual DRC rules and manufacturing clearances with the board house.',
    'Run schematic ERC and board DRC with schematic parity. Review copper, edge, pad and plated-hole fit; inspect all submitted active and reference layers.',
    'Use the KiCad PCB Editor Gerber and Drill Files fabrication outputs under the selected board house’s layer, drill and aperture requirements. Inspect generated plot scale, outline, clearance and plated-hole positions in an independent CAM viewer before a reviewed first article.'
   ].join('\n')],
   ['README.txt',['DESK-RC-01 · Draft not released',...checks,
    'Inputs and governing assumptions are in rc-analysis.json. Frequency and step responses are analytical and deterministic. Nominal SPICE deck is supplied for independent checks and was not simulated by Studio.',
    'Nominal PCB is a fixed 38 × 12 mm two-layer outline with one active front copper layer and two 0805 parts. Edit in KiCad, then rerun design checks and review the previously listed constraints. The loaded measurement circuit and source are external and are not PCB components.',
    'No Gerbers, qualified component selection, physical hardware, manufacturing release, bench data, or live native validation are generated by the browser.'
   ].join('\n')]
  ]
 };
}
