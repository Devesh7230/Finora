import {exportText,inspectBackup} from '../src/utils/backup.ts';
import {financialHealth,spendingPatterns} from '../src/utils/insights.ts';
import {calculate,splitBill,voiceDraft,merchants} from '../src/utils/quickEntry.ts';
import {pushTimes} from '../src/utils/pushSchedule.ts';
import {defaults,notifications,paymentStage,quietAt,type Memory} from '../src/utils/reminders.ts';
import {recordPayment,schedule} from '../src/utils/payments.ts';
import {clockLabel, newestFirst, resolveStamp, offsetLabel} from '../src/utils/transactionTime.ts';
import {seal,unseal,makePin,matchesPin} from '../src/utils/protection.ts';
import {forecast, monthlyReport, spendingLimits} from '../src/utils/planning.ts';
import {dailyBalances, keypad, parseTags, popularCategories} from '../src/utils/entries.ts';
import {paise, balances, removeCommitment, removeEntry, canLog, renameAccount} from '../src/utils/ledger.ts';
﻿import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCsvExport, buildJsonBackup, createInitialState, loadLedgerState, parseBackupFile } from '../src/utils/storage.ts';
import { effectiveDueDay } from '../src/types/finance.ts';

const parse = (data: unknown) => parseBackupFile(JSON.stringify(data), 'test.json', []);
test('full backups distinguish empty lists from missing legacy fields', () => {
  const full = parse(buildJsonBackup(createInitialState()));
  const old = parse({ transactions: [] });
  assert.ok(full.ok && full.preview.includesLoans && full.preview.includesCommitments);
  assert.ok(old.ok && !old.preview.includesLoans && !old.preview.includesCommitments);
});
test('reject partial corruption, duplicate IDs and invalid transfers', () => {
  const tx = { id: '1', title: 'Lunch', date: '2026-01-01', amount: 12, type: 'expense' };
  for (const row of [{}, tx, { ...tx, id: '2', type: 'transfer' }]) {
    assert.equal(parse({transactions: [tx, row]}).ok, false);
  }
});
test('read failure preserves the original ledger', () => {
  let writes = 0;
  Object.assign(globalThis, {window: {localStorage: {
    getItem: () => '{',
    setItem: () => { writes++; throw new Error('quota'); }
  }}});
  assert.throws(loadLedgerState);
  assert.equal(writes, 0);

});
test('month-end reminders include leap years', () => {
  assert.equal(effectiveDueDay(31, '2024-02'), 29);
  assert.equal(effectiveDueDay(30, '2026-02'), 28);
  assert.equal(effectiveDueDay(1, '2026-04'), 1);
});

test('money, principal, opening balances and transfers survive backup and rename', () => {
  const state = createInitialState();
  state.settings.openingBalances = {Cash: -500};
  const base = {id:'a', title:'test', date:'2026-01-01', account:'Cash', category:'Other',createdAt:'now',updatedAt:'now'};
  state.transactions = [
    {...base,type:'income',amount:paise(10.10)},
    {...base,id:'b',type:'expense',amount:paise(0.1),loanId:'loan'},
    {...base,id:'c',type:'transfer',amount:paise(2.99),toAccount:'Savings'},
  ];
  state.loans = [{id:'loan',person:'Joe',direction:'taken',totalAmount:11,settledAmount:10,createdAt:'now',expectedDate:'2026-01-01'}];
  const next = renameAccount(state,'Cash','Wallet');
  const rows = balances(next.settings,next.transactions);
  assert.equal(rows.find(r=>r.name==='Wallet')?.balance,201);
  assert.equal(rows.find(r=>r.name==='Wallet')?.expense,0);
  assert.equal(rows.find(r=>r.name==='Savings')?.balance,299);
  const backup = buildJsonBackup(next);
  assert.equal(backup.transactions[0].amount,10.10);
  const result = parse(backup);
  assert.ok(result.ok);
  assert.equal(result.preview.settings?.openingBalances?.Wallet,-500);
  assert.equal(result.preview.transactions[1].loanId,'loan');
  assert.equal(result.preview.expenseTotal,0);
  assert.equal(removeEntry(next,'b').loans[0].settledAmount,0);
  assert.throws(()=>paise(1.005));
});
test('deleting a linked EMI reopens the month exactly once',()=>{
  const state=createInitialState();
  const c = {id:'schedule',title:'Bike',kind:'emi' as const,amount:100,dayOfMonth:1,account:'Cash',category:'EMI',createdAt:'now',paidInstallments:1,totalInstallments:2,lastLoggedMonth:'2026-03'};
  state.commitments=[c];
  state.transactions=[{id:'paid',type:'expense',title:c.title,account:c.account,category:c.category,amount:c.amount,commitmentId:c.id,date:'2026-03-01',createdAt:'now',updatedAt:'now'}];
  assert.equal(canLog({...c,lastLoggedMonth:undefined},'2026-03',state.transactions),false);
  const next=removeEntry(state,'paid');
  assert.equal(next.commitments[0].paidInstallments,0);
  assert.equal(canLog(next.commitments[0],'2026-03',next.transactions),true);
  assert.equal(canLog({...c,paidInstallments:2},'2026-04',[]),false);
});

