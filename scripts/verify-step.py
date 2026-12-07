"""Round-trip the browser's STEP exports through the installed FreeCAD/Open CASCADE kernel."""
import json
import math
from pathlib import Path
import subprocess
import tempfile

import FreeCAD as App
import Part

ROOT = Path(__file__).resolve().parents[1]
GENERATE = """
import {step} from './dist/step-export.mjs';
const p=JSON.parse(process.argv[1]);
process.stdout.write(step({partNo:'STEP-ROUNDTRIP',title:'Draft fixture',part:p}));
"""
cases = [
    {"w": 70, "h": 50, "t": 6, "holes": []},
    {"w": 70, "h": 50, "t": 6, "holes": [{"x":15,"y":20,"d":6}]},
    {"w": 88.125, "h": 52.1234, "t": 2.75, "holes": [{"x":13.1234,"y":12,"d":4.5},{"x":68,"y":28.41,"d":7}]},
    {"w": 130, "h": 130, "t": 5.5, "holes": [{"x": 15+x*25,"y":15+y*25,"d": 2+x+y} for x in range(4) for y in range(4)]},
]
with tempfile.TemporaryDirectory() as scratch:
    for i, case in enumerate(cases):
        part = dict(case, tol=.2, web=2)
        raw = subprocess.check_output(["node", "--input-type=module", "-e", GENERATE, json.dumps(part)], cwd=ROOT)
        path = Path(scratch) / f"browser-{i}.step"
        path.write_bytes(raw)
        s = Part.read(str(path))
        assert s.ShapeType == "Solid" and s.isClosed() and s.isValid() and len(s.Solids) == 1
        expected = (part["w"]*part["h"] - sum(math.pi*(x["d"]/2)**2 for x in part["holes"]))*part["t"]
        assert math.isclose(s.Volume, expected, abs_tol=1e-6)
        b = s.BoundBox
        assert all(math.isclose(found, part[k], abs_tol=1e-7) for found,k in zip((b.XLength,b.YLength,b.ZLength),("w","h","t")))
        radii = sorted(f.Surface.Radius for f in s.Faces if isinstance(f.Surface, Part.Cylinder))
        assert radii == sorted(h["d"]/2 for h in part["holes"])
        assert all(not s.isInside(App.Vector(h["x"],h["y"],part["t"]/2),1e-7,False) for h in part["holes"])
        print(f'Valid closed solid; {len(radii)} exact through hole(s); volume {s.Volume:.7f} mm³')
