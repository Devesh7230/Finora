import {clearLog,logBackup,type BackupKind} from './utils/backup';
import { useEffect, useRef, useState } from 'react';
import { commit, Conflict, openDatabase, snapshots, type Snapshot } from './utils/database';
import type {LedgerState} from './types/finance';

export type Session = Awaited<ReturnType<typeof openDatabase>>;

export function useLedger({ db, current }: Session) {
  const [ledger, setLedger] = useState(current.state);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [status, setStatus] = useState<'saved'|'pending'|'failed'|'conflict'>('saved');
  const [attempt, retry] = useState(0);
  const revision = useRef(current.revision);
  const stored = useRef(current.state);
  const clearing = useRef<LedgerState | null>(null);
  const restores=useRef(new WeakMap<LedgerState,{action:'Merged'|'Restored'|'Snapshot restored';kind:BackupKind}>());
  function restore(next:LedgerState,action:'Merged'|'Restored'|'Snapshot restored',kind:BackupKind){
    restores.current.set(next,{action,kind});
    setLedger(next);
  }
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    let active = true;
    const pending = ledger !== stored.current;
    const reset = clearing.current;
    if (pending) setStatus('pending');
    queue.current = queue.current.then(async () => {
      try {
        if (ledger !== stored.current) {
          const check=restores.current.get(ledger);
          const clear=!!reset && reset===clearing.current;
          revision.current = await commit(db, revision.current, ledger, clear, !!check);
          if(check) logBackup(check.action,check.kind);
          if(clear) clearLog();
          if (reset === clearing.current) clearing.current = null;
          stored.current = ledger;
        }
        if (active) setStatus('saved');
        const list = await snapshots(db);
        if (active) setHistory(list);
      } catch (err) {
        if (active) setStatus(err instanceof Conflict ? 'conflict' : 'failed');
      }
    });
    return () => { active = false; };
  }, [ledger, db, attempt]);
  function erase(next: LedgerState) {
    clearing.current = next;
    setLedger(next);
  }
  return {restore, revision, ledger, setLedger, status, history, erase, retry: () => retry(n => n+1)};
}