test('daily closing includes prior months and loan principal, ignores internal transfers',()=>{
  const base = {id:'1',account:'Cash',title:'One',category:'Groceries',createdAt:'now',updatedAt:'now'};
  const rows = [
    {...base,date:'2024-01-31',type:'income' as const,amount:1099},
    {...base,date:'2024-02-02',type:'transfer' as const,toAccount:'Bank',amount:499},
    {...base,date:'2024-02-02',type:'expense' as const,amount:50,loanId:'principal'},
    {...base,date:'2024-02-29',type:'expense' as const,amount:1,category:'Tea'},
    {...base,date:'2024-03-01',type:'income' as const,amount:500}
  ];
  const days=dailyBalances(rows,{Bank:-100,Cash:200},'2024-02');
  assert.equal(days.size,29);
  assert.equal(days.get('2024-02-01')?.closing,1199);
  assert.equal(days.get('2024-02-02')?.closing,1149);
  assert.equal(days.get('2024-02-29')?.closing,1148);
  assert.equal(popularCategories(rows,['Groceries','Tea'],'expense')[0],'Tea');
});
test('keypad limits fractions, tags are searchable and deduplicated',()=>{
  assert.equal(['.','0','1','2'].reduce(keypad,''),'0.01');
  assert.equal(keypad('0.01','Backspace'),'0.0');
  assert.equal(keypad('10','00'),'1000');
  assert.deepEqual(parseTags('Work, work #TRAVEL'),['work','travel']);
});

test('plans round trip in rupees, follow card renames and reject invalid limits',()=>{
  const state=createInitialState();
  state.settings.plan={budgets:[{month:'2026-04',category:'',limit:34567}],
    goals:[{name:'Travel',target:99900,saved:4231}],cards:[{account:'Credit Card',limit:120000,dueDay:31}]};
  state.commitments=[{id:'sub',kind:'subscription',amount:2200,account:'Cash',title:'Music',dayOfMonth:10,category:'Subscriptions',createdAt:'now'}];
  const backup=buildJsonBackup(state);
  assert.equal(backup.settings.plan?.goals[0].saved,42.31);
  const result=parse(backup);
  assert.ok(result.ok);
  assert.deepEqual(result.preview.settings?.plan,state.settings.plan);
  assert.deepEqual(result.preview.commitments,state.commitments);
  assert.equal(renameAccount(state,'Credit Card','Card 2').settings.plan?.cards[0].account,'Card 2');
  backup.settings.plan!.cards[0].limit=-1;
  assert.equal(parse(backup).ok,false);
});

test('card transfers and principal are excluded from spending, not double counted in worth',()=>{
  const state=createInitialState();
  state.settings.openingBalances={Cash:12000};
  const plan={budgets:[{month:'2026-02',category:'Food',limit:500}],goals:[],cards:[{account:'Credit Card',limit:10000,dueDay:31}]};
  state.settings.plan=plan;
  const base={account:'Credit Card',category:'Food',title:'Meal',date:'2026-02-01',createdAt:'now',updatedAt:'now'};
  state.transactions=[
    {...base,id:'1',amount:900,type:'expense'},
    {...base,id:'2',amount:300,type:'transfer',account:'Cash',toAccount:'Credit Card'},
    {...base,id:'3',amount:100,type:'expense',account:'Cash',loanId:'loan'}
  ];
  state.loans=[{id:'loan',totalAmount:600,settledAmount:100,person:'Sam',expectedDate:'2026-02-28',createdAt:'now',direction:'taken'}];
  assert.equal(spendingLimits(plan,state.transactions,'2026-02','2026-02-28')[0].spent,900);
  assert.equal(monthlyReport(state.transactions,'2026-02').principal,-100);
  const result=forecast(state,'2026-02-01');
  assert.equal(result.balance,11000);
  assert.equal(result.netWorth,10500);
  assert.equal(result.projected,10500);
  assert.equal(result.events.find(e=>e.kind==='Card due')?.date,'2026-02-28');
});
test('30-day outlook crosses months, clamps dates and stops completed EMIs',()=>{
  const state=createInitialState();
  const base={account:'Cash',title:'Plan',category:'Bills',createdAt:'now',dayOfMonth:31,amount:99};
  state.commitments=[
    {...base,kind:'subscription',id:'s',lastLoggedMonth:'2026-01'},
    {...base,kind:'emi',id:'i',totalInstallments:2,paidInstallments:1},
    {...base,kind:'salary',id:'j',dayOfMonth:2,amount:500,lastLoggedMonth:'2026-01'}
  ];
  const result=forecast(state,'2026-01-31');
  assert.equal(result.events.length,3);
  assert.equal(result.projected,302);
  assert.equal(result.events.at(-1)?.date,'2026-02-28');
});

