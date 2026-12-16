import type {Transaction,TransactionType} from '../types/finance.ts';
import {newestFirst} from './transactionTime.ts';

function cents(value:string) {
  if(!/^\d{1,12}(\.\d{0,2})?$/.test(value)) return null;
  const [whole,fraction='']=value.split('.');
  return BigInt(whole+fraction.padEnd(2,'0'));
}

export function rupees(value:bigint) {
  return String(value/100n)+'.'+String(value%100n).padStart(2,'0');
}

export function calculate(left:string,op:string,right:string) {
  const a=cents(left),b=cents(right);
  if(a===null || b===null) return null;
  const result=op==='+'?a+b:op==='−'?a-b:op==='×'?(a*b+50n)/100n:
    op==='÷' && b>0n?(a*100n+b/2n)/b:null;
  return result && result>0n && result<100000000000000n?rupees(result):null;
}

export function splitBill(amount:string,people:string) {
  const total=cents(amount);
  if(!total || !/^\d{1,3}$/.test(people)) return [];
  const count=BigInt(people);
  if(count<2n || count>total) return [];
  const share=total/count,extra=total%count;
  return [{people:Number(extra),amount:rupees(share+1n)},
    {people:Number(count-extra),amount:rupees(share)}].filter(g=>g.people);
}

export function merchants(rows:Transaction[],type:TransactionType,options:string[]) {
  if(type==='transfer') return [];
  const groups=new Map<string,{title:string;counts:Map<string,number>}>();
  const sorted=rows.filter(t=>t.type===type && !t.loanId && !t.commitmentId &&
    t.title.trim() && t.title!==t.category && options.includes(t.category)).sort(newestFirst);
  for(const t of sorted) {
    const title=t.title.trim(),key=title.toLowerCase();
    const group=groups.get(key)??{title,counts:new Map<string,number>()};
    group.counts.set(t.category,(group.counts.get(t.category)??0)+1);
    groups.set(key,group);
  }
  return [...groups.values()].map(({title,counts})=>({
    title,category:[...counts].sort((a,b)=>b[1]-a[1])[0][0]
  }));
}

export function voiceDraft(text:string) {
  const cleaned=text.trim().replace(/[.!?]$/,'');
  const match=cleaned.match(/^(?:₹\s*|rupees?\s+)?(\d{1,12}(?:\.\d{1,2})?)(?:\s+rupees?)?(?:\s+(?:for |at )?(.+))?$/i);
  if(!match || !cents(match[1]) || (match[2]?.length??0)>80) return null;
  return {amount:match[1],title:match[2]??''};
}
