# FreeCAD engineering drawing kit

This is a draft drawing and exchange kit, not a released design. It runs
locally on your computer in [FreeCAD](https://www.freecad.org/download/).
The Workbench website does not run the native FreeCAD program or upload
STEP files for this operation. For a supported Workbench plate, the download
includes a ready-to-open, millimetre STEP solid automatically, with no desktop
CAD needed to generate it. The parameter JSON is for editable FreeCAD history.

## Start from a blank drawing

Open **Workbench-Blank-A4.FCStd**. In the TechDraw workbench, expand the
drawing page in the model tree and edit the template's **Editable Texts**.
Or use **Insert Page using Template** in your own FreeCAD document and
choose **Workbench-A4-TechDraw.svg**.

## Generate views from STEP or Workbench JSON

1. Extract the kit. In FreeCAD choose **Macro → Macros**, then open or
   execute **Make-Workbench-Drawing.FCMacro**. If the downloaded macro is
   not listed, copy it to the Macro dialog’s displayed user macro folder.
   Review the readable source before running it.
2. Select **Workbench-A4-TechDraw.svg**. Next choose a local model
   **.step/.stp**, or **plate-parameters.json** from the Design Loop run’s
   export. Canceling the model picker creates a blank sheet.
3. The macro creates top, front, right and isometric views at a common
   scale. For a supported Workbench plate, it rebuilds editable FreeCAD
   solids from the exact entered parameters and adds envelope dimensions
   where the projected edges are available. A STEP is imported as geometry
   and is not converted into native parametric history.
4. In TechDraw add and review the necessary dimensions, datums, hole
   locations, details, tolerances, finish, notes and **reviewer**. Check the
   source revision, units and critical interfaces before issuing it. **Save
   As → FCStd** for the editable drawing. Use TechDraw export for PDF,
   DXF or SVG as needed. Save the source model and drawing together.
5. Attach the returned FCStd/PDF/STEP or shareable location under
   **Project wiki & graph → Save file artifact** and link it to
   **Engineering**. Record the inspection evidence separately. A file
   attachment alone does not close a verification gate.

## Example

**Workbench-Example-Plate.FCStd** contains a noncritical fixture blank,
two through holes, four views, and associative envelope dimensions.
**Example-Plate-Parameters.json** reproduces the example with the macro.
No example dimensions are applied to your project automatically.

The blank sheet is A4 landscape with third-angle positions, millimetre units,
an editable title block, revision and approval fields, and a notes area.
For a complex assembly, select the needed STEP, then use TechDraw additional
sheets and section/detail views as appropriate. This kit does not invent
missing 3D geometry, perform a physical test, or authorize manufacture.
