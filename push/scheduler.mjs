import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';

const ttl=15*60000;
const lifetime=32*86400000;
const digest=text=>createHash('sha256').update(text).digest('hex');

export function validate(body,now) {
  const {endpoint,keys}=body.subscription??{};
  if(typeof endpoint!=='string') throw Error('Invalid endpoint');
  const target=new URL(endpoint);
  if(target.href!==endpoint || target.origin!=='https://fcm.googleapis.com' || target.username || target.password ||
     !/^\/((wp|fcm)\/)?send\/[a-zA-Z0-9_:-]+$/.test(target.pathname) || target.search || target.hash ||
     endpoint.length>2048 || typeof keys?.auth!=='string' || typeof keys?.p256dh!=='string' ||
     !/^[\w-]{22}$/.test(keys.auth) || !/^[\w-]{87}$/.test(keys.p256dh)) throw Error('Invalid Android Chrome subscription');
  if(!Array.isArray(body.times)||body.times.length>480||
     body.times.some(t=>!Number.isSafeInteger(t)||t>now+lifetime||t<now-ttl)) throw Error('Invalid schedule');
  return {subscription:{endpoint,keys:{auth:keys.auth,p256dh:keys.p256dh}},times:[...new Set(body.times)].sort((a,b)=>a-b)};
}

export function scheduler(path,send) {
  const db=new DatabaseSync(path);
  db.exec(`CREATE TABLE IF NOT EXISTS devices (
    owner TEXT PRIMARY KEY, endpoint TEXT UNIQUE, subscription TEXT, expiry INTEGER, sent INTEGER DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS jobs (owner TEXT, at INTEGER, PRIMARY KEY(owner,at));
  CREATE INDEX IF NOT EXISTS due ON jobs(at);`);
  function remove(owner) {
    db.prepare('DELETE FROM jobs WHERE owner=?').run(owner);
    db.prepare('DELETE FROM devices WHERE owner=?').run(owner);
  }
  function sync(token,body,now=Date.now()) {
    if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)) throw Error('Invalid device token');
    const owner=digest(token);
    if(body===null) return remove(owner);
    const {subscription,times}=validate(body,now);
    const existing=db.prepare('SELECT sent FROM devices WHERE owner=?').get(owner);
    if(!existing && db.prepare('SELECT count(*) AS total FROM devices').get().total>=5000) throw Error('Full');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(`INSERT INTO devices(owner,endpoint,subscription,expiry) VALUES(?,?,?,?)
        ON CONFLICT(owner) DO UPDATE SET endpoint=excluded.endpoint,subscription=excluded.subscription,expiry=excluded.expiry`)
        .run(owner,subscription.endpoint,JSON.stringify(subscription),now+lifetime);
      db.prepare('DELETE FROM jobs WHERE owner=?').run(owner);
      const add=db.prepare('INSERT INTO jobs VALUES(?,?)');
      for(const at of times) if(at>(existing?.sent??0)) add.run(owner,at);
      db.exec('COMMIT');
    } catch(error){db.exec('ROLLBACK');throw error;}
  }
  let running=false;
  async function tick(now=Date.now()) {
    if(running) return;
    running=true;
    try {
      for(const row of db.prepare('SELECT owner FROM devices WHERE expiry<=?').all(now)) remove(row.owner);
      db.prepare('DELETE FROM jobs WHERE at<=?').run(now-ttl);
      // Snapshot at most one job per device. A failed endpoint may retry next
      // tick, but must never monopolize this pass or block later devices.
      const started=performance.now();
      const rows=db.prepare(`SELECT owner,max(at) AS at FROM jobs WHERE at<=?
        GROUP BY owner ORDER BY at ASC`).all(now);
      const pending=db.prepare(`SELECT subscription FROM devices JOIN jobs USING(owner)
        WHERE owner=? AND at=? AND expiry>?`);
      const sent=db.prepare('UPDATE devices SET sent=max(sent,?) WHERE owner=? AND subscription=?');
      const discard=db.prepare('DELETE FROM jobs WHERE owner=? AND at<=?');
      let index=0;
      async function worker(){
        while(index<rows.length) {
          const {owner,at}=rows[index++];
          const current=now+Math.floor(performance.now()-started);
          const remaining=at+ttl-current;
          if(remaining<=0) continue;
          // Recheck after waiting for a slot. Users can opt out or pay a bill meanwhile.
          const device=pending.get(owner,at,current);
          if(!device) continue;
          try {
            await send(JSON.parse(device.subscription),at,Math.ceil(remaining/1000));
          } catch(err) {
            if([404,410].includes(err?.statusCode)){
              if(pending.get(owner,at,current)?.subscription===device.subscription) remove(owner);
            } else console.warn('Push postponed',err?.statusCode??'network');
            continue;
          }
          if(sent.run(at,owner,device.subscription).changes) discard.run(owner,at);
        }
      }
      await Promise.all(Array.from({length:Math.min(rows.length,100)},worker));
    } finally {running=false;}
  }
  return {sync,tick,close:()=>db.close()};
}
