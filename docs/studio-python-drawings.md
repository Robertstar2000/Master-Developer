# Python + OpenSCAD engineering drawings

**Browser**: open Design Loop Studio → Examples. Choose Fixture Plate, Desktop Bracket, or Two-Piece Enclosure. Run its engineering workflow and download the draft package. These exports need no model key. The controlled dimensions, not concept-image pixels, drive the drawings and geometry.

**Native check**: from the Master-Developer checkout, with Python 3, Node.js and OpenSCAD on PATH:

```bash
python scripts/studio-drawings.py plate --out fixture-drawings.zip
python scripts/studio-drawings.py bracket --out bracket-drawings.zip
python scripts/studio-drawings.py enclosure --out enclosure-drawings.zip
```

The Python runner calls the same geometry and drawing code as Studio, then renders each editable SCAD separately with native OpenSCAD. It compares each native STL to Studio’s STL for a single connected, closed, consistently oriented mesh, matching coordinate bounds and signed volume. The ZIP contains both meshes, PDF/SVG and DXF sheets, STEP, SCAD, inspection notes and a checksum/verification record. The enclosure also has an assembly sheet but separate part meshes. Output paths are never overwritten. STL import units are millimetres.

To revise a dimension, supply `--parameters path.json`. For example, `{"w":90}` changes the fixture’s width and regenerates the package without changing its defined holes. Plate keys: `w`, `h`, `t`, `tol`, `web`, `holes` (one X,Y,diameter line per hole), `material`, `partNo`. Bracket/enclosure keys mirror the defined `BRACKET_FIELDS` and `ENCLOSURE_FIELDS` in their Studio adapters. Unrecognized fields or out-of-bounds parameters are rejected. The runner does not execute arbitrary imported SCAD.

Every export is **DRAFT_NOT_RELEASED**. Digital agreement is not physical fit, structural adequacy or fabrication approval.
