import type { LedgerState } from '../types/finance';
import { loadLedgerState, STORAGE_KEY, LEGACY_KEYS } from './storage';

interface RecordVersion { revision: number; state: LedgerState; savedAt: string }
export type Snapshot = Pick<RecordVersion, 'revision'|'savedAt'> & { count: number };
export class Conflict extends Error {}

const slots = 5;
const slot = (revision:number) => 'previous-' + (revision % slots);
const record = (state:LedgerState, revision:number): RecordVersion =>
  ({state, revision, savedAt: new Date().toISOString()});

export function openDatabase(): Promise<{db:IDBDatabase, current:RecordVersion}> {
  return new Promise((resolve,reject) => {
    const request = indexedDB.open('finora-ledger', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('records');
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Close other Finora tabs and reload.'));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      // The read and first write share one transaction even if two tabs migrate together.
      const tx = db.transaction('records','readwrite');
      const store = tx.objectStore('records');
      const read = store.get('current');
      let current: RecordVersion;
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => resolve({db,current});
      read.onsuccess = () => {
        try {
          current = read.result;
          if (current === undefined) {
            current = record(loadLedgerState(), 1);
            store.add(current,'current');
          } else if (current.state.version !== 4) {
            throw new Error('Unsupported ledger version. Update Finora before continuing.');
          }
        } catch (error) { reject(error); tx.abort(); }
      };
    };
  });
}

export function commit(db:IDBDatabase, revision:number, state:LedgerState, clear=false,verify=false):Promise<number> {
  return new Promise((resolve,reject) => {
    const tx = db.transaction('records','readwrite');
    const store = tx.objectStore('records');
    const read = store.get('current');
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => resolve(revision + 1);
    read.onsuccess = () => {
      const current:RecordVersion = read.result;
      if (current?.revision !== revision) {
        reject(new Conflict('A different tab saved changes.'));
        tx.abort();
        return;
      }
      if (clear) {
        store.clear();
        try {
          for (const key of [STORAGE_KEY,...LEGACY_KEYS,'ledger237_reminder_ack_v1']) localStorage.removeItem(key);
        } catch (err) { reject(err); tx.abort(); return; }
      } else {
        store.put(current,slot(revision));
        store.put({revision,savedAt:current.savedAt,count:current.state.transactions.length},'meta-' + revision % slots);
      }
      const next=record(state,revision + 1);
      store.put(next,'current');
      if(verify) {
        const check=store.get('current');
        check.onsuccess=()=>{
          if(JSON.stringify(check.result)!==JSON.stringify(next)) tx.abort();
        };
      }
    };
  });
}

export function snapshots(db:IDBDatabase): Promise<Snapshot[]> {
  return new Promise((resolve,reject) => {
    const request = db.transaction('records').objectStore('records').getAll(IDBKeyRange.bound('meta-', 'meta-9'));
    request.onsuccess = () => resolve(request.result.sort((a,b)=>b.revision-a.revision));
    request.onerror = () => reject(request.error);
  });
}

export function recover(db:IDBDatabase, revision:number): Promise<LedgerState | undefined> {
  return new Promise((resolve,reject) => {
    const request = db.transaction('records').objectStore('records').get(slot(revision));
    request.onsuccess = () => resolve(request.result?.revision === revision ? request.result.state : undefined);
    request.onerror = () => reject(request.error);
  });
}

export function currentRecord(db:IDBDatabase):Promise<RecordVersion> {
  return new Promise((resolve,reject)=>{
    const request=db.transaction("records").objectStore("records").get("current");
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}
