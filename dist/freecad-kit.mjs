import {step} from './step-export.mjs';
import {zip} from './delivery-pack.mjs';
const files=['START-HERE.md','Workbench-A4-TechDraw.svg','Workbench-Blank-A4.FCStd','Make-Workbench-Drawing.FCMacro','Workbench-Example-Plate.FCStd','Example-Plate-Parameters.json'];
export const freeCadLinks = '<p>Use this A4 TechDraw template for your own STEP model, or rebuild a supported Workbench plate in desktop FreeCAD. A blank native drawing is available before any CAD exists. For supported plates the app includes STEP automatically, without checking for a desktop install.</p><div class="actions"><a href="./freecad/Workbench-Blank-A4.FCStd" download>Blank FreeCAD drawing</a> · <a href="./freecad/Workbench-A4-TechDraw.svg" download>A4 SVG template</a> · <a href="./freecad/Workbench-Example-Plate.FCStd" download>Native example</a></div><p class="tiny">FreeCAD runs on your computer, not inside this website. No CAD or fit check is marked complete on import.</p>';
export async function freeCadKit(drawing=null,{get=globalThis.fetch}={}){
 const assets=await Promise.all(files.map(async name=>{
  const result=await get(new URL('./freecad/'+name,import.meta.url));
  if(!result.ok)throw Error('Could not download the FreeCAD kit asset '+name+'.');
  return [name,new Uint8Array(await result.arrayBuffer())];
 }));
 if(drawing)assets.push(['plate-parameters.json',JSON.stringify({format:'DesignLoopDrawing/1',drawing},null,2)],['plate.step',step(drawing)]);
 return zip(assets);
}
