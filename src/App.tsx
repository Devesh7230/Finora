import {exportText,logBackup,type BackupKind} from './utils/backup';
import {usePush} from './usePush';
import {currentRecord} from './utils/database';
import {useReminders} from './useReminders';
import type {Notice} from './utils/reminders';
import {NotificationCentre,ReminderBanners} from './components/NotificationCentre';
import {dueKey,recordPayment,schedule,type PaymentRequest,type PaymentInput} from './utils/payments';
import {DeviceSettings,PinScreen,useScreenLock} from './components/Device';
import {seal} from './utils/protection';
import {applyUpdate,usePwa} from './pwa';
import {setAmountsHidden} from './types/finance';
import type {Draft, Entry} from './utils/entries';
import {useLedger, type Session} from './useLedger';
import {openDatabase, recover} from './utils/database';
import {removeCommitment, removeEntry, renameAccount} from './utils/ledger';
import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { DueReminderModal } from './components/DueReminderModal';
import { Header } from './components/Header';
import { InsightsView } from './components/InsightsView';
import { OverviewView } from './components/OverviewView';
import { SettingsView } from './components/SettingsView';
import { TransactionModal } from './components/TransactionModal';
import { TransactionsView } from './components/TransactionsView';
import {
  ActiveView,
  getTodayIso,
  ImportPreview,
  LedgerSettings,
  LedgerState,
  LoanRecord,
  RecurringCommitment,
  Transaction,
} from './types/finance';
import {
  buildCsvExport,
  buildJsonBackup,
  parseBackupFile,
  generateId,
  triggerFileDownload,
} from './utils/storage';


interface ToastState {
  message: string;
  tone: 'neutral' | 'success';
}

export default function App() {
  const [session, setSession] = useState<Session>();
  const [error,setError] = useState('');
  useEffect(() => {
    openDatabase().then(setSession).catch(err => setError(err?.message || 'Browser storage is unavailable.'));
  }, []);
  if (error) return <main role="alert" className="p-6">{error} Keep your browser data intact and retry after checking storage access.</main>;
  if (!session) return <main className="min-h-dvh grid place-content-center justify-items-center gap-4">
    <img width="88" height="88" src={import.meta.env.BASE_URL+'finora-192.png'} alt=""/>
    <h1 className="text-3xl font-display font-semibold">Finora</h1>
  </main>;
  return <Ledger session={session} />;
}

