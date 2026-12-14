// Controlled rectilinear geometry for a low-consequence, two-piece desktop case.
import {planarSolidArtifacts} from './discipline-bracket.mjs';
import {inspectBinaryStl} from './cad-packet.mjs';
export const ENCLOSURE_FIELDS=[
 ['widthMm','Outside width X (mm)',72],
 ['depthMm','Outside depth Y (mm)',52],
 ['bodyHeightMm','Open tray height Z (mm)',26],
 ['wallMm','Tray walls and floor (mm)',3],
 ['lidMm','Lid top thickness (mm)',3],
 ['pilotMm','Locating lip insertion (mm)',2],
 ['clearanceMm','Nominal slip clearance per side (mm)',0.5],
 ['toleranceMm','Linear/profile allowance for fit (mm)',0.15]
];
const bounds=[[32,180],[25,160],[15,100],[2,5],[2,6],[1,5],[.2,1.5],[.05,.5]];
const round=n=>Number(n.toFixed(7));
const shapeFace=(rings,normal)=>({rings:[rings],normal});
function surface(xs,ys,zs,has){
 const faces=[],occupied=(i,j,k)=>i>=0&&j>=0&&k>=0&&i+1<xs.length&&j+1<ys.length&&k+1<zs.length&&has(i,j,k);
 for(let i=0;i<xs.length-1;i++)for(let j=0;j<ys.length-1;j++)for(let k=0;k<zs.length-1;k++){
  if(!occupied(i,j,k))continue;
  const [x,X]=xs.slice(i,i+2),[y,Y]=ys.slice(j,j+2),[z,Z]=zs.slice(k,k+2);
  const a=[x,y,z],b=[X,y,z],c=[X,Y,z],d=[x,Y,z],e=[x,y,Z],f=[X,y,Z],g=[X,Y,Z],h=[x,Y,Z];
  if(!occupied(i-1,j,k))faces.push(shapeFace([a,e,h,d],[-1,0,0]));
  if(!occupied(i+1,j,k))faces.push(shapeFace([b,c,g,f],[1,0,0]));
  if(!occupied(i,j-1,k))faces.push(shapeFace([a,b,f,e],[0,-1,0]));
  if(!occupied(i,j+1,k))faces.push(shapeFace([d,h,g,c],[0,1,0]));
  if(!occupied(i,j,k-1))faces.push(shapeFace([a,d,c,b],[0,0,-1]));
  if(!occupied(i,j,k+1))faces.push(shapeFace([e,f,g,h],[0,0,1]));
 }
 return faces;
}
export function enclosureModel(options={}){
 if(!options||typeof options!=='object'||Array.isArray(options))throw Error('Provide enclosure parameter fields.');
 const p=Object.fromEntries(ENCLOSURE_FIELDS.map(([key,label,dflt],i)=>{
  const raw=options[key]??dflt;
  if(!['number','string'].includes(typeof raw)||!String(raw).trim())throw Error(label+' needs a number.');
  const value=Number(raw),[lo,hi]=bounds[i];
  if(!Number.isFinite(value)||value<lo||value>hi)throw Error(label+' must be between '+lo+' and '+hi+'.');
  return [key,round(value)];
 }));
 const {widthMm:W,depthMm:D,bodyHeightMm:H,wallMm:T,lidMm:C,pilotMm:P,clearanceMm:G,toleranceMm:tol}=p;
 const cavity=[round(W-2*T),round(D-2*T),round(H-T)],margin=round(G-2*tol);
 if(margin<.10)throw Error('Slip clearance needs at least 0.10 mm per side after both mating sets of surfaces use their entered tolerance allowance.');
 if(cavity[2]-P<8)throw Error('Reduce base wall/lip or increase tray height to leave at least 8 mm usable internal height.');
 const seat=round(T+G),pilot=[round(W-2*seat),round(D-2*seat),P],height=round(H+C);
 const baseFaces=surface([0,T,round(W-T),W],[0,T,round(D-T),D],[0,T,H],(i,j,k)=>k===0||i!==1||j!==1);
 const lidFaces=surface([0,seat,round(W-seat),W],[0,seat,round(D-seat),D],[0,P,round(P+C)],(i,j,k)=>k===1||(i===1&&j===1));
 const volumes=[round(W*D*H-cavity[0]*cavity[1]*cavity[2]),round(W*D*C+pilot[0]*pilot[1]*P)];
 return {format:'StudioDesktopEnclosure/1',parameters:p,cavity,pilot,seat,volumes,assembled:[W,D,height],
  usableEnvelope:[cavity[0],cavity[1],round(cavity[2]-P)],lidOffsetZ:round(H-P),
  nominalClearancePerSideMm:G,worstCaseClearancePerSideMm:margin,nominalInterferenceVolumeMm3:0,
  baseFaces,lidFaces};
}
function scad(m,part){
 const {widthMm:W,depthMm:D,bodyHeightMm:H,wallMm:T,lidMm:C,pilotMm:P,clearanceMm:G,toleranceMm:tol}=m.parameters;
 const header=['// Studio desktop enclosure. Draft bench-fit geometry; all coordinates in mm.',`W=${W}; D=${D}; H=${H}; T=${T}; C=${C}; P=${P}; G=${G}; tol=${tol};`,'assert(G-2*tol>=0.099999, "Allow worst-case mating clearance");','assert(H-T-P>=8, "Preserve usable internal height");'];
 const body=part==='base'?['difference() {','  cube([W,D,H]);','  translate([T,T,T]) cube([W-2*T,D-2*T,H+1]);','}']:['union() {','  translate([0,0,P]) cube([W,D,C]);','  translate([T+G,T+G,0]) cube([W-2*(T+G),D-2*(T+G),P+C/2]);','}'];
 return [...header,...body,''].join('\n');
}
function renderSheet(rows,format,title){
 if(format==='svg'){
  const e=t=>String(t).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 842 595" width="842" height="595" role="img"><title>'+e(title)+'</title><rect width="842" height="595" fill="white"/>'+rows.map(([k,x,y,u,v,opts])=>k==='T'
   ?'<text x="'+x+'" y="'+round(595-y)+'" fill="#22353a" font-family="sans-serif" font-size="'+v+'">'+e(u)+'</text>'
   :'<line x1="'+x+'" y1="'+round(595-y)+'" x2="'+u+'" y2="'+round(595-v)+'" stroke="#22353a" stroke-width="'+(opts?.dim?.4:1)+'"'+(opts?.hidden?' stroke-dasharray="3 3"':'')+'/>').join('')+'</svg>';
 }
 const esc=t=>String(t).replace(/[^\x20-\x7e]/g,'?').replace(/[\\()]/g,'\\$&');
 const stream=rows.map(([k,x,y,u,v,opts])=>k==='T'
  ?'BT /F1 '+v+' Tf 1 0 0 1 '+x+' '+y+' Tm ('+esc(u)+') Tj ET'
  :(opts?.hidden?'[3 3] 0 d': '[] 0 d')+(opts?.dim?' .4 w ':' 1 w ')+x+' '+y+' m '+u+' '+v+' l S').join('\n')+'\n';
 const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'];
 let pdf='%PDF-1.4\n';const xref=[];
 objs.forEach((o,i)=>{xref.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});
 return pdf+'xref\n0 6\n0000000000 65535 f \n'+xref.map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n';
}
function sheet(m,part,format){
 const {widthMm:W,depthMm:D,bodyHeightMm:H,wallMm:T,lidMm:C,pilotMm:P,clearanceMm:G,toleranceMm:tol}=m.parameters;
 const title=part==='base'?'DESKTOP CASE / OPEN TRAY':part==='lid'?'DESKTOP CASE / SLIP-FIT LID':'DESKTOP CASE / ASSEMBLY AND FIT';
 const local=(part==='base'?H:part==='lid'?P+C:H+C);
 const rows=[],sc=Math.min(381/(W+D),165/D,150/local),x=64,y=347,front=263-local*sc,right=x+W*sc+66;
 const lb=(a,b,t,size=10)=>rows.push(['T',round(a),round(b),t,size]);
 const ln=(a,b,c,d,opts)=>rows.push(['L',round(a),round(b),round(c),round(d),opts]);
 const poly=(ps,opt)=>ps.forEach((p,i)=>ln(...p,...ps[(i+1)%ps.length],opt));
 const box=(x,y,w,h,opt)=>poly([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],opt);
 const dim={dim:true},hidden={hidden:true,dim:true};
 const width=(a,b,c,d,caption)=>{ln(a,c,a,d-4,dim);ln(b,c,b,d-4,dim);ln(a,d,b,d,dim);ln(a-3,d-3,a+3,d+3,dim);ln(b-3,d-3,b+3,d+3,dim);lb(a,d-12,caption,9);};
 const vertical=(a,b,x,start,caption)=>{ln(start,a,x+4,a,dim);ln(start,b,x+4,b,dim);ln(x,a,x,b,dim);ln(x-3,a-3,x+3,a+3,dim);ln(x-3,b-3,x+3,b+3,dim);lb(x+7,(a+b)/2,caption,9);};
 box(26,26,790,544);lb(42,546,title,16);lb(42,527,'THIRD ANGLE | DIMENSIONS IN mm | DO NOT SCALE');lb(572,546,'DRAFT - NOT RELEASED',14);
 if(part==='assembly'){
  // Section cut through center of outer depth; represented seated, not exploded.
  const secX=78,secY=250,k=Math.min(400/D,223/(H+C));
  const form=(ps)=>ps.map(([a,b])=>[secX+a*k,secY+b*k]);
  poly(form([[0,0],[D,0],[D,H],[D-T,H],[D-T,T],[T,T],[T,H],[0,H]]));
  poly(form([[0,H],[m.seat,H],[m.seat,H-P],[D-m.seat,H-P],[D-m.seat,H],[D,H],[D,H+C],[0,H+C]]));
  lb(secX,secY+(H+C)*k+11,'ASSEMBLED SECTION THROUGH CENTER OF WIDTH');
  width(secX,secX+D*k,secY,secY-13,'OVERALL DEPTH '+D);
  lb(55,198,'Outer width '+W+' | overall height '+m.assembled[2]+' | cover seats at Z '+H+' mm.');
  lb(55,179,'Pilot inserts '+P+' into the cavity; nominal gap '+G+' per side. No interference assumed for undeformed parts.');
  lb(55,160,'Worst-case profile allowance gap: '+m.worstCaseClearancePerSideMm+' per side after two opposing surface errors.');
  lb(55,141,'Conservative usable rectangular envelope: '+m.usableEnvelope.join(' x ')+' mm.');
  lb(55,122,'Check slip fit and print orientation with a small trial; this is not a seal or a retaining fastener.');
 } else {
  box(x,y,W*sc,D*sc);lb(x,y+D*sc+9,'TOP');
  if(part==='base')box(x+T*sc,y+T*sc,m.cavity[0]*sc,m.cavity[1]*sc);
  else box(x+m.seat*sc,y+m.seat*sc,m.pilot[0]*sc,m.pilot[1]*sc,hidden);
  vertical(y,y+D*sc,x+W*sc+12,x+W*sc,'DEPTH '+D);
  const frontProfile=(a,span,isFront)=>{
   if(part==='base'){
    box(a,front,span*sc,H*sc);
    const i=a+T*sc,j=a+(span-T)*sc;
    ln(i,front+T*sc,j,front+T*sc,hidden);
    ln(i,front+T*sc,i,front+H*sc,hidden);ln(j,front+T*sc,j,front+H*sc,hidden);
   }else{
    const F=span*sc,S=m.seat*sc,P0=P*sc,C0=C*sc;
    poly([[a,front+P0],[a+S,front+P0],[a+S,front],[a+F-S,front],[a+F-S,front+P0],[a+F,front+P0],[a+F,front+P0+C0],[a,front+P0+C0]]);
   }
   lb(a,front+local*sc+9,isFront?'FRONT':'RIGHT');
  };
  frontProfile(x,W,true);frontProfile(right,D,false);
  width(x,x+W*sc,front,front-13,'WIDTH '+W);
  vertical(front,front+local*sc,right+D*sc+11,right+D*sc,'HEIGHT '+local);
  lb(560,482,'FEATURE DIMENSIONS',11);
  const details=part==='base'?[
   'Wall and floor: '+T+' mm nominal.',
   'Cavity: '+m.cavity.join(' x ')+' mm.',
   'Cavity centered in X and Y.',
   'Open top; cavity bottom begins at Z '+T+'.'
  ]:[
   'Upper plate thickness: '+C+' mm.',
   'Pilot: '+m.pilot.join(' x ')+' mm.',
   'Pilot centered in X and Y.',
   'Pilot inset nominal '+m.seat+' from all outer edges.',
   'Pilot lower face is local Z = 0.'
  ];
  details.forEach((d,i)=>lb(560,460-i*18,d));
  lb(560,354,'Profile allowance: +/- '+tol+' mm.');
  lb(560,336,'Print, measure and trial-fit before use.');
 }
 ln(42,93,800,93);
 lb(43,76,'No load, electrical, environmental, fire or sealing rating. For harmless desktop mockups only.');
 lb(43,56,'Verify drawing, print dimensions, slip fit and component clearance. Material is user-selected.');
 lb(613,47,part==='assembly'?'ENC-001-ASM / SHEET 1 OF 1':part==='base'?'ENC-001-B / SHEET 1 OF 1':'ENC-001-L / SHEET 1 OF 1');
 return renderSheet(rows,format,title);
}