test('encrypted backups round trip and reject altered data and incorrect passwords',async()=>{
  const text='{"title":"Coffee ₹49.50"}';
  const password='local test password';
  const file=await seal(text,password);
  assert.ok(!file.includes('Coffee'));
  assert.equal(await unseal(file,password),text);
  await assert.rejects(unseal(file,'invalid'));
  const changed=JSON.parse(file);
  changed.data=(changed.data[0]==='a'?'b':'a')+changed.data.slice(1);
  await assert.rejects(unseal(JSON.stringify(changed),password));
});
test('screen PIN uses independent salts and validates the original PIN',async()=>{
  const a=await makePin('102030');
  assert.notEqual(a,await makePin('102030'));
  assert.equal(await matchesPin('102030',a),true);
  assert.equal(await matchesPin('012345',a),false);
});

test('transaction time survives travel and date-only entries stay unknown',()=>{
  const stamp={date:'2026-01-05',time:'00:01',utcOffsetMinutes:330};
  assert.deepEqual(resolveStamp(stamp.date,stamp.time,stamp),stamp);
  assert.equal(clockLabel(stamp.time),'12:01 AM');
  assert.equal(clockLabel('12:00'),'12:00 PM');
  assert.equal(clockLabel(),'Time unknown');
  assert.equal(offsetLabel(-210),'UTC-03:30');
  assert.throws(()=>resolveStamp('2026-02-29','12:00'));
  assert.throws(()=>resolveStamp('2026-02-20','24:00'));
});
test('ledger and CSV order use payment date and offset, then creation time',()=>{
  const old={id:'a',date:'2026-05-03',title:'Legacy',account:'Cash',category:'Food',amount:1234,type:'expense' as const,createdAt:'2026-05-04T16:00:00Z',updatedAt:'2026-05-04T16:00:00Z'};
  const morning={...old,id:'b',title:'Breakfast',time:'08:00',utcOffsetMinutes:330};
  const late={...old,id:'c',title:'Dinner',time:'21:10',utcOffsetMinutes:330,createdAt:'2026-05-03T16:00:00Z'};
  const later={...old,id:'d',title:'Travel',time:'20:00',utcOffsetMinutes:0};
  const entries=[old,morning,late,later];
  assert.deepEqual([...entries].sort(newestFirst).map(t=>t.id),['d','c','b','a']);
  const csv=buildCsvExport(entries).split('\n');
  assert.match(csv[2],/21:10,UTC\+05:30,2026-05-03T16:00:00Z/);
  assert.match(csv[4],/^2026-05-03,,,/);
  const restored=parse(buildJsonBackup({...createInitialState(),transactions:entries}));
  assert.ok(restored.ok);
  assert.equal(restored.preview.transactions[0].time,undefined);
  assert.equal(restored.preview.transactions[1].utcOffsetMinutes,330);
  assert.equal(restored.preview.transactions[2].time,'21:10');
  for(const invalid of [{time:'25:00'},{utcOffsetMinutes:999},{time:undefined},{date:'2026-04-31'}])
    assert.equal(parse({transactions:[{...morning,...invalid}]}).ok,false);
});

