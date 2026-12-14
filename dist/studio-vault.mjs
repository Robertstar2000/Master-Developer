import {lanes,imageData,archiveManifest} from './discipline-loop.mjs';
const LIMIT=8_000_000;
export const RUN_LIMIT=24;
const enc=new TextEncoder();
const raw=x=>x instanceof Uint8Array?x:x instanceof ArrayBuffer?new Uint8Array(x):enc.encode(x);
const encode64=b=>{let t='';for(let i=0;i<b.length;i+=8192)t+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(t);};
const decode64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const pathOk=p=>typeof p==='string'&&p.length>0&&p.length<=190&&p.split('/').every(x=>/^(?!\.{1,2}$)[\w. -]+$/.test(x));
const text=(x,n)=>typeof x==='string'&&x.length<=n;
const id=x=>text(x,140)&&/^[\w:-]+$/.test(x);
const dataOk=s=>text(s,2_200_000)&&s.length%4===0&&/^[\w+/]*={0,2}$/.test(s)&&!s.includes('_');
const stages=x=>lanes[x.lane]?.stages??[];
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const bytes64=s=>s.length*3/4-(s.endsWith('==')?2:s.endsWith('=')?1:0);
export function manifestMatches(r,m){
 const f=m?.files;
 return m?.format==='DesignLoopFabricationManifest/1'&&m.run===r.id&&m.brief===r.brief&&m.revision===r.rev&&m.workflow===r.lane&&
 m.state==='DRAFT_NOT_RELEASED'&&m.physicalVerification==='not performed'&&['guided','yolo'].includes(m.mode)&&
 Array.isArray(f)&&f.length>=1&&f.length<=55&&new Set(f.map(x=>x?.name)).size===f.length&&
 f.every(x=>pathOk(x?.name)&&hash(x.sha256)&&Number.isInteger(x.bytes)&&x.bytes>=0&&x.bytes<=1_600_000);
}
export function validateDisciplineRuns(state){
 const list=state.disciplineRuns;if(list===undefined)return;
 if(!Array.isArray(list)||list.length>RUN_LIMIT||JSON.stringify(list).length>LIMIT)throw Error('Invalid or oversized engineering workflow history.');
 const briefs=new Map(state.records.filter(x=>x.stage==='brief').map(x=>[x.id,x.rev]));
 const ids=new Set();
 for(const r of list){
  if(!r||!id(r.id)||ids.has(r.id)||!id(r.brief)||!briefs.has(r.brief)||r.rev!==briefs.get(r.brief)||!Object.hasOwn(lanes,r.lane)||
    !['guided','yolo'].includes(r.mode)||!['setup','ready','running','paused','complete'].includes(r.status)||!Number.isFinite(Date.parse(r.at))||
    !r.inputs||typeof r.inputs!=='object'||Array.isArray(r.inputs)||JSON.stringify(r.inputs).length>12000||
    !Array.isArray(r.log)||r.log.length>stages(r).length||!r.log.every((x,i)=>x?.label===stages(r)[i][0]&&text(x.result,2500)&&Number.isFinite(Date.parse(x.at)))||
    (r.status==='complete'&&r.log.length!==stages(r).length)||(r.status!=='complete'&&r.log.length===stages(r).length))
    throw Error('Workflow backup has an invalid handoff, stage, or brief revision.');
  ids.add(r.id);
  if(r.image)imageData(r.image);
  if(r.preview&&!text(r.preview,180000)||r.scad&&!text(r.scad,18000)||r.checks&&(!Array.isArray(r.checks)||r.checks.length>45||!r.checks.every(x=>text(x,1000))))
    throw Error('Invalid workflow preview or checks.');
  if(r.manifest&&!manifestMatches(r,r.manifest)||r.status==='complete'&&!r.manifest)throw Error('Invalid workflow package manifest.');
  if(r.vault&&(!Array.isArray(r.vault)||!r.manifest||r.vault.length!==r.manifest.files.length||
      !r.vault.every((f,i)=>f?.name===r.manifest.files[i].name&&dataOk(f.data)&&bytes64(f.data)===r.manifest.files[i].bytes)))
    throw Error('Frozen workflow files do not match their saved inventory.');
  if(r.anchor&&(!r.anchor.stages||typeof r.anchor.stages!=='object'||Array.isArray(r.anchor.stages)||Object.keys(r.anchor.stages).length>3||Object.entries(r.anchor.stages).some(([k,v])=>!['research','develop','engineer'].includes(k)||!id(v))||
    (r.anchor.main&&!id(r.anchor.main))||(r.anchor.evidence&&(!Array.isArray(r.anchor.evidence)||r.anchor.evidence.length>9||!r.anchor.evidence.every(x=>id(x?.id)&&text(x.version,2800))))))
   throw Error('Invalid workflow evidence pins.');
  if(r.visualInspection&&(!text(r.visualInspection.model,180)||!['matches-concept','feature-mismatch','needs-review'].includes(r.visualInspection.status)||JSON.stringify(r.visualInspection).length>1300))throw Error('Invalid visual feature inspection.');
  if(r.calibration&&(!Array.isArray(r.calibration.candidates)||r.calibration.candidates.length>16||JSON.stringify(r.calibration).length>24000))throw Error('Invalid planar feature picks.');
  if(r.parents&&(!Array.isArray(r.parents)||r.parents.length>18||!r.parents.every(id)))throw Error('Invalid workflow provenance.');
  if(r.review&&(!text(r.review.reviewer,160)||!text(r.review.evidence,2400)||!['reviewed with gaps','checked draft only'].includes(r.review.disposition)||!Number.isFinite(Date.parse(r.review.at))))throw Error('Malformed draft review record.');
 }
}
export async function freezeWorkflow(state,run,files){
 if(!files.length||files.length>55||new Set(files.map(([name])=>name)).size!==files.length)throw Error('Workflow packet inventory is invalid.');
 const prepared=files.map(([name,x])=>{const b=raw(x);if(!pathOk(name)||b.length>1_600_000)throw Error('A workflow artifact exceeds the safe size or filename limit.');return {name,data:encode64(b)};});
 const size=JSON.stringify(state.disciplineRuns??[]).length+JSON.stringify(prepared).length;
 if(size>LIMIT)throw Error('Workflow history is full. Export this workspace and open a new one before completing another package.');
 const manifest=await archiveManifest(run,files);
 return {manifest,vault:prepared};
}
export async function exactWorkflowFiles(run){
 if(!run.vault||!manifestMatches(run,run.manifest))throw Error('No intact frozen draft matches this workflow.');
 if(run.vault.length!==run.manifest.files.length)throw Error('Incomplete frozen file set.');
 const files=run.vault.map((f,i)=>{
  const m=run.manifest.files[i];if(f?.name!==m.name||!dataOk(f.data)||bytes64(f.data)!==m.bytes)throw Error('Frozen workflow file inventory mismatch.');
  return [f.name,decode64(f.data)];
 });
 const rebuilt=await archiveManifest(run,files);
 if(rebuilt.files.some((f,i)=>f.sha256!==run.manifest.files[i].sha256))throw Error('A frozen workflow artifact failed its retained SHA-256 check.');
 return files;
}
export function markDraftReview(r,v){
 if(r?.status!=='complete'||!manifestMatches(r,r.manifest))throw Error('Finish and verify the draft before recording a review.');
 const reviewer=String(v.reviewer??'').trim(),evidence=String(v.evidence??'').trim(),disposition=v.disposition;
 if(reviewer.length<2||reviewer.length>160||evidence.length<12||evidence.length>2400||!['reviewed with gaps','checked draft only'].includes(disposition))throw Error('Name a reviewer, disposition, and meaningful evidence. This does not approve fabrication.');
 const x={reviewer,evidence,disposition,at:new Date().toISOString()};
 r.review=x;return x;
}
