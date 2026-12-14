import {dependencies,current} from './engine.mjs';
const clean=(x,n)=>String(x??'').trim().slice(0,n);
const actualDate=x=>!x||(/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x);
const types=['unknown','planned','doing','blocked','done'];
export function updateTaskBaseline(s,id,values){
 const old=s.tasks.find(t=>t.id===id);if(!old)throw Error('Choose a task from this workspace.');
 const source=clean(values.source,480),owner=clean(values.owner,140),due=clean(values.due,12),status=values.status;
 if(source.length<4||!types.includes(status)||!actualDate(due))throw Error('Enter a source of this change and a valid task status and due date.');
 const raw=clean(values.duration,35),n=Number(raw);
 if(raw&&(!Number.isFinite(n)||n<.01||n>3650))throw Error('Planned duration must be 0.01 to 3650 days, or blank if unknown.');
 const pred=Array.isArray(values.predecessors)?[...new Set(values.predecessors)]:[];
 if(pred.length>30||pred.includes(id)||pred.some(p=>!s.tasks.some(t=>t.id===p&&(!t.planRef||t.planRef===old.planRef))))throw Error('Choose up to 30 current predecessors. A task cannot depend on itself or another plan’s archived task.');
 const next={...old,owner,due,status,duration:raw,dependsOn:pred,source};delete next.depends;
 const captured=new Map(s.tasks.map(z=>[z.id,z.id===id?next:z]));
 const busy=new Set(),seen=new Set();
 function visit(k){
  if(busy.has(k))throw Error('The proposed dependency would create a cycle.');
  if(seen.has(k)||!captured.has(k))return;
  busy.add(k);for(const p of dependencies(captured.get(k)))visit(p);
  busy.delete(k);seen.add(k);
 }
 visit(id);
 const choose=x=>({owner:x.owner??'',due:x.due??'',duration:x.duration??'',status:x.status,predecessors:dependencies(x)});
 const event={id:crypto.randomUUID(),task:id,brief:current(s,'brief')?.id??null,at:new Date().toISOString(),source,before:choose(old),after:choose(next)};
 return {next,event};
}
