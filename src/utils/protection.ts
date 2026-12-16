const encoder = new TextEncoder();
const iterations = 600000;
const random = (size:number) => crypto.getRandomValues(new Uint8Array(size));

function encode(bytes:Uint8Array) {
  let str = '';
  for (let i=0;i<bytes.length;i+=8192) str+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(str);
}
function decode(value:string) {
  return Uint8Array.from(atob(value),ch=>ch.charCodeAt(0));
}
async function derive(secret:string,salt:Uint8Array<ArrayBuffer>) {
  const key=await crypto.subtle.importKey('raw',encoder.encode(secret),'PBKDF2',false,['deriveBits']);
  return crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations,hash:'SHA-256'},key,256);
}
async function backupKey(password:string,salt:Uint8Array<ArrayBuffer>) {
  return crypto.subtle.importKey('raw',await derive(password,salt),'AES-GCM',false,['encrypt','decrypt']);
}

export async function seal(text:string,password:string) {
  const salt=random(16), iv=random(12);
  const key=await backupKey(password,salt);
  const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encoder.encode(text));
  return JSON.stringify({format:'Finora-encrypted',version:1,iterations,salt:encode(salt),iv:encode(iv),data:encode(new Uint8Array(bytes))});
}

export async function unseal(text:string,password:string) {
  const obj=JSON.parse(text);
  if (obj.format!=='Finora-encrypted' || obj.version!==1 || obj.iterations!==iterations)
    throw new Error('Unsupported encrypted backup');
  const salt=decode(obj.salt),iv=decode(obj.iv);
  if(salt.length!==16 || iv.length!==12) throw new Error('Invalid backup');
  const key=await backupKey(password,salt);
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv},key,decode(obj.data));
  return new TextDecoder().decode(bytes);
}

export const pinKey='finora-screen-pin-v1';
export async function makePin(pin:string) {
  const salt=random(16);
  return JSON.stringify({salt:encode(salt),hash:encode(new Uint8Array(await derive(pin,salt)))});
}
export async function matchesPin(pin:string,record:string) {
  const {salt,hash}=JSON.parse(record);
  return hash===encode(new Uint8Array(await derive(pin,decode(salt))));
}
