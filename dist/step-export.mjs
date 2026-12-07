import {geometry} from './drawings.mjs';

const f=n=>{
 if(!Number.isFinite(n))throw Error('STEP requires finite millimetre coordinates.');
 const v=Number(n.toPrecision(15));
 const [m,e]=String(v).toUpperCase().split('E');
 return (m.includes('.')?m:m+'.')+(e?'E'+e:'');
};
const quote=s=>"'"+String(s??'').replace(/[^ -~]/g,'_').slice(0,100).replace(/'/g,"''")+"'";
export function step(drawing){
 const {w,h,t,holes}=geometry(drawing?.part);
 const out=[],add=s=>{out.push(s);return '#'+out.length;};
 const vec=v=>'('+v.map(f).join(',')+')';
 const point=v=>add("CARTESIAN_POINT('',"+vec(v)+')');
 const dir=v=>add("DIRECTION('',"+vec(v)+')');
 const axis=(p,n=[0,0,1],x=[1,0,0])=>add("AXIS2_PLACEMENT_3D('',"+[point(p),dir(n),dir(x)].join(',')+')');
 const vertex=xyz=>{const p=point(xyz);return {p,xyz,v:add("VERTEX_POINT('',"+p+')')};};
 const edge=(a,b,curve)=>add("EDGE_CURVE('',"+[a.v,b.v,curve,'.T.'].join(',')+')');
 function line(a,b){
  const delta=b.xyz.map((q,i)=>q-a.xyz[i]),m=Math.hypot(...delta);
  const vector=add("VECTOR('',"+dir(delta.map(x=>x/m))+",1.)");
  return edge(a,b,add("LINE('',"+a.p+','+vector+')'));
 }
 const orient=(e,forward=true)=>add("ORIENTED_EDGE('',*,*,"+e+','+(forward?'.T.':'.F.')+')');
 const bound=(rows,outer=true,sense=true)=>{
  const loop=add("EDGE_LOOP('',("+rows.map(x=>Array.isArray(x)?orient(...x):orient(x)).join(',')+'))');
  return add((outer?'FACE_OUTER_BOUND':'FACE_BOUND')+"('',"+loop+','+(sense?'.T.':'.F.')+')');
 };
 const face=(bounds,surface,sense=true)=>add("ADVANCED_FACE('',("+bounds.join(',')+'),'+surface+','+(sense?'.T.':'.F.')+')');
 const plane=(p,n,x)=>add("PLANE('',"+axis(p,n,x)+')');
 const [bot,top]=[0,t].map(z=>[[0,0,z],[w,0,z],[w,h,z],[0,h,z]].map(vertex));
 const [b,u]=[bot,top].map(v=>v.map((a,i)=>line(a,v[(i+1)%4])));
 const z=bot.map((a,i)=>line(a,top[i]));
 const bH=[],uH=[],wall=[];
 for(const {x,y,d} of holes){
  const radius=d/2,a=vertex([x+radius,y,0]),c=vertex([x+radius,y,t]);
  const bAxis=axis([x,y,0]),uAxis=axis([x,y,t]);
  const ringB=edge(a,a,add("CIRCLE('',"+bAxis+','+f(radius)+')'));
  const ringU=edge(c,c,add("CIRCLE('',"+uAxis+','+f(radius)+')'));
  const seam=line(a,c);
  bH.push(bound([[ringB,false]],false,false));
  uH.push(bound([[ringU,false]],false,true));
  wall.push(face([bound([[ringU,false],[seam,false],ringB,seam],true,false)],
    add("CYLINDRICAL_SURFACE('',"+bAxis+','+f(radius)+')'),false));
 }
 const faces=[];
 faces.push(face([bound([[b[3],false],[b[2],false],[b[1],false],[b[0],false]]),...bH],plane([0,0,0]),false));
 faces.push(face([bound(u),...uH],plane([0,0,t])));
 for(let i=0;i<4;i++){
  const j=(i+1)%4;
  const normals=[[0,-1,0],[1,0,0],[0,1,0],[-1,0,0]];
  faces.push(face([bound([b[i],z[j],[u[i],false],[z[i],false]])],plane(bot[i].xyz,normals[i],[0,0,1])));
 }
 const shell=add("CLOSED_SHELL('',("+[...faces,...wall].join(',')+'))');
 const id=quote(drawing.partNo||'WORKBENCH-DRAFT'), title=quote(drawing.title||'Fixture draft');
 const solid=add('MANIFOLD_SOLID_BREP('+id+','+shell+')');
 const length=add('(LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.))');
 const angle=add('(NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.))');
 const stereo=add('(NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT())');
 const uncertainty=add("UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-7),"+length+",'distance_accuracy_value','modeling precision')");
 const g=add("(GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT(("+uncertainty+")) GLOBAL_UNIT_ASSIGNED_CONTEXT(("+[length,angle,stereo].join(',')+")) REPRESENTATION_CONTEXT('','3D'))");
 const product=add("ADVANCED_BREP_SHAPE_REPRESENTATION('',("+axis([0,0,0])+','+solid+'),'+g+')');
 const context=add("APPLICATION_CONTEXT('core data for automotive mechanical design processes')");
 add("APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,"+context+')');
 const pc=add("PRODUCT_CONTEXT('',"+context+",'mechanical')");
 const p=add('PRODUCT('+id+','+title+",'Draft, not released',("+pc+'))');
 add("PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,("+p+'))');
 const formation=add("PRODUCT_DEFINITION_FORMATION('','',"+p+')');
 const dc=add("PRODUCT_DEFINITION_CONTEXT('part definition',"+context+",'design')");
 const definition=add("PRODUCT_DEFINITION('design','',"+formation+','+dc+')');
 add('SHAPE_DEFINITION_REPRESENTATION('+add("PRODUCT_DEFINITION_SHAPE('','',"+definition+')')+','+product+')');
 const date=String(drawing.at??'').match(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/)?.[0]??'1970-01-01T00:00:00';
 return "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('Design Loop Workbench draft solid'),'2;1');\nFILE_NAME("+id+","+quote(date)+",(''),(''),'Design Loop Workbench','Design Loop Workbench','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n"+
  out.map((s,i)=>'#'+(i+1)+' = '+s+';').join('\n')+"\nENDSEC;\nEND-ISO-10303-21;\n";
}
