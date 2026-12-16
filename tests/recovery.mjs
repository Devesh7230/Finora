import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {readFile} from 'node:fs/promises';

const server=await preview({preview:{host:'127.0.0.1',port:4195}});
let browser;
const secret='sample backup passphrase';
const legacy={version:3,transactions:[{id:'old',type:'expense',title:'Sample lunch',amount:26.50,
  category:'Dining',account:'Cash',date:'2026-01-01',createdAt:'now',updatedAt:'now'}],loans:[],commitments:[],settings:{}};
const click=(page,name)=>page.getByRole('button',{name,exact:true}).click();
const load=(page,file)=>page.locator('input[type=file]').setInputFiles(file);
const decrypt=async(page,password)=>{
  await page.getByLabel('Backup password').fill(password);
  await click(page,'Decrypt backup');
};
const current=()=>new Promise(resolve=>{
  const request=indexedDB.open('finora-ledger');
  request.onsuccess=()=>{
    const db=request.result;
    const get=db.transaction('records').objectStore('records').get('current');
    get.onsuccess=()=>{resolve(get.result);db.close();};
  };
});
try {
  browser=await chromium.launch({channel:'chrome'});
  const url=server.resolvedUrls.local[0];
  const source=await browser.newPage({viewport:{width:390,height:844}});
  source.setDefaultTimeout(10000);
  await source.addInitScript(data=>{
    if(!localStorage.getItem('ledger237_state_v3')){
      localStorage.setItem('ledger237_state_v3',JSON.stringify(data));
      const add=IDBObjectStore.prototype.add;
      IDBObjectStore.prototype.add=function(...args){
        const request=add.apply(this,args);
        if(args[1]==='current') this.transaction.abort();
        return request;
      };
    }
    navigator.canShare=({files})=>files.length===1;
    navigator.share=async({files})=>{window.shared=await files[0].text();};
  },legacy);
  await source.goto(url);
  await source.getByText(/Keep your browser data intact/).waitFor();
  assert.deepEqual(await source.evaluate(()=>JSON.parse(localStorage.getItem('ledger237_state_v3'))),legacy);
  await source.reload();
  await click(source,'Settings');
  const before=await source.evaluate(current);
  assert.equal(before.state.transactions[0].amount,2650);
  await click(source,'Password-protected backup');
  await source.getByLabel('Backup password').fill(secret);
  await source.getByLabel('Confirm password').fill(secret);
  const downloading=source.waitForEvent('download');
  await click(source,'Download encrypted backup');
  const path=await (await downloading).path();
  await source.getByText(/No matching backup verified/).waitFor();
  await click(source,'Share encrypted backup');
  await source.getByText(/Verify the copy at its destination/).waitFor();
  const file=await readFile(path,'utf8');
  assert.equal(await source.evaluate(()=>window.shared),file);
  assert.ok(!file.includes('Sample lunch'));
  await load(source,path);
  await decrypt(source,secret);
  await source.getByText(/Verified against this ledger/).waitFor();
  await source.getByText(/Last matching file verified/).waitFor();
  assert.deepEqual(await source.evaluate(current),before);
  await source.reload();
  await source.getByText(/Last matching file verified/).waitFor();
  const reset=await browser.newPage();
  reset.setDefaultTimeout(10000);
  await reset.goto(url);
  await click(reset,'Settings');
  await load(reset,{name:'sample.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))});
  reset.once('dialog',d=>d.accept());
  await click(reset,'Replace Existing Data');
  await reset.getByText(/Restored 1 transactions/).waitFor();
  await click(reset,'Settings');
  const original=await reset.evaluate(current);
  const sideData=()=>['ledger237_state_v3','finora-backups-v1','finora-reminders-v1'].map(k=>localStorage.getItem(k));
  await reset.evaluate(data=>{
    localStorage.setItem('ledger237_state_v3',JSON.stringify(data));
    localStorage.setItem('finora-reminders-v1',JSON.stringify({prefs:{slots:[],quiet:true},marks:{old:{action:'Dismissed'}}}));
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      const req=put.apply(this,args);
      if(args[1]==='current'){
        IDBObjectStore.prototype.put=put;
        this.transaction.abort();
      }
      return req;
    };
  },legacy);
  const sideBefore=await reset.evaluate(sideData);
  const erase=async()=>{
    await reset.getByText('Clear Browser Data',{exact:true}).click();
    await click(reset,'Confirm Erase All');
  };
  const failed=reset.waitForEvent('dialog');
  reset.once('dialog',d=>d.accept());
  await erase();
  assert.match((await failed).message(),/Reset did not complete/);
  assert.deepEqual(await reset.evaluate(current),original);
  assert.deepEqual(await reset.evaluate(sideData),sideBefore);
  await reset.evaluate(()=>{
    const remove=Storage.prototype.removeItem;
    Storage.prototype.removeItem=function(key){
      if(key==='ledger237_state_v3') throw Error('Cleanup unavailable');
      return remove.call(this,key);
    };
  });
  await erase();
  await reset.getByText(/Some previous browser data may remain/).waitFor();
  assert.equal((await reset.evaluate(current)).state.transactions.length,0);
  await reset.reload();
  await reset.getByText('Clear Browser Data',{exact:true}).waitFor();
  const [old,history,reminders]=await reset.evaluate(sideData);
  assert.equal(old,null);
  assert.equal(history,null);
  assert.deepEqual(JSON.parse(reminders),{prefs:{slots:[],quiet:true},marks:{}});
  console.log('Aborted reset preserved data. Interrupted cleanup resumed after reload.');
  await reset.close();
  const target=await browser.newPage();
  target.setDefaultTimeout(10000);
  await target.goto(url);
  await click(target,'Settings');
  const empty=await target.evaluate(current);
  await load(target,path);
  await decrypt(target,'lost password');
  await target.getByText(/Incorrect password/).waitFor();
  assert.deepEqual(await target.evaluate(current),empty);
  await decrypt(target,secret);
  await target.getByText(/Valid for preview/).waitFor();
  target.once('dialog',d=>d.accept());
  await click(target,'Replace Existing Data');
  await target.getByText(/Restored 1 transactions/).waitFor();
  await target.reload();
  assert.deepEqual(JSON.parse(JSON.stringify((await target.evaluate(current)).state.transactions)),before.state.transactions);
  await click(target,'Settings');
  await target.getByText(/Recent activity on this device/).click();
  await target.getByText(/Restored . Encrypted/).waitFor();
  const noId={...legacy.transactions[0],id:undefined,title:'Tea',amount:11.25};
  const earlier={name:'earlier.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({transactions:[noId,noId]}))};
  await load(target,earlier);
  await click(target,'Merge (Skip 0 Duplicates)');
  await target.getByText('Merged 2 new transactions').waitFor();
  const merged=await target.evaluate(current);
  assert.equal(merged.state.transactions.length,3);
  await click(target,'Settings');
  await load(target,earlier);
  await click(target,'Merge (Skip 2 Duplicates)');
  await target.getByText(/Nothing new to merge/).waitFor();
  assert.deepEqual(await target.evaluate(current),merged);
  await load(target,{name:'old.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))});
  await target.getByText(/Older file without a checksum/).waitFor();
  await target.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      const request=put.apply(this,args);
      if(args[1]==='current') this.transaction.abort();
      return request;
    };
  });
  const saved=await target.evaluate(current);
  target.once('dialog',d=>d.accept());
  await click(target,'Replace Existing Data');
  await target.getByText(/Changes are unsaved/).waitFor();
  assert.deepEqual(await target.evaluate(current),saved);
  console.log('Interrupted legacy migration, encrypted sharing, file verification, clean-profile restore and rollback passed.');
} finally {await browser?.close();await server.close();}
