const ENC=new TextEncoder();
const DEC=new TextDecoder('utf-8',{fatal:true});
const magic=ENC.encode('DLS-BACKUP-V1\n');
const rounds=450000;
const minSize=32, maxSize=32_000_000;
const phrase=x=>typeof x==='string'&&x.length>=12&&x.length<=256;
const head=(salt,iv)=>{
 const a=new Uint8Array(magic.length+4+salt.length+iv.length);
 a.set(magic);new DataView(a.buffer).setUint32(magic.length,rounds);
 a.set(salt,magic.length+4);a.set(iv,magic.length+20);return a;
};
async function key(password,salt){
 const seed=await crypto.subtle.importKey('raw',ENC.encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:rounds,salt},seed,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export function isProtectedBackup(a){return a instanceof Uint8Array&&magic.every((x,i)=>a[i]===x);}
export async function protectBackup(text,password){
 if(!phrase(password))throw Error('Use a backup passphrase of at least 12 characters. Keep it somewhere you can retrieve.');
 if(typeof text!=='string')throw Error('No workspace backup to protect.');
 const input=ENC.encode(text);
 if(input.length<minSize||input.length>maxSize)throw Error('Workspace backup size is outside the protected-file limits.');
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),metadata=head(salt,iv);
 const data=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:metadata},await key(password,salt),input));
 const result=new Uint8Array(metadata.length+data.length);result.set(metadata);result.set(data,metadata.length);
 input.fill(0);
 return result;
}
export async function unlockBackup(file,password){
 if(!phrase(password))throw Error('Enter the passphrase used to protect this backup.');
 const n=magic.length+32;
 if(!isProtectedBackup(file)||file.length<n+minSize+16||file.length>maxSize+n+16||
    new DataView(file.buffer,file.byteOffset,file.byteLength).getUint32(magic.length)!==rounds)
  throw Error('This is not a supported Studio encrypted backup.');
 const salt=file.slice(magic.length+4,magic.length+20),iv=file.slice(magic.length+20,n);
 try{
  const result=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:file.slice(0,n)},await key(password,salt),file.slice(n));
  return DEC.decode(result);
 }catch{throw Error('Wrong passphrase or damaged backup. Nothing was imported.');}
}
