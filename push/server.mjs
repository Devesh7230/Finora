import {createServer} from 'node:http';
import {homedir} from 'node:os';
import {join} from 'node:path';
import * as webpush from 'web-push';
import {scheduler} from './scheduler.mjs';

const {PUSH_ORIGIN,VAPID_SUBJECT,VAPID_PRIVATE_KEY,VITE_VAPID_PUBLIC_KEY}=process.env;
if(!PUSH_ORIGIN || new URL(PUSH_ORIGIN).origin!==PUSH_ORIGIN) throw Error('Set PUSH_ORIGIN to the frontend origin');
webpush.setVapidDetails(VAPID_SUBJECT,VITE_VAPID_PUBLIC_KEY,VAPID_PRIVATE_KEY);
const jobs=scheduler(process.env.PUSH_DATABASE||join(homedir(),'.finora-push.sqlite'),(sub,at,TTL)=>
  webpush.sendNotification(sub,JSON.stringify({at}),{TTL,topic:'finora-reminder',timeout:10000}));
const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.url!=='/schedule'||req.headers.origin!==PUSH_ORIGIN) return res.writeHead(403).end();
  res.setHeader('Access-Control-Allow-Origin',PUSH_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods','PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');
  if(req.method==='OPTIONS') return res.writeHead(204).end();
  if(!['PUT','DELETE'].includes(req.method)) return res.writeHead(405).end();
  const token=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if(!token) return res.writeHead(401).end();
  try {
    let text='';
    req.setEncoding('utf8');
    for await(const chunk of req){
      text+=chunk;
      if(text.length>16384) return res.writeHead(413).end();
    }
    jobs.sync(token,req.method==='DELETE'?null:JSON.parse(text));
    res.writeHead(204).end();
  } catch {res.writeHead(400).end();}
});
server.listen(Number(process.env.PORT||8790),process.env.PUSH_HOST||'127.0.0.1',()=>{
  console.log('Finora reminder service listening on port',server.address().port);
  const run=()=>jobs.tick().catch(()=>console.error('Scheduler tick failed'));
  run();
  setInterval(run,30000);
});
