import type {LedgerState} from '../types/finance.ts';
import {buildJsonBackup,parseBackupFile} from './storage.ts';

function canonical(data:unknown) {
  return JSON.stringify(data,(_,value)=>value && typeof value==='object' && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]])):value);
}
async function checksum(value:unknown) {
  const bytes=new TextEncoder().encode(canonical(value));
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}

export async function exportText(state:LedgerState) {
  const backup=buildJsonBackup(state);
  const sha256=globalThis.crypto?.subtle?await checksum(backup):undefined;
  return JSON.stringify({...backup,sha256});
}

export async function inspectBackup(text:string,name:string,state:LedgerState) {
  const result=parseBackupFile(text,name,state.transactions);
  if(!result.ok) return result;
  const {sha256,...file}=JSON.parse(text);
  if(sha256!==undefined && (typeof sha256!=='string' || sha256!==await checksum(file)))
    return {ok:false as const,error:'Checksum mismatch. This backup has changed or is damaged. No records were imported.'};
  const current=buildJsonBackup(state);
  const comparable=(backup:typeof current)=>({...backup,exportedAt:undefined,
    settings:{...backup.settings,lastBackupAt:undefined}});
  const matches=canonical(comparable(file))===canonical(comparable(current));
  return {...result,matches,checked:sha256!==undefined};
}

export type BackupAction='Download requested'|'Share requested'|'Verified match'|'File checked'|'Restored'|'Merged'|'Snapshot restored';
export type BackupKind='Encrypted'|'JSON'|'Local';
interface Log {verifiedAt:string|null;events:{at:string;action:BackupAction;kind:BackupKind}[]}
const key='finora-backups-v1';
const changed='finora-backup-log';
export function readLog(){
  try{return localStorage.getItem(key)??'';}catch{return '';}
}
export function parseLog(raw:string):Log {
  try {
    const log=JSON.parse(raw);
    if(Array.isArray(log.events) && log.events.every((e:Log['events'][number])=>
      typeof e?.at==='string' && typeof e.action==='string' && typeof e.kind==='string')) return log;
  } catch { /* No readable device history */ }
  return {verifiedAt:null,events:[]};
}
export function watchLog(refresh:()=>void){
  window.addEventListener(changed,refresh);
  window.addEventListener('storage',refresh);
  return ()=>{window.removeEventListener(changed,refresh);window.removeEventListener('storage',refresh);};
}
export function logBackup(action:BackupAction,kind:BackupKind) {
  const log=parseLog(readLog());
  const at=new Date().toISOString();
  if(action==='Verified match') log.verifiedAt=at;
  if(['Restored','Merged','Snapshot restored'].includes(action)) log.verifiedAt=null;
  log.events=[{at,action,kind},...log.events].slice(0,20);
  try {
    localStorage.setItem(key,JSON.stringify(log));
    window.dispatchEvent(new Event(changed));
    return true;
  } catch {return false;}
}
export function clearLog() {
  try {localStorage.removeItem(key);} catch {return;}
  window.dispatchEvent(new Event(changed));
}
