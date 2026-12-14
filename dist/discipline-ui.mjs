import {instrumentDraft,INSTRUMENT_FIELDS} from './discipline-instrument.mjs';
import {calibrationPanel} from './studio-calibration-ui.mjs';
import {enclosureDraft,ENCLOSURE_FIELDS} from './discipline-enclosure.mjs';
import {rcFilterDraft,RC_FILTER_FIELDS} from './discipline-rc-filter.mjs';
import {lanes,nextAction,plateDrawing,briefPlate,conceptSketch,imageData,checkPlateBrief,mechanicalPackage,plateScad,isMechanical,imageDataOrNull} from './discipline-loop.mjs';
import {bracketDraft,BRACKET_FIELDS} from './discipline-bracket.mjs';
import {electricalDemo} from './discipline-electrical.mjs';
import {processDemo,thermalDemo} from './discipline-process.mjs';

export const configs={
 instrument:INSTRUMENT_FIELDS,
 bracket:BRACKET_FIELDS,
 enclosure:ENCLOSURE_FIELDS,
 filter:Object.entries(RC_FILTER_FIELDS).map(([k,v])=>[k,({inputV:'Input step',resistanceOhm:'Series resistor',capacitanceNf:'Shunt capacitance',resistorTolerancePct:'Resistor tolerance',capacitorTolerancePct:'Capacitor tolerance',loadOhm:'External load',frequencyHz:'Frequency of interest',stepTimeMs:'Step observation time'})[k]+' ('+v.unit+')',v.default??'']),
 electrical:[['inputV','DC input (V, 0–5)',5],['r1Ohm','Top resistor R1 (Ω)',10000],['r2Ohm','Bottom resistor R2 (Ω)',10000],['resistorTolerancePct','Resistor tolerance (%)',1],['loadOhm','Optional external load (Ω)','']],
 process:[['feedAKgH','Feed A (kg/h)',6],['feedBKgH','Feed B (kg/h)',4],['tempAC','Feed A (°C)',20],['tempBC','Feed B (°C)',36],['feedAUncertaintyPct','Feed A flow uncertainty (%)',2],['feedBUncertaintyPct','Feed B flow uncertainty (%)',2],['tempAUncertaintyC','Feed A temperature uncertainty (°C)',.5],['tempBUncertaintyC','Feed B temperature uncertainty (°C)',.5],['targetMinC','Minimum target outlet (°C)',24],['targetMaxC','Maximum target outlet (°C)',30]],
 thermal:[['ambientC','Ambient (°C)',23],['powerW','Heat load (W)',4],['areaM2','Effective area (m²)',.1],['wallMm','Wall (mm)',3],['wallWmK','Conductivity (W/m·K)',.2],['insideHWm2K','Inside convection (W/m²·K)',6],['outsideHWm2K','Outside convection (W/m²·K)',10],['limitC','Temperature limit (°C)',50],['thermalMassKg','Effective thermal mass (kg)',.25],['thermalCpJkgK','Effective specific heat (J/kg·K)',750],['durationMin','Transient observation window (min)',60],['initialC','Initial internal temperature (°C, optional)',''],['powerUncertaintyPct','Heat load uncertainty (%)',10],['filmUncertaintyPct','Convection uncertainty (%)',20],['ambientUncertaintyC','Ambient uncertainty (°C)',1]]
};
export const basic=(lane,o)=>lane==='instrument'?instrumentDraft(o):lane==='electrical'?electricalDemo(o):lane==='filter'?rcFilterDraft(o):lane==='enclosure'?enclosureDraft(o):lane==='process'?processDemo(o):lane==='bracket'?bracketDraft(o):thermalDemo(o);
export function adapterOutput(run){
 if(run.lane==='mechanical')return mechanicalPackage(run);
 const out=basic(run.lane,run.inputs);
 if(['bracket','enclosure'].includes(run.lane)&&run.image){
  const ref=imageDataOrNull(run.image);
  out.files=[[('00-concept.'+ref.ext),ref.bytes],...out.files,['00-visual-mapping.json',JSON.stringify({source:run.imageSource,analysis:run.visual,policy:'Image is not a dimensional source.'},null,2)]];
 }
 return out;
}
export async function packet(run){
 const out=await adapterOutput(run);
 const journal=run.log.map(x=>x.label+': '+x.result).join('\n');
 return {...out,files:[...out.files,['STUDIO-README.md','# Design Loop Studio draft\n\n'+out.summary+'\n\nNo physical verification, purchasing or fabrication release.\n\n## Checks\n'+out.checks.map(x=>'- '+x).join('\n')+'\n\n## Handoffs\n'+journal+'\n']]};
}
export function recommendation(brief){
 const s=brief?.briefSnapshot??{};
 if(Object.hasOwn(lanes,s.workflowAdapter??''))return s.workflowAdapter;
 if(s.loopType==='plate')return 'mechanical';
 const d=String(s.discipline||'').toLowerCase();
 if(/electr|electron/.test(d))return 'electrical';
 if(/thermal/.test(d))return 'thermal';
 if(/chemical|process/.test(d))return 'process';
 return null;
}
export function display(run,brief,h,opt){
 const {S,b,act,form,choose,fld,card}=h;
 if(!brief)return card('Engineering workflows','<p>Save a design brief to attach engineering records to its requirements. Or open a separate fictional workspace to try a complete example.</p><div class="actions">'+act('Open design brief','stage','brief')+b('Try mechanical sample','chain-sample','outline')+'</div>');
 if(!run){
  const lead=recommendation(brief);
  const plateOK=Boolean(briefPlate(brief.briefSnapshot));
  const choices=Object.entries(lanes).map(([k,v])=>[k,v.label+(k==='electrical'?' · passive example':'')]);
  return card('Run a discipline workflow','<p>Choose a workflow for this brief. Each handoff is linked to the brief and the next step is recommended automatically. YOLO advances through reversible draft steps, never approving a release or sending files to a supplier.</p>'+
   (lead?'<p class="result">Recommended: '+S(lanes[lead].label)+', based on this brief.</p>':'')+
   form('chain-open',choose('lane','Discipline workflow',choices,lead||'mechanical')+choose('mode','Run mode',[['guided','Guided · stop at each handoff'],['yolo','YOLO · run draft steps to completion']],'guided')+b('Set up workflow'))+
   '<p class="tiny">'+(plateOK?'Mechanical uses the current bounded plate dimensions.':'The flat-plate adapter needs the saved plate dimensions. Bracket and enclosure use their own controlled inputs; for other shapes use manual CAD import.')+' Electrical supports bounded passive boards; process and thermal are numerical screens.</p><div class="actions">'+b('Try mechanical sample','chain-sample','outline')+'</div>');
 }
 const n=nextAction(run),lane=lanes[run.lane],index=n.index??run.log.length,setup=run.status==='setup',working=run.status==='running';
 const timeline='<ol class="chain-timeline">'+lane.stages.map(([s,why],i)=>'<li '+(i===index?'aria-current="step"':'')+'><strong>'+S(s)+'</strong><span>'+S(run.log[i]?.result||(i===index?'Next: '+why:why))+'</span></li>').join('')+'</ol>';
 const mode=run.mode==='yolo'?'YOLO':'Guided';
 let controls='', preview='';
 if(setup){
  const inputs=configs[run.lane]??[];
  controls=form('chain-config',inputs.map(([name,label,value])=>fld(name,label,run.inputs[name]??value,{type:'number',req:value!==''})).join('')+
   (['electrical','filter'].includes(run.lane)?'<p>These adapters design bounded passive low-voltage topologies, not arbitrary circuits. Review loading, resistor selection and test plan.</p>':'')+
   (run.lane==='mechanical'?'<p>Dimensions come from the saved plate brief: '+S([run.inputs.w,run.inputs.h,run.inputs.t].join(' × '))+' mm. Images supply visual intent only.</p>':'')+
   (isMechanical(run.lane)&&opt.model?'<label class="check"><input type="checkbox" name="generate"> Generate one billed AI image at start (generic prompt and hole count only)</label>':'')+
   b('Start '+mode+' workflow'))+b('Choose a different workflow','chain-reset','outline');
 }
 if(isMechanical(run.lane)&&!setup){
  const visual=run.image?'Concept reference · not to scale':'Local schematic sketch · not to scale';
  try{const url=run.image?imageData(run.image).url:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(run.lane==='enclosure'?enclosureDraft(run.inputs).files.find(([name])=>name==='00-enclosure-assembled.svg')?.[1]:run.lane==='bracket'?bracketDraft(run.inputs).files.find(([name])=>name==='00-bracket-isometric.svg')?.[1]:conceptSketch(plateDrawing(run.inputs,run)));
   preview='<figure class="chain-preview"><img alt="'+S(visual)+'" src="'+S(url)+'"><figcaption>'+S(visual)+'</figcaption></figure>';
  }catch{}
  if(!working&&!n.done&&index<=1){
   preview+=calibrationPanel(run,{S,b,form},opt.picks);
   controls+=form('chain-image','<label>Import a concept image <input name="image" type="file" accept="image/png,image/jpeg,image/webp" required></label>'+b('Use local image'));
   if(opt.model)controls+=form('chain-generate','<p class="tiny">One billed OpenRouter image request. Sends only a generic fixture prompt and the hole count, not your brief or dimensions.</p><label class="check"><input type="checkbox" name="allow" required> Allow this one request</label>'+b('Generate one concept image'));
   else controls+='<p class="tiny">Optional: connect OpenRouter above to generate an AI image. Local sketch and image import work without a key.</p>';
   if(run.image&&opt.model)controls+=form('chain-inspect','<p class="tiny">The selected image will be sent once to the configured vision-capable model. No brief text or dimensions are sent.</p><label class="check"><input type="checkbox" name="allow" required> Permit this one billed image review</label>'+b('Inspect visual features with AI'));
   if(run.image)controls+=b('Use local sketch instead','chain-discard-image','outline');
   if(run.visualInspection)controls+='<p class="result">Visual assessment: '+S(run.visualInspection.status.replaceAll('-',' '))+' · '+S(run.visualInspection.shape.replaceAll('_',' '))+' · '+S(run.visualInspection.count??'unknown')+' visible openings. Dimensions remain from the brief.</p>';
   if(run.image&&index===1)controls+='<p class="result">Review the picture against the feature map. If it disagrees, use the dimensioned brief or replace the reference.</p>';
  }
 }
 if(run.scad)controls+='<details><summary>Inspect OpenSCAD source</summary><pre>'+S(run.scad)+'</pre></details>';
 if(run.preview)preview+='<details><summary>View draft engineering sheet</summary><figure class="chain-preview"><img alt="Three-view engineering drawing" src="data:image/svg+xml;charset=utf-8,'+encodeURIComponent(run.preview)+'"></figure></details>';
 if(!setup&&!working&&!n.done)controls+='<div class="actions">'+(run.image&&index===1&&run.visualInspection?.status==='feature-mismatch'?'':b(index===1&&isMechanical(run.lane)&&run.image?'Confirm visual mapping':run.error?'Retry step':run.mode==='yolo'?'Resume YOLO':'Run next step','chain-next'))+b(run.mode==='yolo'?'Switch to Guided':'Switch to YOLO','chain-toggle','outline')+b('Start a new workflow','chain-reset','outline')+'</div>';
 if(!setup&&working)controls+=b('Pause after this step','chain-pause','outline');
 if(n.done&&run.hold)controls+='<p class="result fail"><strong>Engineering hold.</strong> The ZIP is a diagnostic draft, not a build package approved for use. Review fit and thermal findings.</p>';
 if(n.done)controls+=b('Download draft ZIP','chain-download')+b('Start a new workflow','chain-reset','outline')+
  '<details><summary>Record draft review</summary>'+
   (run.review?'<p>'+S(run.review.reviewer)+' · '+S(run.review.disposition)+'</p><p>'+S(run.review.evidence)+'</p>':'')+
   form('chain-review',fld('reviewer','Reviewer or role',run.review?.reviewer,{req:true})+
    choose('disposition','Disposition',[['reviewed with gaps','Reviewed with gaps'],['checked draft only','Checked draft only']],run.review?.disposition)+
    fld('evidence','What was checked or remains open?',run.review?.evidence,{area:true,req:true})+b('Record draft review'))+
   '<p class="tiny">A draft review is not authorization for fabrication.</p></details>';
 if(!isMechanical(run.lane)&&!setup&&run.log.length){
  try{const sample=basic(run.lane,run.inputs);const svgs=sample.files.filter(([name])=>name.endsWith('.svg'));
   const selected=svgs[Math.min(run.log.length-1,svgs.length-1)];if(selected)preview='<figure class="chain-preview"><img alt="'+S(selected[0])+'" src="data:image/svg+xml;charset=utf-8,'+encodeURIComponent(selected[1])+'"><figcaption>'+S(selected[0])+'</figcaption></figure>';
  }catch{}
 }
 return card(lane.label,'<p class="badge">'+mode+' · Brief r'+S(run.rev)+'</p>'+
  '<div class="chain-grid"><section><h3>'+S(n.label)+'</h3><p class="'+(run.error?'result fail':'muted')+'" aria-live="polite">'+S(n.reason)+'</p>'+
  (working?'<p role="status">Running the next draft handoff…</p>':'')+
  (run.checks?.length?'<details><summary>What was checked</summary><ul>'+run.checks.map(x=>'<li>'+S(x)+'</li>').join('')+'</ul></details>':'')+
   controls+'</section><section>'+preview+timeline+'</section></div>');
}
export async function advance(run,brief){
 const {index}=nextAction({...run,error:null}),lane=lanes[run.lane];
 if(!Number.isInteger(index))throw Error('This workflow is already complete.');
 let result='';
 if(run.lane==='mechanical'){
  const d=plateDrawing(run.inputs,run);checkPlateBrief(brief,d);
  if(index===0)result=run.image?'Concept reference saved. No dimensions taken from the image.':'Local concept sketch generated from the dimensioned brief.';
  if(index===1){
   run.visual={review:run.image?(run.referenceReviewed?'Visual features confirmed the reference as visual context':'YOLO used the dimensioned brief; external visual not independently reconciled'):'Local projection generated from the same features',features:['rectangular stock',d.part.holes.length+' through hole(s)']};
   result='Mapped rectangular stock and '+d.part.holes.length+' through holes to controlled dimensions.';
  }
  if(index===2){run.scad=plateScad(d);result='Parametric OpenSCAD generated from the feature map.';}
  if(index===3){const p=await mechanicalPackage(run);run.preview=p.files.find(([n])=>n==='04-fixture.svg')?.[1];result='STEP, STL and dimensioned engineering views generated from those same features.';}
 }else if(run.lane==='enclosure'){
  const out=enclosureDraft(run.inputs);
  if(index===0)result=run.image?'Two-piece reference saved for visual comparison.':'Assembly reference prepared from controlled geometry.';
  if(index===1){run.visual={features:['open tray','separate slip-fit lid','pilot and cavity interface'],review:run.referenceReviewed?'Visual features confirmed':'Geometry-derived reference'};result='Mapped independent base and lid, cavity dimensions, pilot, and tolerance allowance.';}
  if(index===2){run.scad=out.files.filter(([n])=>n.endsWith('.scad')).map(([n,v])=>'// '+n+'\n'+v).join('\n');result='Both editable OpenSCAD part sources prepared.';}
  if(index===3){run.preview=out.files.find(([n])=>n==='04-desktop-case-assembly.svg')?.[1];result='Exported both STEP and STL parts and the dimensioned assembly sheet.';}
 }else if(run.lane==='bracket'){
  const out=bracketDraft(run.inputs), lookup=n=>out.files.find(([name])=>name===n)?.[1];
  if(index===0)result=run.image?'Concept reference saved for visual comparison.':'Geometry-derived isometric preview prepared.';
  if(index===1){run.visual={features:['L-shaped base and upright','Two rectangular slots'],review:run.referenceReviewed?'Visual features confirmed':'Geometry-derived reference'};result='Mapped stock, upright and two mounting slots to entered units and tolerance.';}
  if(index===2){run.scad=lookup('02-desktop-bracket.scad');result='Created bounded editable OpenSCAD geometry.';}
  if(index===3){run.preview=lookup('04-desktop-bracket.svg');result='Produced STEP, STL, dimensioned drawing and DXF.';}
 }else{
  const out=basic(run.lane,run.inputs);
  result=index===lane.stages.length-1?out.summary:'Generated draft '+lane.stages[index][0].toLowerCase()+' from the shared input record.';
 }
 const entry={label:lane.stages[index][0],result:result||'Digital checks and file manifest recorded.',at:new Date().toISOString()};
 return {index,entry,complete:index+1===lane.stages.length};
}
