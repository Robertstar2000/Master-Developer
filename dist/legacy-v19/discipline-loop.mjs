import {plate,svg,stl,dxf} from '../drawings.mjs';
import {step} from '../step-export.mjs';
import {fabricationPDF} from '../fabrication-pdf.mjs';
import {bundleManifest} from '../studio-flow.mjs';
import {inspectBinaryStl} from '../cad-packet.mjs';

export const lanes={
 mechanical:{label:'Mechanical CAD',stages:[
  ['Concept image','Generate, import or sketch a visual reference. A render never supplies dimensions.'],
  ['Feature mapping','Confirm the plate and through-hole features using the dimensioned brief.'],
  ['OpenSCAD','Write editable parameter-driven geometry in millimeters.'],
  ['CAD and drawing','Export STEP, dimensioned PDF, DXF and STL from the same feature record.'],
  ['Verify and package','Check mesh dimensions and topology, then hash the draft exports.']]},
 electrical:{label:'Electrical / printed wiring board',stages:[
  ['Block diagram','Record functions and interfaces before assigning pins.'],
  ['Schematic','Assign reference designators, pins and nets.'],
  ['PWB layout','Place footprints and carry the same connection IDs into the board layout.'],
  ['Parts and checks','Reconcile parts, connectivity and layout, then package the draft.']]},
 process:{label:'Chemical / process engineering',stages:[
  ['Process flow','Define feeds, units and declared nonreactive scope.'],
  ['Mass and energy balance','Compute outlet flow and temperature from the recorded inputs.'],
  ['Checks and records','Review conservation, assumptions and the bounds of the calculation.']]},
 thermal:{label:'Thermal engineering',stages:[
  ['Heat-flow model','Define the heat load, wall and boundary conditions.'],
  ['Temperature estimate','Calculate thermal resistance and steady-state temperature.'],
  ['Check against limit','Compare against the entered limit and record what still needs testing.']]}
};
const pixel=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/;
export function imageData(input){
 if(typeof input!=='string'||input.length>1_400_000)throw Error('Use a PNG, JPEG or WebP concept image under 1 MB.');
 const m=input.match(pixel);
 if(!m||m[2].length%4)throw Error('Image must be a local PNG, JPEG or WebP.');
 const bin=atob(m[2]);
 if(!(m[1]==='png'&&bin.startsWith('\x89PNG\r\n\x1a\n')||m[1]==='jpeg'&&bin.startsWith('\xff\xd8\xff')||m[1]==='webp'&&bin.startsWith('RIFF')&&bin.slice(8,12)==='WEBP'))throw Error('Image contents do not match its type.');
 return {url:input,ext:m[1]==='jpeg'?'jpg':m[1],bytes:Uint8Array.from(bin,c=>c.charCodeAt(0))};
}
export function nextAction(run){
 const stages=lanes[run?.lane]?.stages;
 if(!stages)return {label:'Choose an engineering workflow',reason:'Start from the outcome and pick the tools needed to produce it.'};
 const i=run.log.length;
 if(run.error)return {label:'Resolve the blocker',reason:run.error,index:i};
 if(i>=stages.length)return {label:'Inspect and download the draft',reason:'Digital checks are recorded. Physical validation and release are separate.',done:true};
 return {label:stages[i][0],reason:stages[i][1],index:i};
}
export function plateDrawing(v,run){
 const part=plate(v);
 const material=String(v.material||'').trim(),partNo=String(v.partNo||'').trim();
 if(!material||!partNo||material.length>80||partNo.length>36)throw Error('Enter a material and a part number.');
 return {title:'Concept-to-CAD fixture plate',partNo,material,rev:run.rev,at:run.at,body:'DRAFT. Flat, non-load-critical fixture only. The concept image is not to scale. Check fit and dimensions before build.',part};
}
export function plateScad(d){
 const {w,h,t,holes}=d.part;
 return '// Design Loop Studio • dimensioned feature source in mm • DRAFT\n'+
 'stock = '+JSON.stringify([w,h,t])+';\n'+
 'holes = '+JSON.stringify(holes.map(({x,y,d})=>[x,y,d]))+'; // X, Y, diameter\n'+
 '$fn = 64;\ndifference() {\n  cube(stock);\n  for (h = holes) translate([h[0], h[1], -1]) cylinder(d=h[2], h=stock[2]+2);\n}\n';
}
// Recognize only the canonical Studio template, never execute imported code.
export function readFixtureScad(source,d){
 const stock=JSON.parse(source.match(/^stock = (\[[^\n]*\]);$/m)?.[1]??'null');
 const holes=JSON.parse(source.match(/^holes = (\[[^\n]*\]); \/\/ X, Y, diameter$/m)?.[1]??'null');
 if(!Array.isArray(stock)||stock.length!==3||!stock.every(Number.isFinite)||!Array.isArray(holes)||!holes.every(h=>Array.isArray(h)&&h.length===3&&h.every(Number.isFinite)))throw Error('Unsupported OpenSCAD feature source.');
 const [w,h,t]=stock;
 const model={...d,part:plate({w,h,t,tol:d.part.tol,web:d.part.web,holes:holes.map(x=>x.join(',')).join('\n')})};
 if(plateScad(model)!==source||JSON.stringify(model.part)!==JSON.stringify(d.part))throw Error('SCAD and brief parameters are out of sync. Regenerate the derived draft.');
 return model;
}
export function conceptSketch(d){
 const {w,h,holes}=d.part, k=Math.min(280/w,115/h), a=w*k,b=h*k;
 const x=(350-a)/2,y=(165-b)/2;
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 350 190" width="700" height="380"><rect width="350" height="190" fill="#101f23"/><rect x="${x}" y="${y+6}" width="${a}" height="${b}" fill="#9aacac"/><rect x="${x}" y="${y}" width="${a}" height="${b}" fill="#dce8e7"/>${holes.map(o=>`<circle cx="${x+o.x*k}" cy="${y+b-o.y*k}" r="${o.d*k/2}" fill="#244047"/>`).join('')}<text x="175" y="173" text-anchor="middle" fill="#dce8e7" font-family="sans-serif" font-size="12">LOCAL CONCEPT SKETCH · NOT A DRAWING</text></svg>`;
}
export async function mechanicalPackage(run){
 const bound=plateDrawing(run.inputs,run), source=run.scad||plateScad(bound), d=readFixtureScad(source,bound), mesh=stl(d), st=imageDataOrNull(run.image);
 const checked=inspectBinaryStl(new Uint8Array(mesh));
 const w=[d.part.w,d.part.h,d.part.t];
 if(!checked.closedEdges||checked.components!==1||checked.dimensions.some((x,i)=>Math.abs(x-w[i])>.02))throw Error('STL bounding box check failed.');
 const mapping={format:'DesignLoopFeatureMap/1',reference:st?run.imageSource:'Local schematic sketch',referenceRole:'visual only',dimensionsAuthority:'Entered feature parameters from the controlled brief, not pixel scaling',coordinateSystem:'Lower-left stock corner; X width, Y depth, Z thickness; mm',material:d.material,features:[{type:'rectangular stock',w:w[0],h:w[1],t:w[2]},...d.part.holes.map((x,i)=>({id:'H'+(i+1),type:'through hole',...x}))],toleranceMm:d.part.tol,minimumWebMm:d.part.web,imageReview:run.visual||null};
 const checks=['Plate and hole geometry screened against entered tolerance and minimum web.','STL checked for closed, consistently oriented edges and entered overall dimensions (mm).','CAD and drawing exports use the recognized OpenSCAD feature parameters. No physical fit or manufacturing qualification.'];
 return {files:[[st?'01-concept.'+st.ext:'01-concept.svg',st?.bytes??conceptSketch(d)],['02-feature-map.json',JSON.stringify(mapping,null,2)],['03-fixture.scad',source],['04-fixture.step',step(d)],['04-fixture.pdf',fabricationPDF(d)],['04-fixture.svg',svg(d)],['04-fixture.dxf',dxf(d)],['04-fixture.stl',mesh]],checks,summary:d.part.w+' × '+d.part.h+' × '+d.part.t+' mm; '+d.part.holes.length+' through features'};
}
export const imageDataOrNull=v=>v?imageData(v):null;
export async function archiveManifest(run,files){
 const m=await bundleManifest({id:run.id,brief:run.brief,briefRev:run.rev,output:{partNo:run.inputs.partNo||run.lane}},files);
 m.workflow=run.lane;m.mode=run.mode;m.physicalVerification='not performed';
 if(run.lane!=='mechanical')delete m.stlCoordinateUnits;
 return m;
}
const responseImage=msg=>msg?.images?.[0]?.image_url?.url;
export const imagePrompt='Create a clean isometric engineering concept illustration of a desktop, non-load-critical rectangular fixture plate with simple through holes. No dimensions, no text or extra objects. It is for visual design discussion only, not for determining CAD geometry.';
export async function createConceptImage(key,numHoles,request=fetch){
 if(!/^sk-or-v1-[a-f0-9]{64}$/i.test(key||''))throw Error('Connect a current OpenRouter key in Model setup first.');
 if(!Number.isInteger(numHoles)||numHoles<0||numHoles>16)throw Error('Invalid feature count.');
 const res=await request('https://openrouter.ai/api/v1/chat/completions',{
  method:'POST',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(95000),headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
  body:JSON.stringify({model:'google/gemini-3.1-flash-image',modalities:['image','text'],messages:[{role:'user',content:imagePrompt+' Show exactly '+numHoles+' round through holes.'}],provider:{allow_fallbacks:false,data_collection:'deny',zdr:true},image_config:{aspect_ratio:'4:3',image_size:'1K'}})
 });
 if(!res.ok)throw Error('No concept image returned ('+res.status+'). The privacy filter may rule out available providers. Use a local image or sketch.');
 const body=await res.json(),url=responseImage(body.choices?.[0]?.message);
 if(typeof url!=='string'||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(url)||url.length>14_000_000)throw Error('Provider did not return a supported image.');
 return url;
}

