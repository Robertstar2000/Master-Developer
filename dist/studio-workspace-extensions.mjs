import {cleanProjectCheckpoint} from './project-checkpoints.mjs';
const arr=(x,n)=>Array.isArray(x)&&x.length<=n;
const string=(x,n)=>typeof x==='string'&&x.length<=n;
const id=x=>string(x,180)&&/^[\w:.-]+$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const date=x=>string(x,50)&&Number.isFinite(Date.parse(x));
const files=x=>arr(x,12)&&x.every(z=>Array.isArray(z)&&z.length===2&&/^[a-z0-9.-]{1,72}$/.test(z[0]??'')&&string(z[1],180000));
const checkGrade=x=>!x||(x.format==='StudioBenchGrade/1'&&hash(x.planId)&&(!x.observationFileSha256||hash(x.observationFileSha256))&&
 ['graded','invalid'].includes(x.state)&&['support','fail','no-decision'].includes(x.decision)&&string(x.summary,500)&&
 string(x.raw,64000)&&arr(x.checks,70)&&x.checks.every(z=>string(z,1200))&&files(x.files)&&date(x.at)&&string(x.feedback?.disposition,500));
export function validateWorkspaceExtensions(s){
 const briefs=new Set(s.records.filter(x=>x.stage==='brief').map(x=>x.id));
 if(s.disciplineTrades!==undefined&&(!arr(s.disciplineTrades,45)||JSON.stringify(s.disciplineTrades).length>2_000_000||
    !s.disciplineTrades.every(x=>x&&id(x.id)&&briefs.has(x.brief)&&id(x.workflow)&&date(x.at)&&string(x.conclusion,900)&&arr(x.candidates,6)&&Number.isFinite(x.target)&&Number.isFinite(x.bound)&&
    x.candidates.every(a=>a&&id(a.id)&&string(a.label,240)&&a.inputs&&typeof a.inputs==='object'&&!Array.isArray(a.inputs)&&JSON.stringify(a.inputs).length<12000))))
  throw Error('Invalid discipline trade study history.');
 if(s.taskChanges!==undefined&&(!arr(s.taskChanges,600)||JSON.stringify(s.taskChanges).length>4_000_000||!s.taskChanges.every(x=>x&&id(x.id)&&id(x.task)&&date(x.at)&&string(x.source,480)&&x.before&&x.after&&arr(x.before.predecessors,30)&&arr(x.after.predecessors,30))))
  throw Error('Invalid task change history.');

 if(s.benchStudies!==undefined){
  if(!arr(s.benchStudies,24)||JSON.stringify(s.benchStudies).length>9_000_000||new Set(s.benchStudies.map(x=>x?.uid)).size!==s.benchStudies.length||
   !s.benchStudies.every(x=>x&&id(x.uid)&&briefs.has(x.brief)&&Number.isInteger(x.rev)&&date(x.at)&&x.plan?.format==='StudioBenchProtocol/1'&&
    hash(x.plan.id)&&['thermal','water-temperature','desktop-fit'].includes(x.plan.spec?.kind)&&string(x.plan.spec.title,115)&&
    Number.isInteger(x.plan.spec.blocks)&&x.plan.spec.blocks>=4&&x.plan.spec.blocks<=20&&x.plan.spec.blocks%2===0&&
    arr(x.plan.runSheet,40)&&x.plan.runSheet.length===2*x.plan.spec.blocks&&x.plan.runSheet.every(r=>r&&/^B\d\d-[AB]$/.test(r.runId??'')&&
      ['A','B'].includes(r.condition)&&Number.isInteger(r.order)&&Number.isInteger(r.block))&&
    typeof x.plan.basis?.unit==='string'&&arr(x.plan.basis.measurementRange,2)&&arr(x.plan.basis.ambientRangeC,2)&&
    checkGrade(x.grade)&&(!x.grade||x.grade.planId===x.plan.id)&&(!x.gradeHistory||arr(x.gradeHistory,4)&&x.gradeHistory.every(z=>checkGrade(z)&&z.planId===x.plan.id))))
   throw Error('Invalid bench study or measurement history.');
 }
 if(s.executionBaselines!==undefined&&(!arr(s.executionBaselines,32)||JSON.stringify(s.executionBaselines).length>6_000_000||
    !s.executionBaselines.every(x=>x?.format==='DesignLoopExecutionBaseline/1'&&id(x.id)&&x.workspace===s.id&&(!x.brief||briefs.has(x.brief))&&string(x.name,260)&&date(x.captured)&&arr(x.tasks,600)&&x.tasks.every(t=>id(t?.id)&&string(t.title,600)&&Number.isFinite(t.plannedDays)&&arr(t.predecessors,600)))))
  throw Error('Invalid execution baseline in workspace backup.');
 if(s.projectCheckpoints!==undefined){
  if(!arr(s.projectCheckpoints,16)||JSON.stringify(s.projectCheckpoints).length>4_000_000)throw Error('Invalid project checkpoint history.');
  s.projectCheckpoints=s.projectCheckpoints.map(c=>{
   const x=cleanProjectCheckpoint(c);if(x.workspace!==s.id)throw Error('Checkpoint belongs to a different workspace.');return x;
  });
 }
 if(s.rebuildDecisions!==undefined&&(!arr(s.rebuildDecisions,32)||!s.rebuildDecisions.every(x=>x?.format==='DesignLoopRebuildDecision/1'&&
   x.workspace===s.id&&id(x.id)&&id(x.checkpoint)&&date(x.at)&&string(x.operator,170)&&string(x.reason,2100)&&arr(x.selected,120)&&x.selected.every(k=>id(k?.id)&&string(k.action,700)))))
  throw Error('Invalid rebuild proposals in workspace backup.');
}
