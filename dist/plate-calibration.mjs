// Deterministic, local point mapping for one planar face. Not a photogrammetry claim.
const num=(x,min,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
const p2=x=>Array.isArray(x)&&x.length===2&&x.every(y=>num(y,0,1));
const len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const plus=(a,b)=>[a[0]+b[0],a[1]+b[1]];
const avg=(a,b)=>plus(a,b).map(x=>x/2);
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const signedPolygon=q=>q.reduce((t,p,i)=>t+cross(p,q[(i+1)%q.length]),0)/2;
const r4=x=>Number(x.toFixed(4));
function solve(M){
 for(let i=0;i<8;i++){
  let k=i;
  for(let j=i+1;j<8;j++)if(Math.abs(M[j][i])>Math.abs(M[k][i]))k=j;
  [M[i],M[k]]=[M[k],M[i]];
  const d=M[i][i];if(Math.abs(d)<1e-9)throw Error('The four corner picks do not define a stable plane.');
  for(let j=i;j<=8;j++)M[i][j]/=d;
  for(let k=0;k<8;k++)if(k!==i){const v=M[k][i];for(let j=i;j<=8;j++)M[k][j]-=v*M[i][j];}
 }
 return M.map(x=>x[8]);
}
export function planarTransform(corners,{widthMm,depthMm,imageWidth,imageHeight}){
 if(!num(widthMm,5,2000)||!num(depthMm,5,2000)||!num(imageWidth,160,8192)||!num(imageHeight,160,8192))throw Error('Use a clear image at least 160 pixels in each direction, and trusted plate width and depth in mm.');
 if(!Array.isArray(corners)||corners.length!==4||!corners.every(p2)||Math.abs(signedPolygon(corners))<.04)throw Error('Pick four separated corners on the same face in the labeled order.');
 const sign=Math.sign(signedPolygon(corners));
 for(let i=0;i<4;i++){
  const a=corners[i],b=corners[(i+1)%4],c=corners[(i+2)%4];
  if(Math.sign(cross(sub(b,a),sub(c,b)))!==sign||len(a,b)<.06)throw Error('Pick the corners around one convex face without crossing edges.');
 }
 const target=[[0,0],[1,0],[1,1],[0,1]];
 const M=corners.flatMap(([x,y],i)=>{const [u,v]=target[i];return [[x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v]];});
 const [a,b,c,d,e,f,g,h]=solve(M);
 const w=([x,y])=>1+g*x+h*y;
 const ws=corners.map(w).map(Math.abs);
 if(ws.some(x=>!Number.isFinite(x)||x<.06)||Math.max(...ws)/Math.min(...ws)>8)throw Error('Image perspective is too oblique for this planar mapping. Use a squarer view.');
 function toMm([x,y]){
  const q=w([x,y]);if(!Number.isFinite(q)||Math.abs(q)<1e-8)throw Error('Projection is unstable at that mark.');
  return [((a*x+b*y+c)/q)*widthMm,((d*x+e*y+f)/q)*depthMm];
 }
 const nominal=target.map(([x,y])=>[widthMm*x,depthMm*y]);
 if(corners.some((p,i)=>len(toMm(p),nominal[i])>.001))throw Error('Corner residual exceeds the local solver tolerance.');
 return {toMm,coefficients:[a,b,c,d,e,f,g,h,1],perspectiveRatio:r4(Math.max(...ws)/Math.min(...ws)),imageWidth,imageHeight};
}
export function mapPlateImage({corners,marks,inputs,nominalHoles=[]}){
 const cal=planarTransform(corners,inputs);
 if(!Array.isArray(marks)||marks.length>16||!marks.every(a=>Array.isArray(a)&&a.length===4&&a.every(p2)))throw Error('Mark four opposite points on each visible through opening.');
 const candidates=marks.map((q,i)=>{
  const p=q.map(cal.toMm),[left,right,near,far]=p;
  if(p.some(([x,y])=>x<0||x>inputs.widthMm||y<0||y>inputs.depthMm))throw Error('Opening '+(i+1)+' has an edge outside the calibrated face.');
  const u=sub(right,left),v=sub(far,near),one=len(right,left),two=len(far,near), d=(one+two)/2;
  if(Math.min(one,two)<.4)throw Error('Opening '+(i+1)+' is too small to map reliably.');
  if(u[0]<=0||v[1]<=0)throw Error('For opening '+(i+1)+', pick −X, +X, −Y and +Y edge points in that order.');
  const cx=avg(left,right),cy=avg(near,far),center=avg(cx,cy);
  const delta=len(cx,cy),anisotropy=Math.abs(one-two)/d,angle=Math.abs(dot(u,v)/(one*two));
  if(anisotropy>.3||delta>Math.max(.6,.22*d)||angle>.45)throw Error('Opening '+(i+1)+' marks do not support a circular, coplanar opening. Re-pick both diameters.');
  const pixel=2*Math.max(...[0,1].map(j=>len(cal.toMm(q[0].map((x,k)=>x+(k===j?1/(j?cal.imageHeight:cal.imageWidth):0))),left)));
  const uncertainty=Math.max(pixel,Math.abs(one-two)/2,delta);
  const nearNominal=nominalHoles.length?nominalHoles.map(x=>({i:nominalHoles.indexOf(x)+1,delta:Math.hypot(center[0]-x.x,center[1]-x.y),diameterError:Math.abs(d-x.d)})).sort((a,b)=>a.delta-b.delta)[0]:null;
  return {id:'P'+(i+1),x:r4(center[0]),y:r4(center[1]),diameter:r4(d),disagreementMm:r4(uncertainty),nearestNominal:nearNominal?{index:nearNominal.i,centerDifferenceMm:r4(nearNominal.delta),diameterDifferenceMm:r4(nearNominal.diameterError)}:null};
 });
 return {format:'StudioPlanarFeatureMap/1',coordinateConvention:'X right from lower-left datum; Y up from bottom edge; millimeters',sourceRole:'Image feature proposals only; trusted nominal plate width and depth establish scale.',perspectiveRatio:cal.perspectiveRatio,imageWidth:cal.imageWidth,imageHeight:cal.imageHeight,corners,marks,candidates,
  limitation:'Pick spread is a screening indicator, not a tolerance or uncertainty certification. Perspective, lens distortion, shadow and model-generated styling can produce additional error.'};
}
