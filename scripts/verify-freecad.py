from PySide2.QtCore import QCoreApplication
from time import sleep
qt=QCoreApplication([])
import FreeCAD as A, Part, TechDraw, runpy, tempfile, zipfile, math
from pathlib import Path
base=Path('dist/freecad').resolve()
make=runpy.run_path(str(base/'Make-Workbench-Drawing.FCMacro'))['make_doc']
template=base/'Workbench-A4-TechDraw.svg'
with tempfile.TemporaryDirectory(prefix='wb-freecad-') as temp:
 for name,source in [('Workbench-Blank-A4',None),('Workbench-Example-Plate',base/'Example-Plate-Parameters.json')]:
  scratch=Path(temp)/name;scratch.mkdir()
  d,p,m=make(template,source,scratch,pump=qt.processEvents)
  print(name,A.Version()[:3],p.Template.Width,p.Template.Height,len(p.Template.EditableTexts),len(p.Views))
  assert len(p.Template.EditableTexts)==16
  if m:
   print('bounds',m.Shape.BoundBox,'volume',m.Shape.Volume)
   assert len(p.Views)==7 and abs(m.Shape.Volume-(75*46*5-2*math.pi*9*5))<1e-4
   assert len(m.Shape.Solids)==1
   assert all(len(v.getVisibleEdges()) for v in p.Views[:4])
   assert all(v.Type in ('DistanceX','DistanceY') and len(v.References2D)==1 for v in p.Views[4:])
   for j in range(80):
    qt.processEvents(); sleep(.01)
   for view in p.Views[:4]: print(view.Name,view.Direction,view.Scale,view.X,view.Y,len(view.getVisibleEdges()))
   m.Shape.exportStep(str(Path(temp)/'example.step'))
  target=Path(temp)/(name+'.FCStd')
  if '--write-examples' in __import__('sys').argv: target=base/(name+'.FCStd')
  d.saveAs(str(target)); A.closeDocument(d.Name)
  with zipfile.ZipFile(target) as z:
   assert any(x.endswith('.svg') for x in z.namelist())
   assert z.testzip() is None
  d=A.openDocument(str(target));d.recompute()
  assert len(d.EngineeringSheet.Views)==(7 if m else 0)
  assert d.Template.EditableTexts['Status']=='NOT RELEASED'
  A.closeDocument(d.Name)
  if m:
   stps=Path(temp)/'stp';stps.mkdir()
   d,p,imported=make(template,Path(temp)/'example.step',stps)
   assert math.isclose(imported.Shape.Volume,75*46*5-2*math.pi*9*5,rel_tol=1e-7)
   assert len(p.Views)==4
   A.closeDocument(d.Name)
print('Native CAD and STEP round trip passed')
