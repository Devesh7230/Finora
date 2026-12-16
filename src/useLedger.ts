import {logBackup,type BackupKind} from './utils/backup';
import { useEffect, useRef, useState } from 'react';
import { commit, Conflict, finishReset, openDatabase, snapshots, type Snapshot } from './utils/database';
import type {LedgerState} from './types/finance';

export type Session = Awaited<ReturnType<typeof openDatabase>>;

export function useLedger({ db, current, cleanupPending }: Session) {
  const [ledger, setLedger] = useState(current.state);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [status, setStatus] = useState<'saved'|'pending'|'failed'|'conflict'>('saved');
  const [attempt, retry] = useState(0);
  const revision = useRef(current.revision);
  const stored = useRef(current.state);
  const [resetting,setResetting]=useState(false);
  const [needsCleanup,setNeedsCleanup]=useState(cleanupPending);
  const restores=useRef(new WeakMap<LedgerState,{action:'Merged'|'Restored'|'Snapshot restored';kind:BackupKind}>());
  function restore(next:LedgerState,action:'Merged'|'Restored'|'Snapshot restored',kind:BackupKind){
    restores.current.set(next,{action,kind});
    setLedger(next);
  }
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    let active = true;
    const pending = ledger !== stored.current;
    if (pending) setStatus('pending');
    queue.current = queue.current.then(async () => {
      try {
        if (ledger !== stored.current) {
          const check=restores.current.get(ledger);
          revision.current = await commit(db, revision.current, ledger, false, !!check);
          if(check) logBackup(check.action,check.kind);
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
  async function erase(next:LedgerState) {
    if(status!=='saved' || ledger!==stored.current || resetting) return false;
    setResetting(true);
    try {
      await queue.current;
      revision.current=await commit(db,revision.current,next,true,true);
      stored.current=next;
      setHistory([]);
      setLedger(next);
      setNeedsCleanup(!await finishReset(db));
      return true;
    } catch(error) {
      if(error instanceof Conflict) setStatus('conflict');
      return false;
    } finally {setResetting(false);}
  }
  return {resetting, needsCleanup, restore, revision, ledger, setLedger, status, history, erase, retry: () => retry(n => n+1)};
}
