// Black-box release smoke: exercise supported end-to-end profiles through CLI,
// not implementation calls. Native geometry/EDA checks have separate scripts.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';

const profileFiles={
 enclosure:[/desktop-case-base\.step$/,/desktop-case-lid\.step$/, /assembly.*\.pdf$/],
 filter:[/\.kicad_sch$/,/\.kicad_pcb$/,/rc-analysis\.json$/],
 bracket:[/desktop-bracket\.step$/,/desktop-bracket\.pdf$/,/desktop-bracket\.stl$/],
 mechanical:[/fixture\.step$/,/fixture\.pdf$/,/fixture\.stl$/],
 electrical:[/\.kicad_sch$/,/\.kicad_pcb$/,/dc-analysis\.json$/],
 process:[/process-balance\.json$/],
 thermal:[/thermal-screen\.json$/],
};
const digest=x=>createHash('sha256').update(x).digest('hex');
function unzip(b){
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength),out=new Map();
 let c=0;
 while(v.getUint32(c,true)===0x04034b50){
  assert.equal(v.getUint16(c+8,true),0,'expected stored ZIP');
  const size=v.getUint32(c+18,true),l=v.getUint16(c+26,true),x=v.getUint16(c+28,true);
  const n=b.toString('utf8',c+30,c+30+l);c+=30+l+x;
  assert(!out.has(n));out.set(n,b.subarray(c,c+size));c+=size;
 }
 return out;
}
const cli=(...args)=>spawnSync(process.execPath,['scripts/studio-local-run.mjs',...args],{encoding:'utf8',timeout:20_000});
test('all seven bounded CLI profiles resume, complete and hash the intended engineering files',()=>{
 const d=mkdtempSync(join(tmpdir(),'studio-release-regression-'));
 try{
  for(const [profile,needed] of Object.entries(profileFiles)){
   const p=join(d,profile),a=['--sample',profile,'--out',p],start=cli(...a,'--one-step');
   assert.equal(start.status,0,profile+': '+start.stderr);
   assert.match(start.stdout,/Checkpointed/,profile);
   assert(!existsSync(join(p,'studio-project-case.zip')),profile+' does not publish incomplete ZIP');
   if(profile==='filter'){
    const wrong=cli('--sample','electrical','--out',p,'--resume');
    assert.notEqual(wrong.status,0);
    assert.match(wrong.stderr,/different input/);
   }
   const resume=cli(...a,'--resume');assert.equal(resume.status,0,profile+': '+resume.stderr);
   assert.match(resume.stdout,/draft-saved/,profile);
   const s=JSON.parse(readFileSync(join(p,'workspace-review.json'),'utf8')).state;
   assert.equal(s.disciplineRuns.length,1,profile);
   const r=s.disciplineRuns[0];
   assert.equal(r.lane,profile);
   assert.equal(r.status,'complete');
   assert.equal(s.active.brief,r.brief);
   const files=unzip(readFileSync(join(p,'studio-project-case.zip'))),m=JSON.parse(files.get('MANIFEST.json'));
   assert.equal(m.status,'DRAFT_NOT_RELEASED');
   assert.equal(files.size,m.files.length+1);
   assert.equal(m.brief,r.brief);
   assert.ok(files.has('00-project-case.docx'));
   assert.ok(files.has('06-provenance/project-graph.json'));
   const declaredPackageNames=m.files.filter(x=>x.name.startsWith('03-engineering/'+profile+'-')).map(x=>x.name);
   for(const re of needed)assert.ok(declaredPackageNames.some(n=>re.test(n)),profile+': missing '+re);
   assert.ok(m.files.every(x=>x.bytes===files.get(x.name)?.byteLength&&x.sha256===digest(files.get(x.name))),profile+': case file integrity');
  }
 }finally{rmSync(d,{force:true,recursive:true});}
});
