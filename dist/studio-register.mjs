const states={bounded:'Bounded implementation',partial:'Partial coverage',open:'Open'};
export function validateRegister(reg){
 const list=reg?.requirements;
 if(!Number.isInteger(reg?.version)||typeof reg.date!=='string'||!Array.isArray(list)||list.length>120)throw Error('Requirements register is incomplete.');
 const ids=new Set();
 for(const x of list){
  if(!x||!/^([A-Z]+)-\d\d$/.test(x.id??'')||ids.has(x.id)||!Object.hasOwn(states,x.baselineStatus)||
    !['P0','P1','P2'].includes(x.priority)||!['group','title','requirement','acceptance','source'].every(k=>typeof x[k]==='string'&&x[k].trim()&&x[k].length<=2400))throw Error('The requirements register contains an invalid row.');
  ids.add(x.id);
 }
 return reg;
}
export const registerMarkdown=reg=>['# Design Loop Studio product requirements','',`Controlled baseline v${reg.version} · ${reg.date}`,'','Baseline status is scope, not release approval. See each acceptance criterion and the release evidence separately.','',
 ...reg.requirements.flatMap(x=>['## '+x.id+' · '+x.title,`${x.group} · ${x.priority} · ${states[x.baselineStatus]}`,'',x.requirement,'','**Acceptance:** '+x.acceptance,'','**Basis:** '+x.source,''])].join('\n');
export function registerView(reg,release,criteria,h,error){
 const {S,b,form,choose,fld,card}=h;
 if(!reg)return card('Product requirements',error?'<p class="result fail">'+S(error)+'</p>'+b('Retry loading register','register-retry','outline'):'<p role="status">Loading requirements…</p>');
 const {q='',group='',status=''}=criteria;
 const groups=[...new Set(reg.requirements.map(x=>x.group))];
 const filter=x=>(!group||group===x.group)&&(!status||status===x.baselineStatus)&&(!q||[x.id,x.title,x.requirement,x.acceptance].join(' ').toLowerCase().includes(q.toLowerCase()));
 const shown=reg.requirements.filter(filter);
 const counts=Object.keys(states).map(k=>reg.requirements.filter(x=>x.baselineStatus===k).length+' '+states[k].toLowerCase()).join(' · ');
 const report=release?.observations??{};
 const row=x=>'<details class="req-item"><summary><strong>'+S(x.id+' · '+x.title)+'</strong> <span class="badge">'+S(x.priority+' · '+states[x.baselineStatus])+'</span></summary>'+
   '<p>'+S(x.requirement)+'</p><p><strong>Acceptance:</strong> '+S(x.acceptance)+'</p><p class="tiny">Basis: '+S(x.source)+'</p>'+
   (report[x.id]?'<p class="result"><strong>Latest evidence:</strong> '+S(report[x.id])+'</p>':'')+'</details>';
 return card('Product requirements','<p>Controlled baseline v'+S(reg.version)+' · '+S(reg.date)+' · '+S(reg.requirements.length)+' requirements</p><p class="tiny">'+S(counts)+'. Status describes scope, not blanket compliance.</p>'+
  '<div class="actions">'+b('Download Markdown','register-md','outline')+b('Download JSON','register-json','outline')+(release?b('Download verification evidence','register-evidence','outline'):'')+'</div>'+
  form('register-filter','<div class="row">'+fld('q','Search requirements',q,{placeholder:'Search ID, wording or evidence criterion'})+
   choose('group','Area',[['','All areas'],...groups.map(x=>[x,x])],group)+choose('status','Baseline status',[['','All statuses'],...Object.entries(states)],status)+'</div>'+b('Filter register','', 'outline'))+
   '<p aria-live="polite" class="tiny">Showing '+S(shown.length)+' of '+S(reg.requirements.length)+'</p>'+
   groups.filter(g=>shown.some(x=>x.group===g)).map(g=>'<section class="req-group"><h3>'+S(g)+'</h3>'+shown.filter(x=>x.group===g).map(row).join('')+'</section>').join(''));
}
