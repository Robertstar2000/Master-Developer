// Bounded, first-principles examples. Both outputs are calculations, not design releases.
const n=(x,d=4)=>Number(x.toFixed(d)).toString();
const json=(x)=>JSON.stringify(x,null,2)+'\n';
function options(values,spec){
 if(values===undefined)values={};
 if(!values||typeof values!=='object'||Array.isArray(values))throw TypeError('Pass options as a record.');
 for(const key of Object.keys(values))if(!Object.hasOwn(spec,key))throw RangeError('Unknown input: '+key);
 return Object.fromEntries(Object.entries(spec).map(([k,[d,min,max]])=>{
  const raw=Object.hasOwn(values,k)?values[k]:d;
  const valid=typeof raw==='number'||(typeof raw==='string'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw.trim()));
  const v=valid?Number(raw):NaN;
  if(!Number.isFinite(v)||v<min||v>max)throw RangeError(k+' must be between '+min+' and '+max+'.');
  return [k,v];
 }));
}
function esc(s){return String(s).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[k]));}
function diagram(title,subtitle,body){
return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 290" role="img" aria-labelledby="title desc">
<title id="title">${esc(title)}</title><desc id="desc">${esc(subtitle)}</desc>
<defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0 0L8 3L0 6Z" fill="#15506a"/></marker></defs>
<rect width="760" height="290" rx="12" fill="#f4f8fb"/>
<text x="27" y="39" font-size="23" font-weight="700">${esc(title)}</text>
<text x="27" y="64" font-size="14">${esc(subtitle)}</text>
<style>text{font-family:system-ui,sans-serif;fill:#13283a}.small{font-size:13px}.box{fill:#fff;stroke:#6694aa;stroke-width:2}.line{stroke:#15506a;stroke-width:2;fill:none;marker-end:url(#arrow)}</style>
${body}
<text x="27" y="266" class="small">SCREENING ONLY • Not a fabrication, operation, or release drawing</text>
</svg>\n`;
}
const mark='SCREENING ONLY: analytical model; no physical test, detailed design, or release.';
const asLine=(id,src,dst,m,t,h)=>[id,src,dst,m,t,h].join(',');
export function processDemo(values){
 const x=options(values,{feedAKgH:[6,0.1,50],feedBKgH:[4,0.1,50],tempAC:[20,5,60],tempBC:[36,5,60]});
 const {feedAKgH:a,feedBKgH:b,tempAC:ta,tempBC:tb}=x;
 const cp=4.18, m=a+b, t=(a*ta+b*tb)/m;
 const hA=a*cp*ta,hB=b*cp*tb,hO=m*cp*t, massResidual=a+b-m, energyResidual=hA+hB-hO;
 const massTolerance=1e-9*Math.max(1,m),energyTolerance=1e-9*Math.max(1,Math.abs(hO));
 const passMass=Math.abs(massResidual)<=massTolerance,passEnergy=Math.abs(energyResidual)<=energyTolerance;
 const tWithin=t>=Math.min(ta,tb)-1e-9&&t<=Math.max(ta,tb)+1e-9;
 if(!(passMass&&passEnergy&&tWithin))throw Error('Mass or energy balance failed its numerical closure checks.');
 const summary='Two water feeds blend to '+n(m)+' kg/h at '+n(t,2)+' °C in the ideal steady-state model.';
 const assumptions=['Water only; single liquid phase, constant heat capacity, no reaction or solids.','Perfect mixing at steady state; negligible heat exchange and mechanical work.','Enthalpy flow relative to 0 °C; no hydraulics, equipment sizing or procurement.'];
 const checks=['Mass balance closes (numerical residual '+n(massResidual,10)+' kg/h).','Energy balance closes (numerical residual '+n(energyResidual,10)+' kJ/h).','Outlet temperature lies within the inlet range.'];
 const equipment=[{tag:'MX-01',description:'Ideal water mixing junction',state:'concept only'}];
 const streams=[
  {tag:'S-01',from:'Feed A',to:'MX-01',massKgH:a,tempC:ta,enthalpyKJH:hA},
  {tag:'S-02',from:'Feed B',to:'MX-01',massKgH:b,tempC:tb,enthalpyKJH:hB},
  {tag:'S-03',from:'MX-01',to:'Outlet',massKgH:m,tempC:t,enthalpyKJH:hO}
 ];
 return {summary,checks,files:[
  ['process-flow.svg',diagram('Nonreactive water blending','Two feeds → mixing junction → balanced outlet',`
<rect class="box" x="310" y="122" width="140" height="88" rx="8"/>
<text x="380" y="158" text-anchor="middle">MX-01</text><text class="small" x="380" y="181" text-anchor="middle">Ideal mixer</text>
<path class="line" d="M30 136H302"/><path class="line" d="M30 198H302"/><path class="line" d="M450 167H714"/>
<text class="small" x="32" y="122">S-01 • ${n(a)} kg/h • ${n(ta)} °C</text>
<text class="small" x="32" y="184">S-02 • ${n(b)} kg/h • ${n(tb)} °C</text>
<text class="small" x="482" y="151">S-03 • ${n(m)} kg/h • ${n(t,2)} °C</text>`)],
  ['process-streams.csv','tag,from,to,mass_kg_h,temperature_C,enthalpy_kJ_h\n'+streams.map(s=>asLine(s.tag,s.from,s.to,s.massKgH,s.tempC,s.enthalpyKJH)).join('\n')+'\n'],
  ['process-equipment.csv','tag,description,state\n'+equipment.map(e=>[e.tag,e.description,e.state].join(',')).join('\n')+'\n'],
  ['process-balance.json',json({format:'StudioWaterBalance/1',state:'screening-only',inputs:x,cpKJkgK:cp,streams,equipment,massResidualKgH:massResidual,energyResidualKJH:energyResidual,massToleranceKgH:massTolerance,energyToleranceKJH:energyTolerance,checks,assumptions})],
  ['process-review.md',`# Water blending: process screening\n\n${mark}\n\n${summary}\n\n## Equations\n\n- m_out = m_A + m_B\n- T_out = (m_A × T_A + m_B × T_B) / m_out (same constant liquid-water heat capacity)\n- H_i = m_i × c_p × (T_i − 0 °C), with c_p = 4.18 kJ/(kg·K).\n\n## Assumptions\n\n${assumptions.map(s=>'- '+s).join('\n')}\n\n## Verification still needed\n\nCompare independently measured inlet/outlet flows and temperatures at steady state. Estimate instrument uncertainty and heat loss before interpreting agreement. The reported closure is arithmetic, not experimental.\n`]
 ]};
}

