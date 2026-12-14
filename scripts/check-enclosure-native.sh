#!/usr/bin/env bash
# Independent two-part enclosure checks. Run at repo root:
#   bash scripts/check-enclosure-native.sh
# Uses FreeCAD's Python module, OpenSCAD and ezdxf. Set FREECAD_LIB and CAD_PYTHON if needed.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
export CASE_DIR="$out"
export FREECAD_LIB="${FREECAD_LIB:-/usr/lib/freecad/lib}"
export CAD_PYTHON="${CAD_PYTHON:-/usr/bin/python3}"
for name in node openscad ezdxf; do command -v "$name" >/dev/null || { echo "Missing tool: $name" >&2; exit 2; }; done
if [[ ! -d "$FREECAD_LIB" || ! -x "$CAD_PYTHON" ]]; then echo "Set FREECAD_LIB and CAD_PYTHON." >&2; exit 2; fi
node --input-type=module <<'JS'
import fs from 'node:fs';
import {enclosureDraft} from './dist/discipline-enclosure.mjs';
for(const [id,p] of [['nominal',{}],['revised',{widthMm:74,depthMm:54.25,wallMm:3.25,lidMm:4,clearanceMm:.65}]]){
 const dir=process.env.CASE_DIR+'/'+id;
 fs.mkdirSync(dir);
 for(const [name,data] of enclosureDraft(p).files)fs.writeFileSync(dir+'/'+name,data);
}
JS
for c in nominal revised; do
 for part in base lid; do
  dir="$out/$c"
  openscad --export-format binstl -o "$dir/scad-$part.stl" "$dir/02-desktop-case-$part.scad"
 done
 XDG_CACHE_HOME="$out/cache" ezdxf audit "$dir"/04-*.dxf >"$dir/dxf-audit.txt"
 [ "$(grep -c 'No errors found' "$dir/dxf-audit.txt")" -eq 3 ] || { cat "$dir/dxf-audit.txt"; exit 3; }
done
node --input-type=module <<'JS'
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {inspectBinaryStl} from './dist/cad-packet.mjs';
for(const id of ['nominal','revised']){
 const dir=process.env.CASE_DIR+'/'+id,m=JSON.parse(fs.readFileSync(dir+'/01-enclosure-features.json','utf8'));
 for(const [i,part] of ['base','lid'].entries()){
  const w=m.parameters,expected=[w.widthMm,w.depthMm,i?w.lidMm+w.pilotMm:w.bodyHeightMm];
  for(const source of ['03-desktop-case-'+part+'.stl','scad-'+part+'.stl']){
   const mesh=fs.readFileSync(dir+'/'+source),result=inspectBinaryStl(mesh);
   assert(result.closedEdges&&result.components===1);
   assert(result.dimensions.every((n,i)=>Math.abs(n-expected[i])<0.002));
   let vol=0;
   for(let i=0;i<result.facets;i++){
    const f=j=>mesh.readFloatLE(96+50*i+4*j),a=[f(0),f(1),f(2)],b=[f(3),f(4),f(5)],c=[f(6),f(7),f(8)];
    vol+=(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6;
   }
   assert(Math.abs(vol-m.volumes[i])<.05);
   console.log(id,source,'single closed body:',expected.join(' × '),'mm,',Math.round(vol*1000)/1000,'mm³');
  }
 }
}
JS
env -u PYTHONHOME -u PYTHONPATH LD_LIBRARY_PATH="$FREECAD_LIB${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}" "$CAD_PYTHON" -u -X faulthandler - <<'PY'
import os, sys, json
sys.path.insert(0, os.environ["FREECAD_LIB"])
import FreeCAD, Part
for case in ("nominal", "revised"):
    directory = f'{os.environ["CASE_DIR"]}/{case}'
    with open(directory + "/01-enclosure-features.json", encoding="utf-8") as file:
        model = json.load(file)
    V = FreeCAD.Vector
    pp = model["parameters"]
    W,D,H,T,C,P,G = (pp[k] for k in ("widthMm","depthMm","bodyHeightMm","wallMm","lidMm","pilotMm","clearanceMm"))
    # Build a separate reference using primitives in OpenCascade, not the
    # JavaScript occupancy grid or an exported mesh as our fit verifier.
    base_ref = Part.makeBox(W,D,H).cut(Part.makeBox(W-2*T,D-2*T,H,V(T,T,T)))
    lid_ref = Part.makeBox(W,D,C,V(0,0,H)).fuse(Part.makeBox(W-2*(T+G),D-2*(T+G),P+C/2,V(T+G,T+G,H-P)))
    reference = [base_ref,lid_ref]
    installed = []
    for i, part in enumerate(("base", "lid")):
        s = Part.Shape()
        s.read(f'{directory}/03-desktop-case-{part}.step')
        assert s.isValid() and len(s.Solids) == 1 and reference[i].isValid()
        assert abs(s.Volume-model["volumes"][i])<1e-6 and abs(s.Volume-reference[i].Volume)<1e-6
        dims = s.BoundBox
        expected=model["meshes"][i]["dimensions"]
        assert all(abs(a-b)<1e-6 for a,b in zip((dims.XLength,dims.YLength,dims.ZLength),expected))
        off=model["placement"][part][2]
        M=model["meshes"][i]["dimensions"][2]
        for x in (T/2, W/2, W-T/2):
            for y in (T/2, D/2, D-T/2):
                for z0 in ((P if i else T)/2, (M+ (P if i else T))/2):
                    assert s.isInside(V(x,y,z0),1e-7,False)==reference[i].isInside(V(x,y,z0+off),1e-7,False)
        s.translate(V(*model["placement"][part]))
        installed.append(s)
        print(case,part,"FreeCAD valid exact single solid:",expected,"mm,",round(s.Volume,3),"mm³")
    assert base_ref.common(lid_ref).Volume < 1e-7
    assert installed[0].common(installed[1]).Volume < 1e-7
    boxes = [solid.BoundBox for solid in reference]
    dims = tuple(max(getattr(b, axis+"Max") for b in boxes)-min(getattr(b, axis+"Min") for b in boxes) for axis in "XYZ")
    assert all(abs(a-b)<1e-6 for a,b in zip(dims,model["assembled"]))
    print(case, "independent FreeCAD reference interference 0 mm³",model["assembled"],"mm")
PY
