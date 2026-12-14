// A bounded, deterministic desktop teaching sample. Not an arbitrary PCB router.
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
const coil=(x,y)=>`<path d="M${x-40} ${y}h10l5 -10 10 20 10 -20 10 20 10 -20 10 20 5 -10h10"/>`;
const num=x=>Number(x.toFixed(4));
const q=x=>JSON.stringify(x);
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
function footprint(p,placed,i){
 const ni=x=>names.indexOf(x)+1;
 const type=p.buy?'Resistor0805':'PlatedWirePad';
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
 const fps=d.parts.map((p,i)=>footprint(p,true,i)).join('\n');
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
  ${segs.map(s=>`(segment (start ${s.a.x} ${s.a.y}) (end ${s.b.x} ${s.b.y}) (width ${traceMm}) (layer "F.Cu") (net ${names.indexOf(s.net)+1}))`).join('\n')}
 )`;
}
const uid=i=>'e81380af-03f2-45bc-ac05-'+String(i).padStart(12,'0');
function symbol(p,embedded){
 const name=p.buy?'DividerResistor':'WirePad';
 const pin=(n,x,a)=>`(pin passive line (at ${x} 0 ${a}) (length 2.54)
 (name "~" (effects (font (size 1.27 1.27))))
 (number "${n}" (effects (font (size 1.27 1.27)))))`;
 return `(symbol "${embedded?'StudioSchematic:':''}${name}" (pin_numbers hide) (pin_names (offset 0) hide)
 (exclude_from_sim no) (in_bom ${p.buy?'yes':'no'}) (on_board yes)
 (property "Reference" "${p.buy?'R':'TP'}" (at 0 4.445 0) (effects (font (size 1.27 1.27))))
 (property "Value" "${name}" (at 0 2.54 0) (effects (font (size 1.27 1.27))))
 (property "Footprint" "Studio:${p.buy?'Resistor0805':'PlatedWirePad'}" (at 0 0 0) (effects (font (size 1.27 1.27)) hide))
 (symbol "${name}_0_1" ${p.buy?'(rectangle (start -2.54 1.27) (end 2.54 -1.27) (stroke (width 0.254) (type default)) (fill (type none)))':'(circle (center 0 0) (radius 1.27) (stroke (width 0.254) (type default)) (fill (type background)))'})
 (symbol "${name}_1_1" ${p.buy?pin(1,-5.08,0)+pin(2,5.08,180):pin(1,2.54,180)})
 )`;
}
function kicadSchematic(d,nets){
 const parts=d.parts.map((p,i)=>({...p,i,xx:num(45.72+22.86*i)}));
 const y=63.5;
 const spot=(ref,pin)=>{
  const p=parts.find(p=>p.ref===ref);return num(p.xx+(p.buy?(pin===1?-5.08:5.08):2.54));
 };
 const property=(k,v,x,y,h=false)=>`(property "${k}" ${q(v)} (at ${x} ${y} 0) (effects (font (size 1.27 1.27)) ${h?'hide':''}))`;
 const instance=p=>`(symbol (lib_id "StudioSchematic:${p.buy?'DividerResistor':'WirePad'}") (at ${p.xx} ${y} 0)
 (unit 1) (exclude_from_sim no) (in_bom ${p.buy?'yes':'no'}) (on_board yes) (dnp no)
 (uuid "${uid(p.i+1)}")
 ${property('Reference',p.ref,p.xx,y-5.08)} ${property('Value',p.value,p.xx,y-2.54)}
 ${property('Footprint','Studio:'+(p.buy?'Resistor0805':'PlatedWirePad'),p.xx,y,true)}
 ${p.pads.map(a=>`(pin "${a.no}" (uuid "${uid(100+p.i*3+a.no)}"))`).join(' ')}
 (instances (project "desk-divider" (path "/${uid(0)}" (reference "${p.ref}") (unit 1))))
 )`;
 // Explicit same-name labels at the end of each wire define local nets on this sheet.
 // Wire pads point right; resistor pins point out left/right from the body.
 let k=500;
 const nodes=Object.entries(nets).flatMap(([net,pins])=>pins.map(({ref,pin})=>{
  const x=spot(ref,pin), end=num(x+(ref.startsWith('R')&&pin===1?-2.54:2.54)), stop=num(y+5.08);
  const wire=(x1,y1,x2,y2)=>`(wire (pts (xy ${x1} ${y1}) (xy ${x2} ${y2})) (stroke (width 0) (type default)) (uuid "${uid(k++)}"))`;
  return wire(x,y,end,y)+wire(end,y,end,stop)+`(label "${net}" (at ${end} ${stop} 270)
  (effects (font (size 1.27 1.27)) (justify right bottom)) (uuid "${uid(k++)}"))`;
 })).join('\n');
 return `(kicad_sch (version 20231120) (generator eeschema) (uuid "${uid(0)}") (paper "A4")
 (title_block (title "Passive voltage divider · DESK-DIVIDER-01"))
 (lib_symbols ${symbol(d.parts[0],true)} ${symbol(d.parts[1],true)})
 ${nodes}
 ${parts.map(instance).join('\n')}
 (sheet_instances (path "/" (page "1")))
 )`;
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
function blockDiagram(){
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 142" role="img"><title>Voltage divider functional diagram</title><rect width="680" height="142" fill="#fff"/><g fill="#e6eff7" stroke="#174366" stroke-width="2"><rect x="28" y="40" width="166" height="62" rx="8"/><rect x="257" y="40" width="166" height="62" rx="8"/><rect x="486" y="40" width="166" height="62" rx="8"/><path d="M194 71h58m-9-6 9 6-9 6m180-6h58m-9-6 9 6-9 6" fill="none"/></g><g fill="#15263d" text-anchor="middle" font-family="sans-serif" font-size="15"><text x="111" y="76">VIN · 0–5 V DC</text><text x="340" y="76">Passive divider · R1/R2</text><text x="569" y="76">VOUT · high impedance</text></g></svg>`;
}
export function electricalDemo(){
 const d=DESIGN,nets=network(d),segs=routing(d,nets);
 const csv='Reference,Quantity,Description,Value,Footprint,Sourcing status\n'+d.parts.map(p=>[p.ref,1,p.buy?'Resistor ±1%, 0.1 W or higher':'Plated wire connection (fabricated on board)',p.value,p.footprint,p.buy?'Generic specification; no supplier selected':'Board feature; not purchased separately'].map(q).join(',')).join('\n')+'\n';
 const checks=['5 unique reference designators, 7 assigned pins, 3 connected nets.',
 'All schematic/netlist references map to one matching BOM row and a placed PCB footprint.',
 'Four routed connections screened against the example pad positions, net topology and board edge keep-out.',
 'Nominal 2.5 V output at 5 V unloaded (ideal analysis). Maximum input current 0.253 mA assuming ±1% parts.'];
 return {summary:'Reference example: editable KiCad PCB, schematic, netlist and parts list for a passive 0–5 V desktop teaching circuit. Not a fabrication release.',
 checks,files:[['block-diagram.svg',blockDiagram()],['schematic.svg',schematic(d,nets)],
 ['design-source.json',JSON.stringify(d,null,2)],['netlist.json',JSON.stringify(nets,null,2)],
 ['desk-divider.kicad_pro','{}\n'],['desk-divider.kicad_pcb',board(d,segs)],['desk-divider.kicad_sch',kicadSchematic(d,nets)],['parts.csv',csv],
 ['studio.kicad_sym',`(kicad_symbol_lib (version 20231120) (generator kicad_symbol_editor) ${symbol(d.parts[0],false)} ${symbol(d.parts[1],false)})`],
 ['sym-lib-table','(sym_lib_table (version 7) (lib (name "StudioSchematic")(type "KiCad")(uri "${KIPRJMOD}/studio.kicad_sym")(options "")(descr "Example schematic symbols")))'],
 ['fp-lib-table','(fp_lib_table (version 7) (lib (name "Studio")(type "KiCad")(uri "${KIPRJMOD}/Studio.pretty")(options "")(descr "Embedded example footprints")))'],
 ['Studio.pretty/Resistor0805.kicad_mod',footprint(d.parts[1],false)],
 ['Studio.pretty/PlatedWirePad.kicad_mod',footprint(d.parts[0],false)],
 ['README.txt',['DESK-DIVIDER-01 · Draft not released',...checks,
 'PCB outline: 38 × 12 mm. KiCad PCB has embedded generic footprints and 0.4 mm copper tracks on F.Cu. Open the KiCad board and schematic from the extracted ZIP folder to preserve their local libraries and cross-references.',
 'Before fabrication: independently verify electrical requirements, confirm actual 0805 land pattern and tolerances, run KiCad DRC and apply the selected board house rules. No Gerbers, fab approval, sourcing check, physical test or live ERC run is implied.',
 'Only for a current-limited 0–5 V DC teaching setup, not mains, batteries directly, or a load-driving output.'].join('\n')]]};
}
