import {test} from 'node:test';
import assert from 'node:assert/strict';
import {enclosureDraft,enclosureModel,ENCLOSURE_FIELDS} from '../dist/discipline-enclosure.mjs';
import {inspectBinaryStl} from '../dist/cad-packet.mjs';

test('exports two distinct closed enclosure parts, matched documents and a seated design with clearance',()=>{
 const p=enclosureDraft(),f=Object.fromEntries(p.files),model=JSON.parse(f['01-enclosure-features.json']);
 assert.equal(ENCLOSURE_FIELDS.length,8);
 assert.deepEqual(model.assembled,[72,52,29]);assert.deepEqual(model.usableEnvelope,[66,46,21]);
 assert.deepEqual(model.pilot,[65,45,2]);assert.deepEqual(model.placement.lid,[0,0,24]);
 assert.deepEqual(model.volumes,[27516,17082]);
 assert.equal(model.worstCaseClearancePerSideMm,.2);assert.equal(model.nominalInterferenceVolumeMm3,0);
 for(const [part,height] of [['base',26],['lid',5]]){
  const prefix='desktop-case-'+part, mesh=inspectBinaryStl(f['03-'+prefix+'.stl']);
  assert.ok(mesh.closedEdges&&mesh.components===1);assert.deepEqual(mesh.dimensions,[72,52,height]);
  assert.match(f['02-'+prefix+'.scad'],/W=72; D=52; H=26; T=3;/);
  assert.match(f['03-'+prefix+'.step'],/MANIFOLD_SOLID_BREP/);
  assert.match(f['04-'+prefix+'.pdf'],/^%PDF-1.4/);
  assert.match(f['04-'+prefix+'.svg'],new RegExp('HEIGHT '+height));
  assert.match(f['04-'+prefix+'.dxf'],new RegExp('HEIGHT '+height));
 }
 assert.match(f['00-enclosure-assembled.svg'],/LID SEATED/);
 assert.match(f['00-enclosure-assembled.scad'],/explode \* 14/);
 assert.match(f['04-desktop-case-assembly.pdf'],/66 x 46 x 21/);
 assert.match(f['05-enclosure-bom.csv'],/ENC-001-B,1,[^\n]+\nENC-001-L,1/);
});
test('width and lid revisions propagate to both parts, nominal interference and assembly drawings',()=>{
 const input={widthMm:'74',lidMm:'4'}, revised=enclosureDraft(input),f=Object.fromEntries(revised.files);
 assert.deepEqual(inspectBinaryStl(f['03-desktop-case-base.stl']).dimensions,[74,52,26]);
 assert.deepEqual(inspectBinaryStl(f['03-desktop-case-lid.stl']).dimensions,[74,52,6]);
 assert.match(f['04-desktop-case-assembly.svg'],/Outer width 74 [|] overall height 30/);
 assert.deepEqual(enclosureDraft(input),revised);
});
test('rejects invalid inputs, insufficient siting volume and optimistic tolerance fit',()=>{
 assert.throws(()=>enclosureModel({clearanceMm:.3,toleranceMm:.15}),/slip clearance/i);
 assert.throws(()=>enclosureModel({bodyHeightMm:15,wallMm:5,pilotMm:5}),/usable internal height/);
 assert.throws(()=>enclosureModel({depthMm:' '}),/needs a number/);
 assert.throws(()=>enclosureModel({wallMm:1}),/between/);
 assert.throws(()=>enclosureModel({lidMm:Infinity}),/between/);
});
