import {lanes,nextAction,plateDrawing,briefPlate,conceptSketch,imageData,checkPlateBrief,mechanicalPackage,plateScad} from './discipline-loop.mjs';
import {electricalDemo} from './discipline-electrical.mjs';
import {processDemo,thermalDemo} from './discipline-process.mjs';

export const configs={
 process:[['feedAKgH','Feed A (kg/h)',6],['feedBKgH','Feed B (kg/h)',4],['tempAC','Feed A (°C)',20],['tempBC','Feed B (°C)',36]],
 thermal:[['ambientC','Ambient (°C)',23],['powerW','Heat load (W)',4],['areaM2','Effective area (m²)',.1],['wallMm','Wall (mm)',3],['wallWmK','Conductivity (W/m·K)',.2],['insideHWm2K','Inside convection (W/m²·K)',6],['outsideHWm2K','Outside convection (W/m²·K)',10],['limitC','Temperature limit (°C)',50]]
};
export const basic=(lane,o)=>lane==='electrical'?electricalDemo():lane==='process'?processDemo(o):thermalDemo(o);
export async function packet(run){
 const out=run.lane==='mechanical'?await mechanicalPackage(run):basic(run.lane,run.inputs);
 const journal=run.log.map(x=>x.label+': '+x.result).join('\n');
 return {...out,files:[...out.files,['STUDIO-README.md','# Design Loop Studio draft\n\n'+out.summary+'\n\nNo physical verification, purchasing or fabrication release.\n\n## Checks\n'+out.checks.map(x=>'- '+x).join('\n')+'\n\n## Handoffs\n'+journal+'\n']]};
}
export function recommendation(brief){
 const s=brief?.briefSnapshot??{};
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
   '<p class="tiny">'+(plateOK?'Mechanical uses the current bounded plate dimensions.':'Mechanical needs a dimensioned flat-plate brief. Other shapes use the existing manual CAD import.')+' Electrical is a fixed example; process and thermal are bounded calculators.</p><div class="actions">'+b('Try mechanical sample','chain-sample','outline')+'</div>');
 }
 const n=nextAction(run),lane=lanes[run.lane],index=n.index??run.log.length,setup=run.status==='setup',working=run.status==='running';
 const timeline='<ol class="chain-timeline">'+lane.stages.map(([s,why],i)=>'<li '+(i===index?'aria-current="step"':'')+'><strong>'+S(s)+'</strong><span>'+S(run.log[i]?.result||(i===index?'Next: '+why:why))+'</span></li>').join('')+'</ol>';
 const mode=run.mode==='yolo'?'YOLO':'Guided';
 let controls='', preview='';
 if(setup){
  const inputs=configs[run.lane]??[];
  controls=form('chain-config',inputs.map(([name,label,value])=>fld(name,label,run.inputs[name]??value,{type:'number',req:true})).join('')+
   (run.lane==='electrical'?'<p>This sandbox example is a passive 0–5 V divider. It is not an automatic interpretation of this project’s circuit.</p>':'')+
   (run.lane==='mechanical'?'<p>Dimensions come from the saved plate brief: '+S([run.inputs.w,run.inputs.h,run.inputs.t].join(' × '))+' mm. Images supply visual intent only.</p>':'')+
   (run.lane==='mechanical'&&opt.model?'<label class="check"><input type="checkbox" name="generate"> Generate one billed AI image at start (generic prompt and hole count only)</label>':'')+
   b('Start '+mode+' workflow'))+b('Choose a different workflow','chain-reset','outline');
 }
 if(run.lane==='mechanical'&&!setup){
  const visual=run.image?'Concept reference · not to scale':'Local schematic sketch · not to scale';
  try{const url=run.image?imageData(run.image).url:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(conceptSketch(plateDrawing(run.inputs,run)));
   preview='<figure class="chain-preview"><img alt="'+S(visual)+'" src="'+S(url)+'"><figcaption>'+S(visual)+'</figcaption></figure>';
  }catch{}
  if(!working&&!n.done&&index<=1){
   controls+=form('chain-image','<label>Import a concept image <input name="image" type="file" accept="image/png,image/jpeg,image/webp" required></label>'+b('Use local image'));
   if(opt.model)controls+=form('chain-generate','<p class="tiny">One billed OpenRouter image request. Sends only a generic fixture prompt and the hole count, not your brief or dimensions.</p><label class="check"><input type="checkbox" name="allow" required> Allow this one request</label>'+b('Generate one concept image'));
   else controls+='<p class="tiny">Optional: connect OpenRouter above to generate an AI image. Local sketch and image import work without a key.</p>';
   if(run.image&&index===1)controls+='<p class="result">Review the picture against the feature map. If it disagrees, use the dimensioned brief or replace the reference.</p>';
  }
 }
 if(run.scad)controls+='<details><summary>Inspect OpenSCAD source</summary><pre>'+S(run.scad)+'</pre></details>';
 if(run.preview)preview+='<details><summary>View draft engineering sheet</summary><figure class="chain-preview"><img alt="Three-view engineering drawing" src="data:image/svg+xml;charset=utf-8,'+encodeURIComponent(run.preview)+'"></figure></details>';
 if(!setup&&!working&&!n.done)controls+='<div class="actions">'+b(index===1&&run.lane==='mechanical'&&run.image?'Confirm visual mapping':run.error?'Retry step':run.mode==='yolo'?'Resume YOLO':'Run next step','chain-next')+b(run.mode==='yolo'?'Switch to Guided':'Switch to YOLO','chain-toggle','outline')+b('Start a new workflow','chain-reset','outline')+'</div>';
 if(!setup&&working)controls+=b('Pause after this step','chain-pause','outline');
 if(n.done)controls+=b('Download draft ZIP','chain-download')+b('Start a new workflow','chain-reset','outline');
 if(run.lane!=='mechanical'&&!setup&&run.log.length){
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
 }else{
  const out=basic(run.lane,run.inputs);
  result=index===lane.stages.length-1?out.summary:'Generated draft '+lane.stages[index][0].toLowerCase()+' from the shared input record.';
 }
 const entry={label:lane.stages[index][0],result:result||'Digital checks and file manifest recorded.',at:new Date().toISOString()};
 return {index,entry,complete:index+1===lane.stages.length};
}
