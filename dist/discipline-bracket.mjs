/* Rectilinear, non-load-critical desktop bracket. Exact planar STEP and
   triangulated STL share one oriented boundary model. Millimetres throughout. */
import earcut from './earcut.mjs';
import {inspectBinaryStl} from './cad-packet.mjs';

export const BRACKET_FIELDS=[
 ['widthMm','Width across mounting slots (mm)',36],
 ['depthMm','Base depth (mm)',50],
 ['heightMm','Overall height (mm)',32],
 ['thicknessMm','Base and upright thickness (mm)',4],
 ['slotLengthMm','Base slot length along depth (mm)',10],
 ['slotWidthMm','Base slot width across base (mm)',5],
 ['toleranceMm','General linear tolerance (mm)',0.2]
];
const units=(a,b)=>a.map((x,i)=>x-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const unit=a=>{const n=Math.hypot(...a);return a.map(x=>x/n);};
const bounds=[[18,180],[20,180],[14,140],[2,15],[3,40],[2,25],[0.05,1]];
const decimal=x=>Number(x.toFixed(7));
export function bracketModel(options={}){
 if(!options||typeof options!=='object'||Array.isArray(options))throw Error('Provide bracket parameter fields.');
 const v=Object.fromEntries(BRACKET_FIELDS.map(([k,label,fallback],i)=>{
  const raw=options[k]??fallback;
  if((typeof raw!=='number'&&typeof raw!=='string')||String(raw).trim()==='')throw Error(label+' must be a finite number.');
  const number=Number(raw),[min,max]=bounds[i];
  if(!Number.isFinite(number)||number<min||number>max)throw Error(label+' must be between '+min+' and '+max+'.');
  // Stable independently of locale and number representation, and sufficient for STL.
  return [k,decimal(number)];
 }));
 const {widthMm:W,depthMm:D,heightMm:H,thicknessMm:T,slotLengthMm:L,slotWidthMm:S,toleranceMm:tol}=v;
 if(H-T<8||D-T<12)throw Error('Keep at least 8 mm exposed upright and 12 mm clear base.');
 const edge=Math.min(W/4-S/2,(D-T-L)/2,W/2-S);
 if(Math.min(W/4-S/2,(D-T-L)/2)<Math.max(2,T/2)+2*tol||W/2-S<Math.max(2,T/2)+3*tol)throw Error('The slots leave insufficient edge web after the entered tolerance.');
 if(T<Math.max(2,4*tol))throw Error('Wall thickness is insufficient for the entered tolerance.');
 const section=[[0,0],[D,0],[D,H],[decimal(D-T),H],[decimal(D-T),T],[0,T]];
 const slots=[W/4,3*W/4].map((cx,i)=>({id:'S'+(i+1),cx:decimal(cx),cy:decimal((D-T)/2),x:decimal(cx-S/2),y:decimal((D-T-L)/2),w:S,h:L}));
 const rec=(rings)=>{
  const p=rings[0],start=p[0],n=[0,0,0];
  p.forEach((a,i)=>cross(units(a,start),units(p[(i+1)%p.length],start)).forEach((v,j)=>{n[j]+=v;}));
  return {rings,normal:unit(n)};};
 const near=section.map(([y,z])=>[0,y,z]), far=section.map(([y,z])=>[W,y,z]);
 const slotRing=(s,z)=>[[s.x,s.y,z],[decimal(s.x+s.w),s.y,z],[decimal(s.x+s.w),decimal(s.y+s.h),z],[s.x,decimal(s.y+s.h),z]];
 const faces=[rec([near.slice().reverse()]),rec([far])];
 for(let i=0;i<6;i++){
  const j=(i+1)%6,outer=[near[i],near[j],far[j],far[i]],holes=i===0?slots.map(s=>slotRing(s,0)):i===4?slots.map(s=>slotRing(s,T).reverse()):[];
  faces.push(rec([outer,...holes]));
 }
 for(const s of slots){
  const low=slotRing(s,0), high=slotRing(s,T);
  for(let i=0;i<4;i++){const j=(i+1)%4;faces.push(rec([[low[i],high[i],high[j],low[j]]]));}
 }
 return {format:'StudioDesktopBracket/1',parameters:v,section,slots,faces,minimumWebMm:decimal(edge),volumeMm3:decimal(W*(D*T+T*(H-T))-2*L*S*T)};
}
function facets(m){
 const triangles=[];
 for(const {rings,normal} of m.faces){
  const all=rings.flat(),anchor=all[0],ax=unit(units(all[1],anchor)),ay=cross(normal,ax),indices=rings.slice(1).map((_,i)=>rings.slice(0,i+1).reduce((sum,r)=>sum+r.length,0));
  const flat=all.flatMap(p=>{const q=units(p,anchor);return [dot(q,ax),dot(q,ay)];});
  const ids=earcut(flat,indices,2);
  for(let i=0;i<ids.length;i+=3){
   const a=all[ids[i]],b=all[ids[i+1]],c=all[ids[i+2]];
   if(dot(cross(units(b,a),units(c,a)),normal)<0)triangles.push([normal,a,c,b]);else triangles.push([normal,a,b,c]);
  }
 }
 return triangles;
}
function binarySTL(tri){
 const data=new Uint8Array(84+50*tri.length),v=new DataView(data.buffer);
 data.set(new TextEncoder().encode('Studio Desktop Bracket / unitless STL import as mm / NOT RELEASED'));v.setUint32(80,tri.length,true);
 tri.forEach((t,i)=>t.flat().forEach((x,j)=>v.setFloat32(84+50*i+4*j,x,true)));
 return data;
}
function scad(m){
 const {widthMm:W,depthMm:D,heightMm:H,thicknessMm:T,slotWidthMm:S,slotLengthMm:L}=m.parameters;
 return [
  '// Design Loop Studio desktop bracket — mm, deterministic parametric draft.',
  `W=${W}; D=${D}; H=${H}; T=${T}; SL=${L}; SW=${S};`,
  'assert(H-T>=8 && D-T>=12, "Base and upright need exposed mounting space");',
  `assert(min(W/4-SW/2,(D-T-SL)/2)>=max(2,T/2)+2*${m.parameters.toleranceMm} && W/2-SW>=max(2,T/2)+3*${m.parameters.toleranceMm}, "Slots violate minimum web");`,
  'difference() {','  union() {','    cube([W,D,T]);','    translate([0,D-T,0]) cube([W,T,H]);','  }',
  '  for (cx=[W/4,3*W/4]) translate([cx-SW/2,(D-T-SL)/2,-1]) cube([SW,SL,T+2]);','}',''
 ].join('\n');
}
const float=x=>{let [a,b]=Number(x.toPrecision(14)).toString().toUpperCase().split('E');if(!a.includes('.'))a+='.';return a+(b?'E'+b:'');};
const vec=p=>'('+p.map(float).join(',')+')';
function step(m,labels={}){
 const stepText=(val,fallback)=>String(val??fallback).replace(/[^a-zA-Z0-9 _.-]/g,'-').slice(0,80);
 const id=stepText(labels.id,'STUDIO-BRACKET-01'),title=stepText(labels.title,'Desktop bracket'),file=stepText(labels.file,'studio-desktop-bracket.step');
 const out=[], add=x=>{out.push(x);return '#'+out.length;};
 const point=p=>add("CARTESIAN_POINT('',"+vec(p)+')'),dir=p=>add("DIRECTION('',"+vec(p)+')');
 const axis=(p,n=[0,0,1],x=[1,0,0])=>add("AXIS2_PLACEMENT_3D('',"+[point(p),dir(n),dir(x)].join(',')+')');
 const verts=new Map(),edges=new Map();
 function vertex(p){const k=p.join(',');if(!verts.has(k)){const pt=point(p);verts.set(k,{p,pt,v:add("VERTEX_POINT('',"+pt+')')});}return verts.get(k);}
 function occurrence(pa,pb){
  const a=vertex(pa),b=vertex(pb),key=[a.v,b.v].sort().join('/');
  if(!edges.has(key)){
   const q=add("VECTOR('',"+dir(unit(units(b.p,a.p)))+',1.)'),g=add("LINE('',"+a.pt+','+q+')');
   const id=add("EDGE_CURVE('',"+a.v+','+b.v+','+g+',.T.)');edges.set(key,{id,first:a.v});
  }
  const e=edges.get(key);return add("ORIENTED_EDGE('',*,*,"+e.id+','+(e.first===a.v?'.T.':'.F.')+')');
 }
 const faces=m.faces.map(({rings,normal})=>{
  const bound=rings.map((polygon,i)=>{
   const loop=add("EDGE_LOOP('',("+polygon.map((p,j)=>occurrence(p,polygon[(j+1)%polygon.length])).join(',')+'))');
   return add((i?'FACE_BOUND':'FACE_OUTER_BOUND')+"('',"+loop+',.T.)');
  });
  const p=rings[0],plane=add("PLANE('',"+axis(p[0],normal,unit(units(p[1],p[0])))+')');
  return add("ADVANCED_FACE('',("+bound.join(',')+'),'+plane+',.T.)');
 });
 const shell=add("CLOSED_SHELL('',("+faces.join(',')+'))');
 const solid=add("MANIFOLD_SOLID_BREP('"+id+"',"+shell+')');
 const unitRefs=['(LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.))','(NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.))','(NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT())'].map(add);
 const uncertainty=add("UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-7),"+unitRefs[0]+",'distance_accuracy_value','modeling precision')");
 const geom=add("(GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT(("+uncertainty+")) GLOBAL_UNIT_ASSIGNED_CONTEXT(("+unitRefs.join(',')+")) REPRESENTATION_CONTEXT('','3D'))");
 const rp=add("ADVANCED_BREP_SHAPE_REPRESENTATION('',("+axis([0,0,0])+','+solid+'),'+geom+')');
 const ctx=add("APPLICATION_CONTEXT('core data for automotive mechanical design processes')");
 add("APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,"+ctx+')');
 const pc=add("PRODUCT_CONTEXT('',"+ctx+",'mechanical')");
 const p=add("PRODUCT('"+id+"','"+title+"','Draft, not released',("+pc+'))');
 add("PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,("+p+'))');
 const f=add("PRODUCT_DEFINITION_FORMATION('','',"+p+')'),dc=add("PRODUCT_DEFINITION_CONTEXT('part definition',"+ctx+",'design')");
 const d=add("PRODUCT_DEFINITION('design','',"+f+','+dc+')');
 add('SHAPE_DEFINITION_REPRESENTATION('+add("PRODUCT_DEFINITION_SHAPE('','',"+d+')')+','+rp+')');
 return "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('Design Loop Studio planar solid draft'),'2;1');\nFILE_NAME('"+file+"','1970-01-01T00:00:00',(''),(''),'Design Loop Studio','Design Loop Studio','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n"+
  out.map((s,i)=>'#'+(i+1)+' = '+s+';').join('\n')+"\nENDSEC;\nEND-ISO-10303-21;\n";
}

function drawing(m,output){
 const v=m.parameters;
 const {widthMm:W,depthMm:D,heightMm:H,thicknessMm:T,slotLengthMm:L,slotWidthMm:S,toleranceMm:tol}=v;
 const scale=Math.min(420/(W+D+8),185/(D+10),150/(H+5));
 const rows=[],x=73,y=350,z=285,r=x+W*scale+77;
 const pt=(a,b)=>[a,b].map(number=>Number(number.toFixed(3)));
 const ln=(a,b,c,d,role='solid')=>rows.push(['line',...pt(a,b),...pt(c,d),role]);
 const lb=(a,b,value,size=10)=>rows.push(['text',...pt(a,b),String(value),size]);
 const poly=coords=>coords.forEach(([a,b],i)=>ln(a,b,...coords[(i+1)%coords.length]));
 const box=(a,b,w,h)=>poly([[a,b],[a+w,b],[a+w,b+h],[a,b+h]]);
 const hdim=(left,right,dy,label,base)=>{
  ln(left,base,left,dy+4,'dim');ln(right,base,right,dy+4,'dim');ln(left,dy,right,dy,'dim');
  ln(left-3,dy-3,left+3,dy+3,'dim');ln(right-3,dy-3,right+3,dy+3,'dim');
  lb(left,dy-13,label,9);
 };
 const vdim=(bottom,top,dx,label,base)=>{
  ln(base,bottom,dx+4,bottom,'dim');ln(base,top,dx+4,top,'dim');ln(dx,bottom,dx,top,'dim');
  ln(dx-3,bottom-3,dx+3,bottom+3,'dim');ln(dx-3,top-3,dx+3,top+3,'dim');
  lb(dx+7,(bottom+top)/2,label,9);
 };
 box(25,25,792,545);
 lb(40,547,'DESKTOP RIGHT-ANGLE BRACKET',16);
 lb(40,526,'THIRD ANGLE  |  ALL DIMENSIONS mm  |  DO NOT SCALE',10);
 lb(544,548,'DRAFT - NOT FOR RELEASE',15);
 box(x,y,W*scale,D*scale);
 ln(x,y+(D-T)*scale,x+W*scale,y+(D-T)*scale);
 lb(x,y+D*scale+9,'TOP',10);
 m.slots.forEach(s=>{
  box(x+s.x*scale,y+s.y*scale,s.w*scale,s.h*scale);
  lb(x+(s.x+s.w)*scale+2,y+(s.y+s.h)*scale+2,s.id,8);
 });
 box(x,z-H*scale,W*scale,H*scale);ln(x,z-(H-T)*scale,x+W*scale,z-(H-T)*scale);
 for(const s of m.slots)for(const sx of [s.x,s.x+s.w])ln(x+sx*scale,z-H*scale,x+sx*scale,z-(H-T)*scale,'hidden');
 lb(x,z+10,'FRONT',10);
 poly(m.section.map(([y0,z0])=>[r+y0*scale,z-H*scale+z0*scale]));
 for(const sy of [m.slots[0].y,m.slots[0].y+L])ln(r+sy*scale,z-H*scale,r+sy*scale,z-(H-T)*scale,'hidden');
 lb(r,z+10,'RIGHT',10);
 hdim(x,x+W*scale,z-H*scale-11,'WIDTH '+W,z-H*scale);
 vdim(y,y+D*scale,x+W*scale+12,'DEPTH '+D,x+W*scale);
 vdim(z-H*scale,z,r+D*scale+9,'HEIGHT '+H,r+D*scale);
 ln(r+(D-T/2)*scale,z,r+(D-T/2)*scale+14,z+15,'dim');
 lb(r+(D-T/2)*scale+17,z+14,'T '+T,9);
 lb(559,488,'SLOT DETAILS (2 THROUGH BASE)',11);
 lb(559,468,'Rectangular slot opening: '+S+' wide x '+L+' long');
 lb(559,448,'X/Y from lower-left of TOP (front edge).');
 m.slots.forEach((s,i)=>lb(559,427-i*18,s.id+'  CENTER X '+s.cx+'   Y '+s.cy));
 lb(559,364,'Base and upright: equal thickness '+T+' mm.');
 lb(559,348,'Linear tolerance: +/- '+tol+' mm.');
 lb(559,332,'Nominal minimum web: '+m.minimumWebMm+' mm.');
 ln(40,100,802,100);
 lb(41,83,'Not load-rated. Use only for benign desk-fit prototypes.');
 lb(41,66,'Material and additive process must be selected and confirmed by the builder.');
 lb(41,49,'Remove burrs, verify fit and inspect dimensions before any use.');
 lb(594,48,'STUDIO-BRACKET-01   |   SHEET 1 OF 1',10);
 if(output==='svg'){
  const escape=t=>t.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 842 595" width="842" height="595" role="img"><title>Dimensioned desktop bracket drawing</title><rect width="842" height="595" fill="#fff"/>'+rows.map(([kind,a,b,c,d,role])=>kind==='text'
   ?'<text x="'+a+'" y="'+(595-b)+'" font-family="sans-serif" font-size="'+d+'" fill="#15262a">'+escape(c)+'</text>'
   :'<line x1="'+a+'" y1="'+(595-b)+'" x2="'+c+'" y2="'+(595-d)+'" stroke="'+(role==='solid'?'#15262a':'#49646a')+'" stroke-width="'+(role==='solid'?1:.7)+'"'+(role==='hidden'?' stroke-dasharray="3 3"':'')+'/>').join('')+'</svg>';
 }
 const esc=t=>t.replace(/[\\()]/g,'\\$&');
 const stream=rows.map(([kind,a,b,c,d,role])=>kind==='text'
  ?'BT /F1 '+d+' Tf 1 0 0 1 '+a+' '+b+' Tm ('+esc(c)+') Tj ET'
  : (role==='solid'?'1 w [] 0 d':role==='hidden'?'.65 w [3 3] 0 d':'.65 w [] 0 d')+' '+a+' '+b+' m '+c+' '+d+' l S').join('\n')+'\n';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'];
 let pdf='%PDF-1.4\n';const offsets=[];
 objects.forEach((o,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});
 return pdf+'xref\n0 6\n0000000000 65535 f \n'+offsets.map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n';
}
export function bracketIso(model){
 const W=620,H=350,view=[0.65,-1,0.632],colors={'0,0,1':'#dbeae7','1,0,0':'#88a5a5','0,-1,0':'#abc7c4'};
 const proj=([x,y,z])=>[x+.65*y,.28*x-.45*y-z];
 const all=model.faces.flatMap(f=>f.rings.flat()),xy=all.map(proj);
 const lx=Math.min(...xy.map(x=>x[0])),rx=Math.max(...xy.map(x=>x[0]));
 const ty=Math.min(...xy.map(x=>x[1])),by=Math.max(...xy.map(x=>x[1]));
 const k=Math.min((W-95)/(rx-lx),(H-85)/(by-ty)),ox=(W-(rx-lx)*k)/2,oy=(H-31-(by-ty)*k)/2;
 const plot=p=>{const [a,b]=proj(p);return [decimal((a-lx)*k+ox),decimal((b-ty)*k+oy)].join(',');};
 const depth=f=>f.rings[0].reduce((sum,p)=>sum+dot(view,p),0)/f.rings[0].length;
 const shapes=model.faces.filter(f=>dot(view,f.normal)>0.000001).sort((a,b)=>depth(a)-depth(b)).map(f=>{
  const fill=colors[f.normal.join(',')]??'#bed4d0';
  const path=f.rings.map(r=>'M'+r.map(plot).join(' L')+' Z').join(' ');
  return '<path d="'+path+'" fill="'+fill+'" fill-rule="evenodd" stroke="#2f5051" stroke-width="1.4" stroke-linejoin="round"/>';
 }).join('');
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+W+' '+H+'" width="'+W+'" height="'+H+'" role="img"><title>CAD-derived desktop bracket render</title><rect width="100%" height="100%" fill="#112426"/>'+shapes+'<text x="310" y="326" text-anchor="middle" fill="#dbeae7" font-family="sans-serif" font-size="12">DESKTOP BRACKET · MODEL-DERIVED VIEW · NOT A DRAWING</text></svg>';
}
export function bracketDraft(options={}){
 const model=bracketModel(options),{widthMm:W,depthMm:D,heightMm:H,thicknessMm:T}=model.parameters;
 const triangles=facets(model),stl=binarySTL(triangles),receipt=inspectBinaryStl(stl);
 const actualVol=triangles.reduce((sum,[,a,b,c])=>sum+dot(a,cross(b,c))/6,0);
 if(!receipt.closedEdges||receipt.components!==1||receipt.dimensions.some((x,i)=>Math.abs(x-[W,D,H][i])>0.02)||Math.abs(actualVol-model.volumeMm3)>Math.max(.001,model.volumeMm3*1e-6))throw Error('Bracket mesh failed: '+JSON.stringify({receipt,actualVol,volume:model.volumeMm3}));
 const checks=[
  'One closed, consistently oriented mesh with no degenerate facets.',
  'STL dimensions match the declared width, depth and height within 0.02 mm.',
  'Slot placement preserves the specified minimum web at the entered tolerance.',
  'Mesh signed volume agrees with the analytic net material volume.',
  'PDF, SVG, DXF, SCAD, STEP and STL share the same nominal parameters; no load rating or physical validation.'
 ];
 return {files:[
  ['00-bracket-isometric.svg',bracketIso(model)],
  ['01-bracket-features.json',JSON.stringify({...model,faces:undefined,coordinateSystem:'Lower-left-front base corner; width X, depth Y, height Z; mm.',mesh:{...receipt,signedVolumeMm3:decimal(actualVol)},release:'DRAFT_NOT_RELEASED'},null,2)],
  ['02-desktop-bracket.scad',scad(model)],
  ['03-desktop-bracket.step',step(model)],
  ['03-desktop-bracket.stl',stl],
  ['04-desktop-bracket.pdf',drawing(model,'pdf')],
  ['04-desktop-bracket.svg',drawing(model,'svg')],
  ['04-desktop-bracket.dxf',dxf(model)],
  ['05-inspection-plan.md','# Desktop bracket draft\n\n'+checks.map(x=>'- '+x).join('\n')+'\n\nBefore use: choose material and process; inspect overall width, depth, height and thickness; check slot dimensions, position and edge web; test fit on a harmless desktop mockup. Not for structural, overhead or safety-critical installation. Set STL import units to millimetres.\n']
 ],checks,summary:W+' × '+D+' × '+H+' mm desktop bracket with '+T+' mm wall/base and two through slots. Draft, not load-rated.'};
}

