// Bounded bench-fit integration. No fabrication release or energized operation.
import {enclosureModel,enclosureDraft,ENCLOSURE_FIELDS} from './discipline-enclosure.mjs';
import {electricalDemo} from './discipline-electrical.mjs';

const extraFields=[
 ['mountedHeightMm','Mounted board/components height above tray floor including hardware (mm)',8,2,70],
 ['leadSlackMm','Reserved lead clearance each side (mm)',6,1,30],
 ['verticalSlackMm','Reserved overhead slack (mm)',3,1,20],
 ['ambientC','Nominal ambient temperature (°C)',23,10,40],
 ['limitC','Bulk-air planning limit (°C)',55,20,85],
 ['extraHeatW','Additional declared internal heat allowance (W)',.1,0,2],
 ['effectiveAreaPct','Fraction of cavity roof available for heat flow (%)',65,15,100],
 ['wallWmK','Assumed isotropic roof conductivity (W/(m·K))',.2,.05,5],
 ['insideHWm2K','Assumed inside film coefficient (W/(m²·K))',8,2,30],
 ['outsideHWm2K','Assumed outside film coefficient (W/(m²·K))',10,2,30]
];
export const INSTRUMENT_FIELDS=[...ENCLOSURE_FIELDS,...extraFields.map(x=>x.slice(0,3))];
const round=(n,d=5)=>Number(n.toFixed(d));
function fields(o){
 if(o===null||typeof o!=='object'||Array.isArray(o))throw Error('Provide instrument inputs as a parameter record.');
 return Object.fromEntries(extraFields.map(([key,label,def,lo,hi])=>{
  const x=o[key]??def;
  if(!['string','number'].includes(typeof x)||!String(x).trim())throw Error(label+' must be numeric.');
  const n=Number(x);
  if(!Number.isFinite(n)||n<lo||n>hi)throw Error(label+' must be between '+lo+' and '+hi+'.');
  return [key,round(n)];
 }));
}
// Parse only a controlled, single rectangular Edge.Cuts using top-level
// S-expression entities. No fallback to stated dimensions or hardcoded outlines.
export function boardOutline(text){
 if(typeof text!=='string'||text.length>800000)throw Error('KiCad source is absent or oversized.');
 const tokens=text.match(/"(?:[^"\\]|\\.)*"|[()]|[^()\s"]+/g)??[];
 const stack=[];let tree;
 for(const token of tokens){
  if(token==='('){
   if(stack.length>64)throw Error('KiCad source nesting exceeds the supported limit.');
   const node=[];if(stack.length)stack.at(-1).push(node);else if(tree)throw Error('KiCad source has extra root objects.');else tree=node;
   stack.push(node);
  }else if(token===')'){
   if(!stack.length)throw Error('Unbalanced KiCad source.');stack.pop();
  }else {
   if(!stack.length)throw Error('Unexpected top-level KiCad token.');
   stack.at(-1).push(token);
  }
 }
 if(stack.length||tree?.[0]!=='kicad_pcb')throw Error('Unrecognized native KiCad PCB.');
 const tag=(a,k)=>a.find(x=>Array.isArray(x)&&x[0]===k);
 const layers=tree.filter(n=>Array.isArray(n)&&/^gr_/.test(n[0])&&['"Edge.Cuts"','Edge.Cuts'].includes(tag(n,'layer')?.[1]));
 if(layers.length!==1||layers[0][0]!=='gr_rect')throw Error('Expected exactly one rectangular native Edge.Cuts outline, with no other edge segments.');
 const points=['start','end'].map(k=>(tag(layers[0],k)??[]).slice(1).map(Number));
 if(points.some(a=>a.length!==2||!a.every(Number.isFinite)))throw Error('KiCad board outline is not dimensioned.');
 const [a,b]=points,width=round(Math.abs(b[0]-a[0])),depth=round(Math.abs(b[1]-a[1]));
 if(width<2||depth<2||width>300||depth>300)throw Error('Unsupported KiCad board envelope.');
 const thick=Number(tag(tag(tree,'general')??[],'thickness')?.[1]);
 if(!Number.isFinite(thick)||thick<=0||thick>8)throw Error('KiCad stack thickness is absent or unsupported.');
 return {widthMm:width,depthMm:depth,thicknessMm:thick,startMm:a,endMm:b,source:'native KiCad Edge.Cuts / gr_rect'};
}
function fitBoard(enc,outline,x){
 const [w,d,h]=enc.usableEnvelope,tol=enc.parameters.toleranceMm;
 const boardEdgeAllowanceMm=.2; // per-edge planning allowance, not a supplier claim
 const yMargin=round(h-x.mountedHeightMm-x.verticalSlackMm-2*tol);
 const configurations=[[outline.widthMm,outline.depthMm,false],[outline.depthMm,outline.widthMm,true]].map(([bw,bd,rotated])=>{
  const gx=round((w-bw)/2),gy=round((d-bd)/2);
  const protectedMargins=[gx,gy].map(a=>round(a-x.leadSlackMm-tol-boardEdgeAllowanceMm));
  return {orientationDeg:rotated?90:0,boardMm:[bw,bd],nominalGapsMm:[gx,gy],protectedMarginsMm:protectedMargins,
   xFromOuterMm:round(enc.parameters.wallMm+gx),yFromOuterMm:round(enc.parameters.wallMm+gy)};
 });
 const best=configurations.slice().sort((a,b)=>Math.min(...b.protectedMarginsMm)-Math.min(...a.protectedMarginsMm)||a.orientationDeg-b.orientationDeg)[0];
 const mountedIncludesPcb=x.mountedHeightMm>=outline.thicknessMm;
 const pass=best.protectedMarginsMm.every(n=>n>=0)&&yMargin>=0&&mountedIncludesPcb;
 return {pass,best,configurations,usableEnvelopeMm:enc.usableEnvelope,leadSlackPerSideMm:x.leadSlackMm,verticalSlackMm:x.verticalSlackMm,
  verticalMarginMm:yMargin,mountedHeightMm:x.mountedHeightMm,mountedIncludesPcb,boardEdgeAllowanceMm,
  caveat:'Centered XY board reference only. No hole pattern, supports, wiring, connector model, routing, or strain relief.'};
}
function thermalScreen(enclosure,elec,x){
 const [w,d]=enclosure.usableEnvelope, roofArea=w*d*1e-6, a=roofArea*x.effectiveAreaPct/100;
 const blank=elec.analysis, nomP=blank.nominal.r1W+blank.nominal.r2W;
 const boardBound=blank.operatingDomain.worstDomainW.r1+blank.operatingDomain.worstDomainW.r2;
 const thick=enclosure.parameters.lidMm/1000,tol=enclosure.parameters.toleranceMm/1000;
 function caseOf({area,wallK,insideH,outsideH,thickness,heatW,ambientC}){
  const r=[1/(insideH*area),thickness/(wallK*area),1/(outsideH*area)],rTotal=r.reduce((s,x)=>s+x,0);
  const nodes=[ambientC+heatW*rTotal,ambientC+heatW*(r[1]+r[2]),ambientC+heatW*r[2],ambientC];
  const heatResidualW=Math.max(...r.map((v,i)=>Math.abs((nodes[i]-nodes[i+1])/v-heatW)));
  if(heatResidualW>1e-8)throw Error('Coupled thermal heat balance failed.');
  return {areaM2:area,wallK,insideH,outsideH,thicknessM:thickness,heatW,ambientC,rKPerW:r,totalKPerW:rTotal,
    bulkAirC:nodes[0],insideRoofC:nodes[1],outsideRoofC:nodes[2],marginC:x.limitC-nodes[0],heatResidualW};
 }
 const nominal=caseOf({area:a,wallK:x.wallWmK,insideH:x.insideHWm2K,outsideH:x.outsideHWm2K,thickness:thick,
   heatW:nomP+x.extraHeatW,ambientC:x.ambientC});
 const stressed=caseOf({area:a*.85,wallK:x.wallWmK*.8,insideH:x.insideHWm2K*.8,outsideH:x.outsideHWm2K*.8,thickness:thick+tol,
   heatW:boardBound+x.extraHeatW*1.2,ambientC:x.ambientC+2});
 const outsideModel=stressed.bulkAirC-stressed.ambientC>40||stressed.bulkAirC>85;
 return {pass:stressed.marginC>=0&&!outsideModel,outsideModel,roofAreaM2:roofArea,effectiveAreaM2:a,effectiveAreaPct:x.effectiveAreaPct,
  boardNominalW:nomP,boardBoundW:boardBound,declaredExtraHeatW:x.extraHeatW,limitC:x.limitC,nominal,stressed,
  method:'Thermal lane steady series resistance: inside film + geometric roof conduction + outside film. Small area derived from cavity roof; heat flow through the sides and floor is not credited.',
  assumptions:['1-D, lumped bulk-air temperature only; no component hotspots, natural-convection model, radiation, performance claims or transient data.',
   'Stress case: 15% smaller effective area; 20% lower film coefficients and conductivity; +1 profile allowance roof thickness; ambient +2 C; auxiliary heat +20% plus conservative sum of separate worst-domain resistor dissipation.',
   'Coefficients, material, boundary conditions, and electronic load are planning assumptions, not measured or statistical bounds. The 40 K/85 C range guard prevents extrapolating the simplified fixed-film model.']};
}

