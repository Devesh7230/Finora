export interface DeviceKey {
  id:string;
  publicKey:string;
  origin:string;
}

const encode=(bytes:ArrayBuffer)=>btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const decode=(text:string)=>Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')),ch=>ch.charCodeAt(0));
const random=()=>crypto.getRandomValues(new Uint8Array(32));

export async function deviceAvailable() {
  try {
    return window.isSecureContext && window.top===window && !!navigator.credentials &&
      typeof AuthenticatorAttestationResponse!=='undefined' &&
      typeof AuthenticatorAttestationResponse.prototype.getPublicKey==='function' &&
      await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {return false;}
}

async function checkResponse(response:AuthenticatorResponse,auth:ArrayBuffer,challenge:ArrayBuffer,type:string) {
  const client=JSON.parse(new TextDecoder().decode(response.clientDataJSON));
  if(client.type!==type || client.origin!==location.origin || client.crossOrigin ||
    client.challenge!==encode(challenge)) throw new Error('Invalid client data');
  const bytes=new Uint8Array(auth);
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(location.hostname));
  // Require user presence and verification, and bind the response to this host.
  if(bytes.length<37 || encode(auth.slice(0,32))!==encode(hash) || (bytes[32]&5)!==5)
    throw new Error('Device verification required');
}

export async function enrolDevice():Promise<DeviceKey> {
  const challenge=random();
  const credential=await navigator.credentials.create({publicKey:{
    challenge,rp:{name:'Finora',id:location.hostname},
    user:{id:random(),name:'Finora ledger',displayName:'Finora screen lock'},
    pubKeyCredParams:[{type:'public-key',alg:-7}],
    authenticatorSelection:{authenticatorAttachment:'platform',userVerification:'required',residentKey:'preferred'},
    timeout:60000,attestation:'none'
  }});
  if(!(credential instanceof PublicKeyCredential) || !(credential.response instanceof AuthenticatorAttestationResponse))
    throw new Error('No credential');
  const response=credential.response;
  const data=response.getAuthenticatorData();
  await checkResponse(response,data,challenge.buffer,'webauthn.create');
  const key=response.getPublicKey();
  if(!key || response.getPublicKeyAlgorithm()!==-7 || data.byteLength<55 ||
    !(new Uint8Array(data)[32]&64) || encode(data.slice(55,55+new DataView(data).getUint16(53)))!==encode(credential.rawId))
    throw new Error('Unsupported credential');
  await crypto.subtle.importKey('spki',key,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
  return {id:encode(credential.rawId),publicKey:encode(key),origin:location.origin};
}

// WebAuthn uses DER integers. Web Crypto expects two fixed-width P-256 integers.
export function rawSignature(signature:ArrayBuffer) {
  const bytes=new Uint8Array(signature);
  const raw=new Uint8Array(64);
  const invalid=new Error('Invalid signature');
  if(bytes[0]!==48 || bytes[1]!==bytes.length-2) throw invalid;
  let pos=2;
  for(const end of [32,64]) {
    if(bytes[pos++]!==2) throw invalid;
    const length=bytes[pos++];
    if(!length || length>33 || pos+length>bytes.length || bytes[pos]>=128) throw invalid;
    let part=bytes.subarray(pos,pos+length);
    pos+=length;
    if(part.length>1 && part[0]===0) {
      if(part[1]<128) throw invalid;
      part=part.subarray(1);
    }
    if(part.length>32) throw invalid;
    raw.set(part,end-part.length);
  }
  if(pos!==bytes.length) throw invalid;
  return raw;
}

export async function verifyDevice(key:DeviceKey,signal:AbortSignal) {
  if(key.origin!==location.origin) return false;
  const challenge=random();
  const credential=await navigator.credentials.get({signal,publicKey:{
    challenge,rpId:location.hostname,userVerification:'required',timeout:60000,
    allowCredentials:[{type:'public-key',id:decode(key.id),transports:['internal']}]
  }});
  if(!(credential instanceof PublicKeyCredential) || encode(credential.rawId)!==key.id ||
    !(credential.response instanceof AuthenticatorAssertionResponse)) return false;
  const {response}=credential;
  await checkResponse(response,response.authenticatorData,challenge.buffer,'webauthn.get');
  const hash=await crypto.subtle.digest('SHA-256',response.clientDataJSON);
  const signed=new Uint8Array(response.authenticatorData.byteLength+32);
  signed.set(new Uint8Array(response.authenticatorData));
  signed.set(new Uint8Array(hash),response.authenticatorData.byteLength);
  const publicKey=await crypto.subtle.importKey('spki',decode(key.publicKey),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
  return crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},publicKey,rawSignature(response.signature),signed);
}
