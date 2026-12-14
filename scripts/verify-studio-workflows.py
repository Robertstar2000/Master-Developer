"""Independent digital checks for the exact supported Studio plate/divider ZIPs.

Example on Linux:
  PYTHONPATH=/usr/lib/freecad-python3/lib /usr/bin/python3 \
    scripts/verify-studio-workflows.py --plate downloaded-plate.zip --divider downloaded-divider.zip

Omit both flags to generate the current 88 mm and 90 mm plate drafts and the
default divider from the same production modules used by Studio. Installed
FreeCAD/Open CASCADE, OpenSCAD, Poppler, KiCad CLI and Node.js are required for
their relevant checks. This is not a slicer or physical release test.
"""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import re
import shutil
import struct
import subprocess
import tempfile
from collections import Counter
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
GENERATE = """
import fs from 'node:fs';
import {fixtureBrief} from './dist/studio-flow.mjs';
import {makeWorkflow,briefPlate,archiveManifest} from './dist/discipline-loop.mjs';
import {advance,packet} from './dist/discipline-ui.mjs';
import {zip} from './dist/delivery-pack.mjs';
const [dest,lane,width] = process.argv.slice(1);
const b={id:'digital-check-'+lane,rev:width==='90'?2:1};
const f={...fixtureBrief(),loopW:width};
const r=makeWorkflow(b,lane,'yolo',lane==='mechanical'?briefPlate(f):{});
let final=false;
for(let i=0;i<16&&!final;i++){const a=await advance(r,f);r.log.push(a.entry);final=a.complete;}
if(!final)throw Error('Workflow did not terminate');
const p=await packet(r),m=await archiveManifest(r,p.files);
fs.writeFileSync(dest,zip([...p.files,['MANIFEST.json',JSON.stringify(m)]]));
"""

def command(args, cwd=None, env=None):
    if not shutil.which(args[0]):
        raise SystemExit(f'Required tool missing: {args[0]}')
    return subprocess.run(args, cwd=cwd, env=env, check=True, capture_output=True, text=True).stdout

def load_zip(src, dest):
    dest.mkdir(parents=True, exist_ok=True)
    with ZipFile(src) as z:
        infos = z.infolist()
        assert 2 <= len(infos) <= 80 and sum(x.file_size for x in infos) <= 30_000_000, 'Oversized package'
        names = [i.filename for i in infos]
        assert len(names) == len(set(names)), 'Duplicate archive entries'
        assert all(re.fullmatch(r'[a-zA-Z0-9_.-]+(?:/[a-zA-Z0-9_.-]+)*', n) and '..' not in Path(n).parts for n in names), 'Unsupported name in ZIP'
        m = json.loads(z.read('MANIFEST.json'))
        assert m['state'] == 'DRAFT_NOT_RELEASED' and 'not performed' in m['physicalVerification']
        slots = {v['name']: v for v in m['files']}
        assert set(slots) == set(names) - {'MANIFEST.json'}
        for i in infos:
            if i.filename == 'MANIFEST.json':
                continue
            raw = z.read(i)
            f = slots[i.filename]
            assert hashlib.sha256(raw).hexdigest() == f['sha256'] and len(raw) == f['bytes'], i.filename
            p = dest / i.filename
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(raw)
    return m

def stl(path):
    data = path.read_bytes()
    n = struct.unpack_from('<I', data, 80)[0]
    assert len(data) == 84 + n * 50 and 0 < n <= 30_000
    points, edges, directed = set(), Counter(), Counter()
    for i in range(n):
        tri = list(struct.iter_unpack('<fff', data[96+i*50:132+i*50]))
        tri = [tuple(round(v, 3) for v in p) for p in tri]
        assert len(set(tri)) == 3
        points.update(tri)
        for j in range(3):
            edge = tri[j], tri[(j+1)%3]
            directed[edge] += 1
            edges[tuple(sorted(edge))] += 1
    assert set(edges.values()) == {2}, 'Mesh has an open or non-manifold edge'
    assert all(directed[(a,b)] == directed[(b,a)] == 1 for a,b in edges), 'Mesh edge orientation differs'
    return points, tuple(max(p[i] for p in points)-min(p[i] for p in points) for i in range(3))

def close_group(actual, expected, note, tol=1e-6):
    assert len(actual) == len(expected) and all(math.isclose(a,b,abs_tol=tol) for a,b in zip(actual,expected)), f'{note}: {actual!r} ≠ {expected!r}'

def dxf_circles(path):
    lines = path.read_text().splitlines()
    assert len(lines)%2 == 0
    circles, row = [], None
    for code, value in zip(lines[::2], lines[1::2]):
        if code == '0':
            if row is not None:
                circles.append(tuple(float(row[k]) for k in ('10','20','40')))
            row = {} if value == 'CIRCLE' else None
        elif row is not None:
            row[code] = value
    return sorted(circles)

