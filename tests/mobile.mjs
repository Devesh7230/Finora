import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {preview} from 'vite';

const server=await preview({preview:{host:'127.0.0.1',port:4196}});
let browser;
try{
  browser=await chromium.launch({channel:'chrome'});
  const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:320,height:640},
    timezoneId:'Asia/Kolkata',reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(12000);
  await page.route('https://fonts.googleapis.com/**',route=>route.abort());
  await page.addInitScript(()=>{
    if(localStorage.getItem('ledger237_state_v3')) return;
    const now=new Date();
    const date=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),'01'].join('-');
    const transactions=Array.from({length:10000},(_,i)=>({id:'tx'+String(i).padStart(5,'0'),
      title:'Merchant '+i,type:'expense',account:'Cash',category:'Food',date,
      amount:1.25,createdAt:now.toISOString(),updatedAt:now.toISOString()}));
    transactions.push({...transactions[0],id:'future',date:'2099-12-01',amount:99999});
    localStorage.setItem('ledger237_state_v3',JSON.stringify({version:3,transactions,loans:[],commitments:[],settings:{}}));
  });
  const btn=name=>page.getByRole('button',{name,exact:true});
  const tap=name=>btn(name).tap();
  const audit=async label=>{
    const issues=await page.evaluate(()=>{
      const problems=[];
      const width=document.documentElement.clientWidth;
      const root=document.querySelector('dialog[open]')??document;
      if(document.documentElement.scrollWidth>width+1) problems.push('viewport overflow '+document.documentElement.scrollWidth);
      if(root!==document && root.scrollWidth>root.clientWidth+1) problems.push('dialog overflow');
      for(const el of root.querySelectorAll('button,input:not([type=file]),select,textarea,summary')){
        const r=el.getBoundingClientRect();
        if(!r.width || !r.height || !el.checkVisibility()) continue;
        const name=el.getAttribute('aria-label')||el.innerText.trim()||el.labels?.[0]?.innerText.trim()||el.title||el.getAttribute('aria-labelledby');
        if(!name) problems.push('unnamed '+el.outerHTML.slice(0,75));
        if(el.matches('button') && (r.height<40 || r.width<30)) problems.push('small '+name+' '+Math.round(r.width)+'x'+Math.round(r.height));
        if(el.matches('header button,nav button') && (r.height<44 || r.width<44)) problems.push('navigation size '+name);
      }
      return [...new Set(problems)].slice(0,7);
    });
    if(issues.length) errors.push(label+' '+issues.join(', '));
  };
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  await btn('Ledger').waitFor();
  await page.context().setOffline(true);
  await audit('overview');
  const chart=page.locator('svg[aria-label^="Daily cashflow"]');
  assert.ok(await chart.locator('polyline').evaluate(line=>line.points[0].y>112));
  assert.ok((await page.getByLabel('Key metrics').innerText()).includes('12,500'));
  await tap('All Time');
  assert.ok((await page.getByLabel('Key metrics').innerText()).includes('12,500'));
  await tap('This Month');
  await page.getByLabel('Inspect chart day').selectOption({index:1});
  await tap('Past 3 Months');
  await page.getByLabel('Inspect chart month').selectOption({index:0});
  assert.equal(await page.locator('nav [aria-current="page"]:visible').count(),1);
  await page.evaluate(()=>{
    const hidden=Object.getOwnPropertyDescriptor(document,'hidden');
    const clear=window.clearInterval;
    let stopped=0;
    window.clearInterval=id=>{if(id!==undefined) stopped++;clear(id);};
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
    if(!stopped) throw Error('Reminder timer still active when hidden');
    window.clearInterval=clear;
    if(hidden) Object.defineProperty(document,'hidden',hidden);
    else delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const start=Date.now();
  await tap('Ledger');
  await btn('Edit Merchant 9999').waitFor();
  console.log('10,000 rows, first ledger page visible in',Date.now()-start,'ms');
  assert.equal(await page.locator('button[aria-label^="Edit Merchant"]').count(),75);
  await audit('ledger');
  await page.getByRole('button',{name:/^Calendar/}).tap();
  await audit('calendar');
  await page.getByRole('button',{name:/^Hide calendar/}).tap();
  await btn('Next').first().tap();
  await btn('Edit Merchant 9924').waitFor();
  await page.getByText(/Out ₹12,500/).waitFor();
  await tap('Toggle search');
  await page.getByLabel('Search transactions').fill('Merchant 0');
  await btn('Edit Merchant 0').waitFor();
  assert.equal(await page.locator('button[aria-label^="Edit Merchant"]').count(),1);
  await tap('Add');
  await audit('entry');
  await tap('Calculator & split');
  await audit('calculator');
  await page.goBack();
  await page.getByRole('dialog').waitFor({state:'hidden'});
  await tap('Insights');
  await audit('summary');
  for(const tab of ['Loans','Recurring','Budgets','Goals','Reports']){
    await tap(tab);
    await audit(tab);
  }
  await tap('Notifications');
  await page.getByText('Reminder settings',{exact:true}).tap();
  await audit('notifications');
  await tap('Settings');
  await audit('backup');
  await tap('Dark');
  await page.waitForFunction(()=>document.documentElement.classList.contains('dark'));
  await page.waitForFunction(()=>document.querySelector('meta[name=theme-color]').content==='#221916');
  for(const tab of ['Categories','Accounts','App']){
    await tap(tab);
    await audit(tab);
  }
  await tap('Light');
  await page.waitForFunction(()=>!document.documentElement.classList.contains('dark'));
  await page.emulateMedia({colorScheme:'dark'});
  await tap('System');
  await page.waitForFunction(()=>document.documentElement.classList.contains('dark'));
  await page.setViewportSize({width:412,height:915});
  await tap('Overview');
  await audit('dark overview');
  await page.reload();
  await btn('Ledger').waitFor();
  await audit('offline restart');
  assert.deepEqual(errors,[]);
  console.log('Mobile layout, touch controls, Back, themes and offline restart passed.');
} finally {await browser?.close();await server.close();}