function Ledger({session}: {session: Session}) {
  const {resetting,needsCleanup,restore,revision,ledger,setLedger,status,history,retry,erase} = useLedger(session);
  const saveFailed = status === 'failed' || status === 'conflict';
  const [undo, setUndo] = useState<{before:LedgerState,after:LedgerState,label:string}>();
  const centre=useReminders(ledger);
  const app=usePwa();
  const pushSettings=usePush(session.db,ledger,centre,app.ready,app.online,status==="saved" && !resetting);
  const lock=useScreenLock();
  const [hidden,setHidden]=useState(()=>{
    const value=localStorage.getItem('finora-hide')==='1';
    setAmountsHidden(value);
    return value;
  });
  const [activeView, setActiveView] = useState<ActiveView>(()=>location.hash==="#reminders"?"notifications":window.history.state?.finora ?? 'overview');
  function navigate(view:ActiveView) {
    if (view===activeView) return;
    window.history.pushState({finora:view},'');
    setLedgerDay('');
    setActiveView(view);
    window.scrollTo(0,0);
  }
  useEffect(()=>{
    window.history.replaceState({finora:activeView},'',location.hash==='#reminders'?location.pathname+location.search:location.href);
    function back(e:PopStateEvent) {
      setModalOpen(false);
      setEditingTx(null);
      if(e.state?.finora!=='transactions') setLedgerDay('');
      setActiveView(e.state?.finora ?? 'overview');
      if(!e.state?.entry && !document.querySelector('dialog[open]')) window.scrollTo(0,0);
    }
    window.addEventListener('popstate',back);
    return ()=>window.removeEventListener('popstate',back);
  },[]);
  function openEntry() {
    window.history.pushState({finora:activeView,entry:true},'');
    setModalOpen(true);
  }
  const [ledgerDay,setLedgerDay] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const theme = ledger.settings.theme;
      const isDark = theme === 'dark' || (theme === 'system' && media.matches);
      root.classList.toggle('dark', isDark);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content',isDark?'#221916':'#FFFFFF');
    };

    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [ledger.settings.theme]);



  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 8000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (message: string, tone: 'neutral' | 'success' = 'success') => {
    setToast({ message, tone });
  };

  const [manual,setManual]=useState<PaymentRequest|null>(null);
  const automatic = activeView==='notifications' || saveFailed || lock.privatePreviews ? undefined :
    centre.items.find(n=>n.active && n.due && n.date<=centre.today);

  const [draft,setDraft] = useState<Draft>({});
  const openDraft = (next:Draft) => {
    setDraft(next);
    setEditingTx(null);
    openEntry();
  };
  useEffect(()=>{
    if(lock.locked) return;
    const url=new URL(window.location.href);
    const type=url.searchParams.get('entry');
    if(type!=='expense' && type!=='income' && type!=='transfer') return;
    url.searchParams.delete('entry');
    window.history.replaceState(window.history.state,'',url);
    openDraft({type});
  },[lock.locked]);
  const handleOpenAddModal = () => {
    setDraft(activeView === 'transactions' && ledgerDay ? {date:ledgerDay} : {});
    setEditingTx(null);
    openEntry();
  };

  const handleOpenEditModal = (tx: Transaction) => {
    setDraft({});
    setEditingTx(tx);
    openEntry();
  };

  const handleSaveTransaction = (payload: Entry) => {
    const now = new Date().toISOString();
    if (!payload.id) {
      const daily=centre.items.find(n=>n.kind==='entry' && n.active);
      if(daily && payload.date===centre.today) centre.mark(daily,'Entry added');
    }
    if (payload.id) {
      setLedger((prev) => ({
        ...prev,
        transactions: prev.transactions.map((tx) =>
          tx.id === payload.id
            ? {
                ...tx,
                ...payload,
                ...(tx.commitmentId ? {dueMonth:tx.dueMonth??tx.date.slice(0,7)} : {}),
                id: tx.id,
                updatedAt: now,
              }
            : tx
        ),
      }));
      showToast('Transaction updated');
    } else {
      const created: Transaction = {
        ...payload,
        id: generateId('tx'),
        createdAt: now,
        updatedAt: now,
      };
      setLedger((prev) => ({
        ...prev,
        transactions: [created, ...prev.transactions],
      }));
      showToast('Transaction added');
    }
  };

  const handleDeleteTransaction = (id: string) => {
    const after = removeEntry(ledger,id);
    setUndo({before:ledger,after,label:'Transaction'});
    setLedger(after);
    showToast('Transaction removed', 'neutral');
  };

  const handleUpdateSettings = (partial: Partial<LedgerSettings>) => {
    setLedger((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...partial,
      },
    }));
    showToast('Settings updated');
  };

  const handleAddLoan = (loan: Omit<LoanRecord, 'id' | 'createdAt'>) => {
    const created: LoanRecord = {
      ...loan,
      id: generateId('loan'),
      createdAt: new Date().toISOString(),
    };
    setLedger((prev) => ({
      ...prev,
      loans: [created, ...prev.loans],
    }));
    showToast('Loan record saved');
  };

  const handleDeleteLoan = (loanId: string) => {
    if(!window.confirm('Remove this loan and its outstanding balance? Past payments will remain editable in the ledger.')) return;
    const after={...ledger,loans:ledger.loans.filter(l=>l.id!==loanId)};
    setUndo({before:ledger,after,label:'Loan'});
    setLedger(after);
    showToast('Loan record removed', 'neutral');
  };

  const handleAddCommitment = (item: Omit<RecurringCommitment, 'id' | 'createdAt'>) => {
    const created: RecurringCommitment = {
      ...item,
      firstDueMonth:item.kind==='emi'?undefined:getTodayIso().slice(0,7),
      id: generateId('comm'),
      createdAt: new Date().toISOString(),
    };
    setLedger((prev) => ({
      ...prev,
      commitments: [created, ...prev.commitments],
    }));
    showToast('Recurring entry saved');
  };

  const handleDeleteCommitment = (id: string) => {
    if(!window.confirm('Remove this schedule and its reminders? Past payments will remain editable in the ledger.')) return;
    const after=removeCommitment(ledger,id);
    setUndo({before:ledger,after,label:'Schedule'});
    setLedger(after);
    showToast('Recurring entry removed', 'neutral');
  };

  // Due reminder popup actions
  const payment:PaymentRequest|null = manual ?? (automatic?.due ? {due:automatic.due} : null);
  async function openNotice(n:Notice) {
    if(n.due && (await currentRecord(session.db).catch(()=>null))?.revision!==revision.current){
      showToast("Ledger changed or unavailable. Reload before reviewing payments.","neutral");
      return;
    }
    if(n.due) {setManual({due:n.due});return;}
    if(n.kind==='entry') {
      openDraft({});
      return;
    }
    centre.mark(n,'Reviewed');
    navigate(n.kind==='backup'?'settings':'insights');
  }
  const handleDuePaid = (input:PaymentInput) => {
    if(!payment) return;
    const id=generateId('tx');
    const now=new Date().toISOString();
    const next=recordPayment(ledger,payment,input,id,now);
    setManual(null);
    if(next===ledger) {
      if(!manual && automatic) centre.mark(automatic);
      showToast('Payment already recorded or invalid. Check history.','neutral');
      return;
    }
    setLedger(prev=>prev===ledger?next:recordPayment(prev,payment,input,id,now));
    if(payment.due.kind==='loan' && !payment.edit && next.loans.some(l=>l.id===payment.due.item.id && l.settledAmount<l.totalAmount)) {
      const reminder=centre.items.find(n=>n.id===dueKey(payment.due));
      if(reminder) centre.mark(reminder,'Partial payment');
    }
    showToast(payment.edit?'Payment corrected':input.progressOnly?'Loan progress updated':'Payment recorded');
  };

  const handleEncrypted = async (password:string)=>{
    const encrypted=await seal(await exportText(ledger),password);
    const name='finora-encrypted-'+getTodayIso()+'.json';
    triggerFileDownload(encrypted,name,'application/json');
    const logged=logBackup('Download requested','Encrypted');
    showToast(logged?'Encrypted download requested. Verify the saved file.':'Download requested. History unavailable.');
    return new File([encrypted],name,{type:'application/json'});
  };
  const handleExportJson = async () => {
    try {
      triggerFileDownload(await exportText(ledger),'finora-backup-'+getTodayIso()+'.json','application/json');
      const logged=logBackup('Download requested','JSON');
      showToast(logged?'Download requested. Verify the saved file.':'Download requested. History unavailable.');
    } catch {showToast('Could not prepare the backup. Try again.','neutral');}
  };

  const handleExportCsv = () => {
    const now = new Date();
    const dateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const csv = buildCsvExport(ledger.transactions);
    const filename = `finora-transactions-${dateStamp}.csv`;
    triggerFileDownload(csv, filename, 'text/csv;charset=utf-8;');
    showToast(`Exported ${filename}`);
  };

  function checkedRestore(next:LedgerState,action:'Restored'|'Merged'|'Snapshot restored',kind:BackupKind) {
    const check=parseBackupFile(JSON.stringify(buildJsonBackup(next)),'restore.json',[]);
    if(!check.ok){window.alert(check.error);return false;}
    setUndo(undefined);
    restore(next,action,kind);
    return true;
  }
  const handleApplyImport = (preview: ImportPreview, mode: 'replace' | 'merge',kind:BackupKind) => {
    if(status!=='saved') return window.alert('Wait for pending saves or resolve the save error before restoring.');
    const prev=ledger;
    if (mode === 'replace') {
      if(ledger.transactions.some(t=>(t.loanId && !preview.includesLoans && ledger.loans.some(l=>l.id===t.loanId)) ||
        (t.commitmentId && !preview.includesCommitments && ledger.commitments.some(c=>c.id===t.commitmentId)))) {
        window.alert('This backup lacks loan or schedule details needed to replace linked payments. Use Merge or choose a full backup.');
        return;
      }
      if(!checkedRestore({
        ...prev,
        transactions: preview.transactions,
        loans: preview.includesLoans ? preview.loans : prev.loans,
        commitments:
          preview.includesCommitments ? preview.commitments : prev.commitments,
        settings: {
          ...prev.settings,
          incomeCategories:
            preview.settings?.incomeCategories ?? prev.settings.incomeCategories,
          expenseCategories:
            preview.settings?.expenseCategories ?? prev.settings.expenseCategories,
          accounts: preview.settings?.accounts ??
            [...new Set([...prev.settings.accounts,...Object.keys(preview.settings?.openingBalances??{})])],
          plan: preview.settings?.plan,
          openingBalances: preview.settings?.openingBalances ?? prev.settings.openingBalances,
          lastBackupAt: null,
          theme: preview.settings?.theme ?? prev.settings.theme,
        },
      },'Restored',kind)) return;
      showToast(`Restored ${preview.transactions.length} transactions from backup`);
    } else {
      const existing = new Set(ledger.transactions.map(t => t.id));
      const mergedRows=[...ledger.transactions,...preview.transactions.filter(t=>!existing.has(t.id))];
      const invalidSchedule=preview.commitments.some(c=>c.startMonth && !ledger.commitments.some(old=>old.id===c.id) && !schedule(c,mergedRows));
      if (invalidSchedule || preview.transactions.some(t => !existing.has(t.id) && (
        (t.loanId && ledger.loans.some(l => l.id === t.loanId)) ||
        (t.commitmentId && ledger.commitments.some(c => c.id === t.commitmentId))))) {
        window.alert('Linked payments conflict with existing loans or schedules. Review both backups and use Replace for a complete restore.');
        return;
      }
      {
        const newTxs = preview.transactions.filter((t) => !existing.has(t.id));

        const existingLoanIds = new Set(prev.loans.map((l) => l.id));
        const newLoans = preview.loans.filter((l) => !existingLoanIds.has(l.id));

        const existingCommIds = new Set(prev.commitments.map((c) => c.id));
        const newComms = preview.commitments.filter((c) => !existingCommIds.has(c.id));

        if(!newTxs.length && !newLoans.length && !newComms.length){
          showToast('Nothing new to merge. Your ledger is unchanged.','neutral');
          return;
        }
        if(!checkedRestore({
          ...prev,
          transactions: [...newTxs, ...prev.transactions],
          loans: [...newLoans, ...prev.loans],
          commitments: [...newComms, ...prev.commitments],
        },'Merged',kind)) return;
      }
      showToast(`Merged ${preview.newCount} new transactions`);
    }
    setLedgerDay('');
    navigate('transactions');
  };

  const handleClearAllData = async () => {
    const cleared=await erase({...ledger, transactions:[], loans:[], commitments:[],
      settings:{...ledger.settings,plan:undefined,openingBalances:{},lastBackupAt:null}});
    if(!cleared) return window.alert('Reset did not complete. Your saved ledger was not cleared. Check for pending changes or storage errors.');
    setUndo(undefined);
    centre.reset();
    showToast('Ledger reset', 'neutral');
  };

  return (
    <div inert={resetting} className="min-h-screen flex flex-col overflow-x-hidden bg-[var(--color-paper)] text-[var(--color-madder)]">
      {needsCleanup && <div role="alert" className="bg-red-900 p-3 text-center text-sm text-white">
        Ledger reset saved. Some previous browser data may remain. Check storage access and reload to retry cleanup.
      </div>}
      {saveFailed && (
        <div role="alert" className="sticky top-0 z-[100] bg-red-900 p-3 text-center text-sm text-white">
          {status === 'conflict' ? 'Another tab saved newer data. Export your changes, then reload.' : 'Changes are unsaved.'} Export a JSON backup before closing Finora.
          <button className="ml-3 underline" onClick={handleExportJson}>Export now</button>
          {status === 'conflict'
            ? <button className="ml-3 underline" onClick={()=>window.location.reload()}>Reload saved version</button>
            : <button className="ml-3 underline" onClick={retry}>Retry</button>}
        </div>
      )}
      {lock.locked && <PinScreen lock={lock}/>}
      {(!app.online || app.worker) && <aside className="bg-salvia-tint text-salvia-ink text-center text-sm py-2 px-3">
        {!app.online && <span>Offline · Changes stay on this device. </span>}
        {app.worker && <button className="underline disabled:opacity-60" disabled={status!=='saved'||modalOpen}
          onClick={()=>{if(confirm('Reload Finora to update? Unsubmitted form changes will be lost.')) applyUpdate();}}>Update available · Reload</button>}
      </aside>}
      <Header
        count={centre.items.filter(n=>n.active).length}
        hidden={hidden}
        onToggle={()=>{
          setAmountsHidden(!hidden);
          setHidden(!hidden);
          try {localStorage.setItem('finora-hide',hidden?'0':'1');} catch {showToast('Privacy preference applies until reload','neutral');}
        }}
        onLock={lock.record?lock.lockNow:undefined}
        activeView={activeView}
        onNavigate={navigate}
        onOpenAddModal={handleOpenAddModal}
      />

      <main className={'flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-8 pt-6 lg:py-10 '+(toast && status==='saved'
        ? 'pb-[calc(13rem+env(safe-area-inset-bottom))]' : 'pb-[calc(6rem+env(safe-area-inset-bottom))]')}>
        {centre.failed && <p role="alert">Reminder settings could not be saved on this device.</p>}
        {activeView==='notifications' && <NotificationCentre centre={centre} transactions={ledger.transactions} open={openNotice} pushSettings={pushSettings}/>}
        {activeView==='overview' && (lock.privatePreviews ?
          centre.items.some(item=>item.active) && <button className="mb-4 w-full text-left p-3 rounded-xl border border-hairline bg-surface text-sm"
            onClick={()=>navigate('notifications')}>You have reminders · Review privately</button> :
          <ReminderBanners centre={centre} open={openNotice}/>)}
        {activeView === 'overview' && (
          <OverviewView
            onDraft={openDraft}
            transactions={ledger.transactions}
            today={centre.today}
            onOpenAddModal={handleOpenAddModal}
            onNavigate={navigate}
          />
        )}

        {activeView === 'transactions' && (
          <TransactionsView
            loans={ledger.loans} commitments={ledger.commitments}
            day={ledgerDay} setDay={setLedgerDay}
            openingBalances={ledger.settings.openingBalances}
            onDraft={openDraft}
            transactions={ledger.transactions}
            onOpenAddModal={handleOpenAddModal}
            onEditTransaction={handleOpenEditModal}
            onDeleteTransaction={handleDeleteTransaction}
          />
        )}

        {activeView === 'insights' && (
          <InsightsView
            onPlan={plan=>handleUpdateSettings({plan})}
            transactions={ledger.transactions}
            loans={ledger.loans}
            commitments={ledger.commitments}
            settings={ledger.settings}
            onAddLoan={handleAddLoan}
            onPayment={setManual}
            onReverse={handleDeleteTransaction}
            onStart={(id,startMonth)=>setLedger(prev=>({...prev,commitments:prev.commitments.map(c=>{
              if(c.id!==id) return c;
              const updated={...c,startMonth};
              const plan=schedule(updated,prev.transactions);
              return plan?{...updated,openingPaid:plan.opening}:c;
            })}))}
            onDeleteLoan={handleDeleteLoan}
            onAddCommitment={handleAddCommitment}
            onDeleteCommitment={handleDeleteCommitment}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView
            device={<DeviceSettings lock={lock}/>}
            onEncrypted={handleEncrypted}
            isCurrent={async()=>{
              const saved=await currentRecord(session.db);
              return status==='saved' && saved.revision===revision.current && JSON.stringify(saved.state)===JSON.stringify(ledger);
            }}
            transactions={ledger.transactions}
            loans={ledger.loans}
            commitments={ledger.commitments}
            settings={ledger.settings}
            history={history}
            onRestore={async revision => {
              if(status!=='saved') return window.alert('Resolve pending changes first.');
              if (!window.confirm('Restore this local version? Your current version will be retained in recovery history.')) return;
              try {
                const prior = await recover(session.db,revision);
                if (!prior) throw new Error();
                if(!checkedRestore({...prior,settings:{...prior.settings,lastBackupAt:null}},'Snapshot restored','Local')) return;
                showToast('Local version restored');
              } catch { window.alert('Version unavailable. Reload and try again.'); }
            }}
            onRename={(oldName,name) => setLedger(prev => renameAccount(prev,oldName,name))}
            onUpdateSettings={handleUpdateSettings}
            onExportJson={handleExportJson}
            onExportCsv={handleExportCsv}
            onApplyImport={handleApplyImport}
            onClearAllData={handleClearAllData}
          />
        )}
      </main>

      <footer className="hidden md:block border-t border-[var(--color-hairline)] bg-[var(--color-surface)]">
        <div className="max-w-[1200px] mx-auto px-8 py-5 flex items-center justify-between gap-3 text-xs text-[var(--color-madder-muted)]">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1" aria-hidden="true">
              <span className="w-2.5 h-2.5 bg-[var(--color-carmine)]" />
              <span className="w-2.5 h-2.5 bg-[var(--color-salvia)]" />
              <span className="w-2.5 h-2.5 bg-[var(--color-madder)]" />
            </span>
            <span>Finora · Indian Rupee (₹) personal ledger stored locally in browser</span>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleExportJson}
              className="hover:text-[var(--color-madder)] hover:underline transition-colors"
            >
              Export Backup
            </button>
            <button
              type="button"
              onClick={() => navigate('settings')}
              className="hover:text-[var(--color-madder)] hover:underline transition-colors"
            >
              Settings & Backup
            </button>
          </div>
        </div>
      </footer>

      {modalOpen && <TransactionModal
        draft={draft}
        transactions={ledger.transactions}
        editingTransaction={editingTx}
        settings={ledger.settings}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
          if(window.history.state?.entry) window.history.back();
        }}
        onSave={handleSaveTransaction}
      />}

      {/* Due EMI / Loan Reminder Popup */}
      {payment && !modalOpen && !lock.locked && (manual || !(undo?.after === ledger && toast)) && (
        <DueReminderModal
          key={dueKey(payment.due)+(payment.edit?.id??'')}
          accounts={ledger.settings.accounts}
          request={payment}
          automatic={!manual}
          onPaid={handleDuePaid}
          onUnpaid={()=>automatic && centre.mark(automatic,'Unpaid')}
          onSnooze={until=>automatic && centre.mark(automatic,'Snoozed',until)}
          onClose={()=>manual?setManual(null):automatic && centre.mark(automatic,'Snoozed',Date.now()+3600000)}
        />
      )}

      {toast && status === 'saved' && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] lg:bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-50 sm:max-w-sm bg-[var(--color-accent)] text-white px-4 py-3 rounded-lg sm:rounded-md shadow-lg flex items-center gap-3 text-sm"
        >
          {toast.tone === 'success' && (
            <Check className="w-4 h-4 text-[var(--color-salvia)] shrink-0" aria-hidden="true" />
          )}
          <span className="flex-1">{toast.message}</span>
          {undo?.after === ledger && <button className="underline" onClick={() => {
            setLedger(undo.before); setUndo(undefined); showToast(undo.label+' restored');
          }}>Undo</button>}
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-white/75 hover:text-white min-w-11 min-h-11 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
