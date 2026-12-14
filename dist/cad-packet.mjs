import {current,note} from './engine.mjs';
import {bundleManifest} from './studio-flow.mjs';
import {zip} from './delivery-pack.mjs';

const slots={step:['step','stp'],stl:['stl'],drawing:['pdf']};
const cap=1_600_000;
const bound=4_500_000;
const dec=new TextDecoder();
const enc=new TextEncoder();
const finite=x=>Number.isFinite(x);
const slug=s=>String(s).replace(/[^a-z0-9_-]/gi,'-').slice(0,45)||'part';
const b64=b=>{let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s);};
const from64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
export function inspectBinaryStl(b){
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
 if(b.length<134)throw Error('Binary STL is empty or truncated.');
 const n=v.getUint32(80,true);
 if(n>30000||84+50*n!==b.length)throw Error('Provide a binary STL with at most 30,000 facets. ASCII or truncated STL is not accepted here.');
 const lo=[Infinity,Infinity,Infinity], hi=[-Infinity,-Infinity,-Infinity], vertices=new Map(), edges=new Map(), parents=[];
 const root=i=>{while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i];}return i;};
 const index=p=>{const k=p.join(',');if(!vertices.has(k)){const i=parents.length;vertices.set(k,i);parents.push(i);}return vertices.get(k);};
 let degenerate=0;
 for(let j=0;j<n;j++){
  const points=Array.from({length:3},(_,i)=>Array.from({length:3},(_,k)=>v.getFloat32(84+50*j+12+12*i+4*k,true)));
  if(points.flat().some(x=>!finite(x)||Math.abs(x)>1e7))throw Error('STL coordinates are invalid or out of range.');
  for(const p of points)for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],p[i]);hi[i]=Math.max(hi[i],p[i]);}
  const [a,b,c]=points,u=b.map((x,i)=>x-a[i]),w=c.map((x,i)=>x-a[i]);if(Math.hypot(u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0])<=1e-15)degenerate++;
  const ids=points.map(index);
  for(let i=0;i<3;i++){
   const a=ids[i],b=ids[(i+1)%3];parents[root(a)]=root(b);
   const forward=a<b,key=forward?a+':'+b:b+':'+a,item=edges.get(key)??[0,0];item[0]++;item[1]+=forward?1:-1;edges.set(key,item);
  }
 }
 let unpaired=0,misoriented=0;
 for(const [count,balance] of edges.values()){if(count!==2)unpaired++;else if(balance)misoriented++;}
 const components=new Set(parents.map((_,i)=>root(i))).size;
 return {facets:n,components,unpaired,misoriented,degenerate,dimensions:hi.map((x,i)=>Number((x-lo[i]).toFixed(6))),closedEdges:!unpaired&&!misoriented&&!degenerate};
}
function inspectStep(file){
 const txt=dec.decode(file);
 if(!/^\s*ISO-10303-21;/i.test(txt)||!/END-ISO-10303-21;\s*$/i.test(txt))throw Error('The STEP file must contain a complete ISO-10303-21 exchange document.');
 return {millimetreDeclaration:/SI_UNIT\s*\(\s*\.MILLI\.\s*,\s*\.METRE\.\s*\)/i.test(txt),geometryParsed:false};
}
function inspectPdf(file){
 if(!/^%PDF-1\.[0-9]|^%PDF-2\.[0-9]/.test(dec.decode(file.slice(0,16)))||! /%%EOF/.test(dec.decode(file.slice(-4096))))throw Error('Choose a complete PDF drawing.');
 return {header:'PDF',drawingParsed:false};
}
const validName=(k,name)=>typeof name==='string'&&name.length<=180&&!/[\\/\n\r]/.test(name)&&slots[k].includes(name.toLowerCase().split('.').at(-1));
export async function prepareCadPacket({label,revision,units,files,expected}){
 const title=String(label??'').trim(), rev=String(revision??'').trim();
 if(!title||title.length>100||!rev||rev.length>30||units!=='mm')throw Error('Enter a part identifier and revision, and confirm millimetre mesh units.');
 const nominal=String(expected??'').trim().split(/[\s,x×]+/i).map(Number);
 if(nominal.length!==3||nominal.some(x=>!finite(x)||x<=0||x>1e6))throw Error('Enter three positive bounding dimensions in millimetres (X, Y, Z).');
 const artifacts=await Promise.all(Object.keys(slots).map(async k=>{
  const f=files[k];if(!f||!validName(k,f.name)||!(f.bytes instanceof Uint8Array)||!f.bytes.length||f.bytes.length>cap)throw Error('Supply a named STEP, binary STL and PDF, each no more than 1.6 MB.');
  const receipt={step:inspectStep,stl:inspectBinaryStl,drawing:inspectPdf}[k](f.bytes);
  return {kind:k,name:f.name,hash:await hash(f.bytes),size:f.bytes.length,data:b64(f.bytes),receipt};
 }));
 const stl=artifacts.find(a=>a.kind==='stl').receipt;
 const agrees=stl.dimensions.every((x,i)=>Math.abs(x-nominal[i])<=0.02);
 return {title,rev,units,nominal,agrees,artifacts};
}
export function attachCadPacket(s,p){
 const b=current(s,'brief');if(!b)throw Error('Save a brief before attaching CAD.');
 const rows=s.cadPackets??=[];
 if(rows.length>=100||[...rows,p].flatMap(x=>x.artifacts).reduce((a,x)=>a+x.data.length,0)>bound)throw Error('CAD attachment storage is full. Export this workspace before starting a new one.');
 if(rows.some(x=>x.title===p.title&&x.rev===p.rev))throw Error('That part revision is already pinned. Use a distinct revision.');
 const previous=rows.filter(x=>x.title===p.title).at(-1);
 const x={...p,id:crypto.randomUUID(),at:new Date().toISOString(),brief:b.id,supersedes:previous?.id??null};
 rows.push(x);note(s,'Pinned imported CAD packet '+x.title+' '+x.rev);return x;
}
export function validateCadPackets(s){
 if(s.cadPackets===undefined)return;
 const all=s.cadPackets;
 if(!Array.isArray(all)||all.length>100)throw Error('Invalid CAD packets.');
 let total=0;const seen=new Set();
 for(const p of all){
  if(!p||typeof p.id!=='string'||!/^[\w-]{1,100}$/.test(p.id)||seen.has(p.id)||typeof p.title!=='string'||!p.title||p.title.length>100||typeof p.rev!=='string'||p.rev.length>30||typeof p.at!=='string'||p.at.length>50||p.units!=='mm'||!s.records.some(r=>r.stage==='brief'&&r.id===p.brief)||!Array.isArray(p.artifacts)||p.artifacts.length!==3||!Array.isArray(p.nominal)||p.nominal.length!==3||p.nominal.some(x=>!finite(x)||x<=0||x>1e6)||typeof p.agrees!=='boolean'||p.supersedes&&!seen.has(p.supersedes))throw Error('Invalid CAD packet metadata.');
  seen.add(p.id);
  const kinds=new Set();
  for(const a of p.artifacts){
   if(!a||!Object.hasOwn(slots,a.kind)||kinds.has(a.kind)||!validName(a.kind,a.name)||typeof a.hash!=='string'||!/^[a-f0-9]{64}$/.test(a.hash)||!Number.isInteger(a.size)||a.size<1||a.size>cap||typeof a.data!=='string'||a.data.length!==4*Math.ceil(a.size/3)||!/^[A-Za-z0-9+/]*={0,2}$/.test(a.data)||!a.receipt||typeof a.receipt!=='object')throw Error('Invalid CAD attachment.');
   kinds.add(a.kind);total+=a.data.length;if(total>bound)throw Error('CAD attachment storage exceeds the allowed space.');
   const bytes=from64(a.data);
   if(bytes.length!==a.size)throw Error('CAD attachment length mismatch.');
   a.receipt={step:inspectStep,stl:inspectBinaryStl,drawing:inspectPdf}[a.kind](bytes);
  }
  p.agrees=p.artifacts.find(a=>a.kind==='stl').receipt.dimensions.every((x,i)=>Math.abs(x-p.nominal[i])<=0.02);
 }
}
export async function cadPacketArchive(p){
 const files=await Promise.all(p.artifacts.map(async a=>{
  const bytes=from64(a.data);
  if(await hash(bytes)!==a.hash)throw Error('CAD attachment does not match the pinned file hash.');
  return [a.kind+'/'+a.name,bytes];
 }));
 const stl=p.artifacts.find(a=>a.kind==='stl').receipt;
 const readme='IMPORTED CAD PACKET - NOT RELEASED\n\nPart '+p.title+', rev '+p.rev+'\nBrief record '+p.brief+'\nSTL expected envelope: '+p.nominal.join(' x ')+' mm.\nSTL coordinates measured assuming millimetres: '+stl.dimensions.join(' x ')+'.\n'+
  'Mesh checks are diagnostic only. Inspect the STEP solid in CAD, check drawing dimensions and tolerances against it, import STL at 100% in mm, inspect mating fit, and record independent evidence before any release. No relation between STEP and PDF geometry is asserted.\n';
 files.push(['READ-ME.txt',enc.encode(readme)]);
 const manifest=await bundleManifest({id:p.id,brief:p.brief,briefRev:p.rev,output:{partNo:p.title}},files);
 return {data:zip([...files,['manifest.json',JSON.stringify({...manifest,imported:true,receipt:p.artifacts.map(({kind,receipt})=>({kind,...receipt})),meshEnvelopeMatchesEnteredNominal:p.agrees},null,2)]]),name:slug(p.title)+'-r'+slug(p.rev)+'-imported-draft.zip'};
}
