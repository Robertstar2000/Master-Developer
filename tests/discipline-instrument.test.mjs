import {test} from 'node:test';
import assert from 'node:assert/strict';
import {instrumentDraft,INSTRUMENT_FIELDS,boardOutline} from '../dist/discipline-instrument.mjs';

test('couples the packaged native board to the same mechanical/thermal records',()=>{
 const p=instrumentDraft(),f=Object.fromEntries(p.files),a=JSON.parse(f['01-instrument-evidence.json']),t=a.thermal;
 assert.equal(p.hold,false);assert.equal(a.approvedForFabrication,false);assert.equal(INSTRUMENT_FIELDS.length,18);
 assert.deepEqual(a.fit.usableEnvelopeMm,[66,46,21]);
 assert.deepEqual(a.fit.best.nominalGapsMm,[14,17]);
 assert.equal(a.fit.verticalMarginMm,9.7);
 assert.deepEqual(boardOutline(f[a.pcb.file]),{widthMm:38,depthMm:12,thicknessMm:1.6,startMm:[50,50],endMm:[88,62],source:'native KiCad Edge.Cuts / gr_rect'});
 assert.ok(f['mechanical/03-desktop-case-base.step'].includes('MANIFOLD_SOLID_BREP'));
 assert.ok(Object.keys(f).some(n=>n.startsWith('eda/')&&n.endsWith('.kicad_sch')));
 assert.ok(Math.abs(t.effectiveAreaM2-.0019734)<1e-10);
 assert.ok(t.stressed.bulkAirC>t.nominal.bulkAirC&&t.stressed.bulkAirC<t.limitC);
 assert.equal(t.pass,true);assert.match(f['00-instrument-interface.pdf'],/^%PDF-1.4/);
 assert.match(f['00-instrument-interface.svg'],/38 x 12/);
 assert.match(f['02-instrument-bom.csv'],/TBD-MOUNT.*OPEN not designed/);
});
test('keeps failures explicit and supports safer board orientation in compatible tray',()=>{
 const hot=instrumentDraft({extraHeatW:.4});assert.equal(hot.hold,true);assert.match(hot.analysis.blocking.join(' '),/thermal/i);
 const near=instrumentDraft({limitC:44});assert.equal(near.hold,true);assert.equal(near.analysis.thermal.outsideModel,false);
 const tooHigh=instrumentDraft({mountedHeightMm:24});assert.equal(tooHigh.analysis.fit.pass,false);assert.equal(tooHigh.hold,true);
 const rot=instrumentDraft({widthMm:36,depthMm:70,extraHeatW:0});
 assert.equal(rot.analysis.fit.best.orientationDeg,90);assert.equal(rot.analysis.fit.pass,true);
 const smaller=instrumentDraft({widthMm:36,depthMm:26,extraHeatW:0});
 assert.equal(smaller.analysis.fit.pass,false);assert.match(smaller.summary,/^HOLD/);
});
test('rejects arbitrary, unsupported or missing native PCB outline definitions',()=>{
 const d=instrumentDraft(),pcb=Object.fromEntries(d.files)[d.analysis.pcb.file];
 assert.equal(boardOutline(pcb.replace('(end 88 62)','(end 92 62)')).widthMm,42);
 assert.throws(()=>boardOutline(pcb.replaceAll('Edge.Cuts','F.SilkS')),/rectangular/);
 assert.throws(()=>boardOutline(pcb.replace('(gr_rect (start','(gr_arc (start')),/rectangular/);
 assert.throws(()=>boardOutline('(kicad_pcb (gr_rect (start 1 1)(end 5 5)(layer "Edge.Cuts")))'),/thickness/);
 assert.throws(()=>instrumentDraft({extraHeatW:'oops'}),/between/);
});
