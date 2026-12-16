import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {preview} from 'vite';

const server=await preview({preview:{host:'localhost',port:4186}});
let browser;
try {
  browser=await chromium.launch({channel:'chrome'});
  const page=await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(10000);
  page.on('pageerror',console.error);
  await page.route('https://fonts.googleapis.com/**',r=>r.abort());
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const {authenticatorId}=await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{
    protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,
    isUserVerified:true,automaticPresenceSimulation:true
  }});
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const text=name=>page.getByText(name,{exact:true}).waitFor();
  const pin=value=>page.getByLabel('Current PIN').fill(value);
  const locked=page.getByRole('dialog',{name:'Finora locked'});
  const unlock=async value=>{
    await page.getByLabel('PIN',{exact:true}).fill(value);
    await click('Unlock');
    await locked.waitFor({state:'hidden'});
  };
  await click('Settings');
  await click('App');
  await page.getByLabel(/New PIN/).fill('123456');
  await page.getByLabel('Confirm PIN').fill('123456');
  await click('Enable PIN');
  await text('Screen lock enabled.');
  await pin('123456');
  await click('Enable device unlock');
  await text('Device unlock enabled.');
  await page.context().setOffline(true);
  await page.reload();
  await click('Unlock with device');
  await locked.waitFor({state:'hidden'});
  console.log('Platform enrolment and offline unlock passed.');
  for(const invalid of [{isBogusSignature:true},{isBadUV:true},{isBadUP:true}]) {
    await click('Lock Finora');
    await cdp.send('WebAuthn.setResponseOverrideBits',{authenticatorId,...invalid});
    await click('Unlock with device');
    await locked.getByText(/Use your Finora PIN/).waitFor();
    assert.ok(await locked.isVisible());
    await cdp.send('WebAuthn.setResponseOverrideBits',{authenticatorId,isBogusSignature:false,isBadUV:false,isBadUP:false});
    await click('Unlock with device');
    await locked.waitFor({state:'hidden'});
  }
  console.log('Invalid signatures and missing user presence or verification were rejected.');
  await click('App');
  await click('Change PIN');
  await pin('123456');
  await page.getByLabel(/New PIN/).fill('654321');
  await page.getByLabel('Confirm PIN').fill('654321');
  await click('Save new PIN');
  await text('PIN changed.');
  await pin('654321');
  await page.getByLabel('Lock after leaving Finora').selectOption('0');
  await click('Save lock timing');
  await text('Lock timing saved.');
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await locked.waitFor();
  await page.evaluate(()=>{
    navigator.credentials.get=()=>Promise.reject(new DOMException('Cancelled','NotAllowedError'));
  });
  await click('Unlock with device');
  await page.getByText(/cancelled/).waitFor();
  await unlock('654321');
  await cdp.send('WebAuthn.clearCredentials',{authenticatorId});
  await page.reload();
  await click('Unlock with device');
  await page.getByText(/cancelled/).waitFor();
  await unlock('654321');
  await click('App');
  await pin('654321');
  await click('Remove device unlock');
  await text('Device unlock removed from Finora.');
  await click('Lock Finora');
  assert.equal(await page.getByRole('button',{name:'Unlock with device'}).count(),0);
  console.log('PIN change, immediate lock, cancellation, missing credentials and unlink passed.');
  for(let i=0;i<5;i++){
    await page.getByLabel('PIN',{exact:true}).fill('123456');
    await click('Unlock');
    await page.waitForFunction(n=>JSON.parse(localStorage.getItem('finora-pin-attempts-v1')||'{}').count===n,(i+1)%5);
  }
  await page.reload();
  await page.getByText(/Try your PIN again/).waitFor();
  assert.ok(await page.getByLabel('PIN',{exact:true}).isDisabled());
  await page.clock.setFixedTime(new Date(Date.now()+32000));
  await unlock('654321');
  await click('App');
  await page.getByLabel('Private notification previews').check();
  await click('Insights');
  await click('Loans');
  await click('Add Loan Record');
  await page.getByPlaceholder('e.g., Arjun Mehta').fill('Private lender');
  await page.getByPlaceholder('15000').fill('1234');
  await page.locator('input[type=date]').fill('2025-01-01');
  await click('Save Loan');
  await click('Overview');
  await page.getByText(/Review privately/).waitFor();
  assert.equal(await page.getByText(/Private lender/).count(),0);
  assert.equal(await page.getByRole('dialog').count(),0);
  await click('Notifications');
  await click('Overdue');
  await text('Repay Private lender');
  await cdp.send('WebAuthn.removeVirtualAuthenticator',{authenticatorId});
  await page.addInitScript(()=>Object.defineProperty(window,'PublicKeyCredential',{value:undefined}));
  await page.reload();
  await unlock('654321');
  await click('Settings');
  await click('App');
  await text('Device verification unavailable in this browser.');
  console.log('Cooldown recovery, preview privacy and unsupported-browser PIN fallback passed.');
} finally {
  await browser?.close();
  server.httpServer.close();
}
