#!/usr/bin/env python3
"""Build a Studio drawing set and independently render its parts in OpenSCAD."""
import argparse
from collections import Counter
import hashlib
import json
import math
from pathlib import Path
import shutil
import struct
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

PARTS = {
    'plate': [('fixture', '03-fixture.scad', '04-fixture.stl')],
    'bracket': [('bracket', '02-desktop-bracket.scad', '03-desktop-bracket.stl')],
    'enclosure': [(p, f'02-desktop-case-{p}.scad', f'03-desktop-case-{p}.stl') for p in ('base', 'lid')],
}


def mesh_metrics(file):
    data = file.read_bytes()
    if len(data) < 84:
        raise ValueError('Invalid binary STL')
    n, = struct.unpack_from('<I', data, 80)
    if n < 4 or len(data) != 84 + n * 50:
        raise ValueError('Invalid binary STL size')
    edges, points, links = Counter(), set(), {}
    volume = 0.
    for i in range(n):
        seq = struct.unpack_from('<9f', data, 96 + i * 50)
        if not all(math.isfinite(v) for v in seq):
            raise ValueError('Non-finite mesh coordinates')
        a, b, c = (tuple(round(x, 6) for x in seq[j:j+3]) for j in (0, 3, 6))
        cross = (b[1]*c[2]-b[2]*c[1], b[2]*c[0]-b[0]*c[2], b[0]*c[1]-b[1]*c[0])
        u, v = (tuple(p[k]-a[k] for k in range(3)) for p in (b,c))
        if max(abs(u[j]*v[k]-u[k]*v[j]) for j,k in ((0,1),(1,2),(2,0))) < 1e-12:
            raise ValueError('Degenerate facet')
        volume += sum(a[k]*cross[k] for k in range(3))/6
        points.update((a,b,c))
        for p,q in ((a,b),(b,c),(c,a)):
            edges[(p,q)] += 1
            links.setdefault(p,set()).add(q)
    if volume <= 0 or any(count != 1 or edges.get((q,p)) != 1 for (p,q),count in edges.items()):
        raise ValueError('Mesh is not closed and consistently oriented')
    pending, seen = [next(iter(points))], set()
    while pending:
        p = pending.pop()
        if p not in seen:
            seen.add(p)
            pending.extend(links[p]-seen)
    if seen != points:
        raise ValueError('Mesh has disconnected parts')
    bounds = [[f(p[k] for p in points) for k in range(3)] for f in (min,max)]
    return {'bounds_mm':bounds, 'signed_volume_mm3':round(volume,6), 'facets':n, 'connected_closed_mesh':True}


def build(profile, overrides, output):
    node, scad = (shutil.which(x) for x in ('node','openscad'))
    if not node or not scad:
        raise ValueError('Node.js and OpenSCAD must both be on PATH')
    if output.exists():
        raise FileExistsError(f'Output already exists: {output}')
    with TemporaryDirectory(prefix='studio-drawings-') as work:
        work = Path(work)
        params = work/'input.json'
        params.write_text(json.dumps(overrides), encoding='utf8')
        out = work/'out'
        out.mkdir()
        helper = Path(__file__).resolve().with_name('studio-drawing-source.mjs')
        subprocess.run([node,str(helper),profile,str(params),str(out)],check=True,timeout=40)
        checks = {}
        for label, source, studio_mesh in PARTS[profile]:
            mesh = out/f'native-{label}.stl'
            subprocess.run([scad,'--export-format','binstl','-o',str(mesh),str(out/source)],
                           check=True,timeout=90,capture_output=True,text=True)
            reference, native = (mesh_metrics(f) for f in (out/studio_mesh,mesh))
            delta = max(abs(x-y) for rowa,rowb in zip(reference['bounds_mm'],native['bounds_mm'])
                        for x,y in zip(rowa,rowb))
            vol_delta = abs(reference['signed_volume_mm3']-native['signed_volume_mm3'])
            # Canonical solids use the same tessellation; these are numerical
            # agreement limits, not manufacturing tolerances.
            if delta > .005 or vol_delta > max(.05, .00002*reference['signed_volume_mm3']):
                raise ValueError('Studio and OpenSCAD meshes disagree for '+label)
            checks[label] = {'studio':reference,'openscad':native,'worst_bound_delta_mm':round(delta,6),
                             'volume_delta_mm3':round(vol_delta,6)}
        version = subprocess.run([scad,'--version'],check=True,capture_output=True,text=True,timeout=10)
        manifest = {'release':'DRAFT_NOT_RELEASED','profile':profile,'units':'mm',
                    'inputOverrides':overrides,'renderer':(version.stdout or version.stderr).strip(),
                    'checks':checks,'limits':'Digital mesh comparison only; no physical fit, material, strength or fabrication approval.',
                    'sha256':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(out.iterdir())}}
        (out/'native-drawing-checks.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf8')
        archive = work/'draft.zip'
        with ZipFile(archive,'w',ZIP_DEFLATED) as z:
            for p in sorted(out.iterdir()):
                z.write(p,p.name)
        with output.open('xb') as file:
            file.write(archive.read_bytes())
    return manifest


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('profile',choices=PARTS)
    p.add_argument('--parameters',type=Path,help='Small JSON object overriding the canonical profile fields')
    p.add_argument('--out',type=Path,required=True,help='New ZIP file, never overwritten')
    a = p.parse_args()
    try:
        if a.parameters and a.parameters.stat().st_size>20_000:
            raise ValueError('Parameter file exceeds 20 KB')
        override = json.loads(a.parameters.read_text(encoding='utf8')) if a.parameters else {}
        build(a.profile,override,a.out)
    except subprocess.CalledProcessError as e:
        p.error(e.stderr or str(e))
    except (OSError,ValueError,subprocess.TimeoutExpired) as e:
        p.error(str(e))
    print(f'DRAFT_NOT_RELEASED: {a.out}')


if __name__=='__main__':
    main()
