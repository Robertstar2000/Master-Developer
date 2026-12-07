#!/usr/bin/env python3
"""Optional local STEP/BREP export from a Workbench drawing parameter file."""
import argparse
import json
import math
from pathlib import Path

def real(value, lower, upper, name):
    if type(value) not in (int, float) or not math.isfinite(value) or not lower <= value <= upper:
        raise ValueError(f"Invalid {name}")
    return float(value)

def load_part(path):
    if path.stat().st_size > 50_000:
        raise ValueError("Drawing parameter file exceeds 50 KB")
    envelope = json.loads(path.read_text(encoding="utf8"))
    if envelope.get("format") != "DesignLoopDrawing/1":
        raise ValueError("Use the app's Drawing parameters JSON download")
    row = envelope["drawing"]
    p = row["part"]
    w = real(p["w"], 5, 2000, "width")
    h = real(p["h"], 5, 2000, "depth")
    t = real(p["t"], 0.5, 2000, "thickness")
    tol = real(p["tol"], 0.001, 3, "tolerance")
    web = real(p["web"], 0.1, 100, "minimum web")
    holes = []
    if not isinstance(p["holes"], list) or len(p["holes"]) > 16:
        raise ValueError("Invalid hole count")
    for x in p["holes"]:
        cx = real(x["x"], 0, w, "X")
        cy = real(x["y"], 0, h, "Y")
        r = real(x["d"], 1, min(w, h), "diameter") / 2
        if min(cx, w-cx, cy, h-cy) - r < web+2*tol:
            raise ValueError("Hole edge margin below screening clearance")
        if any(math.hypot(cx-a, cy-b) - r-c < web+3*tol for a,b,c in holes):
            raise ValueError("Hole spacing below screening clearance")
        holes.append((cx, cy, r))
    return w, h, t, holes

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("drawing", type=Path)
    p.add_argument("output", type=Path, help="New file with a .step or .brep extension (existing files are not overwritten)")
    a = p.parse_args()
    if a.output.exists():
        p.error("Output already exists")
    suffix = a.output.suffix.lower()
    if suffix not in (".step", ".brep"):
        p.error("Use .step or .brep")
    try:
        import cadquery as cq
    except ImportError:
        p.error("Install CadQuery in an isolated Python environment before using this optional export")
    w,h,t,holes=load_part(a.drawing)
    solid=cq.Workplane("XY").box(w,h,t,centered=(False,False,False))
    for x,y,r in holes:
        pocket=cq.Workplane("XY").workplane(offset=-1).center(x,y).circle(r).extrude(t+2)
        solid=solid.cut(pocket)
    model=solid.val()
    expected=(w*h-math.pi*sum(r*r for _,_,r in holes))*t
    if len(model.Solids())!=1 or not model.isValid() or not math.isclose(model.Volume(),expected,rel_tol=1e-8,abs_tol=1e-7):
        raise SystemExit("CAD kernel validation failed; no file written")
    cq.exporters.export(model,str(a.output),exportType="STEP" if suffix==".step" else "BREP")
    if suffix==".step":
        roundtrip=cq.importers.importStep(str(a.output)).val()
        if not roundtrip.isValid() or len(roundtrip.Solids())!=1 or not math.isclose(roundtrip.Volume(),expected,rel_tol=1e-7):
            raise SystemExit("STEP round-trip failed validation; do not use the output")
    print(json.dumps({"status":"geometry checked, not design qualified","units":"mm","size":[w,h,t],"through_holes":len(holes),"volume_mm3":model.Volume()}))

if __name__=="__main__":
    main()
