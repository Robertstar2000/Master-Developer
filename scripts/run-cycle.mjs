import {spawnSync} from 'node:child_process';
import {readdirSync,writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
const rows=[];
const suite=readdirSync('tests').filter(x=>x.endsWith('.test.mjs')).sort().map(x=>'tests/'+x);
for(let i=1;i<=20;i++){
 const name='Pass '+String(i).padStart(2,'0');
 const start=performance.now();
 const f=s=>spawnSync(process.execPath,s,{encoding:'utf8'});
 let mod=0;
 for(const file of readdirSync('dist').filter(x=>x.endsWith('.mjs'))){if(f(['--check','dist/'+file]).status)throw Error('Failed parse of '+file+' on '+name);mod++;}
 const r=f(['--test','--test-reporter=tap',...suite]);
 if(r.status)throw Error(name+' failed:\n'+r.stdout+r.stderr);
 const focus=r.stdout.match(new RegExp('ok \\d+ - '+name+' · (.+)'))?.[1];
 if(!focus)throw Error('Missing focus test for '+name);
 const tests=Number(r.stdout.match(/^# tests (\d+)/m)?.[1]);
 const out={pass:i,focus,modules:mod,tests,elapsedMs:Math.round(performance.now()-start)};
 rows.push(out);console.log(JSON.stringify(out));
}
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(rows,null,2)+'\n');
