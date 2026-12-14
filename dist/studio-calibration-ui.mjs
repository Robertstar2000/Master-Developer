export function calibrationPanel(r,h,draft){
 const {S,b,form}=h;
 if(r.lane!=='mechanical'||!r.image||r.log.length>1||r.status==='running')return '';
 const count=draft?.length??0;
 const note=count<4?['Pick datum corner 1 (lower left).','Pick corner 2 (+X along the lower edge).','Pick corner 3 (opposite datum).','Pick corner 4 (+Y from the datum).'][count]:(count-4)%4===0?'Pick the −X edge of the next opening, or save the current picks.':
   ['','Pick the +X edge of this opening.','Pick the −Y edge of this opening.','Pick the +Y edge of this opening.'][(count-4)%4];
 const marks=(draft??[]).map(([x,y],i)=>'<circle cx="'+(x*1000)+'" cy="'+(y*1000)+'" r="11" fill="'+(i<4?'#cfec94':'#ffad73')+'" stroke="#102225" stroke-width="2"><title>Mark '+(i+1)+'</title></circle>').join('');
 const saved=r.calibration;
 return '<details class="concept-map" '+(count||saved?'open':'')+'><summary>Map a planar image to plate coordinates</summary>'+
  '<p>Use a clear view of the same flat face. Four datum corners set the plane using the brief width and depth. Pick each opening’s four opposite edge points. Do not use measurements from the illustration as a tolerance.</p>'+
  '<p class="result" role="status" id="map-instruction">'+S(note)+'</p>'+
  '<div class="map-stage" data-concept-marker><img id="map-image" alt="Concept image for picking the four face corners and opening edges" src="'+S(r.image)+'"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"><g id="map-marks">'+marks+'</g></svg></div>'+
  '<div class="actions">'+b('Undo last mark','calibration-undo','outline')+b('Clear marks','calibration-clear','outline')+b('Calculate image coordinates','calibration-save','outline')+'</div>'+
  '<details><summary>Enter points with the keyboard instead</summary>'+form('calibration-points','<label>One normalized X,Y pair per line (0 to 1) <textarea name="points" maxlength="5500" rows="6" placeholder="0.1,0.9"></textarea></label>'+b('Load coordinate picks','', 'outline'))+'</details>'+
  (saved?'<p class="result">'+S(saved.candidates.length)+' proposed openings. Review against the controlled dimensions and physical verification.</p>'+
   '<ul>'+saved.candidates.map(x=>'<li>'+S(x.id+' · X '+x.x+' mm, Y '+x.y+' mm, Ø '+x.diameter+' mm · local pick spread '+x.disagreementMm+' mm')+(x.nearestNominal?' · '+S('Nearest nominal H'+x.nearestNominal.index+' is '+x.nearestNominal.centerDifferenceMm+' mm away'):'')+'</li>').join('')+'</ul>'+
   (saved.candidates.length?b('Review proposed holes in a new brief','calibration-adopt','outline'):''):'')+'</details>';
}