export function enclosureIso(m){
 const width=830,height=325,view=[.65,-1,.632],project=([x,y,z])=>[x+.65*y,.28*x-.45*y-z];
 const panel=(explode,at)=>{
  const facesFor=(all,offset,part)=>all.map(({normal,rings})=>({normal,ring:rings[0].map(([x,y,z])=>[x,y,z+offset]),part}));
  const all=[...facesFor(m.baseFaces,0,'base'),...facesFor(m.lidFaces,m.lidOffsetZ+(explode?m.parameters.pilotMm+12:0),'lid')];
  const samples=all.flatMap(f=>f.ring.map(project)),cx=samples.map(p=>p[0]),cy=samples.map(p=>p[1]);
  const lx=Math.min(...cx),rx=Math.max(...cx),ly=Math.min(...cy),ry=Math.max(...cy),s=Math.min(348/(rx-lx),224/(ry-ly));
  const ox=at-(rx-lx)*s/2,oy=143-(ry-ly)*s/2;
  const xy=p=>{const [a,b]=project(p);return [round(ox+(a-lx)*s),round(oy+(b-ly)*s)].join(',');};
  const dot=(a,b)=>a.reduce((t,x,i)=>t+x*b[i],0);
  const d=f=>f.ring.reduce((t,p)=>t+dot(view,p),0)/f.ring.length;
  const fills={base:{'0,0,1':'#a0ced1','1,0,0':'#56858d','0,-1,0':'#79adb1'},lid:{'0,0,1':'#ffdec0','1,0,0':'#b57e58','0,-1,0':'#d6a57b'}};
  const visible=all.filter(f=>dot(view,f.normal)>0.001).sort((a,b)=>d(a)-d(b));
  const edgeSet=new Map(),paths=[];
  for(const f of all)f.ring.forEach((a,i)=>{
   const b=f.ring[(i+1)%f.ring.length],key=[a.join(','),b.join(',')].sort().join('|')+':'+f.part;
   const p=edgeSet.get(key)??[];p.push(f.normal.join(','));edgeSet.set(key,p);
  });
  for(const f of visible){
   const fill=fills[f.part][f.normal.join(',')],edge='#244b50';
   paths.push('<polygon points="'+f.ring.map(xy).join(' ')+'" fill="'+fill+'" stroke="'+fill+'" stroke-width=".35"/>');
   f.ring.forEach((a,i)=>{
    const b=f.ring[(i+1)%f.ring.length],key=[a.join(','),b.join(',')].sort().join('|')+':'+f.part;
    if(new Set(edgeSet.get(key)).size>1)paths.push('<path d="M'+xy(a)+' L'+xy(b)+'" fill="none" stroke="'+edge+'" stroke-width=".9"/>');
   });
  }
  return paths.join('')+'<text x="'+at+'" y="285" text-anchor="middle" fill="#dce9e8" font-family="sans-serif" font-size="15">'+(explode?'EXPLODED · TWO PARTS':'LID SEATED · ASSEMBLED')+'</text>';
 };
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+height+'" width="'+width+'" height="'+height+'" role="img"><title>CAD-derived enclosure exploded and assembled render</title><rect width="100%" height="100%" fill="#122528"/>'+panel(true,206)+panel(false,624)+'<text x="415" y="313" text-anchor="middle" fill="#dce9e8" font-family="sans-serif" font-size="11">MODEL-DERIVED VIEW · NOT A DRAWING OR PROOF OF FIT</text></svg>';
}
function overlapMm3(m){
 const {widthMm:W,depthMm:D,bodyHeightMm:H,wallMm:T,lidMm:C,pilotMm:P}=m.parameters;
 // Exact axis-aligned solids for independent interference check (unions do not overlap internally).
 const blocks=[
  [[0,0,0],[W,D,T]],[[0,0,T],[T,D,H]],[[W-T,0,T],[W,D,H]],
  [[T,0,T],[W-T,T,H]],[[T,D-T,T],[W-T,D,H]]
 ];
 const part=[[[0,0,H],[W,D,H+C]],[[m.seat,m.seat,H-P],[W-m.seat,D-m.seat,H]]];
 return blocks.reduce((sum,[a,b])=>sum+part.reduce((n,[c,d])=>n+a.reduce((area,x,k)=>area*Math.max(0,Math.min(b[k],d[k])-Math.max(x,c[k])),1),0),0);
}
export function enclosureDraft(options={}){
 const model=enclosureModel(options),{assembled,usableEnvelope,volumes}=model;
 const {widthMm:W,depthMm:D,bodyHeightMm:H,lidMm:C,pilotMm:P}=model.parameters;
 const names=['base','lid'], dims=[[W,D,H],[W,D,round(C+P)]];
 const artifacts=[model.baseFaces,model.lidFaces].map((faces,i)=>planarSolidArtifacts(faces,{id:'ENC-001-'+(i?'L':'B'),title:'Desktop case '+names[i],file:'desktop-case-'+names[i]+'.step'}));
 const meshes=artifacts.map((a,i)=>{
  const result=inspectBinaryStl(a.stl);
  if(!result.closedEdges||result.components!==1||result.dimensions.some((x,j)=>Math.abs(x-dims[i][j])>0.02)||Math.abs(volumes[i]-a.volume)>.002)
   throw Error('Per-part enclosure mesh failed orientation, volume or dimensional verification.');
  return {...result,signedVolumeMm3:round(a.volume)};
 });
 const interference=overlapMm3(model);
 if(interference!==0)throw Error('The seated CAD parts have positive overlap; no draft package generated.');
 const checks=[
  'Two separately exported parts: each is a single, closed and consistently oriented STL mesh.',
  'STL overall dimensions and signed net material volume agree with the feature arithmetic for both parts.',
  'The seated shell and lid intersect at no positive volume; their mating faces can touch.',
  'Worst-case geometric slip gap is '+model.worstCaseClearancePerSideMm+' mm per side after two profile allowances. This is not a measured printer fit.',
  'Conservative free envelope is '+usableEnvelope.join(' × ')+' mm. Ports, fasteners, supports, equipment and wiring are not modeled.'
 ];
 const bom='Item,Qty,Description,Nominal material,Hardware\nENC-001-B,1,Open tray,Candidate PLA or PETG print,none\nENC-001-L,1,Slip-fit lid,Candidate same polymer as tray,none\n';
 const files=[
  ['00-enclosure-assembled.svg',enclosureIso(model)],
  ['00-enclosure-assembled.scad','// Reference only; export the individual SCADs for separate parts.\nexplode = 0; // Set 1 to show the lid above the tray.\n'+
   'color("cadetblue") {\n'+scad(model,'base')+'}\n'+
   'color("burlywood") translate([0,0,'+model.lidOffsetZ+' + explode * '+(model.parameters.pilotMm+12)+']) {\n'+scad(model,'lid')+'}\n'],
  ['01-enclosure-features.json',JSON.stringify({...model,baseFaces:undefined,lidFaces:undefined,meshes,placement:{base:[0,0,0],lid:[0,0,model.lidOffsetZ]},nominalInterferenceVolumeMm3:interference,shellNotes:'No seals or retention hardware; nominal no-clamp fit.'},null,2)],
  ...names.flatMap((n,i)=>[
   ['02-desktop-case-'+n+'.scad',scad(model,n)],
   ['03-desktop-case-'+n+'.step',artifacts[i].step],
   ['03-desktop-case-'+n+'.stl',artifacts[i].stl],
   ['04-desktop-case-'+n+'.pdf',sheet(model,n,'pdf')],
   ['04-desktop-case-'+n+'.svg',sheet(model,n,'svg')],
   ['04-desktop-case-'+n+'.dxf',enclosureDxf(model,n)]
  ]),
  ['04-desktop-case-assembly.pdf',sheet(model,'assembly','pdf')],
  ['04-desktop-case-assembly.svg',sheet(model,'assembly','svg')],
  ['04-desktop-case-assembly.dxf',enclosureDxf(model,'assembly')],
  ['05-enclosure-bom.csv',bom],
  ['06-enclosure-inspection.md','# Desktop case · prototype inspection\n\n**Not a fabrication release.** No load, fire, environmental, ingress, sealing or regulatory rating. Intended only for bench-fit mockups using no energized hardware.\n\n## Digital evidence\n\n'+checks.map(x=>'- '+x).join('\n')+'\n\n## Before use\n\n1. Confirm selected material and printer dimensional capability; printed warpage and anisotropic fit are unknown. Use a small clearance coupon before committing to the full print.\n2. Import STL in millimetres. Print the tray open-side up; place the lid exterior (large flat plate face) on the bed so its pilot grows upward. Check slicer for supports, thermal distortion and clearance.\n3. Measure outside dimensions, wall/floor, cavity, pilot width/depth, insertion and free envelope. Deburr, then trial-fit gently; do not force or assume attachment.\n4. Check reach to connections and component, wiring and thermal clearances separately. No ports, seal, ventilation, deliberate retention or mounting points are included. Revise the design before requiring any of those features.\n']
 ];
 return {files,checks,summary:'Two-piece '+assembled.join(' × ')+' mm bench-fit enclosure; '+usableEnvelope.join(' × ')+' mm conservative internal envelope. Seated parts have zero nominal interference.'};
}

