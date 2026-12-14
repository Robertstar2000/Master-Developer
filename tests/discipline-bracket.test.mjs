import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bracketModel,bracketDraft,BRACKET_FIELDS} from '../dist/discipline-bracket.mjs';
import {inspectBinaryStl} from '../dist/cad-packet.mjs';

test('a slotted right-angle bracket shares dimensions and true 3D features between formats',()=>{
 const d=bracketDraft(),files=Object.fromEntries(d.files);
 const f=JSON.parse(files['01-bracket-features.json']);
 assert.equal(f.slots.length,2);assert.deepEqual(f.slots.map(s=>[s.cx,s.cy]),[[9,23],[27,23]]);
 assert.equal(f.volumeMm3,10832);
 assert.match(files['02-desktop-bracket.scad'],/W=36; D=50; H=32; T=4; SL=10; SW=5/);
 assert.match(files['03-desktop-bracket.step'],/^ISO-10303-21;/);
 assert.match(files['03-desktop-bracket.step'],/MANIFOLD_SOLID_BREP/);
 assert.equal((files['03-desktop-bracket.step'].match(/ADVANCED_FACE/g)||[]).length,16);
 assert.match(files['04-desktop-bracket.pdf'],/^%PDF-1.4/);
 assert.match(files['04-desktop-bracket.svg'],/S2\s+CENTER X 27\s+Y 23/);
 assert.match(files['00-bracket-isometric.svg'],/fill-rule="evenodd"/);
 assert.match(files['04-desktop-bracket.dxf'],/WIDTH 36; DEPTH 50; HEIGHT 32/);
 const stl=inspectBinaryStl(files['03-desktop-bracket.stl']);
 assert.equal(stl.components,1);assert.equal(stl.closedEdges,true);assert.deepEqual(stl.dimensions,[36,50,32]);
});
test('editing width alone creates revised geometry without stale slots or thickness',()=>{
 const before=bracketDraft(),after=bracketDraft({widthMm:'38'});
 const f=Object.fromEntries(after.files),a=JSON.parse(f['01-bracket-features.json']);
 assert.deepEqual(a.slots.map(x=>[x.cx,x.cy,x.w,x.h]),[[9.5,23,5,10],[28.5,23,5,10]]);
 assert.deepEqual(inspectBinaryStl(f['03-desktop-bracket.stl']).dimensions,[38,50,32]);
 assert.match(f['04-desktop-bracket.pdf'],/WIDTH 38/);
 assert.notEqual(f['03-desktop-bracket.step'],Object.fromEntries(before.files)['03-desktop-bracket.step']);
 assert.deepEqual(bracketDraft({widthMm:38}),after);
});
test('accepts only bounded parameters and preserves webs at tolerance',()=>{
 assert.equal(BRACKET_FIELDS.length,7);
 assert.throws(()=>bracketModel({widthMm:' '}),/finite/);
 assert.throws(()=>bracketModel({widthMm:18,slotWidthMm:12}),/web/);
 assert.throws(()=>bracketModel({heightMm:14,thicknessMm:10}),/exposed upright/);
 assert.throws(()=>bracketModel({thicknessMm:2,toleranceMm:1}),/Wall thickness/);
 assert.throws(()=>bracketModel({depthMm:Infinity}),/between/);
});
