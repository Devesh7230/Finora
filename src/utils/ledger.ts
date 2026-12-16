import {period} from './payments.ts';
export {payable as canLog} from './payments.ts';
import type {LedgerState, Transaction, LedgerSettings} from '../types/finance.ts';

export function paise(value: number) {
  const cents = Math.round(value * 100);
  if (!Number.isSafeInteger(cents) || Math.abs(value - cents / 100) > 1e-7) {
    throw new Error('Enter a valid rupee amount with up to two decimal places.');
  }
  return cents;
}

export function convertMoney<T extends Pick<LedgerState, 'transactions'|'loans'|'commitments'>>(data: T, convert: (n:number)=>number): T {
  return {
    ...data,
    transactions: data.transactions.map(t => ({...t, amount: convert(t.amount)})),
    loans: data.loans.map(l => ({...l, totalAmount: convert(l.totalAmount), settledAmount: convert(l.settledAmount)})),
    commitments: data.commitments.map(c => ({...c, amount: convert(c.amount)})),
  };
}


export function removeCommitment(state:LedgerState,id:string):LedgerState {
  const item=state.commitments.find(c=>c.id===id);
  if(!item) return state;
  // Backfill payments saved before subscriptionPayment was available.
  const transactions=item.kind==='subscription'
    ? state.transactions.map(t=>t.commitmentId===id?{...t,subscriptionPayment:true}:t)
    : state.transactions;
  return {...state,transactions,commitments:state.commitments.filter(c=>c.id!==id)};
}

export function removeEntry(state: LedgerState, id: string): LedgerState {
  const tx = state.transactions.find(t => t.id === id);
  if (!tx) return state;
  const transactions = state.transactions.filter(t => t.id !== id);
  return {
    ...state, transactions,
    loans: state.loans.map(l => l.id !== tx.loanId ? l : {
      ...l, settledAmount: Math.max(0, l.settledAmount - tx.amount)
    }),
    commitments: state.commitments.map(c => c.id !== tx.commitmentId ? c : {
      ...c,
      paidInstallments: c.kind === 'emi' ? Math.max(0, (c.paidInstallments ?? 0) - 1) : c.paidInstallments,
      lastLoggedMonth: c.lastLoggedMonth !== period(tx) ? c.lastLoggedMonth :
        transactions.filter(t => t.commitmentId === c.id).map(period).sort().at(-1)
    })
  };
}

export function renameAccount(state: LedgerState, oldName: string, name: string): LedgerState {
  const rename = (account: string) => account === oldName ? name : account;
  return {
    ...state,
    settings: {...state.settings,
      plan:state.settings.plan && {...state.settings.plan,cards:state.settings.plan.cards.map(c=>({...c,account:rename(c.account)}))},
      accounts: state.settings.accounts.map(rename),
      openingBalances: Object.fromEntries(Object.entries(state.settings.openingBalances).map(([k,v]) => [rename(k),v]))},
    transactions: state.transactions.map(t => ({...t, account: rename(t.account), toAccount: t.toAccount && rename(t.toAccount)})),
    commitments: state.commitments.map(c => ({...c, account: rename(c.account)}))
  };
}

export function balances(settings: LedgerSettings, transactions: Transaction[]) {
  const map = new Map<string, {name:string, opening:number, balance:number, income:number, expense:number, transferIn:number, transferOut:number, principal:number}>();
  function row(name:string) {
    const opening = Object.hasOwn(settings.openingBalances,name) ? settings.openingBalances[name] : 0;
    if (!map.has(name)) map.set(name, {name, opening, balance:opening, income:0, expense:0, transferIn:0, transferOut:0, principal:0});
    return map.get(name)!;
  }
  settings.accounts.forEach(row);
  Object.keys(settings.openingBalances).forEach(row);
  for (const tx of transactions) {
    const from = row(tx.account);
    if (tx.type === 'transfer') {
      if (!tx.toAccount) continue;
      const to = row(tx.toAccount);
      from.balance -= tx.amount;
      from.transferOut += tx.amount;
      to.balance += tx.amount;
      to.transferIn += tx.amount;
    } else {
      const delta = tx.type === 'income' ? tx.amount : -tx.amount;
      from.balance += delta;
      if (tx.loanId) from.principal += delta;
      else from[tx.type] += tx.amount;
    }
  }
  return Array.from(map.values());
}