function enclosureDxf(m,part){
 const {widthMm:W,depthMm:D,bodyHeightMm:H,wallMm:T,lidMm:C,pilotMm:P,clearanceMm:G,toleranceMm:tol}=m.parameters;
 const f=[],emit=(...xs)=>f.push(...xs);
 const line=(kind,a,b,c,d)=>emit(0,'LINE',8,kind,10,a,20,b,30,0,11,c,21,d,31,0);
 const poly=(points,kind='OBJECT')=>points.forEach((p,i)=>line(kind,...p,...points[(i+1)%points.length]));
 const box=(x,y,w,h,kind)=>poly([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],kind);
 const text=(x,y,t)=>emit(0,'TEXT',8,'NOTES',10,x,20,y,30,0,40,2.7,1,t);
 emit(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'TABLES',
  0,'TABLE',2,'LTYPE',5,'50',100,'AcDbSymbolTable',70,2,
  0,'LTYPE',2,'CONTINUOUS',70,0,3,'Solid line',72,65,73,0,40,0,
  0,'LTYPE',2,'HIDDEN',70,0,3,'Hidden line',72,65,73,2,40,3,49,2,74,0,49,-1,74,0,0,'ENDTAB',
  0,'TABLE',2,'LAYER',5,'51',100,'AcDbSymbolTable',70,3);
 for(const [key,c,t] of [['OBJECT',7,'CONTINUOUS'],['HIDDEN',8,'HIDDEN'],['NOTES',7,'CONTINUOUS']])emit(0,'LAYER',2,key,70,0,62,c,6,t);
 emit(0,'ENDTAB',0,'ENDSEC',0,'SECTION',2,'ENTITIES');
 if(part==='assembly'){
  poly([[0,0],[D,0],[D,H],[D-T,H],[D-T,T],[T,T],[T,H],[0,H]]);
  poly([[0,H],[m.seat,H],[m.seat,H-P],[D-m.seat,H-P],[D-m.seat,H],[D,H],[D,H+C],[0,H+C]]);
  text(0,H+C+5,'SEATED SECTION THROUGH WIDTH CENTER');
  text(0,-6,'ENC-001-ASM | BENCH FIT ONLY | MM | DRAFT NOT RELEASED');
  text(0,-12,'WIDTH '+W+' / DEPTH '+D+' / ASSEMBLED HEIGHT '+m.assembled[2]);
  text(0,-18,'PILOT INSERTION '+P+' / GAP PER SIDE '+G+' / PROFILE ALLOWANCE +/- '+tol);
  text(0,-24,'CONSERVATIVE FREE ENVELOPE '+m.usableEnvelope.join(' X '));
 }else{
  box(0,0,W,D);text(0,D+5,'TOP');
  const body=part==='base',ht=body?H:C+P,y=-ht-17,a=W+20;
  if(body)box(T,T,m.cavity[0],m.cavity[1]);
  else box(m.seat,m.seat,m.pilot[0],m.pilot[1],'HIDDEN');
  for(const [x,n,t] of [[0,W,'FRONT'],[a,D,'RIGHT']]){
   text(x,y-5,t);
   if(body){
    box(x,y,n,H);
    line('HIDDEN',x+T,y+T,x+n-T,y+T);
    line('HIDDEN',x+T,y+T,x+T,y+H);
    line('HIDDEN',x+n-T,y+T,x+n-T,y+H);
   }else poly([[x,y+P],[x+m.seat,y+P],[x+m.seat,y],[x+n-m.seat,y],[x+n-m.seat,y+P],[x+n,y+P],[x+n,y+P+C],[x,y+P+C]]);
  }
  text(0,y-12,'ENC-001-'+(body?'B':'L')+' | MM | DRAFT NOT RELEASED');
  text(0,y-18,'WIDTH '+W+' / DEPTH '+D+' / HEIGHT '+ht+' / PROFILE ALLOWANCE +/- '+tol);
  text(0,y-24,body?'WALL AND FLOOR '+T+' / CAVITY '+m.cavity.join(' X '):'LID TOP '+C+' / PILOT '+m.pilot.join(' X ')+' / INSET '+m.seat);
 }
 emit(0,'ENDSEC',0,'EOF');return f.join('\n')+'\n';
}
