import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {preview} from 'vite';

const server=await preview({preview:{host:'127.0.0.1',port:4193}});
let browser;
try {
  browser=await chromium.launch({channel:'chrome'});
  const page=await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(9000);
  page.on('pageerror',console.error);
  const url=server.resolvedUrls.local[0];
  await page.goto(url);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const shortcuts=await page.evaluate(async()=> (await (await fetch('manifest.webmanifest')).json()).shortcuts);
  assert.equal(shortcuts.length,3);
  await page.context().setOffline(true);
  const dialog=page.getByRole('dialog');
  const button=name=>dialog.getByRole('button',{name,exact:true});
  const click=name=>button(name).click();
  const amount=page.locator('#tx-amount');
  for(const index of [2,1,0]){
    await page.goto(new URL(shortcuts[index].url,url).href);
    await button('Save '+['expense','income','transfer'][index]).waitFor();
    assert.equal(page.url(),url);
  }
  await amount.fill('100');
  await click('Calculator & split');
  await click('Split');
  await page.getByLabel(/People/).fill('3');
  assert.ok(await button('Save expense').isDisabled());
  await click('1 × ₹33.34 · Use ₹33.34');
  assert.equal(await amount.inputValue(),'33.34');
  await click('Calculator & split');
  await page.getByLabel('Second number').fill('2');
  await click('Use ₹35.34');
  await page.locator('#tx-title').fill('Metro');
  await page.locator('#tx-category').selectOption({label:'Transport & Fuel'});
  await click('Save expense');
  await dialog.waitFor({state:'hidden'});
  await page.getByRole('button',{name:/^Add/}).first().click();
  await click('Metro · Transport & Fuel');
  assert.equal(await page.locator('#tx-category').inputValue(),'Transport & Fuel');
  await page.evaluate(()=>{
    window.SpeechRecognition=class {start(){throw Error('Unexpected external speech');}};
  });
  await click('Voice entry');
  await click('Start listening');
  await page.getByText(/On-device speech unavailable/).waitFor();
  await page.evaluate(()=>{
    window.SpeechRecognition=class {
      processLocally=false;
      abort(){}
      start(){
        window.localMode=this.processLocally;
        if(!window.allowSpeech) this.onerror({error:'not-allowed'});
        else this.onresult({results:[[{transcript:'250 for Lunch'}]]});
        this.onend();
      }
    };
  });
  await click('Start listening');
  await page.getByText(/Microphone permission denied/).waitFor();
  assert.equal(await page.evaluate(()=>window.localMode),true);
  await page.evaluate(()=>window.allowSpeech=true);
  await click('Start listening');
  assert.equal(await amount.inputValue(),'');
  await click('Use ₹250 Lunch');
  assert.equal(await amount.inputValue(),'250');
  assert.equal(await page.locator('#tx-title').inputValue(),'Lunch');
  assert.ok(await button('Save expense').isEnabled());
  assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth));
  await click('Close dialog');
  await dialog.waitFor({state:'hidden'});
  const mainClick=name=>page.getByRole('button',{name,exact:true}).click();
  await mainClick('Settings');
  await mainClick('App');
  await page.getByLabel(/New PIN/).fill('123456');
  await page.getByLabel('Confirm PIN').fill('123456');
  await mainClick('Enable PIN');
  await page.getByText('Screen lock enabled.',{exact:true}).waitFor();
  await page.goto(new URL(shortcuts[1].url,url).href);
  await page.getByRole('dialog',{name:'Finora locked'}).waitFor();
  assert.equal(await page.locator('#tx-amount').count(),0);
  await page.getByLabel('PIN',{exact:true}).fill('123456');
  await mainClick('Unlock');
  await button('Save income').waitFor();
  await page.goBack();
  await dialog.waitFor({state:'hidden'});
  console.log('PIN-gated shortcut and Back passed.');
  console.log('Offline shortcuts, calculation, split, merchant recall, speech fallback and review passed.');
} finally {await browser?.close();await server.close();}
