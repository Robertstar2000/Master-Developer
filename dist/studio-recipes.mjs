import {fixtureBrief} from './studio-flow.mjs';
import {briefPlate,lanes} from './discipline-loop.mjs';
const CASES={
 mechanical:['Fixture plate','Verify an 88 × 42 mm footprint and the two through holes with CAD and a dimensioned sheet.','Mechanical Engineering','Independent digital checks: exact envelope and both holes.'],
 bracket:['Slotted desktop angle bracket','Create a small non-load-rated bracket with two slots and check its engineering views.','Mechanical Engineering','Check CAD and mesh geometry, then plan an inert fit check.'],
 enclosure:['Two-piece desktop enclosure','Design a tray and slip-fit lid from controlled clearances.','Mechanical Engineering','Check the nominal interface, two separate solids and tolerance allowance.'],
 electrical:['Passive divider board','Design a passive 0–5 V measure-only divider and compare loaded output.','Electrical Engineering','Compare schematic versus board netlist and confirm component-level nominal and tolerance ranges.'],
 filter:['Passive RC filter board','Create a first-order filter, circuit diagrams and native board files from controlled values.','Electrical Engineering','Check connection parity and calculate the nominal and bounded corner frequency.'],
 process:['Water-blending balance','Compare two plain-water inputs and track a fixed outlet flow and target temperature.','Chemical Engineering','Close mass and energy balances and evaluate input bounds.'],
 thermal:['Passive thermal enclosure','Estimate steady and transient bulk air temperature for a benign desktop example.','Thermal Engineering','Check numerical balances, stated assumptions and a planning limit; no hot-spot claim.'],
 instrument:['Desktop instrument fit and thermal check','Compare a passive divider board against a two-piece case and bounded heat estimate.','Systems Engineering','Check the actual board outline and preliminary measured-fit/thermal validation needs.']
};
export const studioRecipes=()=>Object.entries(CASES).filter(([id])=>Object.hasOwn(lanes,id));
export function sampleBrief(lane,mode='yolo'){
 if(!Object.hasOwn(CASES,lane)||!Object.hasOwn(lanes,lane))throw Error('Choose an available fictional example.');
 if(lane==='mechanical'){
  const c=fixtureBrief();return {...c,workflowAdapter:lane,workflowMode:mode,workflowRun:'inline',workflowInputs:briefPlate(c)};
 }
 const [title,goal,discipline,acceptance]=CASES[lane];
 return {title:title+' (Studio sample)',goal,discipline,acceptance,owner:'Fictional operator',constraints:'Local digital exercise only. No purchases, physical tests, external requests or release. Inputs are example values, not supplied hardware measurements.',
  workType:'design',workflowAdapter:lane,workflowMode:mode,workflowRun:'inline',workflowInputs:{},loopLocalOnly:'on'};
}
export function recipePanel(h){
 const {S,act,card}=h;
 return card('Start with a working example','<p>Open a separate workspace and run a complete local draft. No account or model key needed. Your other projects stay saved.</p><div class="recipe-grid">'+studioRecipes().map(([lane,[title,goal]])=>'<section class="item"><h3>'+S(title)+'</h3><p>'+S(goal)+'</p>'+act('Run example','recipe-run',lane)+'</section>').join('')+'</div>');
}
