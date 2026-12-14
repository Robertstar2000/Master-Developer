import {current} from './engine.mjs';
import {pipelineFiles} from './pipeline.mjs';
import {manuscript,docx} from './delivery-pack.mjs';
import {graph,wikiMarkdown} from './wiki.mjs';
import {matrix} from './studio.mjs';
import {reviewExecution} from './studio-execution-ui.mjs';
import {executionFiles} from './execution-review.mjs';
import {benchPlanPackage} from './bench-experiment.mjs';
import {exactWorkflowFiles,manifestMatches} from './studio-vault.mjs';
import {impactReasons} from './workflow-profile.mjs';

const fileId=x=>String(x??'').replace(/[^a-z0-9_.-]/gi,'-').slice(0,60);
const safeLine=x=>String(x??'').replace(/[\r\n]+/g,' ').trim();
const bytes=x=>x instanceof Uint8Array?x:x instanceof ArrayBuffer?new Uint8Array(x):new TextEncoder().encode(x);
const json=x=>JSON.stringify(x,null,2)+'\n';
const csvRow=x=>x.map(v=>{
 const z=String(v??'');
 return '"'+((/^[\t\r\n ]*[=+@-]/.test(z)&&!/^[-+]?\d+(\.\d+)?$/.test(z)?"'":'')+z).replaceAll('"','""')+'"';
}).join(',');
export async function caseManifest(b,files){
 if(new Set(files.map(([n])=>n)).size!==files.length||files.length>2400)throw Error('Project archive has duplicate or too many artifact paths.');
 let total=0;
 const verified=[];
 for(const [name,raw] of files){
  const v=bytes(raw);total+=v.byteLength;
  if(total>65_000_000)throw Error('Export individual workflows or a smaller workspace; this archive exceeds 65 MB.');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',v)),a=>a.toString(16).padStart(2,'0')).join('');
  verified.push({name,bytes:v.byteLength,sha256:hash});
 }
 return {format:'StudioProjectCaseManifest/1',brief:b.id,revision:b.rev,status:'DRAFT_NOT_RELEASED',physicalEvidence:'Owner-supplied records, not automatically validated',files:verified};
}
export async function caseFiles(s){
 const b=current(s,'brief');if(!b)throw Error('Save a brief before exporting the project case.');
 const r=s.designLoop?.brief===b.id?s.designLoop:null;
 const checks=matrix(s), delivery=reviewExecution(s);
 const governing=(r?.pipeline?.research?.requirements??[]).filter(x=>x.authority==='brief');
 const crosswalk=governing.map(x=>({id:x.id,requirement:x.text,source:x.source,method:x.check,engineeringUse:r?.pipeline?.engineering?.controls?.some(q=>q.id===x.id)?'Pinned in engineering handoff':'Not pinned',verification:'Not inferred from the draft package'}));
 const active=(s.disciplineRuns??[]).filter(x=>x.brief===b.id&&!x.archived&&!impactReasons(s,x).length);
 const packages=active.filter(x=>x.status==='complete'&&x.vault&&manifestMatches(x,x.manifest));
 const gaps=[];
 if(!r?.pipeline?.research)gaps.push('Cited research is not in this brief’s run.');
 if(!packages.length)gaps.push('No current frozen native engineering package in this case. Older output and manual attachments remain separate in the workspace backup.');
 if(checks.some(x=>x.r.priority==='must'&&x.v?.result!=='pass'))gaps.push('One or more must-have requirements lack a recorded pass.');
 if(!delivery.tasks.length)gaps.push('No execution tasks are recorded against this workspace.');
 const heading=[
  '# '+safeLine(s.brief?.title||'Studio project case'),
  '','Draft from brief r'+b.rev+' · Physical acceptance and release are separate.',
  '', '## Objective, constraints and acceptance',b.body,
  '', '## Native engineering packages',...(packages.length?packages.map(x=>'- '+x.lane+' · '+x.manifest.files.length+' frozen files · '+x.checks?.length+' reported digital checks · '+x.id):['- None for this current case.']),
  '', '## Open items',...(gaps.length?gaps.map(x=>'- '+x):['- No missing sections detected; check the requirements and engineering evidence separately.']),
  ...(r?.problem?.length?r.problem.map(x=>'- '+safeLine(x.summary)):[]),
  '', '## Usage','Open the native design files in the relevant CAD/EDA tool. Review the linked assumptions, limits and sample-specific checks. The archive is not a certification or a purchase/fabrication authorization.'
 ].join('\n');
 const files=[['00-project-case.md',heading],['00-project-case.docx',docx(heading)],['01-brief/brief.md',b.body],['01-brief/brief.json',json(b)],
  ['02-research/notebook.md',manuscript(s)],['02-research/sources.json',json(s.sources??[])],
  ['04-verification/brief-crosswalk.json',json(crosswalk)],['04-verification/brief-crosswalk.csv',[
   ['id','requirement','source','verification method','engineering use','verification status'],...crosswalk.map(x=>[x.id,x.requirement,x.source,x.method,x.engineeringUse,x.verification])
  ].map(csvRow).join('\n')+'\n'],['04-verification/requirements.csv',[
   ['requirement_id','title','priority','acceptance','recorded_result','method','evidence'],...checks.map(({r:d,v})=>[d.id,d.title,d.priority,d.acceptance??d.criterion??'',v?.result??'open',v?.method??'',v?.source??''])
  ].map(csvRow).join('\n')+'\n'],
  ['06-provenance/project-graph.json',json(graph(s))],['06-provenance/project-wiki.md',wikiMarkdown(s)],
  ['06-provenance/workspace-backup.json',json({format:'DesignLoopWorkspace/2',state:s})]];
 if(r?.evidenceBrief)files.push(['02-research/evidence-brief.md',r.evidenceBrief.body]);
 for(const [n,f] of pipelineFiles(r?.pipeline??{}))files.push(['02-research/pipeline/'+n,f]);
 for(const t of (s.disciplineTrades??[]).filter(x=>x.brief===b.id))files.push(['03-engineering/trades/'+fileId(t.id)+'.json',json(t)]);
 for(const p of packages){
  const prefix='03-engineering/'+fileId(p.lane)+'-'+fileId(p.id)+'/';
  for(const [n,f] of await exactWorkflowFiles(p))files.push([prefix+n,f]);
  files.push([prefix+'MANIFEST.json',json(p.manifest)]);
  if(p.review)files.push([prefix+'DRAFT-REVIEW.json',json(p.review)]);
 }
 for(const m of (s.benchStudies??[]).filter(x=>x.brief===b.id)){
  const prefix='04-verification/bench-'+fileId(m.uid)+'/';
  for(const [n,f] of benchPlanPackage(m.plan).files)files.push([prefix+n,f]);
  if(m.grade)for(const [n,f] of m.grade.files)files.push([prefix+n,f]);
  if(m.grade?.raw)files.push([prefix+'observations-source.csv',m.grade.raw]);
 }
 for(const [n,f] of executionFiles(delivery))files.push(['05-execution/'+n,f]);
 files.push(['06-provenance/change-register.json',json({checkpoints:s.projectCheckpoints??[],rebuildProposals:s.rebuildDecisions??[],corrections:s.wiki?.corrections??[],taskChanges:s.taskChanges??[]})]);
 const manifest=await caseManifest(b,files);
 return [...files,['MANIFEST.json',json(manifest)]];
}