def check_plate(src, dest):
    import FreeCAD as App  # use installed CAD kernel, not text parsing of the STEP
    import Part
    meta = load_zip(src, dest)
    f = json.loads((dest/'02-feature-map.json').read_text())['features']
    body = f[0]
    dims = [body[k] for k in ('w','h','t')]
    holes = sorted((x['x'],x['y'],x['d']/2) for x in f[1:])
    shape = Part.read(str(dest/'04-fixture.step'))
    assert shape.ShapeType == 'Solid' and shape.isClosed() and shape.isValid() and len(shape.Solids) == 1, 'STEP is not one valid closed solid'
    bbox = shape.BoundBox
    close_group((bbox.XLength,bbox.YLength,bbox.ZLength),dims,'OCC STEP bounds')
    volume = (dims[0]*dims[1]-sum(math.pi*r*r for _,_,r in holes))*dims[2]
    close_group((shape.Volume,),(volume,),'OCC STEP volume')
    cylinders = sorted((f.Surface.Center.x,f.Surface.Center.y,f.Surface.Radius) for f in shape.Faces if isinstance(f.Surface, Part.Cylinder))
    close_group([v for t in cylinders for v in t],[v for t in holes for v in t],'OCC cylinder centers and radii')
    for x,y,_r in holes:
        assert not shape.isInside(App.Vector(x,y,dims[2]/2),1e-6,False)
    drawing = command(['pdftotext',str(dest/'04-fixture.pdf'),'-'])
    for lbl,val in (('WIDTH',dims[0]),('DEPTH',dims[1])):
        got = re.search(rf'{lbl}\s+([.\d]+)',drawing)
        assert got and math.isclose(float(got.group(1)),val),f'Missing matching dimension for {lbl}'
    dxf = dxf_circles(dest/'04-fixture.dxf')
    close_group([v for t in dxf for v in t],[v for t in holes for v in t],'DXF hole positions and radii')
    p,bounds = stl(dest/'04-fixture.stl')
    close_group(bounds,dims,'downloaded STL bounds',tol=.002)
    out=dest/'scad-native.stl'
    command(['openscad','--export-format','binstl','-o',str(out),str(dest/'03-fixture.scad')])
    q,bounds=stl(out)
    close_group(bounds,dims,'native SCAD-rendered STL bounds',tol=.002)
    assert len(p)==len(q), 'Mesh vertex counts differ'
    drift=max(max(min(math.dist(a,b) for b in dst) for a in src) for src,dst in ((p,q),(q,p)))
    assert drift <= .0011, f'Mesh vertex coordinates differ by up to {drift:.6f} mm' 
    return {'run':meta['run'],'brief':meta['brief'],'revision':meta['revision'],'width_mm':dims[0],'holes':holes,
            'valid_step_solid':True,'pdf_extents_match':True,'dxf_holes_match':True,'stl_matches_openscad_vertices_0_0011mm':True,'mesh_max_vertex_drift_mm':round(drift,6),
            'freecad_version':'.'.join(App.Version()[:3])}

def check_divider(src,dest):
    meta=load_zip(src,dest)
    env={**os.environ,'XDG_CACHE_HOME':str(dest/'tools/cache'),'XDG_CONFIG_HOME':str(dest/'tools/config'),'XDG_DATA_HOME':str(dest/'tools/data')}
    sch=list(dest.glob('*.kicad_sch'))
    board=list(dest.glob('*.kicad_pcb'))
    assert len(sch)==len(board)==1, 'Expected one native schematic and board'
    erc=command(['kicad-cli','sch','erc','--exit-code-violations','-o',str(dest/'ERC.txt'),str(sch[0])],cwd=dest,env=env)
    drc=command(['kicad-cli','pcb','drc','--schematic-parity','--exit-code-violations','-o',str(dest/'DRC.txt'),str(board[0])],cwd=dest,env=env)
    assert re.search(r'Found 0 violations',erc)
    report=(dest/'DRC.txt').read_text()
    assert re.search(r'Found 0 DRC violations',report) and re.search(r'Found 0 unconnected pads',report)
    # Check the report explicitly as an extra guard even when the CLI exits successfully.
    assert not re.search(r'(?im)^\[(?:net_conflict|schematic_parity|footprint_mismatch)\]',report)
    return {'run':meta['run'],'revision':meta['revision'],'erc_violations':0,'drc_violations':0,'unconnected_pads':0,
            'schematic_parity_checked':True,'kicad_version':command(['kicad-cli','version'],env=env).strip()}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--plate',type=lambda x:Path(x).resolve(),action='append',default=[])
    p.add_argument('--divider',type=lambda x:Path(x).resolve(),action='append',default=[])
    args=p.parse_args()
    with tempfile.TemporaryDirectory(prefix='studio-native-gate-') as td:
        work=Path(td)
        if not (args.plate or args.divider):
            for lane,w in [('mechanical','88'),('mechanical','90'),('electrical','')]:
                dst=work/f'{lane}-{w}.zip'
                command(['node','--input-type=module','-e',GENERATE,str(dst),lane,w],cwd=ROOT)
                (args.plate if lane=='mechanical' else args.divider).append(dst)
        plates=[check_plate(x, work/f'plate-{i}') for i,x in enumerate(args.plate)]
        dividers=[check_divider(x, work/f'divider-{i}') for i,x in enumerate(args.divider)]
        if [x['width_mm'] for x in plates]==[88,90]:
            assert plates[0]['holes']==plates[1]['holes'] and plates[0]['run']!=plates[1]['run']
        print(json.dumps({'plates':plates,'dividers':dividers,'physical_tests_run':False},indent=2))

if __name__=='__main__':
    main()
