const point=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const v3=(d,k)=>[d.getFloat32(k,true),d.getFloat32(k+4,true),d.getFloat32(k+8,true)];
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const unit=x=>{const m=Math.hypot(...x);return m?x.map(q=>q/m):[0,0,0];};
const palette=[[96,179,167],[214,172,93],[163,174,219],[177,134,203]];
export function decodeMesh(name,bytes,offset=[0,0,0]){
 if(!(bytes instanceof Uint8Array)||bytes.length<134||!point(offset))throw Error('Invalid local STL preview data.');
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength), n=v.getUint32(80,true);
 if(n<1||n>24000||84+n*50!==bytes.length)throw Error('Use a complete binary STL of at most 24,000 facets for preview.');
 const triangles=[];
 for(let i=0;i<n;i++){
  const j=84+i*50;
  const pts=[v3(v,j+12),v3(v,j+24),v3(v,j+36)].map(p=>p.map((x,k)=>x+offset[k]));
  if(pts.flat().some(x=>!Number.isFinite(x)||Math.abs(x)>1e6))throw Error('Mesh coordinates are invalid.');
  const normal=unit(cross(sub(pts[1],pts[0]),sub(pts[2],pts[0])));
  if(!normal.some(Boolean))throw Error('Degenerate facet in mesh preview.');
  triangles.push({vertices:pts,normal});
 }
 return {name,triangles};
}
export function meshViewData(parts){
 if(!parts.length||parts.length>4||parts.reduce((n,p)=>n+p.triangles.length,0)>26000)throw Error('Preview supports up to four bounded STL parts.');
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(const part of parts)for(const face of part.triangles)for(const p of face.vertices)for(let i=0;i<3;i++){
  lo[i]=Math.min(lo[i],p[i]);hi[i]=Math.max(hi[i],p[i]);
 }
 return {parts,center:lo.map((x,i)=>(x+hi[i])/2),sizes:hi.map((x,i)=>Number((x-lo[i]).toFixed(4)))};
}
function rotate(p,yaw,pitch){
 const a=Math.cos(yaw),b=Math.sin(yaw),c=Math.cos(pitch),d=Math.sin(pitch);
 const x=a*p[0]-b*p[1], y=b*p[0]+a*p[1],z=p[2];
 return [x,c*y-d*z,d*y+c*z];
}
export function projectMeshes(model,{yaw=-.7,pitch=.95,zoom=1,explode=false,width=700,height=390}={}){
 const base=Math.max(1,Math.hypot(...model.sizes)),scale=.88*Math.min(width,height)/base*zoom;
 const light=unit([-.3,-.5,1]);
 const result=[];
 for(const [i,part] of model.parts.entries()){
  const rgb=palette[i%palette.length];
  for(const f of part.triangles){
   const n=rotate(f.normal,yaw,pitch);
   // Outward orientation is screened at export. Cull rear-facing facets.
   if(n[2]<=0)continue;
   const verts=f.vertices.map(q=>{
    const p=sub(q,model.center);if(explode&&i)p[2]+=base*.15*i;
    return rotate(p,yaw,pitch);
   });
   const l=.47+.53*Math.max(0,dot(n,light));
   result.push({points:verts.map(([x,y])=>[width/2+scale*x,height/2-scale*y]),z:verts.reduce((s,v)=>s+v[2],0)/3,color:'rgb('+rgb.map(x=>Math.round(x*l)).join(',')+')'});
  }
 }
 return result.sort((a,b)=>a.z-b.z);
}
export function wireMeshPreview(root,model){
 const canvas=root.querySelector('canvas');
 if(!canvas)return;
 let yaw=-.7,pitch=.95,zoom=1,explode=false,drag=null;
 const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)return;
 const redraw=()=>{
  const d=Math.min(2,globalThis.devicePixelRatio||1),width=Math.max(200,canvas.clientWidth),height=Math.max(180,canvas.clientHeight);
  canvas.width=Math.round(width*d);canvas.height=Math.round(height*d);ctx.setTransform(d,0,0,d,0,0);
  ctx.fillStyle='#102022';ctx.fillRect(0,0,width,height);
  ctx.lineWidth=.35;ctx.strokeStyle='#10202235';
  for(const f of projectMeshes(model,{width,height,zoom,yaw,pitch,explode})){
   ctx.beginPath();f.points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
   ctx.fillStyle=f.color;ctx.fill();ctx.stroke();
  }
 };
 canvas.onpointerdown=e=>{if(e.button!==0)return;drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);};
 canvas.onpointermove=e=>{if(!drag)return;yaw+=(e.clientX-drag[0])*.012;pitch=Math.max(-3.14,Math.min(3.14,pitch+(e.clientY-drag[1])*.012));drag=[e.clientX,e.clientY];redraw();};
 canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;};
 root.querySelectorAll('[data-mesh-view]').forEach(b=>b.onclick=()=>{
  const k=b.dataset.meshView;
  if(k==='top'){yaw=0;pitch=0;}
  if(k==='iso'){yaw=-.7;pitch=.95;zoom=1;explode=false;}
  if(k==='side'){yaw=0;pitch=Math.PI/2;}
  if(k==='near')zoom=Math.min(2,zoom*1.18);
  if(k==='far')zoom=Math.max(.44,zoom/1.18);
  if(k==='explode'){explode=!explode;b.setAttribute('aria-pressed',String(explode));}
  if(k==='iso'){const b0=root.querySelector('[data-mesh-view="explode"]');b0?.setAttribute('aria-pressed','false');}
  redraw();
 });
 const obs=typeof ResizeObserver==='function'?new ResizeObserver(redraw):null;obs?.observe(canvas);redraw();
 return ()=>obs?.disconnect();
}