export function thermalDemo(values){
 const x=options(values,{ambientC:[23,10,40],powerW:[4,0,30],areaM2:[0.08,0.01,1],wallMm:[2,0.5,12],wallWmK:[0.2,0.05,250],insideHWm2K:[8,2,35],outsideHWm2K:[10,2,35],limitC:[55,20,90]});
 const {ambientC:ta,powerW:q,areaM2:a,wallMm:t,wallWmK:k,insideHWm2K:hi,outsideHWm2K:ho,limitC:lim}=x;
 const resistance=[{id:'R-01',label:'Inside film',kPerW:1/(hi*a)},{id:'R-02',label:'Wall conduction',kPerW:(t/1000)/(k*a)},{id:'R-03',label:'Outside film',kPerW:1/(ho*a)}];
 const total=resistance.reduce((s,r)=>s+r.kPerW,0),inside=ta+q*total;
 const outer=ta+q*resistance[2].kPerW,inner=outer+q*resistance[1].kPerW;
 const temperatures=[inside,inner,outer,ta];
 const segments=resistance.map((r,i)=>({...r,dropK:temperatures[i]-temperatures[i+1],heatW:(temperatures[i]-temperatures[i+1])/r.kPerW}));
 const residual=Math.max(...segments.map(s=>Math.abs(s.heatW-q)));
 const tolerance=1e-8*Math.max(1,q);
 if(residual>tolerance||!temperatures.every((v,i,a)=>!i||v<=a[i-1]+1e-9))throw Error('Thermal resistance calculation failed its numerical checks.');
 const exceeds=inside>lim;
 const rangeWarning=inside-ta>40||inside>85;
 const disposition=rangeWarning?'outside screening range':exceeds?'above assumed limit':'within assumed limit';
 const summary='Predicted bulk air '+n(inside,2)+' °C vs. '+n(lim)+' °C planning limit ('+disposition+'). Not a component temperature.';
 const assumptions=['One-dimensional steady heat flow through one effective wall area.','Inside and outside film coefficients are user assumptions, not measured values.','Uniform air nodes; ignores radiation, leakage, parallel paths and localized hotspots.'];
 const checks=['Series heat flow closes (numerical residual '+n(residual,10)+' W).','Temperature is non-increasing along the passive heat path.',...(exceeds?['SCREEN FAIL: predicted bulk air exceeds the entered limit.']:['Within the entered bulk-air limit in this model.']),...(rangeWarning?['OUT OF RANGE: predicted rise >40 K or bulk air >85 °C; do not rely on the fixed-film model.']:[])];
 return {summary,checks,files:[
  ['thermal-network.svg',diagram('Passive desktop enclosure','Bulk air → inside film → wall → outside film → ambient',`
<path class="line" d="M46 154H713"/>
<text class="small" x="49" y="116">Bulk air ${n(inside,2)} °C</text><text class="small" x="572" y="116">Ambient ${n(ta)} °C</text>
${segments.map((s,i)=>`<rect class="box" x="${120+179*i}" y="134" width="148" height="42" rx="7"/><text class="small" x="${194+179*i}" y="160" text-anchor="middle">${s.id} • ${n(s.kPerW,3)} K/W</text>`).join('')}
<text class="small" x="49" y="209">Heat flow ${n(q)} W • Effective area ${n(a)} m² • ${esc(disposition)}</text>`)],
  ['thermal-nodes.csv','node,temperature_C\n'+['bulk_air','inner_wall','outer_wall','ambient'].map((s,i)=>s+','+temperatures[i]).join('\n')+'\n'],
  ['thermal-resistance.csv','tag,label,resistance_K_W,temperature_drop_K,heat_flow_W\n'+segments.map(s=>[s.id,s.label,s.kPerW,s.dropK,s.heatW].join(',')).join('\n')+'\n'],
  ['thermal-screen.json',json({format:'StudioPassiveEnclosure/1',state:'screening-only',inputs:x,segments,totalKPerW:total,bulkAirC:inside,innerWallC:inner,outerWallC:outer,marginC:lim-inside,disposition,exceedsLimit:exceeds,rangeWarning,heatResidualW:residual,checks,assumptions})],
  ['thermal-review.md',`# Passive desktop enclosure thermal screening\n\n${mark}\n\n${summary}\n\n## Equations\n\n- Inside and outside convection: R = 1/(hA).\n- Wall conduction: R = L/(kA), with L in meters.\n- Bulk-air temperature: T_air = T_ambient + Q × ΣR.\n\n## Assumptions\n\n${assumptions.map(s=>'- '+s).join('\n')}\n\n## Verification still needed\n\nMeasure ambient, bulk air and component hotspots at steady state with calibrated sensors; validate varying heat loads and installation conditions. Compare real component temperatures with verified part data. No thermal safety or reliability claim.\n`]
 ]};
}
