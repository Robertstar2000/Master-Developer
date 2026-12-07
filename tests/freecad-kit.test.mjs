import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {freeCadKit,freeCadLinks} from '../dist/freecad-kit.mjs';
const get=async u=>{const bytes=await readFile(u);return {ok:true,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length)};};
test('FreeCAD kit contains native blank/sample documents, editable SVG, and the exact per-part input',async()=>{
 const drawing={partNo:'BENCH1',title:'Test fixture',part:{w:70,h:45,t:5,tol:.2,web:3,holes:[]}};
 const bytes=await freeCadKit(drawing,{get});
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength), decoder=new TextDecoder(),entries=new Map();
 let i=0;while(view.getUint32(i,true)===0x04034b50){
  const size=view.getUint32(i+18,true), nameLength=view.getUint16(i+26,true),extra=view.getUint16(i+28,true);
  const name=decoder.decode(bytes.subarray(i+30,i+30+nameLength));const start=i+30+nameLength+extra;
  entries.set(name,bytes.subarray(start,start+size));i=start+size;
 }
 assert.equal(entries.size,8);assert.equal(decoder.decode(entries.get('Workbench-Blank-A4.FCStd').subarray(0,2)),'PK');
 assert.match(decoder.decode(entries.get('Workbench-A4-TechDraw.svg')),/freecad:editable="Reviewer"/);
 assert.deepEqual(JSON.parse(decoder.decode(entries.get('plate-parameters.json'))),{format:'DesignLoopDrawing/1',drawing});
 assert.match(decoder.decode(entries.get('plate.step')),/MANIFOLD_SOLID_BREP/);
 assert.match(freeCadLinks,/not inside this website/);
});
