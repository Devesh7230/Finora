import type {Transaction, TransactionType} from '../types/finance.ts';

export type Entry = Pick<Transaction, 'type'|'amount'|'title'|'category'|'account'|'date'|'time'|'utcOffsetMinutes'|'toAccount'|'notes'|'paymentMethod'|'tags'|'favourite'> & {id?:string};

export interface Draft {
  type?: TransactionType;
  date?: string;
  copy?: Transaction;
}

export function parseTags(text:string) {
  return [...new Set(text.split(/[,#\s]+/).map(s=>s.trim().toLowerCase()).filter(Boolean))];
}

export function keypad(value:string, key:string) {
  if (key === 'Clear') return '';
  if (key === 'Backspace') return value.slice(0,-1);
  const next = (value || (key === '.' ? '0' : '')) + key;
  return /^\d{1,12}(\.\d{0,2})?$/.test(next) ? next.replace(/^0(?=\d)/,'') : value;
}

export function popularCategories(rows: Transaction[], options:string[], type:TransactionType) {
  const counts = new Map<string,number>();
  for (const t of rows) {
    if (t.type === type && !t.loanId && !t.commitmentId)
      counts.set(t.category,(counts.get(t.category) ?? 0)+1);
  }
  return [...options].sort((a,b)=>(counts.get(b) ?? 0)-(counts.get(a) ?? 0)).slice(0,4);
}

// A closing balance always includes the entire ledger, even during a search.
export function dailyBalances(rows:Transaction[], opening:Record<string,number>, month:string) {
  const [year,m] = month.split('-').map(Number);
  const count = new Date(year,m,0).getDate();
  let total = Object.values(opening).reduce((sum,value)=>sum+value,0);
  const days = new Map<string,{closing:number, count:number, delta:number}>();
  for(let day=1;day<=count;day++) {
    days.set(month+'-'+String(day).padStart(2,'0'), {closing:0,count:0,delta:0});
  }
  for(const row of rows) {
    const change = row.type === 'transfer' ? 0 : row.type === 'expense' ? -row.amount : row.amount;
    if(row.date < month+'-01') total += change;
    const day = days.get(row.date);
    if(day) {
      day.count++;
      day.delta += change;
    }
  }
  for(const day of days.values()) {
    total += day.delta;
    day.closing = total;
  }
  return days;
}