test('installments stay tied to their due month across arrears, prepayment and reverse',()=>{
  const state=createInitialState();
  const c={id:'emi',kind:'emi' as const,title:'Bike',account:'Cash',category:'EMI',amount:350000,
    startMonth:'2026-01',openingPaid:1,totalInstallments:4,paidInstallments:1,dayOfMonth:2,createdAt:'now'};
  state.commitments=[c];
  const request=(month:string)=>({due:{kind:'commitment' as const,item:c,month}});
  const data={date:'2026-03-10',time:'11:12',utcOffsetMinutes:330,account:'Cash',amount:c.amount};
  assert.equal(schedule(c,[])?.unpaid[0].date,'2026-02-02');
  assert.equal(forecast(state,data.date).events.length,3);
  const feb=recordPayment(state,request('2026-02'),data,'feb','a');
  assert.equal(recordPayment(feb,request('2026-02'),data,'duplicate','b'),feb);
  assert.equal(recordPayment(feb,request('2026-01'),data,'past','c'),feb);
  const apr=recordPayment(feb,request('2026-04'),data,'apr','d');
  assert.equal(forecast(apr,data.date).events[0].date,'2026-03-02');
  const mar=recordPayment(apr,request('2026-03'),data,'mar','e');
  assert.equal(mar.commitments[0].paidInstallments,4);
  assert.equal(forecast(mar,data.date).events.length,0);
  assert.equal(balances(mar.settings,mar.transactions).find(a=>a.name==='Cash')?.balance,-1050000);
  const result=parse(buildJsonBackup(mar));
  assert.ok(result.ok);
  assert.equal(result.preview.transactions[1].dueMonth,'2026-04');
  const incomplete=buildJsonBackup(mar);
  incomplete.transactions.pop();
  assert.equal(parse(incomplete).ok,false);
  const invalid=buildJsonBackup(mar);
  invalid.transactions[0].dueMonth='2026-04';
  assert.equal(parse(invalid).ok,false);
  const reversed=removeEntry(mar,'feb');
  assert.equal(schedule(reversed.commitments[0],reversed.transactions)?.unpaid[0].month,'2026-02');
  const corrected=recordPayment(mar,{...request('2026-03'),edit:mar.transactions[0]},{...data,account:'Savings'},'edit','f');
  assert.equal(corrected.transactions[0].account,'Savings');
  assert.equal(corrected.commitments[0].paidInstallments,4);
});
test('legacy EMI progress requires a compatible start and handles short months',()=>{
  const c={id:'emi',kind:'emi' as const,title:'Bike',account:'Cash',category:'EMI',amount:99,
    totalInstallments:3,paidInstallments:2,dayOfMonth:31,createdAt:'now'};
  const tx={id:'1',commitmentId:c.id,type:'expense' as const,amount:99,account:'Cash',title:'Bike',category:'EMI',date:'2024-03-20',createdAt:'now',updatedAt:'now'};
  assert.equal(schedule(c,[tx]),null);
  assert.equal(schedule({...c,startMonth:'2024-03'},[tx]),null);
  const plan=schedule({...c,startMonth:'2024-01'},[tx]);
  assert.equal(plan?.opening,1);
  assert.equal(plan?.unpaid[0].date,'2024-02-29');
});
test('partial loans and receipts support correction, duplicate guard, full settlement and reversal',()=>{
  for(const direction of ['taken','given'] as const) {
    const state=createInitialState();
    const loan={id:'l',person:'Sam',direction,totalAmount:20000,settledAmount:5000,expectedDate:'2026-02-01',createdAt:'now'};
    state.loans=[loan];
    const due={kind:'loan' as const,item:loan};
    const input={amount:2000,date:'2026-02-01',account:'Cash'};
    const partial=recordPayment(state,{due},input,'tx','a');
    assert.equal(partial.loans[0].settledAmount,7000);
    assert.equal(partial.transactions[0].type,direction==='taken'?'expense':'income');
    assert.equal(recordPayment(partial,{due},input,'double','b'),partial);
    const corrected=recordPayment(partial,{due:{...due,item:partial.loans[0]},edit:partial.transactions[0]},{...input,amount:1000},'x','b');
    assert.equal(corrected.loans[0].settledAmount,6000);
    assert.equal(corrected.transactions.length,1);
    const next={due:{...due,item:corrected.loans[0]}};
    assert.equal(recordPayment(corrected,next,{...input,amount:14001},'over','c'),corrected);
    const full=recordPayment(corrected,next,{...input,amount:14000},'full','d');
    assert.equal(full.loans[0].settledAmount,20000);
    assert.equal(removeEntry(full,'tx').loans[0].settledAmount,19000);
  }
});

test('reminder windows use local dates, quiet hours and both due-day prompts',()=>{
  const due='2026-03-02';
  assert.equal(paymentStage(due,'2026-02-27','08:59'),'');
  assert.equal(paymentStage(due,'2026-02-27','09:00'),'2026-02-27T09:00');
  assert.equal(paymentStage(due,'2026-03-01','09:01'),'2026-03-01T09:00');
  assert.equal(paymentStage(due,due,'09:00'),due+'T09:00');
  assert.equal(paymentStage(due,due,'18:00'),due+'T18:00');
  assert.equal(paymentStage(due,'2026-03-03','09:00'),'2026-03-03T09:00');
  const prefs={...defaults,quiet:true};
  assert.ok(quietAt('23:01',prefs) && quietAt('06:59',prefs));
  assert.equal(quietAt('07:00',prefs),false);
});
test('offline catch-up collapses missed prompts, preserves snooze and respects clock rollback',()=>{
  const memory:Memory={prefs:{...defaults,slots:defaults.slots.map(s=>({...s,enabled:true}))},marks:{}};
  const state=createInitialState();
  const run=(time:string)=>notifications(state,memory,new Date('2026-02-27T'+time)).filter(n=>n.active);
  assert.equal(run('20:00').length,1);
  const item=run('20:00')[0];
  assert.equal(item.stage,'2026-02-27T18:00');
  memory.marks[item.id]={at:0,through:item.stage,action:'Snoozed',until:new Date('2026-02-27T20:30').getTime()};
  assert.equal(run('20:29').length,0);
  assert.equal(run('20:30').length,1);
  memory.marks[item.id]={at:0,through:item.stage,action:'Dismissed'};
  assert.equal(run('13:10').length,0);
  assert.equal(run('22:00').length,1);
  memory.marks[item.id].through='2026-02-27T23:59';
  assert.equal(run('22:05').length,0);
});
test('settlement cancels pending reminders and a partial loan keeps its remaining balance',()=>{
  const memory:Memory={prefs:defaults,marks:{}};
  const state=createInitialState();
  const now=new Date('2026-03-02T10:00');
  state.loans=[{id:'a',person:'Sam',direction:'given',totalAmount:10000,settledAmount:1000,expectedDate:'2026-03-02',createdAt:'now'}];
  const find=()=>notifications(state,memory,now).find(n=>n.due);
  assert.equal(find()?.amount,9000);
  memory.marks['loan:a']={at:0,through:'',action:'Snoozed',until:+now+3600000};
  assert.equal(find()?.active,false);
  state.loans[0].settledAmount=10000;
  assert.equal(find(),undefined);
});
test('budget threshold escalation, backup volume and previous month summary',()=>{
  const state=createInitialState();
  const memory:Memory={prefs:{...defaults,threshold:2},marks:{}};
  state.settings.lastBackupAt='2026-03-01T00:00:00Z';
  state.settings.plan={goals:[],cards:[],budgets:[{month:'2026-03',category:'Food',limit:10000}]};
  const base={type:'expense' as const,account:'Cash',title:'Groceries',amount:8000,category:'Food',createdAt:'2026-03-01T12:00:00Z',updatedAt:'now'};
  state.transactions=[{...base,id:'1',date:'2026-03-01'},{...base,id:'2',date:'2026-02-01'}];
  const items=()=>notifications(state,memory,new Date('2026-03-02T12:00')).filter(n=>n.active);
  assert.equal(items().find(n=>n.kind==='summary')?.amount,-8000);
  assert.ok(items().some(n=>n.kind==='backup'));
  const eighty=items().find(n=>n.kind==='budget')!;
  memory.marks[eighty.id]={at:0,through:eighty.stage,action:'Dismissed'};
  assert.ok(!items().some(n=>n.kind==='budget'));
  state.transactions[0].amount=10000;
  assert.ok(items().some(n=>n.kind==='budget'));
});

