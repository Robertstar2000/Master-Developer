#!/usr/bin/env bash
# Independent CAD verification for the two Studio desktop bracket reference drafts.
# From repo root: bash scripts/check-bracket-native.sh
# Requires Node, OpenSCAD, ezdxf and a system Python compatible with FreeCAD.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
case_dir=$(mktemp -d)
trap 'rm -rf "$case_dir"' EXIT
export CASE_DIR="$case_dir"
export FREECAD_LIB="${FREECAD_LIB:-/usr/lib/freecad/lib}"
export CAD_PYTHON="${CAD_PYTHON:-/usr/bin/python3}"
for bin in node openscad ezdxf; do command -v "$bin" >/dev/null || { echo "Missing required tool: $bin" >&2; exit 2; }; done
([ -d "$FREECAD_LIB" ] && [ -x "$CAD_PYTHON" ]) || {
  echo "Set FREECAD_LIB and CAD_PYTHON to the installed FreeCAD module and compatible interpreter." >&2; exit 2;
}
mkdir -p "$case_dir/nominal" "$case_dir/revised"
node --input-type=module <<'JS'
import fs from 'node:fs';
import {bracketDraft} from './dist/discipline-bracket.mjs';
for(const [id,input] of [['nominal',{}],['revised',{widthMm:38,depthMm:55.25,slotLengthMm:11.5}]]){
 for(const [name,payload] of bracketDraft(input).files)fs.writeFileSync(process.env.CASE_DIR+'/'+id+'/'+name,payload);
}
JS
for c in nominal revised; do
 dir="$case_dir/$c"
 openscad --export-format binstl -o "$dir/openscad-mesh.stl" "$dir/02-desktop-bracket.scad"
 XDG_CACHE_HOME="$case_dir/cache" ezdxf audit "$dir/04-desktop-bracket.dxf" >"$dir/dxf-audit.txt"
 grep -q 'No errors found' "$dir/dxf-audit.txt" || { cat "$dir/dxf-audit.txt"; exit 3; }
done
node --input-type=module <<'JS'
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {inspectBinaryStl} from './dist/cad-packet.mjs';
for(const id of ['nominal','revised']){
 const dir=process.env.CASE_DIR+'/'+id;
 const model=JSON.parse(fs.readFileSync(dir+'/01-bracket-features.json','utf8'));
 const p=model.parameters,expected=[p.widthMm,p.depthMm,p.heightMm];
 for(const source of ['03-desktop-bracket.stl','openscad-mesh.stl']){
  const mesh=fs.readFileSync(dir+'/'+source),result=inspectBinaryStl(mesh);
  assert(result.closedEdges && result.components===1);
  assert.deepEqual(result.dimensions,expected);
  let volume=0;
  for(let i=0;i<result.facets;i++){
   const f=j=>mesh.readFloatLE(84+50*i+12+4*j),a=[f(0),f(1),f(2)],b=[f(3),f(4),f(5)],c=[f(6),f(7),f(8)];
   volume+=(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6;
  }
  assert(Math.abs(volume-model.volumeMm3)<0.001);
  console.log(id,source,'single closed body:',expected.join(' × '),'mm,',Math.round(volume*1000)/1000,'mm³');
 }
}
JS
env -u PYTHONHOME -u PYTHONPATH LD_LIBRARY_PATH="$FREECAD_LIB${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}" "$CAD_PYTHON" - <<'PY'
import os, sys, json
sys.path.insert(0, os.environ["FREECAD_LIB"])
import FreeCAD, Part
for case in ("nominal", "revised"):
    directory = f'{os.environ["CASE_DIR"]}/{case}'
    with open(directory + "/01-bracket-features.json", encoding="utf-8") as f:
        m = json.load(f)
    shape = Part.Shape()
    shape.read(directory + "/03-desktop-bracket.step")
    bounds = shape.BoundBox
    expected = tuple(m["parameters"][key] for key in ("widthMm", "depthMm", "heightMm"))
    assert shape.isValid() and len(shape.Solids) == 1
    assert all(abs(x - y) < 1e-6 for x, y in zip((bounds.XLength, bounds.YLength, bounds.ZLength), expected))
    assert abs(shape.Volume - m["volumeMm3"]) < 1e-6
    print(case, "FreeCAD valid exact single solid STEP:", expected, "mm,", round(shape.Volume,3), "mm³")
PY