// Controlled adapters may supply already oriented planar faces. This does
// not parse or execute any user code, and callers still validate geometry.
export function planarSolidArtifacts(faces,labels){
 const input={faces},triangles=facets(input);
 const volume=triangles.reduce((sum,[,a,b,c])=>sum+dot(a,cross(b,c))/6,0);
 return {step:step(input,labels),stl:binarySTL(triangles),volume};
}

function dxf(m){
 const {widthMm:W,depthMm:D,heightMm:H,thicknessMm:T,slotLengthMm:L,slotWidthMm:S,toleranceMm:tol}=m.parameters, lines=[];
 const push=(...tokens)=>lines.push(...tokens);
 const ln=(layer,a,b,c,d)=>push(0,'LINE',8,layer,10,a,20,b,30,0,11,c,21,d,31,0);
 const txt=(a,b,text)=>push(0,'TEXT',8,'NOTES',10,a,20,b,30,0,40,2.5,1,text);
 const poly=ps=>ps.forEach((p,i)=>ln('VISIBLE',...p,...ps[(i+1)%ps.length]));
 const box=(x,y,w,h)=>poly([[x,y],[x+w,y],[x+w,y+h],[x,y+h]]);
 push(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'TABLES',0,'TABLE',2,'LTYPE',5,'50',100,'AcDbSymbolTable',70,2,
  0,'LTYPE',2,'CONTINUOUS',70,0,3,'Solid line',72,65,73,0,40,0,
  0,'LTYPE',2,'HIDDEN',70,0,3,'Hidden line',72,65,73,2,40,3,49,2,74,0,49,-1,74,0,
  0,'ENDTAB',0,'TABLE',2,'LAYER',5,'51',100,'AcDbSymbolTable',70,3);
 [['VISIBLE',7,'CONTINUOUS'],['HIDDEN',8,'HIDDEN'],['NOTES',7,'CONTINUOUS']].forEach(([n,c,t])=>push(0,'LAYER',2,n,70,0,62,c,6,t));
 push(0,'ENDTAB',0,'ENDSEC',0,'SECTION',2,'ENTITIES');
 const frontY=-H-22,rightX=W+30;
 box(0,0,W,D);ln('VISIBLE',0,D-T,W,D-T);
 box(0,frontY,W,H);ln('VISIBLE',0,frontY+T,W,frontY+T);
 poly(m.section.map(([y,z])=>[rightX+y,frontY+z]));
 m.slots.forEach(s=>{
  box(s.x,s.y,s.w,s.h);
  txt(s.x+s.w+1,s.y+s.h+1,s.id);
  for(const x of [s.x,s.x+s.w])ln('HIDDEN',x,frontY,x,frontY+T);
 });
 for(const y of [m.slots[0].y,m.slots[0].y+L])ln('HIDDEN',rightX+y,frontY,rightX+y,frontY+T);
 txt(0,D+4,'TOP');txt(0,frontY-5,'FRONT');txt(rightX,frontY-5,'RIGHT');
 txt(0,frontY-13,'STUDIO-BRACKET-01 | MM | DRAFT NOT RELEASED');
 txt(0,frontY-19,'WIDTH '+W+'; DEPTH '+D+'; HEIGHT '+H+'; THICKNESS '+T+'; TOL. +/- '+tol);
 txt(0,frontY-25,'2 BASE SLOTS '+S+' X '+L+' THROUGH. TOP LOWER LEFT X/Y DATUM.');
 m.slots.forEach((s,i)=>txt(0,frontY-31-5*i,s.id+' CENTER X '+s.cx+' Y '+s.cy));
 push(0,'ENDSEC',0,'EOF');return lines.join('\n')+'\n';
}
