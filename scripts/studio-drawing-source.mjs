// Export only canonical, bounded Studio profiles; never load user SCAD code.
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {mechanicalPackage,briefPlate} from '../dist/discipline-loop.mjs';
import {fixtureBrief} from '../dist/studio-flow.mjs';
import {BRACKET_FIELDS,bracketDraft} from '../dist/discipline-bracket.mjs';
import {ENCLOSURE_FIELDS,enclosureDraft} from '../dist/discipline-enclosure.mjs';
const [profile,input,out]=process.argv.slice(2);
const overrides=JSON.parse(await readFile(input,'utf8'));
const catalog={
 plate:{fields:Object.keys(briefPlate(fixtureBrief())),run:o=>mechanicalPackage({inputs:{...briefPlate(fixtureBrief()),...o},profileVersion:2,rev:1,at:new Date().toISOString()})},
 bracket:{fields:BRACKET_FIELDS.map(([k])=>k),run:bracketDraft},
 enclosure:{fields:ENCLOSURE_FIELDS.map(([k])=>k),run:enclosureDraft}
};
if(!Object.hasOwn(catalog,profile)||!overrides||typeof overrides!=='object'||Array.isArray(overrides))throw Error('Invalid profile or parameters.');
const {fields,run}=catalog[profile];
for(const [k,v] of Object.entries(overrides))
 if(!fields.includes(k)||!['string','number'].includes(typeof v))throw Error('Unknown or invalid feature parameter: '+k);
const packet=await run(overrides);
for(const [name,data] of packet.files){
 if(!/^[\w.-]+$/.test(name)||name.startsWith('.'))throw Error('Unsafe output name');
 await writeFile(join(out,name),data instanceof ArrayBuffer?new Uint8Array(data):data,{flag:'wx'});
}
