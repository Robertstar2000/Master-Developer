import {validateWorkspaceExtensions} from './studio-workspace-extensions.mjs';
import {validateClaims} from './evidence-claims.mjs';
import {validateDisciplineRuns} from './studio-vault.mjs';
import {validateCadPackets} from './cad-packet.mjs';
import {runSummary,validateRun} from './autoloop.mjs';
import {stageGuidance} from './guidance.mjs';
import {STAGES,current,goodUrl,dependencies} from './engine.mjs';
import {studioGraph,validateStudio} from './studio.mjs';
const heading=id=>STAGES.find(x=>x.id===id)?.name??id;
const root='wiki:project';
export function hydrate(state){
 state.wiki??={notes:[],files:[]};
 state.wiki.notes??=[];state.wiki.files??=[];state.wiki.corrections??=[];
 state.sources.forEach(x=>{x.id??=crypto.randomUUID();x.stage??='research';});
 for(const r of state.records){
  if(r.stage==='brief'){r.briefRef=r.id;r.briefSnapshot??=null;}
  else if(!r.briefRef){
   const visited=new Set();let p=state.records.find(q=>q.id===r.from);
   while(p&&p.stage!=='brief'&&!visited.has(p.id)){visited.add(p.id);p=state.records.find(q=>q.id===p.from);}
   if(p?.stage==='brief')r.briefRef=p.id;
  }
  if(!('supersedes' in r))r.supersedes=state.records.find(p=>p.stage===r.stage&&p.rev===r.rev-1)?.id??null;
 }
 const b=current(state,'brief');
 if(b&&!b.briefSnapshot&&state.brief)b.briefSnapshot=structuredClone(state.brief);
 return state;
}
export function graph(state){
 const nodes=[],edges=[],seen=new Set(),links=new Set();
 const n=(id,kind,title,body='',status='',stage='')=>{if(!seen.has(id)){seen.add(id);nodes.push({id,kind,title,body,status,stage});}};
 const e=(from,rel,to)=>{const key=JSON.stringify([from,rel,to]);if(seen.has(from)&&seen.has(to)&&from!==to&&!links.has(key)){links.add(key);edges.push({from,rel,to});}};
 n(root,'project',state.brief?.title||'New project',state.brief?.goal||'');
 for(const x of STAGES)n('stage:'+x.id,'stage',x.name,x.prompt,current(state,x.id)?.status||'not started',x.id);
 for(const x of state.records)n(x.id,x.stage==='brief'?'brief':'handoff',heading(x.stage)+' r'+x.rev,x.body,x.status,x.stage);
 for(const x of state.sources)n(x.id,'evidence',x.title,x.note,x.kind,x.stage);
 for(const x of state.evidenceClaims??[])n(x.id,'evidence-claim',x.title,x.text+' · '+x.locator+' · '+x.scope,x.kind,'research');
 for(const x of state.blockers)n(x.id,'blocker',x.title,x.evidence,x.status,x.stage);
 for(const x of state.trials)n(x.id,'trial',x.hypothesis,x.method+'\nSource: '+x.source,x.pass?'candidate passed recorded checks':'baseline retained','science');
 for(const x of state.tasks)n(x.id,'task',x.title,x.source,x.status,'review');
 for(const x of state.disciplineTrades??[])n(x.id,'engineering-trade',x.lane+' alternative screen',x.conclusion,'proposed','develop');
 for(const x of state.benchStudies??[]){
  n(x.uid,'bench-protocol',x.plan.spec.title,x.plan.basis.outcome+' · '+x.plan.id,'preregistered','research');
  if(x.grade)n(x.uid+':grade','bench-evidence',x.plan.spec.title+' · '+x.grade.decision,x.grade.summary,'user-supplied','science');
 }
 for(const x of state.wiki.notes)n(x.id,'note',x.title+' r'+x.rev,x.body,'saved',x.stage);
 for(const x of state.wiki.files)n(x.id,'file',x.name,x.summary,'saved',x.stage);
 for(const x of state.wiki.corrections)n(x.id,'correction',x.title,x.reason,'recorded',x.to);
 for(const x of STAGES){
  const a='stage:'+x.id, r=current(state,x.id), b=current(state,'brief');e(root,'contains',a);
  if(r)e(a,'current_revision',r.id);
  if(b&&x.id!=='brief')e(a,'uses_current_brief',b.id);
 }
 for(const x of state.records){e('stage:'+x.stage,'produced',x.id);e(x.id,'derived_from',x.from);if(x.briefRef!==x.from)e(x.id,'uses_brief',x.briefRef);e(x.id,'supersedes',x.supersedes);for(const id of (x.wikiRefs||[]))e(x.id,'references',id);}
 for(const x of state.sources){e('stage:'+(x.stage||'research'),'has_evidence',x.id);if(x.briefRef)e(x.id,'researched_for',x.briefRef);}
 for(const x of state.disciplineTrades??[]){e(x.id,'uses_brief',x.brief);e(x.id,'compares',x.workflow);}
 for(const x of state.benchStudies??[]){e(x.uid,'uses_brief',x.brief);e(x.uid,'investigates',x.plan.spec.blockerId);e('stage:research','has_protocol',x.uid);e(x.uid+':grade','grades',x.uid);}
 for(const x of state.sources)if(x.benchStudy)e(x.id,'derives_from',x.benchStudy+':grade');
 for(const x of state.evidenceClaims??[]){e(x.id,'cites',x.source);e(x.id,'uses_brief',x.brief);e(x.id,'supersedes',x.supersedes);e('stage:research','records',x.id);}
 for(const x of state.wiki.notes){e('stage:'+x.stage,'documents',x.id);e(x.id,'supersedes',x.supersedes);}
 for(const x of state.wiki.files)e('stage:'+x.stage,'has_file',x.id);
 for(const x of state.wiki.corrections){e('stage:'+x.from,'reported',x.id);e(x.id,'corrects','stage:'+x.to);for(const a of x.affected||[])e(x.id,'stales',a);}
 for(const x of state.blockers){e(x.id,'blocks','stage:'+x.stage);if(x.resolution){e(x.resolution.trialId,'resolves',x.id);e(x.resolution.trialId,'corrects','stage:'+x.resolution.from);}}
 for(const x of state.trials)e(x.id,'tests',x.blocker);
 for(const x of state.tasks){e('stage:review','tracks',x.id);for(const k of dependencies(x))e(x.id,'depends_on',k);}
 const allRuns=[...(state.loopHistory||[]),...(state.designLoop?[state.designLoop]:[])];
 for(const x of allRuns){n(x.id,'design-loop','Automated design loop for brief r'+x.briefRev,x.question||x.output?.title||'Design research, assessments and trial history.',x.status,'develop');e(x.id,'uses_brief',x.brief);e('stage:develop','records',x.id);for(const r of x.records||[])e(x.id,'references',r.id);
  const p=x.pipeline??{};
  for(const [k,stage,title] of [['research','research','Cited research requirements'],['objectives','develop','Pruned objective hypotheses'],['engineering','engineer','Automatic engineering handoff'],['concept','engineer','Preliminary engineering screen'],['planning','review','Project delivery plan']]){
   const a=p[k];if(!a?.id)continue;
   n(a.id,'pipeline',title, k==='research'?a.rule:k==='objectives'?a.selected?.map(z=>z.label).join('; '):k==='engineering'?a.precedence:k==='planning'?a.schedule:a.designFamily,'draft',stage);
   e(x.id,'produces',a.id);e('stage:'+stage,'has_automated_draft',a.id);e(a.id,'uses_brief',x.brief);
  }
  e(p.objectives?.id,'uses',p.research?.id);e(p.engineering?.id,'uses',p.research?.id);e(p.engineering?.id,'uses',p.objectives?.id);e(p.concept?.id,'uses',p.engineering?.id);e(p.planning?.id,'uses',p.engineering?.id);}
 for(const x of state.records)if(x.automation){e(x.id,'drafted_from',x.automation.artifact);e(x.id,'produced_by',x.automation.run);}
 for(const x of state.cadPackets||[]){n(x.id,'imported-cad',x.title+' r'+x.rev,'Externally supplied STEP, STL and PDF; physical verification pending.', 'draft','engineer');e(x.id,'uses_brief',x.brief);e(x.id,'supersedes',x.supersedes);e('stage:engineer','records',x.id);}
 for(const x of (Array.isArray(state.disciplineRuns)?state.disciplineRuns:[]).slice(-24)){
  if(typeof x?.id!=='string'||!Array.isArray(x.log))continue;
  const obsolete=x.brief!==current(state,'brief')?.id||x.archived;
  n(x.id,'discipline-workflow','Engineering workflow: '+x.lane,'Bounded draft engineering workflow · '+x.mode,obsolete?'historical':x.status,'engineer');
  e(x.id,'uses_brief',x.brief);e('stage:engineer','records',x.id);e(x.id,'supersedes',x.supersedes);
  for(const k of (x.parents||[]))e(x.id,'uses',k);
  for(const [i,z] of x.log.slice(0,8).entries()){
   if(typeof z?.label!=='string')continue;
   const id=x.id+':'+i;n(id,'workflow-handoff',z.label,z.result,'draft','engineer');
   e(x.id,'produces',id);if(i)e(id,'uses',x.id+':'+(i-1));
  }
  for(const [i,f] of (x.manifest?.files||[]).slice(0,55).entries()){
   const fid=x.id+':file:'+i;n(fid,'engineering-artifact',f.name,'SHA-256 '+f.sha256,obsolete?'historical':'draft','engineer');e(fid,'exported_by',x.id);
  }
 }
 const st=studioGraph(state);for(const x of st.nodes)n(x.id,x.kind,x.title,x.body,x.status,x.stage);for(const x of st.edges)e(x.from,x.rel,x.to);
 return {format:'DesignLoopGraph/1',projectId:state.id,nodes,edges};
}
export function stageContext(state,s){
 const b=current(state,'brief'),record=current(state,s),i=STAGES.findIndex(x=>x.id===s);
 const previous=i>0?current(state,STAGES[i-1].id):null;
 const all=graph(state).nodes.filter(x=>x.kind!=='project'&&x.kind!=='stage');
 const where=x=>x.stage==='all'?'shared':x.stage==='science'?'cross-stage':STAGES.findIndex(y=>y.id===x.stage)<i?'carried forward':STAGES.findIndex(y=>y.id===x.stage)>i?'feedback from a later stage':'this stage';
 const relevant=all.map(x=>({...x,direction:where(x)}));
 const pinned=record?.briefRef?state.records.find(x=>x.id===record.briefRef):null;
 return {brief:b,pinned,previous,record,relevant};
}
export function projectPack(state,focus,{withFiles=true}={}){
 return {format:'DesignLoopStagePack/1',stage:focus,projectId:state.id,brief:state.brief,processGuidance:stageGuidance(focus),
  warning:'Context includes drafts, superseded artifacts and downstream feedback. Preserve statuses. No evidence or approval is implied by a link.',
  graph:graph(state),pinnedInputs:current(state,focus)?.context??null,
  stageOutputs:state.records,events:state.events,automatedDesign:state.designLoop?runSummary(state.designLoop):null,
  engineeringWorkflows:(state.disciplineRuns??[]).slice(-24).map(x=>({id:x.id,brief:x.brief,rev:x.rev,lane:x.lane,log:x.log,manifest:x.manifest,parents:x.parents,status:x.status})),
  evidence:state.sources,blockers:state.blockers,trials:state.trials,tasks:state.tasks,studio:state.studio??{},
  cadPackets:(state.cadPackets||[]).map(x=>({...x,artifacts:x.artifacts.map(({data,...a})=>a)})),
  wiki:{notes:state.wiki.notes,corrections:state.wiki.corrections,files:state.wiki.files.map(({data,...x})=>withFiles?{...x,data}:x)}};
}
export function addCorrection(state,{title,reason,from,to}){
 const a=STAGES.findIndex(x=>x.id===from),b=STAGES.findIndex(x=>x.id===to);
 if(!title?.trim()||!reason?.trim()||b<0||a<0||b>a)throw Error('Describe the change and choose the same or an earlier stage.');
 const row={id:crypto.randomUUID(),title:title.trim(),reason:reason.trim(),from,to,at:new Date().toISOString(),affected:STAGES.slice(b).map(s=>current(state,s.id)?.id).filter(Boolean)};
 state.wiki.corrections.push(row);return row;
}
export function addNote(state,{title,body,stage,base}){
 if(!title?.trim()||!body?.trim())throw Error('A wiki page needs a title and content.');
 const old=state.wiki.notes.find(x=>x.id===base);
 const page={id:crypto.randomUUID(),title:title.trim(),body:body.trim(),stage,rev:(old?.rev??0)+1,supersedes:old?.id??null,at:new Date().toISOString()};
 state.wiki.notes.push(page);return page;
}
export function wikiMarkdown(state){
 const g=graph(state);
 return ['# '+(state.brief?.title||'New project'),'',
   '## Artifact index',...g.nodes.filter(x=>!['stage','project'].includes(x.kind)).flatMap(x=>['','### '+x.title,'ID: '+x.id+' · '+x.kind+' · '+x.status,x.body]),'','## Links',...g.edges.map(x=>'- '+x.from+' '+x.rel+' '+x.to)].join('\n');
}
export function cleanImport(input){
 const state=input?.format==='DesignLoopWorkspace/2'?input.state:input;
 const string=(x,m=20000)=>typeof x==='string'&&x.length<=m;
 const id=x=>string(x,140)&&/^[\w:-]+$/.test(x);
 const stage=x=>STAGES.some(s=>s.id===x);
 if(!state||!id(state.id)||![1,2].includes(state.schema)||!stage(state.focus)||!state.active||Array.isArray(state.active)||
    !['records','sources','blockers','trials','tasks','events'].every(k=>Array.isArray(state[k])&&state[k].length<=1200))throw Error('That file is not a valid Design Loop workspace backup.');
 if(state.brief&&(!string(state.brief.title,400)||!string(state.brief.goal)||!string(state.brief.acceptance)))throw Error('The design brief in this backup is invalid.');
 if(state.records.some(r=>!r||!id(r.id)||!stage(r.stage)||!string(r.body,50000)||!string(r.author,400)||!Number.isInteger(r.rev)||r.rev<1||
    !['draft','approved','stale'].includes(r.status)||(r.status==='approved'&&(!string(r.review?.reviewer,400)||!string(r.review?.evidence)))))throw Error('One or more handoff revisions are invalid.');
 if(new Set(state.records.map(x=>x.id)).size!==state.records.length||Object.entries(state.active).some(([k,v])=>!stage(k)||!state.records.some(r=>r.id===v&&r.stage===k)))throw Error('The backup contains invalid stage links.');
 const schemaRows={
  sources:r=>r&&string(r.title,1500)&&string(r.note,30000)&&string(r.kind,100)&&(!r.url||goodUrl(r.url))&&(!r.id||id(r.id)),
  blockers:r=>r&&id(r.id)&&string(r.title,600)&&string(r.evidence,15000)&&stage(r.stage)&&['open','candidate','closed'].includes(r.status),
  trials:r=>r&&id(r.id)&&id(r.blocker)&&string(r.hypothesis,600)&&string(r.method,15000)&&string(r.at,50)&&string(r.source,1000)&&Number.isFinite(r.gain),
  tasks:r=>r&&id(r.id)&&string(r.title,600)&&string(r.source,4000)&&string(r.status,50),
  events:r=>r&&string(r.at,100)&&string(r.message,3000)
 };
 if(Object.entries(schemaRows).some(([k,v])=>state[k].some(r=>!v(r))))throw Error('The backup contains malformed evidence, tasks, or history.');
 if(state.wiki?.corrections&&(!Array.isArray(state.wiki.corrections)||state.wiki.corrections.length>600||state.wiki.corrections.some(x=>!x||!id(x.id)||!string(x.title,600)||!string(x.reason,15000)||!stage(x.from)||!stage(x.to)||!Array.isArray(x.affected))))throw Error('The backup contains invalid correction records.');
 if(state.wiki&&(!Array.isArray(state.wiki.notes)||!Array.isArray(state.wiki.files)||state.wiki.notes.length>300||state.wiki.files.length>30||
  state.wiki.notes.some(x=>!x||!id(x.id)||!string(x.title,600)||!string(x.body,15000)||!Number.isInteger(x.rev)||!stage(x.stage)&&x.stage!=='all')||
  state.wiki.files.some(x=>!x||!id(x.id)||!string(x.name,300)||!string(x.summary,2000)||!string(x.data,360000)||!/^[A-Za-z0-9+/]*={0,2}$/.test(x.data)||!stage(x.stage)&&x.stage!=='all')))throw Error('The attached wiki entries are invalid.');
 const snapshot=structuredClone(state);
 validateStudio(snapshot);
 validateCadPackets(snapshot);
 validateDisciplineRuns(snapshot);
 validateClaims(snapshot);
 validateWorkspaceExtensions(snapshot);
 if(state.designLoop)validateRun(state.designLoop);
 if(state.loopHistory&&(!Array.isArray(state.loopHistory)||state.loopHistory.length>8))throw Error('Invalid design loop history.');
 for(const run of state.loopHistory||[])validateRun(run);
 return hydrate(snapshot);
}
