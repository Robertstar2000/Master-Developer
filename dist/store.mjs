import {KEY} from './engine.mjs';
import {hydrate} from './wiki.mjs';
const DB='design-loop-wiki';const STORE='workspaces';
let live;
function db(){
 if(!globalThis.indexedDB)return Promise.reject(Error('Offline database unavailable.'));
 if(!live)live=new Promise((res,rej)=>{
  const q=indexedDB.open(DB,1);
  q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains(STORE))q.result.createObjectStore(STORE);};
  q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);q.onblocked=()=>rej(Error('Reload the other workbench tab to unlock storage.'));
 });return live;
}
const indexKey=KEY+'-index';
const workspaceKey=id=>KEY+'-workspace:'+id;
function read(k){try{return JSON.parse(localStorage.getItem(k));}catch{return null;}}
export function localSnapshot(){const s=read(KEY);return s?.id&&s?.records?hydrate(s):null;}
export function localProjects(){return read(indexKey)||{};}
export async function persist(s){
 const at=new Date().toISOString();s.savedAt=at;
 const snapshot=structuredClone(s);
 let ls=false;try{
  const idx=localProjects();idx[s.id]={id:s.id,title:s.brief?.title||'Untitled workspace',savedAt:at};localStorage.setItem(indexKey,JSON.stringify(idx));
  localStorage.setItem(KEY,JSON.stringify(snapshot));
  ls=true;
 }catch{}
 try{
  const d=await db();
  await new Promise((res,rej)=>{
   const tx=d.transaction(STORE,'readwrite');const o=tx.objectStore(STORE);o.put(snapshot,s.id);o.put(s.id,'@active');
   tx.oncomplete=res;tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error);
  });return 'IndexedDB';
 }catch{if(ls){try{localStorage.setItem(workspaceKey(s.id),JSON.stringify(snapshot));}catch{}return 'browser storage';}throw Error('Browser storage could not save this project. Export a backup before you leave.');}
}
export async function load(id=null){
 try{
  const d=await db();
  const get=k=>new Promise((res,rej)=>{const q=d.transaction(STORE).objectStore(STORE).get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);});
  const selected=id??await get('@active');
  const x=selected&&await get(selected);
  if(x?.records)return hydrate(x);
 }catch{}
 const s=localSnapshot();if(!id||id===s?.id)return s;const x=read(workspaceKey(id));return x?.records?hydrate(x):null;
}
export async function projects(){
 try{
  const d=await db();const list=await new Promise((res,rej)=>{
   const q=d.transaction(STORE).objectStore(STORE).getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);
  });
  return Object.values({...localProjects(),...Object.fromEntries(list.filter(x=>x?.id).map(x=>[x.id,{id:x.id,title:x.brief?.title||'Untitled workspace',savedAt:x.savedAt}]))});
 }catch{return Object.values(localProjects());}
}