test('monthly subscriptions survive rollover and a late payment settles only its own period',()=>{
  const state=createInitialState();
  const item={kind:'subscription' as const,id:'sub',title:'Music',account:'Cash',amount:500,dayOfMonth:31,category:'Subscriptions',createdAt:'now',firstDueMonth:'2026-02'};
  state.commitments=[item];
  const run=(s:typeof state)=>notifications(s,{prefs:defaults,marks:{}},new Date('2026-03-02T10:00')).filter(n=>n.due);
  assert.deepEqual(run(state).map(n=>n.date),['2026-02-28','2026-03-31']);
  assert.equal(forecast(state,'2026-03-02').projected,-1000);
  const paid=recordPayment(state,{due:run(state)[0].due!},{date:'2026-03-02',account:'Cash',amount:500},'one','now');
  const plan=(s:typeof state)=>pushTimes(s,{prefs:defaults,marks:{}},new Date('2026-03-02T10:00'));
  assert.equal(plan(state)[0], Date.parse('2026-03-03T09:00'));
  assert.equal(plan(paid)[0], Date.parse('2026-03-28T09:00'));
  assert.deepEqual(run(paid).map(n=>n.date),['2026-03-31']);
  assert.equal(forecast(paid,'2026-03-02').projected,-1000);
});

test('calculator uses exact paise, rounds half up and rejects unsafe results',()=>{
  assert.equal(calculate('0.1','+','0.2'),'0.30');
  assert.equal(calculate('10','−','0.01'),'9.99');
  assert.equal(calculate('0.05','×','0.50'),'0.03');
  assert.equal(calculate('0.01','÷','2'),'0.01');
  assert.equal(calculate('20','÷','0'),null);
  assert.equal(calculate('999999999999.99','+','0.01'),null);
  assert.equal(calculate('1','−','2'),null);
});
test('split groups always total the original amount',()=>{
  assert.deepEqual(splitBill('100','3'),[{people:1,amount:'33.34'},{people:2,amount:'33.33'}]);
  assert.deepEqual(splitBill('0.01','2'),[]);
  for(let size=2;size<=999;size++){
    const shares=splitBill('123.45',String(size));
    assert.equal(shares.reduce((sum,g)=>sum+g.people*paise(Number(g.amount)),0),12345);
    assert.equal(shares.reduce((sum,g)=>sum+g.people,0),size);
  }
});
test('voice drafts require an unambiguous amount first',()=>{
  assert.deepEqual(voiceDraft('250 rupees for Lunch.'),{amount:'250',title:'Lunch'});
  assert.deepEqual(voiceDraft('₹45.50 at Shop'),{amount:'45.50',title:'Shop'});
  for(const phrase of ['Lunch','0 at Shop','-50','2.001','1,2']) assert.equal(voiceDraft(phrase),null);
});
test('merchant suggestions use frequent categories, recency and independent entries',()=>{
  const row={id:'a',date:'2026-01-01',title:'Store',category:'Home',type:'expense' as const,
    amount:1200,account:'Cash',createdAt:'now',updatedAt:'now'};
  const rows=[row,{...row,id:'b'},{...row,id:'c',date:'2026-01-02',title:'STORE',category:'Other'},
    {...row,title:'Linked',loanId:'loan'},{...row,title:'Income',type:'income' as const}];
  assert.deepEqual(merchants(rows,'expense',['Home','Other']),[{title:'STORE',category:'Home'}]);
  assert.deepEqual(merchants(rows,'expense',['Other']),[{title:'STORE',category:'Other'}]);
});