export function briefPlate(brief){
 if(brief?.loopType!=='plate')return null;
 return Object.fromEntries(['w','h','t','tol','web','holes','material','partNo'].map(k=>[k,String(brief['loop'+(k==='partNo'?'Part':k[0].toUpperCase()+k.slice(1))]??'')]));
}
export function checkPlateBrief(brief,d){
 const axes={width:'w',depth:'h',thickness:'t'};
 for(const m of [brief.constraints,brief.acceptance].filter(Boolean).join('\n').matchAll(/\b(width|depth|thickness)\s*(?:must be|must equal|shall be|shall equal|=|:)\s*(\d+(?:\.\d+)?)\s*mm\b/gi)){
  if(Math.abs(d.part[axes[m[1].toLowerCase()]]-Number(m[2]))>1e-8)throw Error('The structured '+m[1].toLowerCase()+' conflicts with the brief. Correct the brief before continuing.');
 }
}
export function makeWorkflow(baseline,lane,mode,inputs){
 if(!Object.hasOwn(lanes,lane)||!['guided','yolo'].includes(mode))throw Error('Choose an available workflow and a mode.');
 if(!baseline?.id)throw Error('Save a project brief before starting.');
 return {id:crypto.randomUUID(),brief:baseline.id,rev:baseline.rev,at:new Date().toISOString(),lane,mode,inputs:{...inputs},log:[],image:null,imageSource:null,visual:null,status:'ready'};
}
export function forBrief(state,brief){
 const workflows=Array.isArray(state.disciplineRuns)?state.disciplineRuns:[];
 return workflows.findLast(x=>x.brief===brief&&!x.archived&&Object.hasOwn(lanes,x.lane)&&Array.isArray(x.log));
}
