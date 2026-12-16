import type {Transaction} from '../types/finance.ts';

type Stamp = Pick<Transaction,'date'|'time'|'utcOffsetMinutes'>;
const two = (n:number) => String(n).padStart(2,'0');

export function localStamp(now = new Date()) {
  return {
    date: [now.getFullYear(),two(now.getMonth()+1),two(now.getDate())].join('-'),
    time: two(now.getHours())+':'+two(now.getMinutes()),
    utcOffsetMinutes: -now.getTimezoneOffset() || 0,
  };
}

export function validDate(date:string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date+'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10)===date;
}

export function validTime(time:unknown, offset:unknown) {
  if (time===undefined && offset===undefined) return true;
  return typeof time==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
    && typeof offset==='number' && Number.isInteger(offset) && Math.abs(offset)<=840;
}

// Keep the original offset when editing unrelated fields, including after travel.
export function resolveStamp(date:string,time:string,original?:Stamp|null,now=new Date()):Stamp {
  if (!validDate(date)) throw new Error('Choose a valid date.');
  if (!time) return {date,time:undefined,utcOffsetMinutes:undefined};
  if (original?.date===date && original.time===time) {
    return {date,time,utcOffsetMinutes:original.utcOffsetMinutes};
  }
  const current=localStamp(now);
  if (current.date===date && current.time===time) return current;
  const instant=new Date(date+'T'+time+':00');
  const stamp=localStamp(instant);
  if (stamp.date!==date || stamp.time!==time) {
    throw new Error('That time does not exist on this date in your time zone. Choose another time.');
  }
  return stamp;
}

export function offsetLabel(offset?:number) {
  if (offset===undefined) return '';
  const minutes=Math.abs(offset);
  return 'UTC'+(offset<0?'-':'+')+two(Math.floor(minutes/60))+':'+two(minutes%60);
}

export function clockLabel(time?:string) {
  if (!time) return 'Time unknown';
  const hour=Number(time.slice(0,2));
  return (hour%12 || 12)+time.slice(2)+(hour<12?' AM':' PM');
}

function minuteOfDay(t:Stamp) {
  if (!t.time) return -Infinity;
  const [h,m]=t.time.split(':').map(Number);
  return h*60+m-(t.utcOffsetMinutes??0);
}

// Keep the user-selected ledger date even when the device changes time zone.
export function newestFirst(a:Transaction,b:Transaction) {
  return b.date.localeCompare(a.date) || minuteOfDay(b)-minuteOfDay(a)
    || (b.createdAt??'').localeCompare(a.createdAt??'') || b.id.localeCompare(a.id);
}
