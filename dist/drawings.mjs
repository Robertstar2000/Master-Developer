import {add,findRow,latest,number,required} from './studio.mjs';
import earcut from './earcut.mjs';
const xml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const round=n=>Number(Number(n).toFixed(4));
const norm=v=>{const l=Math.hypot(...v);return l?v.map(x=>x/l):v;};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const diff=(a,b)=>a.map((x,i)=>x-b[i]);
export function plate(v){
 const w=number(v.w,'width (mm)',5,2000),h=number(v.h,'depth (mm)',5,2000),t=number(v.t,'thickness (mm)',0.5,2000),tol=number(v.tol,'general tolerance (mm)',0.001,3),web=number(v.web,'minimum web (mm)',0.1,100);
 const holes=String(v.holes||'').split(/\r?\n/).filter(x=>x.trim()).map(line=>{const p=line.trim().split(/[ ,;]+/);if(p.length!==3)throw Error('Use x, y, diameter (mm) per hole.');return {x:number(p[0],'hole X',0,w),y:number(p[1],'hole Y',0,h),d:number(p[2],'hole diameter',1,Math.min(w,h))}});
 if(holes.length>16)throw Error('Up to 16 through holes are supported.');
 for(const [i,a] of holes.entries()){
  if(Math.min(a.x,w-a.x,a.y,h-a.y)-a.d/2<web+2*tol)throw Error('Hole '+(i+1)+' leaves insufficient edge material at entered tolerance.');
  for(const b of holes.slice(0,i))if(Math.hypot(a.x-b.x,a.y-b.y)-(a.d+b.d)/2<web+3*tol)throw Error('Insufficient web between holes at entered tolerance.');
 }
 return {w,h,t,tol,web,holes};
}
export function saveDrawing(s,v){
 const part=plate(v);
 if(v.requirement)findRow(s,'requirements',v.requirement);
 return add(s,'drawings',{title:required(v.title,'drawing title',54),partNo:required(v.partNo,'part number',36),material:required(v.material,'material',80),body:required(v.body,'drawing notes',350),requirement:v.requirement||null,stage:'engineer',part},v.previous);
}
export function geometry(p){
 if(!p||!Array.isArray(p.holes))throw Error('Drawing geometry missing.');
 return plate({...p,holes:p.holes.map(x=>[x.x,x.y,x.d].join(',')).join('\n')});
}
export function svg(d){
 const {w,h,t,tol,holes}=geometry(d.part);
 const sc=Math.min(244/(w+t*0.35+40),136/(h+t+32));
 const W=w*sc,H=h*sc,T=t*sc,x=38,y=26,base=y+H+21,right=x+W+18;
 const rect=(a,b,c,e)=>'<rect x="'+a+'" y="'+b+'" width="'+c+'" height="'+e+'"/>';
 const line=(a,b,c,e,cls='')=>'<line x1="'+a+'" y1="'+b+'" x2="'+c+'" y2="'+e+'"'+(cls?' class="'+cls+'"':'')+'/>';
 const label=(a,b,text)=>'<text x="'+a+'" y="'+b+'">'+xml(text)+'</text>';
 const dim=(a,b,c,e,text,tx,ty)=>line(a,b,c,e,'dim')+label(tx,ty,text);
 const fs=holes.map((a,i)=>{const X=x+a.x*sc,Y=y+(h-a.y)*sc,R=a.d*sc/2;return '<circle cx="'+X+'" cy="'+Y+'" r="'+R+'"/>'+line(X-R-2,Y,X+R+2,Y,'center')+line(X,Y-R-2,X,Y+R+2,'center')+label(X+R+1,Y-R,'H'+(i+1));}).join('');
 const hidden=holes.map(a=>[-1,1].map(sign=>{const dx=x+(a.x+sign*a.d/2)*sc,sx=right+(a.y+sign*a.d/2)*sc;return line(dx,base,dx,base+T,'hidden')+line(sx,base,sx,base+T,'hidden');}).join('')).join('');
 const notes=String(d.body).match(/.{1,79}(\s+|$)|.{1,79}/g)||[];
 return '<?xml version="1.0" encoding="utf-8"?><svg xmlns="http://www.w3.org/2000/svg" width="420mm" height="297mm" viewBox="0 0 420 297" role="img" aria-labelledby="dt"><title id="dt">'+xml(d.title)+'</title><defs><marker id="arrow" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto-start-reverse"><path d="M0 0L4 2 0 4Z" fill="#334155"/></marker></defs><style>rect,circle,line{fill:none;stroke:#172533;stroke-width:.36}text{fill:#142331;font:3.6px sans-serif}.dim{marker-start:url(#arrow);marker-end:url(#arrow);stroke:#52677b}.hidden,.center{stroke-dasharray:2 1;stroke:#657689;stroke-width:.25}.center{stroke-dasharray:3 1 1 1}</style><rect x="7" y="7" width="406" height="283"/>'+label(12,15,'ENGINEERING DRAWING  /  THIRD-ANGLE  /  mm  /  DO NOT SCALE')+rect(x,y,W,H)+fs+rect(x,base,W,T)+rect(right,base,H,T)+hidden+
 label(x,y-2,'TOP')+label(x,base-2,'FRONT')+label(right,base-2,'RIGHT')+
 dim(x,base+T+6,x+W,base+T+6,w,x+W/2-4,base+T+5)+dim(x-6,y,x-6,y+H,h,x-17,y+H/2)+dim(right+H+4,base,right+H+4,base+T,t,right+H+6,base+T+3)+
 label(12,194,'Hole coordinates from lower left in TOP, through thickness. General linear tolerance ±'+tol+' mm.')+
 holes.map((a,i)=>label(12+(i%4)*99,201+Math.floor(i/4)*6,'H'+(i+1)+'   X '+a.x+'  Y '+a.y+'  Ø '+a.d)).join('')+
 notes.slice(0,6).map((n,i)=>label(12,229+i*5,n.trim())).join('')+
 line(7,264,413,264)+line(270,264,270,290)+label(12,273,d.title)+label(12,281,'Part '+d.partNo+'  |  Material: '+d.material)+label(275,273,'REV '+d.rev+'   |   DRAFT — NOT RELEASED')+label(275,281,'Sheet 1 of 1  ·  '+String(d.at||'').slice(0,10))+'</svg>';
}
const dxfText=s=>String(s).replace(/[\r\n]/g,' ').replace(/[^\x20-\x7e]/g,'?');
export function dxf(d){
 const {w,h,t,holes}=geometry(d.part), db=[], push=(...a)=>db.push(...a);
 const line=(layer,a,b,c,e)=>push(0,'LINE',8,layer,10,a,20,b,30,0,11,c,21,e,31,0);
 const box=(x,y,w,h)=>{line('OBJECT',x,y,x+w,y);line('OBJECT',x+w,y,x+w,y+h);line('OBJECT',x+w,y+h,x,y+h);line('OBJECT',x,y+h,x,y);};
 const txt=(x,y,t)=>push(0,'TEXT',8,'NOTES',10,x,20,y,30,0,40,3,1,dxfText(t));
 push(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'TABLES',0,'TABLE',2,'LAYER',70,3);
 for(const [n,c] of [['OBJECT',7],['HIDDEN',8],['NOTES',3]])push(0,'LAYER',2,n,70,0,62,c,6,'CONTINUOUS');
 push(0,'ENDTAB',0,'ENDSEC',0,'SECTION',2,'ENTITIES');
 box(0,0,w,h);box(0,-t-20,w,t);box(w+20,-t-20,h,t);
 holes.forEach((a,i)=>{push(0,'CIRCLE',8,'OBJECT',10,a.x,20,a.y,30,0,40,a.d/2);for(const k of [-1,1]){const x=a.x+k*a.d/2,y=w+20+a.y+k*a.d/2;line('HIDDEN',x,-t-20,x,-20);line('HIDDEN',y,-t-20,y,-20);}txt(0,-t-44-i*4,'H'+(i+1)+' X '+a.x+' Y '+a.y+' DIA '+a.d+' THRU');});
 txt(0,h+6,'TOP  |  '+d.title+'  | '+d.partNo+' R'+d.rev);txt(0,-t-26,'FRONT');txt(w+20,-t-26,'RIGHT');txt(0,-t-36,'MM | '+w+' x '+h+' x '+t+' | +/- '+d.part.tol+' | '+d.material+' | DRAFT');
 push(0,'ENDSEC',0,'EOF');return db.join('\n')+'\n';
}
export function mesh(p){
 const {w,h,t,holes}=geometry(p);
 const poly=[[[0,0],[w,0],[w,h],[0,h]],...holes.map(a=>Array.from({length:64},(_,i)=>{const theta=-2*Math.PI*i/64;return [a.x+a.d/2*Math.cos(theta),a.y+a.d/2*Math.sin(theta)].map(round);}))];
 const points=poly.flat(), hs=[];let next=poly[0].length;
 for(const ring of poly.slice(1)){hs.push(next);next+=ring.length;}
 const f=earcut(points.flat(),hs), tri=[];
 const point=(n,z)=>[...points[n],z];
 for(let j=0;j<f.length;j+=3){
  const a=f[j],b=f[j+1],c=f[j+2];
  const sign=cross(diff(point(b,0),point(a,0)),diff(point(c,0),point(a,0)))[2];
  if(sign===0)continue;
  const [B,C]=sign>0?[b,c]:[c,b];tri.push([point(a,t),point(B,t),point(C,t)],[point(a,0),point(C,0),point(B,0)]);
 }
 for(const ring of poly)for(let j=0;j<ring.length;j++){const a=ring[j],b=ring[(j+1)%ring.length];tri.push([[...a,0],[...b,0],[...b,t]],[[...a,0],[...b,t],[...a,t]]);}
 return tri;
}
export function stl(d){
 const tri=mesh(d.part),data=new ArrayBuffer(84+tri.length*50),u=new DataView(data);
 const head=new TextEncoder().encode('Design Loop draft / mm / '+d.partNo);new Uint8Array(data).set(head.slice(0,80));u.setUint32(80,tri.length,true);
 let offset=84;for(const t of tri){for(const n of [...norm(cross(diff(t[1],t[0]),diff(t[2],t[0]))),...t.flat()]){u.setFloat32(offset,n,true);offset+=4;}offset+=2;}return data;
}
export function designDocument(s,v){
 return add(s,'packages',{title:required(v.title,'document title',200),body:required(v.body,'design rationale and scope'),interfaces:required(v.interfaces,'interface definitions'),limits:required(v.limits,'open limits and assumptions'),stage:'engineer',references:{requirements:latest(s,'requirements').map(x=>x.id),verification:latest(s,'requirements').map(r=>(s.studio?.verification||[]).filter(v=>v.requirement===r.id).at(-1)?.id).filter(Boolean),drawings:latest(s,'drawings').map(x=>x.id),trades:latest(s,'trades').map(x=>x.id),decisions:latest(s,'decisions').map(x=>x.id),risks:latest(s,'risks').map(x=>x.id)}},v.previous);
}
const section=(k,items)=>'## '+k+'\n\n'+(items.length?items.join('\n\n'):'Not recorded.')+'\n\n';
export function documentMarkdown(s,d){
 const p=d.references??{};
 const grab=(k,f)=>(s.studio?.[k]||[]).filter(x=>p[k]?.includes(x.id)).map(f);
 return '# '+d.title+'\n\nDraft for review · Revision '+d.rev+' · '+d.at+'\n\n'+section('Scope and rationale',[d.body])+section('Interfaces',[d.interfaces])+section('Limitations and assumptions',[d.limits])+
 section('Requirements',grab('requirements',r=>'- '+r.title+' r'+r.rev+' ['+r.id+']: '+r.body+' (source: '+r.source+')'))+
 section('Verification records',grab('verification',r=>'- '+r.title+' · '+r.method+' · '+r.result+' · '+r.requirement+' · '+r.source+' · reviewer '+(r.reviewer||'unassigned')+' · '+r.body))+
 section('Drawings',grab('drawings',r=>'- '+r.partNo+' r'+r.rev+' '+r.title+' ['+r.id+'] · '+JSON.stringify(r.part)))+
 section('Trades',grab('trades',r=>'- '+r.title+' · '+r.a+': '+r.aScore+' / '+r.b+': '+r.bScore+' · '+r.body))+
 section('Decisions',grab('decisions',r=>'- '+r.title+' r'+r.rev+' · '+r.status+' · '+r.body+' · '+r.source))+
 section('Risks',grab('risks',r=>'- '+r.title+' r'+r.rev+' · '+r.status+' · '+r.score+'/25 · '+r.owner+' · '+r.body));
}
export function documentHTML(s,d){return '<!doctype html><html lang="en"><meta charset="utf-8"><title>'+xml(d.title)+'</title><style>body{max-width:55rem;margin:3rem auto;font:16px/1.6 system-ui;padding:1rem;color:#18232d}pre{white-space:pre-wrap}h1,h2{break-after:avoid} @media print{body{margin:0}}</style>'+documentMarkdown(s,d).split('\n\n').map(x=>x.startsWith('## ')?'<h2>'+xml(x.slice(3))+'</h2>':x.startsWith('# ')?'<h1>'+xml(x.slice(2))+'</h1>':'<pre>'+xml(x)+'</pre>').join('')+'</html>';}