const purchase=(date:string,amount:number)=>({id:date,title:'Store',date,amount,type:'expense' as const,
  category:'Food',account:'Cash',createdAt:'now',updatedAt:'now'});

test('daily allowance excludes expected income, caps by budget and reserves loan cash once',()=>{
  const state=createInitialState();
  state.settings.openingBalances={Cash:100000};
  state.settings.plan={budgets:[{month:'2024-02',category:'',limit:30000},
    {month:'2024-02',category:'Food',limit:2000}],cards:[],goals:[]};
  state.transactions=[purchase('2024-02-12',3000),purchase('2024-02-29',5000),
    {...purchase('2024-02-28',10000),type:'income'},
    {...purchase('2024-02-01',5000),type:'transfer',toAccount:'Bank'},
    {...purchase('2024-02-29',5000),loanId:'loan'},purchase('2024-03-01',50000)];
  state.loans=[{id:'loan',person:'Sam',totalAmount:25000,settledAmount:5000,direction:'taken',expectedDate:'2024-01-01',createdAt:'now'}];
  const h=financialHealth(state,'2024-02-27');
  assert.equal(h.days,3);
  assert.equal(h.balance,97000);
  assert.equal(h.actual.income,0);
  assert.equal(h.actual.expense,3000);
  assert.equal(h.projected,77000);
  assert.equal(h.overdue,20000);
  assert.equal(h.remaining,22000);
  assert.equal(h.allowance,7333);
  state.settings.plan.budgets=[];
  assert.equal(financialHealth(state,'2024-02-27').allowance,22333);
});
test('negative or sparse balances, irregular pay and year boundaries',()=>{
  const state=createInitialState();
  const empty=financialHealth(state,'2026-12-31');
  assert.equal(empty.days,1);
  assert.equal(empty.allowance,0);
  state.transactions=[{...purchase('2026-12-21',70000),type:'income'},purchase('2026-12-31',80000),
    {...purchase('2027-01-03',60000),type:'income'}];
  const dec=financialHealth(state,'2026-12-31');
  assert.equal(dec.projected,-10000);
  const jan=financialHealth(state,'2027-01-01');
  assert.equal(jan.allowance,0);
  assert.equal(jan.incoming,60000);
  assert.equal(jan.projected,50000);
  assert.equal(jan.days,31);
});
test('subscription payments replace plans once and chart by actual date',()=>{
  const state=createInitialState();
  state.commitments=[{id:'s',kind:'subscription',title:'Music',amount:1000,account:'Cash',
    dayOfMonth:31,category:'Music',firstDueMonth:'2026-02',createdAt:'now'}];
  state.transactions=[{...purchase('2026-03-02',1000),commitmentId:'s',dueMonth:'2026-02'},
    {...purchase('2026-03-25',1000),commitmentId:'s',dueMonth:'2026-03'}];
  const h=financialHealth(state,'2026-03-15');
  assert.equal(h.balance,-1000);
  assert.equal(h.outgoing,1000);
  assert.equal(h.projected,-2000);
  const report=(day:string)=>spendingPatterns(state,'2026-03',day);
  assert.deepEqual(report('2026-03-15').trend.map(m=>m.paid),[0,0,0,1000]);
  assert.equal(report('2026-03-31').trend[3].paid,2000);
  assert.equal(financialHealth(state,'2026-03-31').outgoing,0);
});
test('spending patterns flag only comparable ordinary purchases and exclude future dates',()=>{
  const state=createInitialState();
  const run=()=>spendingPatterns(state,'2027-01','2027-01-15');
  state.transactions=[...[100,100,200,5000].map(a=>purchase('2026-10-02',a)),
    purchase('2026-09-30',50),purchase('2027-01-02',300),purchase('2027-01-03',299),
    purchase('2027-01-20',50000),{...purchase('2027-01-02',10000),loanId:'l'},
    {...purchase('2027-01-02',4000),commitmentId:'c'},{...purchase('2027-01-01',8000),type:'transfer'}];
  assert.equal(run().comparable,false);
  state.transactions.push(purchase('2026-12-28',50));
  const p=run();
  assert.deepEqual(p.unusual.map(x=>x.entry.amount),[300]);
  assert.deepEqual(p.peak,['2027-01-02',4300]);
  assert.equal(p.activeDays,2);
  assert.deepEqual(p.categories,[['Food',4599]]);
});