function interfaceSheet(enc,fit,temperature,outline,hold,format){
 const row=[],[W,D,H]=enc.assembled;
 const [insideW,insideD,insideH]=enc.usableEnvelope;
 const stroke=(a,b,c,d,r='normal')=>row.push(['l',round(a,3),round(b,3),round(c,3),round(d,3),r]);
 const label=(a,b,t,size=10)=>row.push(['t',round(a,3),round(b,3),String(t),size]);
 const box=(x,y,w,h,r)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].forEach(([a,b],i,s)=>stroke(a,b,...s[(i+1)%s.length],r));
 const t=enc.parameters.wallMm,g=fit.best,slack=fit.leadSlackPerSideMm;
 const planW=Math.max(W,g.boardMm[0]+2*slack),planD=Math.max(D,g.boardMm[1]+2*slack);
 const scale=Math.min(235/planW,150/planD);
 const x=62+(planW-W)*scale/2,y=315+(planD-D)*scale/2;
 box(25,25,792,545);label(41,546,'ENCLOSURE / DIVIDER INTERFACE',16);
 label(41,526,'CENTERED BENCH MOCKUP | UNITS mm | DO NOT SCALE');
 label(574,547,hold?'HOLD - REVIEW BLOCKERS':'DRAFT - SCREEN PASS',14);
 label(574,526,'NOT A FABRICATION RELEASE',10);
 label(62,315+planD*scale+12,'TOP / CASE AND BOARD ENVELOPES');
 box(x,y,W*scale,D*scale);box(x+t*scale,y+t*scale,insideW*scale,insideD*scale,'hidden');
 box(x+g.xFromOuterMm*scale,y+g.yFromOuterMm*scale,g.boardMm[0]*scale,g.boardMm[1]*scale,'board');
 const px=x+g.xFromOuterMm*scale,py=y+g.yFromOuterMm*scale;
 const s=fit.leadSlackPerSideMm*scale;
 box(px-s,py-s,g.boardMm[0]*scale+2*s,g.boardMm[1]*scale+2*s,'hidden');
 label(62,299,'Outside '+W+' x '+D+' | Inner '+insideW+' x '+insideD);
 label(62,281,'Board placement from outside lower-left: X '+g.xFromOuterMm+' / Y '+g.yFromOuterMm+' mm.');
 label(446,496,'CAD / EDA CONTROLLED INTERFACE',12);
 label(446,473,'Native Edge.Cuts: '+outline.widthMm+' x '+outline.depthMm+' | PCB stock '+outline.thicknessMm);
 label(446,451,'Chosen board orientation '+g.orientationDeg+' deg; reserve leads '+fit.leadSlackPerSideMm+' per side.');
 label(446,431,'Left/right fit margin '+g.protectedMarginsMm[0]+' | front/back '+g.protectedMarginsMm[1]+' (mm after allowance).');
 label(446,411,'Conservative height '+insideH+' | mounted height '+fit.mountedHeightMm+' | overhead reserve '+fit.verticalSlackMm+'.');
 label(446,391,'Remaining overhead after allowances: '+fit.verticalMarginMm+' mm.');
 label(446,365,'No mounting holes, supports, wiring, cable access, or connectors located.');
 const z=132,separate=446,sideW=Math.max(W,g.boardMm[0]),sideScale=Math.min(235/sideW,95/Math.max(H,t+fit.mountedHeightMm));
 const sx=62+(sideW-W)*sideScale/2;
 label(62,242,'ELEVATION / HEIGHT ENVELOPES');
 box(sx,z,W*sideScale,H*sideScale);stroke(sx,z+(t+insideH)*sideScale,sx+W*sideScale,z+(t+insideH)*sideScale,'hidden');
 box(sx+g.xFromOuterMm*sideScale,z+t*sideScale,g.boardMm[0]*sideScale,fit.mountedHeightMm*sideScale,'board');
 label(62,z-15,'Inside height is measured from tray floor to pilot underside.');
 label(separate,266,'COUPLED THERMAL SCREEN',12);
 label(separate,244,'Effective roof area: '+round(temperature.effectiveAreaM2,7)+' m2; no side/floor cooling credit.');
 label(separate,224,'Nominal bulk air '+round(temperature.nominal.bulkAirC,2)+' C; stress '+round(temperature.stressed.bulkAirC,2)+' C.');
 label(separate,204,'Planning limit '+temperature.limitC+' C; stress margin '+round(temperature.stressed.marginC,2)+' K.');
 label(separate,183,temperature.outsideModel?'Out of range: do not use this fixed-film estimate.':'Not component temperature or verified operation.');
 stroke(40,93,801,93);
 label(41,74,'No fabrication authorization. Geometry-only fit; measure printed parts, material, wiring and temperatures before use.');
 label(41,52,'STUDIO-INSTRUMENT-01 | DESKTOP TEACHING MOCKUP | SHEET 1 OF 1');
 const yv=v=>round(595-v,3),e=t=>t.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
 if(format==='svg')return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 842 595" role="img"><title>Dimensioned enclosure to PCB interface</title><rect width="842" height="595" fill="white"/>'+row.map(([k,x,y,u,v,r])=>k==='t'?'<text x="'+x+'" y="'+yv(y)+'" font-family="sans-serif" font-size="'+v+'" fill="#142b36">'+e(u)+'</text>':'<line x1="'+x+'" y1="'+yv(y)+'" x2="'+u+'" y2="'+yv(v)+'" stroke="'+(r==='board'?'#177585':'#142b36')+'" stroke-width="'+(r==='board'?'2':'1')+'"'+(r==='hidden'?' stroke-dasharray="3 3"':'')+'/>').join('')+'</svg>';
 const es=t=>t.replace(/[^\x20-\x7e]/g,'?').replace(/[\\()]/g,'\\$&');
 const stream=row.map(([k,x,y,u,v,r])=>k==='t'?'0 0 0 rg BT /F1 '+v+' Tf 1 0 0 1 '+x+' '+y+' Tm ('+es(u)+') Tj ET':(r==='hidden'?'[3 3] 0 d ':'[] 0 d ')+(r==='board'?'0.1 0.45 0.5 RG 1.8 w ':'0.1 0.18 0.23 RG 0.8 w ')+x+' '+y+' m '+u+' '+v+' l S').join('\n')+'\n';
 const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'];
 let out='%PDF-1.4\n';const offset=[];
 objs.forEach((o,i)=>{offset.push(out.length);out+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});
 return out+'xref\n0 6\n0000000000 65535 f \n'+offset.map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+out.length+'\n%%EOF\n';
}
export function instrumentDraft(options={}){
 const x=fields(options),enc=enclosureModel(options),mech=enclosureDraft(options),eda=electricalDemo();
 const native=eda.files.filter(([n])=>n.endsWith('.kicad_pcb'));
 if(native.length!==1)throw Error('Choose exactly one controlled native PCB for the instrument workflow.');
 const outline=boardOutline(native[0][1]), fit=fitBoard(enc,outline,x), thermal=thermalScreen(enc,eda,x);
 const hold=!fit.pass||!thermal.pass;
 const status=hold?'HOLD - REVIEW OPEN CHECKS':'DRAFT SCREEN PASS - NOT RELEASED';
 const blocking=[];
 if(!fit.pass)blocking.push('Board, reserved lead slack or mounted-height stack exceeds the cleared enclosure envelope.');
 if(!thermal.pass)blocking.push(thermal.outsideModel?'Thermal stress case leaves the valid range of the simplified bulk-air model.':'Thermal stress case exceeds the entered bulk-air planning limit.');
 const checks=[
  'Measured in native KiCad Edge.Cuts, not inferred from the enclosure or copied from a slide: '+outline.widthMm+' × '+outline.depthMm+' mm.',
  (fit.pass?'DIGITAL FIT PASS':'FIT HOLD')+': '+fit.best.orientationDeg+'° orientation, residual edge margins '+fit.best.protectedMarginsMm.join(' / ')+' mm and overhead residual '+fit.verticalMarginMm+' mm.',
  (thermal.pass?'THERMAL SCREEN PASS':'THERMAL HOLD')+': '+round(thermal.stressed.bulkAirC,2)+' °C stressed bulk air versus '+thermal.limitC+' °C limit. These are modeled values, not measured or component temperatures.',
  'Mounting, wiring, cable access and strain relief remain separate tasks. No fabrication, powered test or hardware qualification.'
 ];
 const analysis={format:'StudioCoupledDesktopInstrument/1',status,blocking,approvedForFabrication:false,enclosure:enc.parameters,
  pcb:{...outline,file:'eda/'+native[0][0],configuration:'Fixed default passive DC divider'},fit,thermal,
  unresolved:['Mounting and retention design; no supports or holes modeled.','Wiring/cable passage, connector bodies and strain relief; no CAD routing modeled.',
   'Physical measurements, interference with real hardware and heat characterization have not been undertaken.']};
 const referenceBOM=[
  'Item,Description,Qty,Disposition',
  'ENC-001-B,Printable open tray,1,Digital draft in mechanical folder',
  'ENC-001-L,Printable slip-fit lid,1,Digital draft in mechanical folder',
  'DESK-DIVIDER-01,0 to 5 V passive reference PCB,1,Native EDA draft and parts breakdown in eda folder',
  'TBD-MOUNT,Board mounting and retention,,OPEN not designed',
  'TBD-WIRE,Connections and access,,OPEN not designed'
 ].join('\n')+'\n';
 const summary=status+': '+outline.widthMm+' × '+outline.depthMm+' mm PCB; '+enc.assembled.join(' × ')+' mm enclosure. '+(hold?'Review the failed checks before progressing.':'A geometry and thermal screening draft, not permission to build.');
 return {summary,checks,hold,analysis,files:[
  ['00-instrument-interface.svg',interfaceSheet(enc,fit,thermal,outline,hold,'svg')],
  ['00-instrument-interface.pdf',interfaceSheet(enc,fit,thermal,outline,hold,'pdf')],
  ['01-instrument-evidence.json',JSON.stringify(analysis,null,2)],
  ['02-instrument-bom.csv',referenceBOM],
  ['03-thermal-steady-screen.json',JSON.stringify(thermal,null,2)],
  ['04-disposition.md','# Instrument concept disposition\n\n'+summary+'\n\n'+checks.map(s=>'- '+s).join('\n')+'\n\n## Review blockers\n\n'+(blocking.length?blocking.map(z=>'- '+z).join('\n'):'No blockers in the bounded automated geometry and temperature screens.')+'\n\n## Open work\n\n'+analysis.unresolved.map(z=>'- '+z).join('\n')+'\n\n## Method and assumptions\n\n'+thermal.method+'\n\n'+thermal.assumptions.map(z=>'- '+z).join('\n')+'\n'],
  ...mech.files.map(([n,v])=>['mechanical/'+n,v]),...eda.files.map(([n,v])=>['eda/'+n,v])
 ]};
}
