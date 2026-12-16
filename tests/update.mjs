import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {once} from 'node:events';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';

let version=1;
const types={js:'application/javascript',css:'text/css',html:'text/html',webmanifest:'application/manifest+json',png:'image/png',svg:'image/svg+xml'};
const server=createServer(async (req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(!/^\/Finora\/(assets\/)?[\w.-]*$/.test(path)) return res.writeHead(404).end();
  const name=path.slice('/Finora/'.length)||'index.html';
  try {
    let content=await readFile('dist/'+name);
    if(name==='sw.js') content=content.toString().replace('finora-shell-','finora-shell-test'+version+'-');
    if(name==='index.html') content=content.toString().replace('<body>', '<body data-build="'+version+'">');
    res.writeHead(200,{'Content-Type':types[name.split('.').at(-1)],'Cache-Control':'no-cache'}).end(content);
  } catch {res.writeHead(404).end();}
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
let browser;
try {
  browser=await chromium.launchPersistentContext('',{channel:'chrome',viewport:{width:360,height:740},isMobile:true,hasTouch:true});
  const page=await browser.newPage();
  page.setDefaultTimeout(12000);
  await page.route('https://fonts.googleapis.com/**',route=>route.abort());
  await page.goto('http://127.0.0.1:'+server.address().port+'/Finora/');
  await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  const session=await page.context().newCDPSession(page);
  const {installabilityErrors:errors}=await session.send('Page.getInstallabilityErrors');
  assert.deepEqual(errors,[]);
  console.log('Chrome installability check passed.');
  await page.getByRole('button',{name:'+ Expense',exact:true}).click();
  await page.locator('#tx-title').fill('Update check');
  await page.locator('#tx-amount').fill('42.25');
  version=2;
  await page.evaluate(async()=>{await (await navigator.serviceWorker.ready).update();});
  const notice=page.getByText(/Update available/);
  await notice.waitFor();
  assert.equal(await notice.isDisabled(),true);
  assert.equal(await page.locator('body').getAttribute('data-build'),'1');
  await page.getByRole('button',{name:'Save expense'}).click();
  await page.getByText('Transaction added').waitFor();
  page.once('dialog',d=>d.accept());
  await notice.click();
  await page.locator('body[data-build="2"]').waitFor();
  await page.getByRole('button',{name:'Ledger',exact:true}).click();
  await page.getByText('Update check',{exact:true}).waitFor();
  console.log('New version waited for confirmation and retained the saved transaction.');
} finally {
  await browser?.close();
  server.close();
}