test('file verification distinguishes a matching copy, edited file, older ledger and unreadable data',async()=>{
  const state=createInitialState();
  state.transactions=[purchase('2026-03-01',12345)];
  const text=await exportText(state);
  const inspect=(raw:string)=>inspectBackup(raw,'copy.json',state);
  const file=JSON.parse(text);
  const match=await inspect(text);
  assert.ok(match.ok && match.checked && match.matches);
  assert.equal((await inspect(text.slice(0,-4))).ok,false);
  file.transactions[0].amount=12;
  assert.equal((await inspect(JSON.stringify(file))).ok,false);
  state.settings.openingBalances={Cash:400};
  const older=await inspect(text);
  assert.ok(older.ok && !older.matches);
  const legacy=await inspect('{"version":3,"transactions":[]}');
  assert.ok(legacy.ok && !legacy.checked && !legacy.matches);
  assert.equal((await inspect('{"settings":[],"transactions":[]}')).ok,false);
});

test('restore rejects malformed financial data before it reaches the ledger',()=>{
  const bill={kind:'bill' as const,id:'rent',title:'Rent',amount:120,account:'Cash',category:'Rent',
    dayOfMonth:2,firstDueMonth:'2026-04',createdAt:'now'};
  const loan={id:'l',person:'Sam',direction:'taken',totalAmount:20,settledAmount:0,expectedDate:'2026-02-30'};
  const row={...purchase('2026-04-01',120),commitmentId:'rent'};
  assert.ok(parse({commitments:[bill],transactions:[row]}).ok);
  assert.equal(canLog(bill,'2026-03',[]),false);
  assert.equal(canLog(bill,'2026-04',[]),true);
  for(const invalid of [
    {loans:[loan]},
    {commitments:[{...bill,dayOfMonth:1.5}]},
    {commitments:[{...bill,account:undefined}]},
    {commitments:[{...bill,kind:'emi',totalInstallments:1,paidInstallments:2}]},
    {commitments:[bill],transactions:[{...row,type:'income'}]},
    {commitments:[bill],transactions:[{...row,dueMonth:'2026-03'}]},
    {transactions:[{...row,amount:true}]},
    {settings:{accounts:'Cash'}}
  ]) assert.equal(parse({transactions:[],...invalid}).ok,false);
});

test('CSV protects text formulas and preserves negative numeric expenses',()=>{
  const text=buildCsvExport([{...purchase('2026-03-01',1234),title:'=2+3',notes:'  @example',category:'A\rB'}]);
  assert.ok(text.includes("'=2+3"));
  assert.ok(text.includes("'  @example"));
  assert.ok(text.includes('"A\rB"'));
  assert.ok(text.includes(',-12.34,'));
});

test('repeated legacy imports match ID-less rows one-to-one without merging different purchases',()=>{
  const row={date:'2026-03-03',amount:12.34,type:'expense',title:'Lunch',account:'Cash',category:'Food'};
  const first=parse({transactions:[row,row]});
  assert.ok(first.ok);
  const existing=first.preview.transactions;
  assert.equal(existing.length,2);
  assert.notEqual(existing[0].id,existing[1].id);
  const repeat=parseBackupFile(JSON.stringify({transactions:[row,row]}),'renamed.json',existing);
  assert.ok(repeat.ok);
  assert.equal(repeat.preview.duplicateCount,2);
  assert.equal(repeat.preview.newCount,0);
  const mixed=parseBackupFile(JSON.stringify({transactions:[row,{...row,id:existing[1].id},
    row,{...row,amount:12.35},{...row,notes:'separate'},{...row,id:'independent'}]}),'mixed.json',existing);
  assert.ok(mixed.ok);
  assert.equal(mixed.preview.duplicateCount,2);
  assert.equal(mixed.preview.newCount,4);
  assert.equal(mixed.preview.transactions[0].id,existing[0].id);
});

test('budget totals and notifications wait for dated expenses but the forecast reserves them',()=>{
  const state=createInitialState();
  const plan={budgets:['','Food'].map(category=>({month:'2026-03',category,limit:10000})),cards:[],goals:[]};
  state.settings.plan=plan;
  state.transactions=[purchase('2026-03-01',1000),purchase('2026-03-31',9000)];
  const alerts=(day:string)=>notifications(state,{prefs:defaults,marks:{}},new Date(day+'T12:00'))
    .filter(n=>n.active && n.kind==='budget');
  assert.deepEqual(spendingLimits(plan,state.transactions,'2026-03','2026-03-30').map(b=>b.spent),[1000,1000]);
  assert.equal(monthlyReport(state.transactions,'2026-03','2026-03-30').expense,1000);
  assert.equal(alerts('2026-03-30').length,0);
  assert.equal(financialHealth(state,'2026-03-30').remaining,0);
  assert.equal(alerts('2026-03-31').length,2);
  assert.deepEqual(spendingLimits(plan,state.transactions,'2026-03','2026-04-01').map(b=>b.spent),[10000,10000]);
});

