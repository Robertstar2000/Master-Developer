import {current,goodUrl} from './engine.mjs';
import {searchContext} from './context.mjs';
const trim=(s,n=14000)=>typeof s==='string'?s.trim().slice(0,n):'';
const words=s=>trim(s).match(/[\p{L}\p{N}][\p{L}\p{N}’.-]{1,}/gu)||[];
const skip=new Set('design build make create investigate idea project prototype using from into with for the and that this which should could would will have want need small about before after more than existing research find study portable please an is are was were it not on at of to'.split(' '));
const uniq=(a)=>{const seen=new Set();return a.filter(x=>{const k=x.toLowerCase();if(seen.has(k)||skip.has(k))return false;seen.add(k);return true;});};
export function researchTarget(s){
 const r=current(s,'brief');
 if(!r||r.status==='stale')return null;
 const b=r.briefSnapshot??s.brief??{},name=trim(b.title,400)||'Design brief',goal=trim(b.goal)||trim(r.body), constraints=trim(b.constraints),acceptance=trim(b.acceptance);
 const keywords=uniq([...words(name),...words(goal)]).slice(0,10);
 const subject=keywords.slice(0,7).join(' ')||trim(name,80);
 return {id:r.id,revision:r.rev,status:r.status,title:name,goal,constraints,acceptance,keywords,
  specQuery:subject+' dimensions specifications',visualQuery:keywords.slice(0,4).join(' ')||subject};
}
const isImageFile=f=>/\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(f?.name||'');
export function researchLanes(s,t=researchTarget(s)){
 if(!t)return {specs:[],visuals:[]};
 const files=new Map((s.wiki?.files||[]).map(f=>[f.id,f]));
 const refs=new Map(s.sources.map(x=>[x.id,x]));
 const hits=searchContext(s,t.keywords.join(' '),60);
 const pin=s.sources.filter(x=>x.briefRef===t.id).map(x=>({id:x.id,title:x.title,kind:'evidence',snippet:x.note}));
 const rows=[...pin,...hits.filter(x=>['file','evidence','note','drawings'].includes(x.kind)&&!pin.some(y=>y.id===x.id))];
 const visuals=[],specs=[];
 for(const x of rows){
  const f=files.get(x.id),r=refs.get(x.id);if(r?.briefRef&&r.briefRef!==t.id)continue;
  const visual=x.kind==='drawings'||isImageFile(f)||r?.kind==='Visual reference';
  const rec={id:x.id,title:x.title,kind:x.kind,excerpt:trim(x.snippet,350),url:goodUrl(r?.url||'')||null,thumb:commonsThumb(r?.thumb)||null,sourceType:r?.kind??null};
  (visual?visuals:specs).push(rec);
 }
 return {specs:specs.slice(0,8),visuals:visuals.slice(0,8)};
}
function requestOptions(){return {signal:AbortSignal.timeout(12000),credentials:'omit',referrerPolicy:'no-referrer'};}
const clean=s=>trim(s,500).replace(/<[^>]*>/g,'').replace(/&(?:nbsp|amp);/g,' ').trim();
const doiOk=/^10\.\d{4,9}\/[-_./:;()\w]+$/i;
export async function lookupSpecs(query,{request=fetch}={}){
 const q=trim(query,180);if(!q)throw Error('Enter a public specifications query.');
 const base=new URL('https://api.crossref.org/works');
 base.search=new URLSearchParams({'query.bibliographic':q,rows:'6',select:'DOI,title,issued,container-title'});
 const r=await request(base,requestOptions());if(!r.ok)throw Error('Crossref returned '+r.status+'.');
 const data=(await r.json()).message?.items;
 return (Array.isArray(data)?data.slice(0,6):[]).flatMap(x=>{
  const d=trim(x?.DOI,250),title=clean(x?.title?.[0]);if(!doiOk.test(d)||!title)return [];
  return [{title,description:[x?.issued?.['date-parts']?.[0]?.[0],clean(x?.['container-title']?.[0])].filter(Boolean).join(' · '),url:'https://doi.org/'+d,kind:'Specifications lead'}];
 });
}
export function commonsThumb(s){
 try{const u=new URL(s);if(u.protocol!=='https:'||!['upload.wikimedia.org','thumb.wikimedia.org'].includes(u.host)||!u.pathname.startsWith('/wikipedia/commons/')||u.username||u.password)return '';u.search='';u.hash='';return u.href;}catch{return '';}
}
export async function lookupVisuals(query,{request=fetch}={}){
 const q=trim(query,160);if(!q)throw Error('Enter a public visual reference query.');
 const base=new URL('https://commons.wikimedia.org/w/api.php');
 base.search=new URLSearchParams({action:'query',format:'json',formatversion:'2',origin:'*',generator:'search',gsrsearch:q,gsrnamespace:'6',gsrlimit:'8',prop:'imageinfo',iiprop:'url|mime|extmetadata',iiurlwidth:'320',iiextmetadatafilter:'LicenseShortName|Artist'});
 const r=await request(base,requestOptions());if(!r.ok)throw Error('Wikimedia Commons returned '+r.status+'.');
 const j=await r.json();if(j.error)throw Error('Wikimedia Commons could not complete the search.');
 const a=j.query?.pages;
 return (Array.isArray(a)?a.slice(0,8):[]).sort((a,b)=>(a.index??100)-(b.index??100)).flatMap(p=>{
  const f=p?.imageinfo?.[0],thumb=commonsThumb(f?.thumburl),page=Number(p?.pageid);
  if(!thumb||!Number.isSafeInteger(page)||page<=0||!['image/jpeg','image/png','image/webp','image/gif','image/svg+xml','image/tiff'].includes(f?.mime))return [];
  return [{title:clean(p.title)?.replace(/^File:\s*/,'')||'Visual reference',thumb,url:'https://commons.wikimedia.org/?curid='+page,
   description:[clean(f.extmetadata?.Artist?.value).slice(0,100),clean(f.extmetadata?.LicenseShortName?.value)||'See source for license'].filter(Boolean).join(' · '),kind:'Visual reference'}];
 });
}
export const technicalSearchLink=q=>'https://www.google.com/search?'+new URLSearchParams({q:trim(q,180)+' engineering datasheet technical drawing'});
export const visualSearchLink=q=>'https://commons.wikimedia.org/w/index.php?'+new URLSearchParams({search:trim(q,160),title:'Special:MediaSearch',type:'image'});

