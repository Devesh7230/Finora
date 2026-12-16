import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {build,preview} from 'vite';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {scheduler} from '../push/scheduler.mjs';

const token='a'.repeat(64);
const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/test',keys:{auth:'a'.repeat(22),p256dh:'a'.repeat(87)}};
const sent=[];
const jobs=scheduler(':memory:',async(_,at)=>{
  sent.push(at);
  if(sent.length===2) throw {statusCode:410};
});
const now=Date.now();
const sync=times=>jobs.sync(token,{subscription,times},now);
assert.throws(()=>jobs.sync(token,{subscription:{...subscription,endpoint:'http://localhost/'},times:[]}));
assert.throws(()=>sync([now+40*86400000]));
sync([now,now,now+1]);
await jobs.tick(now);
sync([now,now+1,now+2]);
await jobs.tick(now);
await jobs.tick(now+1);
await jobs.tick(now+2);
assert.deepEqual(sent,[now,now+1]);
sync([now]);
jobs.sync(token,null);
await jobs.tick(now);
sync([now]);
await jobs.tick(now+900000);
assert.equal(sent.length,2);
jobs.close();

// A full-capacity burst must drain in one pass with bounded concurrency.
const delivered=new Set();
let inFlight=0,peak=0,attempts=0;
const burst=scheduler(':memory:',async sub=>{
  peak=Math.max(peak,++inFlight);
  await Promise.resolve();
  inFlight--;
  attempts++;
  delivered.add(sub.endpoint);
});
const owner=i=>i.toString(16).padStart(64,'0');
for(let i=0;i<5000;i++) {
  burst.sync(owner(i),{subscription:{...subscription,endpoint:subscription.endpoint+i},times:[now]},now);
}
const draining=burst.tick(now);
await burst.tick(now);
await draining;
assert.equal(delivered.size,5000);
assert.ok(peak>1 && peak<=100);
await burst.tick(now+30000);
assert.equal(delivered.size,5000);
assert.equal(attempts,5000);
burst.close();

// The last two devices must be checked again after the first 100 sends.
const sentTo=[];
const queue=scheduler(':memory:',async sub=>{
  sentTo.push(sub.endpoint);
  await Promise.resolve();
});
const subFor=i=>({...subscription,endpoint:subscription.endpoint+i});
for(let i=0;i<102;i++) queue.sync(owner(i),{subscription:subFor(i),times:[now+i]},now);
const pass=queue.tick(now+200);
queue.sync(owner(100),null);
queue.sync(owner(101),{subscription:subFor(101),times:[]},now+200);
await pass;
assert.equal(sentTo.length,100);
assert.ok(!sentTo.includes(subFor(100).endpoint) && !sentTo.includes(subFor(101).endpoint));
queue.close();
console.log('5,000 simultaneous reminders drained with peak concurrency',peak);


const outDir=await mkdtemp(join(tmpdir(),'finora-test-'));
let browser,server;
try {
  process.env.VITE_PUSH_URL='https://scheduler.invalid';
  process.env.VITE_VAPID_PUBLIC_KEY='test';
  await build({build:{outDir},logLevel:'error'});
  server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4189}});
  browser=await chromium.launch({channel:'chrome'});
  const page=await browser.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror',console.error);
  const requests=[];
  await page.route('https://scheduler.invalid/**',async route=>{
    const req=route.request();
    requests.push([req.method(),req.postDataJSON()]);
    await route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*'}});
  });
  await page.addInitScript(sub=>{
    window.permission='denied';
    Object.defineProperty(Notification,'permission',{get:()=>window.permission});
    Notification.requestPermission=async()=>window.permission;
    PushManager.prototype.getSubscription=async()=>null;
    PushManager.prototype.subscribe=async()=>sub;
  },subscription);
  await page.goto(server.resolvedUrls.local[0]+'#reminders');
  const button=name=>page.getByRole('button',{name,exact:true});
  const enable=button('Enable background reminders');
  await enable.click();
  await page.getByText(/Permission unavailable/).waitFor();
  assert.equal(requests.length,0);
  await page.evaluate(()=>window.permission='granted');
  await enable.click();
  await page.getByText(/No reminders scheduled/).waitFor();
  await page.context().setOffline(true);
  await page.getByText('Reminder settings',{exact:true}).click();
  await page.getByLabel('Prompt 1',{exact:true}).check();
  await button('Save reminders').click();
  await page.getByText(/Schedule not synced/).waitFor();
  await page.context().setOffline(false);
  await page.getByText(/Schedule synced/).waitFor();
  const body=requests.at(-1)[1];
  assert.deepEqual(Object.keys(body).sort(),['subscription','times']);
  assert.ok(body.times.length>=29);
  const worker=page.context().serviceWorkers()[0];
  const alerts=await worker.evaluate(async()=>{
    const messages=[];
    self.registration.showNotification=async(...args)=>messages.push(args);
    const cache=await caches.open('finora-push-v1');
    const at=Date.now();
    await cache.put(self.registration.scope+'push-plan',new Response(JSON.stringify([at-910000,at])));
    for(const stamp of [at-910000,at-1000,at,at]){
      const event=new PushEvent('push',{data:JSON.stringify({at:stamp})});
      let done;
      event.waitUntil=p=>done=p;
      self.dispatchEvent(event);
      await done;
    }
    return messages;
  });
  assert.equal(alerts.length,1);
  assert.equal(alerts[0][1].body,'Open Finora to review your reminders.');
  await button('Turn off background reminders').click();
  await page.getByText(/Background reminders turned off/).waitFor();
  assert.equal(requests.at(-1)[0],'DELETE');
  console.log('Scheduler, permission, offline sync, worker delivery and opt-out passed');
} finally {
  await browser?.close();
  await server?.close();
  await rm(outDir,{recursive:true,force:true});
}