test('subscription totals survive schedule removal, backup and restore without reclassifying bills',()=>{
  const state=createInitialState();
  const item={kind:'subscription' as const,id:'sub',title:'Music',account:'Cash',amount:5999,
    category:'Entertainment',dayOfMonth:10,createdAt:'now',firstDueMonth:'2026-02'};
  state.commitments=[item,{...item,kind:'bill',id:'bill'}];
  state.transactions=[{...purchase('2026-02-10',5999),commitmentId:'sub',dueMonth:'2026-02'},
    {...purchase('2026-02-11',5999),commitmentId:'bill'}];
  const paid=recordPayment(state,{due:{kind:'commitment',item,month:'2026-03'}},
    {account:'Cash',amount:5999,date:'2026-03-11'},'march','now');
  assert.equal(paid.transactions[0].subscriptionPayment,true);
  const removed=removeCommitment(removeCommitment(paid,'sub'),'bill');
  const trend=(s:typeof state)=>spendingPatterns(s,'2026-03','2026-03-15').trend.map(p=>p.paid);
  assert.deepEqual(trend(removed),[0,0,5999,5999]);
  assert.equal(state.transactions[0].subscriptionPayment,undefined);
  const restored=parse(buildJsonBackup(removed));
  assert.ok(restored.ok);
  assert.deepEqual(trend({...removed,transactions:restored.preview.transactions}),trend(removed));
  assert.deepEqual(forecast(removed,'2026-03-15').events,[]);
});

test('opening balances cannot reference missing accounts in a full backup',()=>{
  const state=createInitialState();
  state.settings.accounts=['Cash'];
  state.settings.openingBalances={Cash:1000,Missing:2500};
  const result=parse(buildJsonBackup(state));
  assert.ok(!result.ok && result.error.includes('opening balance'));
  assert.equal(balances(state.settings,[]).reduce((sum,a)=>sum+a.balance,0),3500);
  assert.equal(dailyBalances([],state.settings.openingBalances,'2026-03').get('2026-03-01')?.closing,3500);
  assert.ok(parse({transactions:[],settings:{openingBalances:{Savings:25}}}).ok);
  state.settings.accounts.push('Missing');
  assert.ok(parse(buildJsonBackup(state)).ok);
});

test('edited legacy transactions retain their original identities across repeat imports and backups',()=>{
  const row={date:'2026-03-01',type:'expense',amount:12.34,title:'Tea'};
  const raw=JSON.stringify({transactions:[row,row,{...row,title:'Lunch'}]});
  const initial=parseBackupFile(raw,'old.json',[]);
  assert.ok(initial.ok);
  const state=createInitialState();
  state.transactions=initial.preview.transactions.map((t,i)=>({...t,title:'Changed '+i,amount:777}));
  const restored=parse(buildJsonBackup(state));
  assert.ok(restored.ok);
  const repeat=parseBackupFile(raw,'new-name.json',restored.preview.transactions);
  assert.ok(repeat.ok);
  assert.equal(repeat.preview.newCount,0);
  assert.deepEqual(repeat.preview.transactions.map(t=>t.id),state.transactions.map(t=>t.id));
  const fresh=JSON.stringify({transactions:[{...row,title:'Changed 0',amount:7.77}]});
  const unrelated=parseBackupFile(fresh,'other.json',restored.preview.transactions);
  assert.ok(unrelated.ok);
  assert.equal(unrelated.preview.newCount,1);
});

test('a midnight snooze wakes once, respects quiet hours and does not cancel later slots',()=>{
  const state=createInitialState();
  const until=Date.parse('2027-01-01T00:15');
  const memory:Memory={prefs:{...defaults,slots:[{enabled:true,time:'09:00'},{enabled:true,time:'23:45'}]},
    marks:{'entry:2026-12-31':{action:'Snoozed',through:'2026-12-31T23:45',until,at:until-1800000}}};
  const entry=(time:string)=>notifications(state,memory,new Date('2027-01-01T'+time)).find(n=>n.kind==='entry');
  assert.equal(entry('00:05')?.snoozed,until);
  assert.equal(entry('00:15')?.active,true);
  assert.equal(entry('00:15')?.stage,'2027-01-01T00:15');
  assert.equal(pushTimes(state,memory,new Date('2026-12-31T23:50')).filter(t=>t===until).length,1);
  assert.equal(pushTimes(state,memory,new Date('2027-01-01T00:05'))[0],until);
  memory.prefs.quiet=true;
  assert.equal(entry('00:15')?.active,false);
  assert.equal(entry('07:01')?.active,true);
  memory.prefs.quiet=false;
  memory.marks['entry:2027-01-01']={action:'Dismissed',through:'2027-01-01T00:15',at:until};
  assert.ok(!entry('00:16')?.active);
  assert.equal(entry('09:00')?.active,true);
  assert.equal(pushTimes(state,memory,new Date('2027-01-01T00:05'))[0],Date.parse('2027-01-01T09:00'));
});
