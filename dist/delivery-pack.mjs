import {fabricationPDF} from './fabrication-pdf.mjs';
import {step} from './step-export.mjs';
import {parseCSV,rows,matrix,latest,required,number} from './studio.mjs';
import {criticalPath,note,STAGES} from './engine.mjs';
import {projectPack,wikiMarkdown,graph} from './wiki.mjs';
import {documentMarkdown,documentHTML,svg,dxf,stl} from './drawings.mjs';
const u8=v=>v instanceof Uint8Array?v:v instanceof ArrayBuffer?new Uint8Array(v):new TextEncoder().encode(v);
const safe=(s,f='artifact')=>String(s??'').replace(/[^a-z0-9_-]/gi,'-').slice(0,82)||f;
const name=(d,f)=>safe(d.title,f)+'-r'+d.rev+'-'+d.id.slice(0,8);
const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let n=0;n<8;n++)c=(c&1?0xedb88320:0)^(c>>>1);return c;});
export const crc32=b=>{let c=~0;for(const x of b)c=table[(c^x)&255]^(c>>>8);return (~c)>>>0;};
export function zip(files){
 if(!files.length||files.length>8000)throw Error('Archive entry count out of bounds.');
 const rec=files.map(([n,d])=>{const b=u8(d);return {n:u8(n),b,crc:crc32(b)};});
 const locals=rec.reduce((a,x)=>a+30+x.n.length+x.b.length,0),central=rec.reduce((a,x)=>a+46+x.n.length,0);
 if(locals+central>70_000_000)throw Error('Archive exceeds 70 MB. Export individual project materials instead.');
 const result=new Uint8Array(locals+central+22),v=new DataView(result.buffer);
 let i=0,j=locals;const w=(o,x)=>v.setUint16(o,x,true),q=(o,x)=>v.setUint32(o,x,true);
 for(const {n,b,crc} of rec){
  q(i,0x04034b50);w(i+4,20);w(i+6,0x800);w(i+12,33);q(i+14,crc);q(i+18,b.length);q(i+22,b.length);w(i+26,n.length);
  result.set(n,i+30);result.set(b,i+30+n.length);
  q(j,0x02014b50);w(j+4,20);w(j+6,20);w(j+8,0x800);w(j+14,33);q(j+16,crc);q(j+20,b.length);q(j+24,b.length);w(j+28,n.length);q(j+42,i);
  result.set(n,j+46);i+=30+n.length+b.length;j+=46+n.length;
 }
 q(j,0x06054b50);w(j+8,rec.length);w(j+10,rec.length);q(j+12,central);q(j+16,locals);
 return result;
}
const xml=x=>String(x).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
export function docx(md){
 const w='http://schemas.openxmlformats.org/wordprocessingml/2006/main',r='http://schemas.openxmlformats.org/package/2006/relationships',o='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const start='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 const p=(s,n)=>'<w:p>'+(n?'<w:pPr><w:keepNext/><w:spacing w:before="160" w:after="60"/></w:pPr>':'')+'<w:r>'+(n?'<w:rPr><w:b/><w:color w:val="183D43"/><w:sz w:val="'+(n===1?'36':'28')+'"/></w:rPr>':'')+'<w:t xml:space="preserve">'+xml(s)+'</w:t></w:r></w:p>';
 return zip([
  ['[Content_Types].xml',start+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
  ['_rels/.rels',start+'<Relationships xmlns="'+r+'"><Relationship Id="rId1" Type="'+o+'/officeDocument" Target="word/document.xml"/></Relationships>'],
  ['word/document.xml',start+'<w:document xmlns:w="'+w+'"><w:body>'+md.split('\n').map(s=>s.startsWith('## ')?p(s.slice(3),2):s.startsWith('# ')?p(s.slice(2),1):p(s)).join('')+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/></w:sectPr></w:body></w:document>']
 ]);
}
export function manuscript(s){
 const title=s.brief?.title||'Untitled research';
 const sec=(t,a)=>'\n\n## '+t+'\n\n'+(a.length?a.join('\n\n'):'Not recorded.');
 const p=latest(s,'protocols');
 return '# '+title+'\n\nResearch notebook export. Draft, not a publication.'+sec('Research question',s.brief?.goal?[s.brief.goal]:[])+sec('Methods',p.map(x=>x.title+' (revision '+x.rev+')\n\nHypothesis: '+x.hypothesis+'\n\n'+x.body+'\n\nMetric: '+x.metric+'; decision threshold: '+x.criterion))+sec('Results',rows(s,'datasets').map(x=>x.title+' · protocol '+x.protocol+'\n\n'+x.body+'\n\n'+JSON.stringify(x.statistics)))+sec('Limitations',['Statistics are descriptive; unlogged or nonnumeric data are excluded explicitly. No causal claim is made.'])+sec('References',s.sources.map((x,i)=>'['+(i+1)+'] '+x.title+' · '+x.note+(x.url?' · '+x.url:'')))+'\n';
}
const deps=t=>t.dependsOn?.length?t.dependsOn:(t.depends?[t.depends]:[]);
export function taskPlan(s,text){
 const parsed=parseCSV(text),requiredKeys=['key','title','owner','duration','dependencies','source'];
 if(requiredKeys.some(k=>!parsed.header.includes(k)))throw Error('Expected CSV headers: '+requiredKeys.join(', ')+'.');
 if(parsed.rows.length>100||s.tasks.length+parsed.rows.length>600)throw Error('Import up to 100 tasks and keep workspace under 600 tasks.');
 const batch=parsed.rows.map(x=>Object.fromEntries(parsed.header.map((k,i)=>[k,x[i]])));
 const keys=new Map();
 for(const x of batch){const k=required(x.key,'task key',60);if(keys.has(k))throw Error('Duplicate task key.');keys.set(k,crypto.randomUUID());}
 const tasks=batch.map(x=>({id:keys.get(x.key.trim()),title:required(x.title,'task title',200),owner:x.owner.trim(),duration:number(x.duration,'task duration',1,3650),source:required(x.source,'task source',600),dependsOn:x.dependencies.split(';').filter(q=>q.trim()).map(q=>{const d=keys.get(q.trim());if(!d)throw Error('Missing predecessor: '+q);return d;}),status:'planned',last:'',due:''}));
 criticalPath(tasks);return tasks;
}
export function importPlan(s,text){
 const tasks=taskPlan(s,text);s.tasks.push(...tasks);note(s,'Imported '+tasks.length+' tasks from reviewed CSV');return tasks;
}
export function kanban(s){
 const order=['planned','doing','blocked','done','unknown'];
 return order.map(k=>({k,tasks:s.tasks.filter(x=>(order.includes(x.status)?x.status:'unknown')===k).map(x=>({...x,waiting:deps(x).filter(d=>s.tasks.some(t=>t.id===d&&t.status!=='done')).length}))}));
}
export function reviewPack(s){
 const files=[['workspace.json',JSON.stringify({format:'DesignLoopWorkspace/2',state:s},null,2)],['wiki.md',wikiMarkdown(s)],['graph.json',JSON.stringify(graph(s),null,2)],['science/research-notebook.md',manuscript(s)],['verification.json',JSON.stringify(matrix(s),null,2)]];
 for(const x of s.records)files.push(['stages/'+safe(x.stage)+'-r'+x.rev+'.md',x.body]);
 for(const x of latest(s,'drawings')){
  const n='drawings/'+safe(x.partNo)+'-r'+x.rev+'-'+x.id.slice(0,8);
  files.push([n+'.pdf',fabricationPDF(x)],[n+'.svg',svg(x)],[n+'.dxf',dxf(x)],[n+'.stl',stl(x)],[n+'.step',step(x)],[n+'.json',JSON.stringify({format:'DesignLoopDrawing/1',drawing:x},null,2)]);
 }
 for(const x of latest(s,'packages')){const n='design/'+name(x,'design'),m=documentMarkdown(s,x);files.push([n+'.md',m],[n+'.html',documentHTML(s,x)],[n+'.docx',docx(m)]);}
 for(const x of rows(s,'datasets'))files.push(['science/'+name(x,'dataset')+'.json',JSON.stringify(x,null,2)]);
 for(const x of s.wiki.files){const fname=x.name.split(/[\\/]/).at(-1),i=fname.lastIndexOf('.'),base=i>0?fname.slice(0,i):fname,ext=i>0?'.'+safe(fname.slice(i+1),'bin'):'';files.push(['attachments/'+x.id+'-'+safe(base,'file')+ext,Uint8Array.from(atob(x.data),y=>y.charCodeAt(0))]);}
 return zip(files);
}
