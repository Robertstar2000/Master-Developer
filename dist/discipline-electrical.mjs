// Configurable passive divider workflow. Fixed, verified topology and board envelope; not an arbitrary PCB router.
const DESIGN=Object.freeze({
  id:'DESK-DIVIDER-01', purpose:'Passive voltage divider, 0–5 V DC, high-impedance measurement only',
  pcb:{left:50,top:50,width:38,height:12,traceMm:0.4},
  parts:[
    {ref:'TP1',value:'VIN',footprint:'Embedded plated wire pad',x:53,y:56,pads:[{no:1,dx:0,net:'VIN'}],buy:false},
    {ref:'R1',value:'10 kΩ',footprint:'Embedded 0805',x:61,y:56,pads:[{no:1,dx:-0.95,net:'VIN'},{no:2,dx:0.95,net:'VOUT'}],buy:true},
    {ref:'TP2',value:'VOUT',footprint:'Embedded plated wire pad',x:69,y:56,pads:[{no:1,dx:0,net:'VOUT'}],buy:false},
    {ref:'R2',value:'10 kΩ',footprint:'Embedded 0805',x:77,y:56,pads:[{no:1,dx:-0.95,net:'VOUT'},{no:2,dx:0.95,net:'GND'}],buy:true},
    {ref:'TP3',value:'GND',footprint:'Embedded plated wire pad',x:85,y:56,pads:[{no:1,dx:0,net:'GND'}],buy:false}
  ]
});
const names=['VIN','VOUT','GND'];
const footType=p=>!p.buy?'PlatedWirePad':p.kind==='capacitor'?'Capacitor0805':'Resistor0805';
const symType=p=>!p.buy?'WirePad':p.kind==='capacitor'?'FilterCapacitor':'DividerResistor';
const coil=(x,y)=>`<path d="M${x-40} ${y}h10l5 -10 10 20 10 -20 10 20 10 -20 10 20 5 -10h10"/>`;
const num=x=>Number(x.toFixed(4));
const q=x=>JSON.stringify(x);
export const DIVIDER_INPUTS=Object.freeze({
 inputV:Object.freeze({min:0,max:5,default:5,unit:'V'}),
 r1Ohm:Object.freeze({min:1000,max:1000000,default:10000,unit:'Ω'}),
 r2Ohm:Object.freeze({min:1000,max:1000000,default:10000,unit:'Ω'}),
 resistorTolerancePct:Object.freeze({min:0.1,max:5,default:1,unit:'%'}),
 loadOhm:Object.freeze({min:1000,max:100000000,default:null,unit:'Ω (blank = unloaded)'})
});
const blockDefs=[
 {id:'source',label:'DC source',implementation:['TP1','TP3'],ports:{supply:'VIN',return:'GND'}},
 {id:'divider',label:'Passive divider',implementation:['R1','R2'],ports:{supply:'VIN',output:'VOUT',return:'GND'}},
 {id:'measurement',label:'External measurement',implementation:['TP2','TP3'],ports:{signal:'VOUT',return:'GND'}}
];
const significant=x=>Number(x.toPrecision(10));
const format=(x,digits=4)=>Number(x.toPrecision(digits)).toString();
const qtyR=x=>x>=1000000?format(x/1000000,10)+' MΩ':format(x/1000,10)+' kΩ';
function val(raw,key,spec){
 if(raw===undefined||raw===null||(typeof raw==='string'&&!raw.trim())){
  if(spec.default!==undefined)return spec.default;
  throw Error(key+' is required.');
 }
 if(typeof raw!=='number'&&(typeof raw!=='string'||!/^[-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?$/.test(raw.trim())))throw Error(key+' must be a number.');
 const value=Number(raw);
 if(!Number.isFinite(value)||value<spec.min||value>spec.max)throw Error(key+' must be between '+spec.min+' and '+spec.max+' '+spec.unit+'.');
 return significant(value);
}
function fields(raw,keys){
 if(typeof raw!=='object'||raw===null||Array.isArray(raw))throw Error('Provide numeric divider fields as a record.');
 if(Object.keys(raw).some(k=>!Object.hasOwn(keys,k)))throw Error('Unexpected divider field.');
 return Object.fromEntries(Object.entries(keys).map(([k,spec])=>[k,val(raw[k],k,spec)]));
}
const parallel=(a,b)=>b===null?a:1/(1/a+1/b);
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
function point(v,r1,r2,load){
 const shunt=parallel(r2,load), outV=v*shunt/(r1+shunt), sourceA=v/(r1+shunt), r2A=outV/r2;
 return {outV,sourceA,r1W:sourceA**2*r1,r2W:r2A**2*r2,loadA:load===null?0:outV/load};
}
export function evaluateDivider(raw={}){
 const input=fields(raw,DIVIDER_INPUTS);
 const {inputV:v,r1Ohm:r1,r2Ohm:r2,resistorTolerancePct:t,loadOhm:load}=input;
 const f=t/100, r1lo=r1*(1-f),r1hi=r1*(1+f),r2lo=r2*(1-f),r2hi=r2*(1+f);
 const nominal=point(v,r1,r2,load);
 const low=point(v,r1hi,r2lo,load),high=point(v,r1lo,r2hi,load);
 const worstSource=point(v,r1lo,r2lo,load);
 // Power peaks can occur within the tolerance window when load and source resistance match;
 // evaluating only the four resistance corners can miss those peaks.
 const highR1W=point(v,clamp(parallel(r2lo,load),r1lo,r1hi),r2lo,load).r1W;
 const highR2W=point(v,r1lo,clamp(parallel(r1lo,load),r2lo,r2hi),load).r2W;
 // A conservative absolute operating-domain bound, for any selected load (including short),
 // resistance within tolerance and any positive source <= 5 V.
 const maxV=DIVIDER_INPUTS.inputV.max;
 const worstDomainW={r1:maxV**2/r1lo,r2:maxV**2/(4*r1lo)};
 return {
  input, nominal:{...nominal, unloadedOutV:point(v,r1,r2,null).outV, outputResistanceOhm:parallel(r1,r2), gain:parallel(r2,load)/(r1+parallel(r2,load))},
  tolerance:{minOutV:low.outV,maxOutV:high.outV,maxSourceA:worstSource.sourceA,maxR1W:highR1W,maxR2W:highR2W,maxLoadA:high.loadA},
  operatingDomain:{maxInputV:maxV,minResistorRatedW:0.1,worstDomainW,powerMarginRatio:0.1/Math.max(worstDomainW.r1,worstDomainW.r2)},
  assumptions:['Positive DC source ideal at its specified input pad voltage; no source impedance included.',
   'Resistor tolerances vary independently at room temperature; no temperature coefficients, aging, supply variation, ADC sampling effects or transients modeled.',
   'External load treated as a fixed resistance to ground; blank means ideal open circuit. Output is a reference/measurement signal, not a regulated supply.'],
  evidenceClass:'Derived (ideal DC analytical model); commissioning not performed'
 };
}
const series24=[10,11,12,13,15,16,18,20,22,24,27,30,33,36,39,43,47,51,56,62,68,75,82,91];
const e24=[...new Set([2,3,4,5].flatMap(k=>series24.map(x=>x*10**k)).filter(x=>x>=1000&&x<=1000000))];
export function recommendDivider(raw={}){
 const params=fields(raw,{
  inputV:{...DIVIDER_INPUTS.inputV,min:0.001},
  targetOutV:{min:0.000001,max:4.999999,default:2.5,unit:'V'},
  maxErrorV:{min:0,max:5,default:0.1,unit:'V'},
  resistorTolerancePct:DIVIDER_INPUTS.resistorTolerancePct,
  loadOhm:DIVIDER_INPUTS.loadOhm,
  maxSourceMa:{min:0.001,max:6,default:1,unit:'mA'}
 });
 if(params.targetOutV>=params.inputV)throw Error('Target output must be below the input voltage.');
 const {inputV:v, targetOutV:target, maxErrorV, resistorTolerancePct:t, loadOhm:load, maxSourceMa}=params;
 const f=t/100, choices=[];
 for(const r1 of e24)for(const r2 of e24){
  const nominal=point(v,r1,r2,load), sourceMa=point(v,r1*(1-f),r2*(1-f),load).sourceA*1000;
  if(sourceMa>maxSourceMa+1e-12)continue;
  const lo=point(v,r1*(1+f),r2*(1-f),load).outV, hi=point(v,r1*(1-f),r2*(1+f),load).outV;
  choices.push({r1Ohm:r1,r2Ohm:r2,worstErrorV:Math.max(Math.abs(lo-target),Math.abs(hi-target)), sourceMa,errorV:Math.abs(nominal.outV-target)});
 }
 // Prioritize guaranteed output band, then nominal accuracy and source burden.
 choices.sort((a,b)=>significant(a.worstErrorV)-significant(b.worstErrorV)||significant(a.errorV)-significant(b.errorV)||a.sourceMa-b.sourceMa||a.r1Ohm-b.r1Ohm);
 return {
  params, status:!choices.length?'no-current-feasible-pair':choices[0].worstErrorV<=maxErrorV+1e-12?'within-requested-band':'closest-outside-band',
  candidates:choices.slice(0,3).map(c=>({...c,meetsErrorBand:c.worstErrorV<=maxErrorV+1e-12,
   analysis:evaluateDivider({inputV:v,r1Ohm:c.r1Ohm,r2Ohm:c.r2Ohm,resistorTolerancePct:t,loadOhm:load})})),
  method:'Exhaustive preferred E24 nominal grid from 1 kΩ to 1 MΩ per resistor. No part-number availability implied.'
 };
}

function network(d){
 const nets=Object.fromEntries(names.map(name=>[name,[]]));const refs=new Set();
 for(const p of d.parts){
  if(refs.has(p.ref))throw Error('Duplicate reference: '+p.ref);
  refs.add(p.ref);const pins=new Set();
  for(const a of p.pads){
   if(pins.has(a.no)||!Object.hasOwn(nets,a.net))throw Error('Duplicate or unassigned pin: '+p.ref);
   pins.add(a.no);
   nets[a.net].push({ref:p.ref,pin:a.no,x:num(p.x+a.dx),y:p.y,r:p.buy?0.55:1});
  }
 }
 if(names.some(n=>nets[n].length<2))throw Error('Open net');
 return nets;
}
function routing(d,nets){
 const segs=names.flatMap(net=>nets[net].slice(1).map((b,i)=>({net,a:nets[net][i],b})));
 const pads=Object.values(nets).flat();
 for(const p of pads){
  if(p.x-p.r-d.pcb.left<0.5||d.pcb.left+d.pcb.width-p.x-p.r<0.5||
     p.y-p.r-d.pcb.top<0.5||d.pcb.top+d.pcb.height-p.y-p.r<0.5)
    throw Error('Pad violates board edge keep-out');
 }
 for(const s of segs){
  if(s.a.y!==s.b.y||s.a.x>=s.b.x||pads.some(p=>p!==s.a&&p!==s.b&&p.y===s.a.y&&
    p.x+p.r+0.25>s.a.x&&p.x-p.r-0.25<s.b.x))throw Error('Invalid draft route: '+s.net);
 }
 for(let i=0;i<segs.length;i++)for(let j=i+1;j<segs.length;j++){
  const s=segs[i],t=segs[j];
  if(s.net!==t.net&&s.a.y===t.a.y&&Math.max(s.a.x,t.a.x)-Math.min(s.b.x,t.b.x)<d.pcb.traceMm+0.25)throw Error('Cross-net trace clearance violation');
 }
 return segs;
}
function footprint(p,placed,i,uid=dividerUid){
 const ni=x=>names.indexOf(x)+1;
 const type=footType(p);
 return `(footprint "${placed?'Studio:':''}${type}" ${placed?'':'(version 20240108) (generator pcbnew)'} (layer "F.Cu") ${placed?`(at ${p.x} ${p.y})`:''}
  (property "Reference" "${placed?p.ref:'REF**'}" (at 0 -2.5 0) (layer "F.SilkS") (effects (font (size 1 1) (thickness 0.15))))
  (property "Value" ${q(placed?p.value:type)} (at 0 2.5 0) (layer "F.Fab") (effects (font (size 1 1) (thickness 0.15))))
  (attr ${p.buy?'smd':'through_hole exclude_from_bom'}) ${placed?`(path "/${uid(i+1)}")`: ''}
  (fp_rect (start ${p.buy?'-1.8 -0.95':'-1.25 -1.25'}) (end ${p.buy?'1.8 0.95':'1.25 1.25'}) (stroke (width 0.05) (type default)) (fill none) (layer "F.CrtYd"))
  ${p.pads.map(a=>`(pad "${a.no}" ${p.buy?'smd rect':'thru_hole circle'} (at ${a.dx} 0) ${p.buy?'(size 1.1 1.4) (layers "F.Cu" "F.Paste" "F.Mask")':'(size 2 2) (drill 1) (layers "*.Cu" "*.Mask")'} ${placed?`(net ${ni(a.net)} "/${a.net}")`:''})`).join('\n')}
 )`;
}
function board(d,segs){
 const {left,top,width,height,traceMm}=d.pcb;
 const fps=d.parts.map((p,i)=>footprint(p,true,i,designUid(d))).join('\n');
 return `(kicad_pcb (version 20240108) (generator pcbnew)
  (general (thickness 1.6)) (paper "A4")
  (layers (0 "F.Cu" signal) (31 "B.Cu" signal)
  (32 "B.Adhes" user "B.Adhesive") (33 "F.Adhes" user "F.Adhesive")
  (34 "B.Paste" user) (35 "F.Paste" user) (36 "B.SilkS" user "B.Silkscreen") (37 "F.SilkS" user "F.Silkscreen")
  (38 "B.Mask" user) (39 "F.Mask" user) (44 "Edge.Cuts" user) (47 "F.CrtYd" user "F.Courtyard") (49 "F.Fab" user))
  (setup (pad_to_mask_clearance 0))
  (net 0 "") ${names.map((n,i)=>`(net ${i+1} "/${n}")`).join(' ')}
  (gr_rect (start ${left} ${top}) (end ${left+width} ${top+height}) (stroke (width 0.05) (type default)) (fill none) (layer "Edge.Cuts"))
  ${fps}
  ${d.parts.filter(p=>!p.buy).map(p=>`(gr_text "${p.value}" (at ${p.x} ${p.y+3.4}) (layer "F.SilkS") (effects (font (size 1 1) (thickness 0.15))))`).join('\n')}
  ${segs.map(s=>`(segment (start ${s.a.x} ${s.a.y}) (end ${s.b.x} ${s.b.y}) (width ${traceMm}) (layer "F.Cu") (net ${names.indexOf(s.net)+1}))`).join('\n')}
 )`;
}
const dividerUid=i=>'e81380af-03f2-45bc-ac05-'+String(i).padStart(12,'0');
const rcUid=i=>'ef47103d-3765-462d-8ad4-'+String(i).padStart(12,'0');
const designUid=d=>d.project==='desk-rc-filter'?rcUid:dividerUid;
function symbol(p,embedded){
 const name=symType(p), cap=p.kind==='capacitor';
 const pin=(n,x,a)=>`(pin passive line (at ${x} 0 ${a}) (length ${cap?4.445:2.54})
 (name "~" (effects (font (size 1.27 1.27))))
 (number "${n}" (effects (font (size 1.27 1.27)))))`;
 return `(symbol "${embedded?'StudioSchematic:':''}${name}" (pin_numbers hide) (pin_names (offset 0) hide)
 (exclude_from_sim no) (in_bom ${p.buy?'yes':'no'}) (on_board yes)
 (property "Reference" "${p.buy?(cap?'C':'R'):'TP'}" (at 0 4.445 0) (effects (font (size 1.27 1.27))))
 (property "Value" "${name}" (at 0 2.54 0) (effects (font (size 1.27 1.27))))
 (property "Footprint" "Studio:${footType(p)}" (at 0 0 0) (effects (font (size 1.27 1.27)) hide))
 (symbol "${name}_0_1" ${cap?'(polyline (pts (xy -0.635 1.905) (xy -0.635 -1.905)) (stroke (width 0.254) (type default)) (fill (type none))) (polyline (pts (xy 0.635 1.905) (xy 0.635 -1.905)) (stroke (width 0.254) (type default)) (fill (type none)))':p.buy?'(rectangle (start -2.54 1.27) (end 2.54 -1.27) (stroke (width 0.254) (type default)) (fill (type none)))':'(circle (center 0 0) (radius 1.27) (stroke (width 0.254) (type default)) (fill (type background)))'})
 (symbol "${name}_1_1" ${p.buy?pin(1,-5.08,0)+pin(2,5.08,180):pin(1,2.54,180)})
 )`;
}
function kicadSchematic(d,nets){
 const uid=designUid(d), project=d.project||'desk-divider';
 const parts=d.parts.map((p,i)=>({...p,i,xx:num(45.72+22.86*i)}));
 const y=63.5;
 const spot=(ref,pin)=>{
  const p=parts.find(p=>p.ref===ref);return num(p.xx+(p.buy?(pin===1?-5.08:5.08):2.54));
 };
 const property=(k,v,x,y,h=false)=>`(property "${k}" ${q(v)} (at ${x} ${y} 0) (effects (font (size 1.27 1.27)) ${h?'hide':''}))`;
 const instance=p=>`(symbol (lib_id "StudioSchematic:${symType(p)}") (at ${p.xx} ${y} 0)
 (unit 1) (exclude_from_sim no) (in_bom ${p.buy?'yes':'no'}) (on_board yes) (dnp no)
 (uuid "${uid(p.i+1)}")
 ${property('Reference',p.ref,p.xx,y-5.08)} ${property('Value',p.value,p.xx,y-2.54)}
 ${property('Footprint','Studio:'+footType(p),p.xx,y,true)}
 ${p.pads.map(a=>`(pin "${a.no}" (uuid "${uid(100+p.i*3+a.no)}"))`).join(' ')}
 (instances (project "${project}" (path "/${uid(0)}" (reference "${p.ref}") (unit 1))))
 )`;
 // Explicit same-name labels at the end of each wire define local nets on this sheet.
 // Wire pads point right; resistor pins point out left/right from the body.
 let k=500;
 const nodes=Object.entries(nets).flatMap(([net,pins])=>pins.map(({ref,pin})=>{
  const x=spot(ref,pin), end=num(x+(parts.find(p=>p.ref===ref).buy&&pin===1?-2.54:2.54)), stop=num(y+5.08);
  const wire=(x1,y1,x2,y2)=>`(wire (pts (xy ${x1} ${y1}) (xy ${x2} ${y2})) (stroke (width 0) (type default)) (uuid "${uid(k++)}"))`;
  return wire(x,y,end,y)+wire(end,y,end,stop)+`(label "${net}" (at ${end} ${stop} 270)
  (effects (font (size 1.27 1.27)) (justify right bottom)) (uuid "${uid(k++)}"))`;
 })).join('\n');
 return `(kicad_sch (version 20231120) (generator eeschema) (uuid "${uid(0)}") (paper "A4")
 (title_block (title ${q(d.title||"Passive voltage divider · DESK-DIVIDER-01")}))
 (lib_symbols ${uniqueParts(d.parts,symType).map(p=>symbol(p,true)).join(' ')})
 ${nodes}
 ${parts.map(instance).join('\n')}
 (sheet_instances (path "/" (page "1")))
 )`;
}
const uniqueParts=(parts,key)=>Array.from(new Map(parts.map(p=>[key(p),p])).values());
// Shared native renderer for the Studio's controlled two-component reference
// topologies only. Both reference designs go through the same connectivity checks.
export function passiveKiCadBundle(d){
 const project=d.project||'desk-divider';
 if(!['desk-divider','desk-rc-filter'].includes(project))throw Error('Unsupported Studio passive project.');
 const nets=network(d),segs=routing(d,nets);
 const files=[
  [project+'.kicad_pro','{}\n'],[project+'.kicad_pcb',board(d,segs)],[project+'.kicad_sch',kicadSchematic(d,nets)],
  ['studio.kicad_sym',`(kicad_symbol_lib (version 20231120) (generator kicad_symbol_editor) ${uniqueParts(d.parts,symType).map(p=>symbol(p,false)).join(' ')})`],
  ['sym-lib-table','(sym_lib_table (version 7) (lib (name "StudioSchematic")(type "KiCad")(uri "${KIPRJMOD}/studio.kicad_sym")(options "")(descr "Example schematic symbols")))'],
  ['fp-lib-table','(fp_lib_table (version 7) (lib (name "Studio")(type "KiCad")(uri "${KIPRJMOD}/Studio.pretty")(options "")(descr "Embedded example footprints")))'],
  ...uniqueParts(d.parts,footType).map(p=>['Studio.pretty/'+footType(p)+'.kicad_mod',footprint(p,false)])
 ];
 return {nets,segs,files};
}
function schematic(d,nets){
 // Human-readable view uses the same component and net IDs as the routed board.
 const ys=116, xs=Object.fromEntries(d.parts.map((p,i)=>[p.ref,80+i*130]));
 const lines=names.map(n=>`<line x1="${xs[nets[n][0].ref]+(nets[n][0].ref.startsWith('R')?40:0)}" x2="${xs[nets[n].at(-1).ref]-(nets[n].at(-1).ref.startsWith('R')?40:0)}" y1="${ys}" y2="${ys}"/>`).join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 188" role="img">
 <title>Passive voltage divider schematic</title><rect width="680" height="188" fill="#fff"/>
 <text x="24" y="34" fill="#15263d" font-family="sans-serif" font-size="20">DESK-DIVIDER-01 · Electrical schematic</text>
 <g stroke="#174366" fill="none" stroke-width="2.5">${lines}${d.parts.filter(p=>p.buy).map(p=>coil(xs[p.ref],ys)).join('')}</g>
 <g fill="#15263d" text-anchor="middle" font-family="sans-serif" font-size="15">${d.parts.map(p=>`<text x="${xs[p.ref]}" y="91">${p.ref} · ${p.value}</text>${p.buy?'':`<circle cx="${xs[p.ref]}" cy="${ys}" r="4"/>`}`).join('')}</g>
 <text x="24" y="158" fill="#42576a" font-family="sans-serif" font-size="14">0–5 V DC only · VOUT requires a high-impedance measurement input.</text></svg>`;
}
function blockDiagram(d,analysis){
 const captions=[format(analysis.input.inputV)+' V DC input','R1 '+d.parts[1].value+' / R2 '+d.parts[3].value,
  format(analysis.nominal.outV)+' V nominal'];
 const elements=d.blocks.map((block,i)=>{
  const x=12+i*238;
  return `<g id="${block.id}"><rect x="${x}" y="34" width="208" height="70" rx="8"/><text x="${x+104}" y="63">${block.label}</text><text x="${x+104}" y="83">${captions[i]}</text></g>`;
 });
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 708 138" role="img"><title>Voltage divider functional diagram</title><rect width="708" height="138" fill="#fff"/>
 <style>g rect {fill:#e6eff7;stroke:#174366;stroke-width:2}g text{fill:#15263d;text-anchor:middle;font:15px sans-serif}</style>
 <g stroke="#174366" fill="none" stroke-width="2"><path d="M220 69h25m-8-5 8 5-8 5m221-5h25m-8-5 8 5-8 5"/></g>${elements.join('')}
 <text x="12" y="125" fill="#42576a" font-family="sans-serif" font-size="13">Signal: VIN → VOUT · Common return: GND · ${analysis.input.loadOhm===null?'Unloaded model':'External load '+qtyR(analysis.input.loadOhm)}</text></svg>`;
}
function assemblyView(d,segs){
 const x=v=>60+v-d.pcb.left, y=v=>19+v-d.pcb.top;
 const parts=d.parts.map(p=>p.buy?`<g><rect x="${x(p.x)-.7}" y="${y(p.y)-.65}" width="1.4" height="1.3" rx=".12" fill="#333b47"/>
 <path d="M${x(p.x)-.95} ${y(p.y)-.6}v1.2m1.9 -1.2v1.2" stroke="#dce4e8" stroke-width="0.6"/>
 <text x="${x(p.x)}" y="${y(p.y)-2.4}">${p.ref}</text>
 <text x="${x(p.x)}" y="${y(p.y)+3.0}" opacity="0.85">${p.value}</text></g>`:
 `<g><circle cx="${x(p.x)}" cy="${y(p.y)}" r="1" fill="#d1a85c"/><circle cx="${x(p.x)}" cy="${y(p.y)}" r=".5" fill="#26303b"/>
 <text x="${x(p.x)}" y="${y(p.y)-2.4}">${p.ref}</text><text x="${x(p.x)}" y="${y(p.y)+3.2}">${p.value}</text></g>`);
 const lines=segs.map(({a,b})=>`<line x1="${x(a.x)}" y1="${y(a.y)}" x2="${x(b.x)}" y2="${y(b.y)}"/>`);
 const partRows=d.parts.map((p,i)=>`<text x="110" y="${18+i*4.2}">${p.ref} · ${p.buy?p.value:'wire: '+p.value}</text>`).join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" width="160mm" height="52mm" viewBox="0 0 160 52" role="img"><title>Desk divider PCB assembly and external interfaces</title>
 <rect width="160" height="52" fill="#fff"/><g fill="#182637" font-family="sans-serif"><text x="8" y="7" font-size="4">DESK-DIVIDER-01 · Draft PCB assembly</text>
 <text x="8" y="16" font-size="3">Board outline: ${d.pcb.width} × ${d.pcb.height} mm</text><text x="8" y="21" font-size="3">Nominal board thickness: 1.6 mm</text>
 <text x="8" y="29" font-size="3">All parts and tracks on front side</text><text x="8" y="34" font-size="3">Pads: Ø1 mm plated drill</text>
 <text x="8" y="46" font-size="3">Teaching use · verify footprints, assembly and board-house rules before release.</text><g font-size="3">${partRows}</g></g>
 <g transform="translate(0,0)"><rect x="60" y="19" width="${d.pcb.width}" height="${d.pcb.height}" fill="#1e604e" stroke="#0a3629" stroke-width=".2"/>
 <g stroke="#e3b877" stroke-width="${d.pcb.traceMm}">${lines.join('')}</g>
 <g fill="#fff" text-anchor="middle" font-family="sans-serif" font-size="1.55">${parts.join('')}</g></g></svg>`;
}
function spice(d,a){
 const nets=network(d);
 const at=(ref,pin)=>names.find(n=>nets[n].some(p=>p.ref===ref&&p.pin===pin)).replace(/^GND$/,'0');
 const lines=d.parts.filter(p=>p.buy).map(p=>`${p.ref} ${at(p.ref,1)} ${at(p.ref,2)} ${p.nominalOhm}`);
 return ['* DESK-DIVIDER-01 nominal DC operating point (analytical model deck; not simulated here)',
  'VIN_DC VIN 0 '+a.input.inputV,...lines,...(a.input.loadOhm===null?[]:['RLOAD VOUT 0 '+a.input.loadOhm]),'.op','.end',''].join('\n');
}
function commissioning(a){
 const {input,nominal,tolerance}=a;
 const mode=input.loadOhm===null?'a high-impedance meter (enter its finite input resistance as a load to predict that setup)':'the declared resistive load of '+qtyR(input.loadOhm)+'; include the meter in the effective parallel load if relevant';
 return ['DESK-DIVIDER-01 · Proposed low-voltage bench commissioning checks · NOT RUN',
  'Use only an isolated, current-limited 0–5 V DC bench source. This is a resistor-divider reference, not a load supply. Disconnect power before wiring or changing resistance.',
  '1. With the board unpowered, inspect resistor values and pads. Using the assembly and net diagrams, check VIN/VOUT/GND identification and look for shorts or lifted pads.',
  '2. Verify the resistor-only network with power and external load disconnected. Measure between VIN and GND; compare to the expected series sum '+qtyR(input.r1Ohm+input.r2Ohm)+' and instrument accuracy.',
  '3. Connect '+mode+'. With the bench powered off, connect the ground return to TP3 and supply to TP1. Set a low current limit suitable for the calculated source draw and instruments, and never exceed 5 V.',
  '4. Set VIN at the board to '+format(input.inputV)+' V, then record voltage at TP2 relative to TP3 and source current. Expected ideal nominal VOUT '+format(nominal.outV,6)+' V; independent resistor tolerance interval '+format(tolerance.minOutV,6)+'–'+format(tolerance.maxOutV,6)+' V. The test owner must account for source and meter uncertainty when choosing a pass/fail window.',
  '5. If a discrepancy exceeds the chosen allowance or the source enters current limit, power off, record the observed value and instrument settings, inspect wiring and fitted values, and reassess model assumptions before retesting.',
  'Record as-designed values, installed part numbers, instruments, measured VIN / VOUT / input current, load and verification result. No measurement or approval is supplied by this file.'].join('\n');
}
const FAB_GUIDE=[
 'DESK-DIVIDER-01 · Optional plot instructions · Draft only',
 'Unzip the entire folder. Open desk-divider.kicad_pro in KiCad 10, then open the schematic and board from that project.',
 'Re-run schematic ERC and PCB DRC with schematic parity enabled. Apply your board house’s actual minimum width, spacing, copper-to-edge, annular ring, drill and stackup rules before generating manufacturing files.',
 'Inspect symbol/footprint parity, footprint land pattern for the exact resistor series, courtyard, plated hole drill and radial wire fit, solder mask, board edge, and back-layer exports against the shop’s supplied rules.',
 'From PCB Editor use Fabrication Outputs → Gerbers and Drill Files. Typical submission includes copper layers, masks, silkscreen layers with content and Edge.Cuts, plus plated drill data; select only the layers, aperture and drill conventions specified by the selected shop. Include paste only if a stencil is requested.',
 'Use KiCad Gerber Viewer or the shop’s preview to verify polarity, scales, alignment, copper clearance, outline and drill placement. Check the first article before releasing a batch. No plots, shop approval, material claim, loaded-circuit test, or fabrication authorization is included.'
].join('\n');
export function electricalDemo(input={}){
 const analysis=evaluateDivider(input), a=analysis.input;
 const d={...DESIGN,format:'PassiveDividerDesign/1',blocks:structuredClone(blockDefs),
  interfaces:[{net:'VIN',source:'source.supply',destinations:['divider.supply']},{net:'VOUT',source:'divider.output',destinations:['measurement.signal']},{net:'GND',purpose:'Common reference',endpoints:['source.return','divider.return','measurement.return']}],
  input:a,parts:DESIGN.parts.map(p=>p.buy?{...p,value:qtyR(p.ref==='R1'?a.r1Ohm:a.r2Ohm),nominalOhm:p.ref==='R1'?a.r1Ohm:a.r2Ohm,tolerancePct:a.resistorTolerancePct,minRatedW:0.1}:p)};
 const {nets,segs,files:native}=passiveKiCadBundle(d);
 const csv='Reference,Quantity,Description,Value,Footprint,Sourcing status\n'+d.parts.map(p=>[p.ref,1,p.buy?'Resistor ±'+format(p.tolerancePct,8)+'%, 0.1 W or higher':'Plated wire connection (fabricated on board)',p.value,p.footprint,p.buy?'Generic specification; no supplier selected':'Board feature; not purchased separately'].map(q).join(',')).join('\n')+'\n';
 const checks=['5 unique reference designators, 7 assigned pins, 3 connected nets.',
 'All schematic/netlist references map to one matching BOM row and a placed PCB footprint.',
 'Four routed connections screened against the template pad positions, net topology and board edge keep-out.',
 'Nominal '+format(analysis.nominal.outV,6)+' V output at '+format(a.inputV,6)+' V '+(a.loadOhm===null?'unloaded':'with '+qtyR(a.loadOhm)+' load')+' (ideal DC). Resistor tolerance interval: '+format(analysis.tolerance.minOutV,6)+'–'+format(analysis.tolerance.maxOutV,6)+' V.',
 'Maximum input current at modeled VIN and load: '+format(analysis.tolerance.maxSourceA*1000,3)+' mA assuming ±'+format(a.resistorTolerancePct,8)+'% parts.'];
 return {summary:'Configurable passive divider: editable KiCad PCB, schematic, netlist, parts list and DC assumptions. Digital bench draft, not a fabrication release.',
 analysis, checks,files:[['block-diagram.svg',blockDiagram(d,analysis)],['schematic.svg',schematic(d,nets)],['board-assembly.svg',assemblyView(d,segs)],
 ['design-source.json',JSON.stringify(d,null,2)],['netlist.json',JSON.stringify(nets,null,2)],['dc-analysis.json',JSON.stringify(analysis,null,2)],
 ['nominal-op.cir',spice(d,analysis)],['commissioning-checklist.txt',commissioning(analysis)],['fabrication-export-guide.txt',FAB_GUIDE],
 ...native,['parts.csv',csv],
 ['README.txt',['DESK-DIVIDER-01 · Draft not released',...checks,
 'PCB outline: 38 × 12 mm. KiCad PCB has embedded generic footprints and 0.4 mm copper tracks on F.Cu. Open the KiCad project from the extracted ZIP folder to preserve local libraries and cross-references.',
 'Before fabrication: independently verify electrical requirements, confirm actual 0805 land pattern and tolerances, run KiCad DRC and apply the selected board house rules. No Gerbers, fab approval, sourcing check, physical test or live ERC run is implied.',
 'Only for a current-limited 0–5 V DC teaching setup, not mains, batteries directly, or a load-driving output.'].join('\n')]]};
}
